import { ROUTING_WINDOW_DAYS } from "@ritorno/common/conversation"
import { readScanCode } from "@ritorno/common/whatsapp-scan"
import {
  conversationMedia,
  conversationMessages,
  conversations,
  type Db,
  guests,
  mediaDeletions,
  messages,
  organization,
  whatsappNumbers,
  whatsappScans,
} from "@ritorno/db"
import { and, eq, gt, inArray, isNotNull, isNull, or, sql } from "drizzle-orm"
import type { ActiveHotel } from "./hotel"

type Reader = Pick<Db, "select">
type Writer = Pick<Db, "select" | "insert" | "update" | "delete">

const DAY_MS = 24 * 60 * 60_000

export type RouteVia = "bound" | "quoted" | "scan" | "recent"

export interface InboundWhatsApp {
  /** Meta's id of the business number the message reached. */
  phoneNumberId: string
  senderPhoneE164: string | null
  /** The id of the message we sent that this one quotes (`context.id`). */
  quotedProviderId?: string | null
  text?: string | null
  tokenSecret: string
  now: Date
}

export interface Route {
  hotelId: string
  whatsappNumberId: string | null
  via: RouteVia
}

/** Hotels that sent this provider id, never more than one in practice: two would not be a safe match. */
async function hotelsOfSentMessage(db: Reader, providerId: string): Promise<string[]> {
  const rows = await db
    .select({ hotelId: messages.hotelId })
    .from(messages)
    .where(and(eq(messages.providerId, providerId), eq(messages.channel, "whatsapp")))
  const threaded = await db
    .select({ hotelId: conversationMessages.hotelId })
    .from(conversationMessages)
    .where(
      and(
        eq(conversationMessages.providerId, providerId),
        eq(conversationMessages.channel, "whatsapp"),
        eq(conversationMessages.direction, "outbound"),
      ),
    )
  return [...new Set([...rows, ...threaded].map((row) => row.hotelId))]
}

/** Hotels that wrote to this number, kept its scan or heard from it within the routing window. */
async function recentHotels(db: Reader, phoneE164: string, since: Date): Promise<string[]> {
  const sent = await db
    .select({ hotelId: messages.hotelId })
    .from(messages)
    .innerJoin(guests, and(eq(guests.id, messages.guestId), eq(guests.hotelId, messages.hotelId)))
    .where(
      and(
        eq(guests.phoneE164, phoneE164),
        eq(messages.channel, "whatsapp"),
        inArray(messages.status, ["sent", "delivered"]),
        gt(messages.createdAt, since),
        // An older message went to the guest's old number, so it says nothing about who holds this one.
        or(isNull(guests.phoneChangedAt), gt(messages.createdAt, guests.phoneChangedAt)),
      ),
    )
  const scanned = await db
    .select({ hotelId: whatsappScans.hotelId })
    .from(whatsappScans)
    .where(and(eq(whatsappScans.phoneE164, phoneE164), gt(whatsappScans.lastScanAt, since)))
  const talked = await db
    .select({ hotelId: conversations.hotelId })
    .from(conversations)
    .leftJoin(guests, and(eq(guests.id, conversations.guestId), eq(guests.hotelId, conversations.hotelId)))
    .where(
      and(
        gt(conversations.lastMessageAt, since),
        isNotNull(conversations.lastInboundAt),
        or(eq(conversations.phoneE164, phoneE164), eq(guests.phoneE164, phoneE164)),
      ),
    )
  return [...new Set([...sent, ...scanned, ...talked].map((row) => row.hotelId))]
}

/**
 * The hotel an inbound WhatsApp message belongs to, or null (unrouted). A number bound to a hotel always goes to it.
 * A shared number (a row with no hotel, or a number id we do not know) tries, first match wins: the message we sent
 * that this one quotes, then a signed scan code in the text, then the single hotel that had contact with the sender
 * in the last 30 days. A step that finds two hotels, or none, hands over to the next; never a guess between hotels.
 */
