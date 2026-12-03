import { afterAll, beforeAll, expect, test } from "bun:test"
import { createRouterClient } from "@orpc/server"
import { hotelRoles } from "@ritorno/auth/access"
import { signScanCode } from "@ritorno/common/whatsapp-scan"
import {
  conversationMedia,
  conversationMessages,
  conversations,
  guests,
  mediaDeletions,
  messages,
  whatsappNumbers,
} from "@ritorno/db"
import { eq } from "drizzle-orm"
import { createContext } from "../../context"
import { can, hotelProcedure } from "../../procedures"
import { createTestApp, type TestApp } from "../../testing"
import {
  conversationsForExport,
  ensureConversation,
  eraseGuestConversations,
  routeInboundWhatsApp,
  useWhatsappNumber,
} from "../conversations"

let app: TestApp
beforeAll(async () => {
  app = await createTestApp()
})
afterAll(() => app.close())

const SECRET = "test-secret-test-secret-test-secret!"
const NOW = new Date()
const db = () => app.services.db

async function hotel(prefix: string) {
  const slug = `${prefix}-${crypto.randomUUID().slice(0, 8)}`
  const owner = await app.signUp(`${slug}@ritorno.test`)
  return { slug, id: await app.createHotel(slug, owner) }
}

async function guest(hotelId: string, phoneE164: string) {
  const [row] = await db()
    .insert(guests)
    .values({ hotelId, name: "G", phoneE164, language: "en", source: "qr_room" })
    .returning({ id: guests.id })
  return row!.id
}

const sentTo = async (hotelId: string, guestId: string, providerId?: string) => {
  await db().insert(messages).values({
    hotelId,
    guestId,
    channel: "whatsapp",
    templateKey: "welcome",
    language: "en",
    status: "sent",
    providerId,
  })
}

const route = (phoneNumberId: string, over: Partial<Parameters<typeof routeInboundWhatsApp>[1]> = {}) =>
  routeInboundWhatsApp(db(), { phoneNumberId, senderPhoneE164: null, tokenSecret: SECRET, now: NOW, ...over })

test("a bound number always routes to its hotel, a shared one only to a single safe match", async () => {
  const [a, b] = [await hotel("route-a"), await hotel("route-b")]
  const bound = `pn-${crypto.randomUUID()}`
  const shared = `pn-${crypto.randomUUID()}`
  await db()
    .insert(whatsappNumbers)
    .values([{ phoneNumberId: bound, hotelId: a.id }, { phoneNumberId: shared }])
  const phone = `+2162${Math.floor(Math.random() * 1e7)}`

  expect(await route(bound, { senderPhoneE164: phone })).toMatchObject({ hotelId: a.id, via: "bound" })
  expect(await route(shared, { senderPhoneE164: phone })).toBeNull()

  const guestA = await guest(a.id, phone)
  await sentTo(a.id, guestA, `wamid.${crypto.randomUUID()}`)
  expect(await route(shared, { senderPhoneE164: phone })).toMatchObject({ hotelId: a.id, via: "recent" })

  // The same number is also a guest of B: two matching hotels, so nobody gets it.
  await sentTo(b.id, await guest(b.id, phone))
  expect(await route(shared, { senderPhoneE164: phone })).toBeNull()

  // A quote of a message A sent settles it, and so does a signed scan code for B.
  const quoted = `wamid.${crypto.randomUUID()}`
  await sentTo(a.id, guestA, quoted)
  expect(await route(shared, { senderPhoneE164: phone, quotedProviderId: quoted })).toMatchObject({
    hotelId: a.id,
    via: "quoted",
  })
  const text = `Hello (ref: ${signScanCode(SECRET, { slug: b.slug, source: "room", language: "en", location: "1" })})`
  expect(await route(shared, { senderPhoneE164: phone, text })).toMatchObject({ hotelId: b.id, via: "scan" })
  const forged = text.replace(/\.[A-Za-z0-9_-]{16}/, ".AAAAAAAAAAAAAAAA")
  expect(await route(shared, { senderPhoneE164: phone, text: forged })).toBeNull()
})

test("one conversation per person and hotel, with no guest for an unknown sender until they sign up", async () => {
  const [a, b] = [await hotel("conv-a"), await hotel("conv-b")]
  const phone = `+2162${Math.floor(Math.random() * 1e7)}`

  const first = await ensureConversation(db(), { hotelId: a.id, phoneE164: phone })
  expect(first.guestId).toBeNull()
  expect(await ensureConversation(db(), { hotelId: a.id, phoneE164: phone })).toEqual(first)
  const other = await ensureConversation(db(), { hotelId: b.id, phoneE164: phone })
  expect(other.id).not.toBe(first.id)

  const guestId = await guest(a.id, phone)
  expect(await ensureConversation(db(), { hotelId: a.id, phoneE164: phone })).toEqual({ id: first.id, guestId })
  const [row] = await db().select().from(conversations).where(eq(conversations.id, first.id))
  expect(row).toMatchObject({ guestId, phoneE164: null, email: null })
})

test("a thread can never point at another hotel's conversation", async () => {
  const [a, b] = [await hotel("fk-a"), await hotel("fk-b")]
  const { id } = await ensureConversation(db(), { hotelId: a.id, phoneE164: "+21620000099" })
  const crossHotel = async () => {
    await db().insert(conversationMessages).values({
      hotelId: b.id,
      conversationId: id,
      channel: "whatsapp",
      direction: "inbound",
      kind: "text",
      status: "received",
    })
  }
  await expect(crossHotel()).rejects.toThrow()
})

