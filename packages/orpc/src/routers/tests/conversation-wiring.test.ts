import { afterAll, beforeAll, expect, test } from "bun:test"
import { conversationMedia, conversationMessages, conversations, mediaDeletions } from "@ritorno/db"
import { eq } from "drizzle-orm"
import { ensureConversation } from "../../lib/conversations"
import { createTestApp, type TestApp } from "../../testing"

let app: TestApp
beforeAll(async () => {
  app = await createTestApp()
})
afterAll(() => app.close())

const input = (phone: string) =>
  ({
    name: "Alice",
    phone,
    language: "fr",
    source: "qr_room",
    consents: { email: false, whatsapp: true, profile: false },
  }) as const

/** A hotel with one guest who has a conversation holding a photo, and one sender who is not a guest. */
async function setup() {
  const owner = await app.signUp(`wire-${crypto.randomUUID()}@ritorno.test`)
  const hotelId = await app.createHotel(`wire-${crypto.randomUUID().slice(0, 8)}`, owner)
  const { client, headers } = await app.joinHotel(owner, hotelId, "owner")
  const guest = await client.guests.create(input("+21620000701"))
  const db = app.services.db
  const keys: string[] = []
  const chat = async (phone: string) => {
    const { id } = await ensureConversation(db, { hotelId, phoneE164: phone })
    const [message] = await db
      .insert(conversationMessages)
      .values({
        hotelId,
        conversationId: id,
        channel: "whatsapp",
        direction: "inbound",
        kind: "image",
        status: "received",
        body: "secret",
      })
      .returning({ id: conversationMessages.id })
    const storageKey = `${hotelId}/${crypto.randomUUID()}`
    keys.push(storageKey)
    await db
      .insert(conversationMedia)
      .values({ hotelId, messageId: message!.id, kind: "image", mimeType: "image/jpeg", storageKey })
    return id
  }
  return { hotelId, client, headers, guest, chat, keys }
}

const queued = (keys: string[]) =>
  app.services.db
    .select()
    .from(mediaDeletions)
    .then((rows) => rows.filter((row) => keys.includes(row.storageKey)))

test("the hotel's exports carry its conversations, the app admin's carry none", async () => {
  const { hotelId, client, guest, chat } = await setup()
  await chat("+21620000701")
  await chat("+21620000799")
  const admin = await app.signUp(`admin-${crypto.randomUUID()}@ritorno.test`, { role: "admin" })
  const asAdmin = app.clientFor(new Headers([...admin.headers, ["x-hotel-id", hotelId]]))

  expect((await client.guests.export({ id: guest.id })).conversations).toMatchObject([
    { guestId: guest.id, messages: [{ body: "secret" }] },
  ])
  expect((await client.guests.exportAll()).conversations).toHaveLength(2)
  expect((await asAdmin.guests.exportAll()).conversations).toEqual([])
  expect((await asAdmin.guests.export({ id: guest.id })).conversations).toEqual([])
})

test("deleting a guest queues their files and removes their conversation, not another sender's", async () => {
  const { hotelId, client, guest, chat, keys } = await setup()
  const mine = await chat("+21620000701")
  const stranger = await chat("+21620000799")
  await client.guests.remove({ id: guest.id })

  const left = await app.services.db.select().from(conversations).where(eq(conversations.hotelId, hotelId))
  expect(left.map((c) => c.id)).toEqual([stranger])
  expect(left.map((c) => c.id)).not.toContain(mine)
  expect(await queued(keys)).toHaveLength(1)
})

test("deleting every guest queues every file of the hotel and empties its conversations", async () => {
  const { hotelId, client, chat, keys } = await setup()
  await chat("+21620000701")
  await chat("+21620000799")
  await client.guests.removeAll({ confirmCount: 1 })

  expect(await app.services.db.select().from(conversations).where(eq(conversations.hotelId, hotelId))).toEqual([])
  expect(await queued(keys)).toHaveLength(2)
})