export async function routeInboundWhatsApp(db: Reader, input: InboundWhatsApp): Promise<Route | null> {
  const [number] = await db
    .select({ id: whatsappNumbers.id, hotelId: whatsappNumbers.hotelId })
    .from(whatsappNumbers)
    .where(eq(whatsappNumbers.phoneNumberId, input.phoneNumberId))
  const whatsappNumberId = number?.id ?? null
  if (number?.hotelId) return { hotelId: number.hotelId, whatsappNumberId, via: "bound" }

  if (input.quotedProviderId) {
    const hotels = await hotelsOfSentMessage(db, input.quotedProviderId)
    if (hotels.length === 1) return { hotelId: hotels[0]!, whatsappNumberId, via: "quoted" }
  }

  const spot = input.text ? readScanCode(input.tokenSecret, input.text) : null
  if (spot) {
    const [hotel] = await db.select({ id: organization.id }).from(organization).where(eq(organization.slug, spot.slug))
    if (hotel) return { hotelId: hotel.id, whatsappNumberId, via: "scan" }
  }

  if (input.senderPhoneE164) {
    const since = new Date(input.now.getTime() - ROUTING_WINDOW_DAYS * DAY_MS)
    const hotels = await recentHotels(db, input.senderPhoneE164, since)
    if (hotels.length === 1) return { hotelId: hotels[0]!, whatsappNumberId, via: "recent" }
  }
  return null
}

export interface Contact {
  hotelId: string
  phoneE164?: string | null
  email?: string | null
}

/**
 * The conversation of a person at a hotel, made if it does not exist. A guest is matched by phone, then email, and
 * a sender who is not a guest by the phone or email itself, with no guest and no consent. A conversation that began
 * with an unknown sender is handed to the guest once they sign up with that phone or email.
 */