test("deleting a guest queues their files, removes the thread, and the export holds the text", async () => {
  const a = await hotel("erase")
  const guestId = await guest(a.id, "+21620000077")
  const { id } = await ensureConversation(db(), { hotelId: a.id, phoneE164: "+21620000077" })
  const [message] = await db()
    .insert(conversationMessages)
    .values({
      hotelId: a.id,
      conversationId: id,
      channel: "whatsapp",
      direction: "inbound",
      kind: "image",
      status: "received",
      body: "my room",
    })
    .returning({ id: conversationMessages.id })
  const storageKey = `${a.id}/${crypto.randomUUID()}.jpg`
  await db()
    .insert(conversationMedia)
    .values({ hotelId: a.id, messageId: message!.id, kind: "image", mimeType: "image/jpeg", storageKey })

  expect(
    await conversationsForExport(db(), { hotelId: a.id, role: "owner", superAdmin: false }, guestId),
  ).toMatchObject([{ guestId, messages: [{ kind: "image", body: "my room" }] }])

  await db().transaction(async (tx) => {
    await eraseGuestConversations(tx, a.id, guestId)
    await tx.delete(guests).where(eq(guests.id, guestId))
  })

  expect(await db().select().from(conversations).where(eq(conversations.id, id))).toEqual([])
  expect(await db().select().from(conversationMedia).where(eq(conversationMedia.hotelId, a.id))).toEqual([])
  expect(await db().select().from(mediaDeletions).where(eq(mediaDeletions.storageKey, storageKey))).toHaveLength(1)
})

test("staff read and reply, only managers and owners delete", () => {
  const can = (role: keyof typeof hotelRoles, action: "read" | "reply" | "delete") =>
    hotelRoles[role].authorize({ conversation: [action] }).success
  expect(["read", "reply", "delete"].map((a) => can("staff", a as "read"))).toEqual([true, true, false])
  expect(can("manager", "delete")).toBe(true)
  expect(can("owner", "delete")).toBe(true)
})

test("the app admin acting on a hotel is refused its conversations, the hotel's own owner is not", async () => {
  const a = await hotel("admin-chat")
  const owner = await app.signUp(`owner-${crypto.randomUUID()}@ritorno.test`)
  const ownerHotel = await app.createHotel(`own-${crypto.randomUUID().slice(0, 8)}`, owner)
  const admin = await app.signUp(`admin-${crypto.randomUUID()}@ritorno.test`, { role: "admin" })
  const router = { read: hotelProcedure.use(can({ conversation: ["read"] })).handler(() => "ok") }
  const as = (headers: Headers, hotelId: string) => {
    const named = new Headers(headers)
    named.set("x-hotel-id", hotelId)
    return createRouterClient(router, { context: () => createContext(app.services, named) })
  }
  await expect(as(admin.headers, a.id).read()).rejects.toMatchObject({ code: "FORBIDDEN" })
  const member = await app.joinHotel(owner, ownerHotel, "owner")
  expect(await as(member.headers, ownerHotel).read()).toBe("ok")
})

test("two webhooks for one new sender make one conversation, and a phone match beats an email match", async () => {
  const a = await hotel("race")
  const phone = `+2162${Math.floor(Math.random() * 1e7)}`
  const results = await Promise.all(
    Array.from({ length: 6 }, () => ensureConversation(db(), { hotelId: a.id, phoneE164: phone })),
  )
  expect(new Set(results.map((r) => r.id)).size).toBe(1)

  const byEmail = await guest(a.id, "+21620000501")
  await db().update(guests).set({ email: "both@example.test" }).where(eq(guests.id, byEmail))
  const byPhone = await guest(a.id, "+21620000502")
  const both = await ensureConversation(db(), { hotelId: a.id, phoneE164: "+21620000502", email: "both@example.test" })
  expect(both.guestId).toBe(byPhone)
})

test("a conversation only replies from its own hotel's number or the shared one", async () => {
  const [a, b] = [await hotel("num-a"), await hotel("num-b")]
  const [own, other, shared] = [`pn-${crypto.randomUUID()}`, `pn-${crypto.randomUUID()}`, `pn-${crypto.randomUUID()}`]
  const rows = await db()
    .insert(whatsappNumbers)
    .values([{ phoneNumberId: own, hotelId: a.id }, { phoneNumberId: other, hotelId: b.id }, { phoneNumberId: shared }])
    .returning({ id: whatsappNumbers.id, phoneNumberId: whatsappNumbers.phoneNumberId })
  const id = (pn: string) => rows.find((r) => r.phoneNumberId === pn)!.id
  const { id: conversationId } = await ensureConversation(db(), { hotelId: a.id, phoneE164: "+21620000601" })
  expect(await useWhatsappNumber(db(), a.id, conversationId, id(other))).toBe(false)
  expect(await useWhatsappNumber(db(), a.id, conversationId, id(own))).toBe(true)
  expect(await useWhatsappNumber(db(), a.id, conversationId, id(shared))).toBe(true)
  expect(await useWhatsappNumber(db(), b.id, conversationId, id(other))).toBe(false)
})