export async function ensureConversation(db: Db, contact: Contact): Promise<{ id: string; guestId: string | null }> {
  const { hotelId } = contact
  const phoneE164 = contact.phoneE164 || null
  const email = contact.email?.toLowerCase() || null
  if (!phoneE164 && !email) throw new Error("A conversation needs a phone or an email.")

  return db.transaction(async (tx) => {
    // One writer per person and hotel: two webhooks for a new sender wait here instead of racing the inserts.
    const key = `${hotelId}|${phoneE164 ?? ""}|${email ?? ""}`
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`)

    // The phone is the stronger identity: a guest matching by phone wins over another matching by email.
    const byPhone = phoneE164
      ? await tx
          .select({ id: guests.id })
          .from(guests)
          .where(and(eq(guests.hotelId, hotelId), eq(guests.phoneE164, phoneE164)))
      : []
    const byEmail =
      !byPhone[0] && email
        ? await tx
            .select({ id: guests.id })
            .from(guests)
            .where(and(eq(guests.hotelId, hotelId), eq(guests.email, email)))
            .orderBy(guests.createdAt, guests.id)
            .limit(1)
        : []
    const guest = byPhone[0] ?? byEmail[0]

    if (guest) {
      const [mine] = await tx
        .select({ id: conversations.id })
        .from(conversations)
        .where(and(eq(conversations.hotelId, hotelId), eq(conversations.guestId, guest.id)))
      if (mine) return { id: mine.id, guestId: guest.id }
      const [claimed] = await tx
        .update(conversations)
        .set({ guestId: guest.id, phoneE164: null, email: null })
        .where(
          and(
            eq(conversations.hotelId, hotelId),
            isNull(conversations.guestId),
            or(
              phoneE164 ? eq(conversations.phoneE164, phoneE164) : undefined,
              email ? eq(conversations.email, email) : undefined,
            ),
          ),
        )
        .returning({ id: conversations.id })
      if (claimed) return { id: claimed.id, guestId: guest.id }
      const [created] = await tx
        .insert(conversations)
        .values({ hotelId, guestId: guest.id })
        .returning({ id: conversations.id })
      return { id: created!.id, guestId: guest.id }
    }

    const [existing] = await tx
      .select({ id: conversations.id })
      .from(conversations)
      .where(
        and(
          eq(conversations.hotelId, hotelId),
          isNull(conversations.guestId),
          phoneE164 ? eq(conversations.phoneE164, phoneE164) : eq(conversations.email, email!),
        ),
      )
    if (existing) return { id: existing.id, guestId: null }
    const [created] = await tx
      .insert(conversations)
      .values({ hotelId, phoneE164, email: phoneE164 ? null : email })
      .returning({ id: conversations.id })
    return { id: created!.id, guestId: null }
  })
}

/**
 * Sets the WhatsApp number a conversation replies from. Only a number bound to the same hotel or the shared one:
 * a reply must never leave from another hotel's number. Returns whether it was set.
 */
export async function useWhatsappNumber(
  db: Writer,
  hotelId: string,
  conversationId: string,
  whatsappNumberId: string,
): Promise<boolean> {
  const [number] = await db
    .select({ hotelId: whatsappNumbers.hotelId })
    .from(whatsappNumbers)
    .where(eq(whatsappNumbers.id, whatsappNumberId))
  if (!number || (number.hotelId !== null && number.hotelId !== hotelId)) return false
  const done = await db
    .update(conversations)
    .set({ whatsappNumberId })
    .where(and(eq(conversations.id, conversationId), eq(conversations.hotelId, hotelId)))
    .returning({ id: conversations.id })
  return done.length > 0
}

/** Files to delete, queued before their rows go. `guestId` null is the whole hotel. Inside the delete's transaction. */
async function queueMediaDeletion(db: Writer, hotelId: string, guestId: string | null): Promise<void> {
  const owned = db
    .select({ id: conversations.id })
    .from(conversations)
    .where(and(eq(conversations.hotelId, hotelId), guestId ? eq(conversations.guestId, guestId) : undefined))
  const keys = await db
    .select({ storageKey: conversationMedia.storageKey })
    .from(conversationMedia)
    .innerJoin(
      conversationMessages,
      and(
        eq(conversationMessages.id, conversationMedia.messageId),
        eq(conversationMessages.hotelId, conversationMedia.hotelId),
      ),
    )
    .where(and(eq(conversationMedia.hotelId, hotelId), inArray(conversationMessages.conversationId, owned)))
  const storageKeys = keys.flatMap((row) => (row.storageKey ? [row.storageKey] : []))
  if (storageKeys.length) {
    await db
      .insert(mediaDeletions)
      .values(storageKeys.map((storageKey) => ({ hotelId, storageKey })))
      .onConflictDoNothing()
  }
}

/**
 * Call inside a guest delete's transaction, before the guest row goes: the guest's conversation goes with it by
 * cascade, and its files are queued for removal first. `guestId` null is every conversation of the hotel, the ones
 * of senders who are not guests included.
 */
export async function eraseGuestConversations(db: Writer, hotelId: string, guestId: string | null): Promise<void> {
  await queueMediaDeletion(db, hotelId, guestId)
  if (!guestId) await db.delete(conversations).where(eq(conversations.hotelId, hotelId))
}

/**
 * Everything stored in one guest's conversation, or the whole hotel's with `guestId` null, oldest first. Takes the
 * resolved hotel, not an id: the app admin acts as an owner but never reads conversations, so they get nothing.
 */
export async function conversationsForExport(db: Reader, hotel: ActiveHotel, guestId: string | null) {
  if (hotel.superAdmin) return []
  const { hotelId } = hotel
  const owned = await db
    .select({ id: conversations.id, guestId: conversations.guestId })
    .from(conversations)
    .where(and(eq(conversations.hotelId, hotelId), guestId ? eq(conversations.guestId, guestId) : undefined))
  if (!owned.length) return []
  const ids = owned.map((row) => row.id)
  const rows = await db
    .select({
      conversationId: conversationMessages.conversationId,
      id: conversationMessages.id,
      channel: conversationMessages.channel,
      direction: conversationMessages.direction,
      kind: conversationMessages.kind,
      status: conversationMessages.status,
      body: conversationMessages.body,
      at: conversationMessages.at,
    })
    .from(conversationMessages)
    .where(and(eq(conversationMessages.hotelId, hotelId), inArray(conversationMessages.conversationId, ids)))
    .orderBy(conversationMessages.at, conversationMessages.id)
  return owned.map((conversation) => ({
    guestId: conversation.guestId,
    messages: rows.filter((row) => row.conversationId === conversation.id).map(({ conversationId: _, ...m }) => m),
  }))
}
