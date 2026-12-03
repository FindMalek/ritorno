import { afterAll, beforeAll, expect, test } from "bun:test"
import { consentEvents, guestConsents, guests, verification } from "@ritorno/db"
import { createTestApp, type TestApp } from "@ritorno/orpc/testing"
import { eq } from "drizzle-orm"
import { createServer } from "../server"

let app: TestApp
let handle: (request: Request) => Promise<Response>
beforeAll(async () => {
  app = await createTestApp()
  handle = createServer(app.services, { publicUrl: "http://localhost:3001" })
})
afterAll(() => app.close())

async function hotel(slug: string) {
  const owner = await app.signUp(`${slug}@ritorno.test`)
  const hotelId = await app.createHotel(slug, owner)
  const { client } = await app.joinHotel(owner, hotelId, "owner")
  const { key } = await client.hotel.inboundKey.rotate()
  return { hotelId, client, key, owner }
}

const post = (key: string | null, body: unknown) =>
  handle(
    new Request("http://localhost:3001/import/guests", {
      method: "POST",
      headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) },
      body: JSON.stringify(body),
    }),
  )

const sheetRow = {
  name: "Amel Ben Salah",
  phone: "20 123 456",
  email: "amel@example.test",
  consent: { whatsapp: true },
}

test("a valid post creates the guest with only the consent it states, and a repeat does not duplicate", async () => {
  const { hotelId, key } = await hotel("inbound-ok")
  const first = await post(key, sheetRow)
  expect(first.status).toBe(200)
  expect(await first.json()).toMatchObject({ ok: true, created: 1, merged: 0 })
  const second = await post(key, sheetRow)
  expect(await second.json()).toMatchObject({ ok: true, created: 0, merged: 1 })

  const rows = await app.services.db.select().from(guests).where(eq(guests.hotelId, hotelId))
  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({ phoneE164: "+21620123456", language: "fr" })
  const consents = await app.services.db.select().from(guestConsents).where(eq(guestConsents.guestId, rows[0]!.id))
  expect(consents.filter((c) => c.granted).map((c) => c.channel)).toEqual(["whatsapp"])
  const events = await app.services.db.select().from(consentEvents).where(eq(consentEvents.guestId, rows[0]!.id))
  expect(events.filter((e) => e.granted)).toHaveLength(1)
})

test("a body without consent is rejected with the reason and creates nothing", async () => {
  const { hotelId, key } = await hotel("inbound-noconsent")
  const response = await post(key, { name: "Sami", phone: "20 123 456" })
  expect(response.status).toBe(422)
  expect(await response.json()).toMatchObject({
    ok: false,
    errors: [{ index: 0, message: expect.stringContaining("consent") }],
  })
  expect(await app.services.db.select().from(guests).where(eq(guests.hotelId, hotelId))).toHaveLength(0)
})

test("a bad phone names the field and a list saves the good rows", async () => {
  const { key } = await hotel("inbound-badphone")
  const response = await post(key, [
    { ...sheetRow, phone: "12" },
    { ...sheetRow, phone: "21 000 111" },
  ])
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({
    ok: false,
    created: 1,
    errors: [{ index: 0, message: expect.stringContaining("phone:") }],
  })
})

test("a wrong, missing or replaced key is a 401, and a key never reaches another hotel", async () => {
  const a = await hotel("inbound-a")
  const b = await hotel("inbound-b")
  expect((await post(null, sheetRow)).status).toBe(401)
  expect((await post(`${a.key}x`, sheetRow)).status).toBe(401)
  expect((await post(`rit_${b.hotelId}.${a.key.split(".")[1]}`, sheetRow)).status).toBe(401)

  await post(a.key, sheetRow)
  expect(await app.services.db.select().from(guests).where(eq(guests.hotelId, b.hotelId))).toHaveLength(0)

  const { key: next } = await a.client.hotel.inboundKey.rotate()
  expect((await post(a.key, sheetRow)).status).toBe(401)
  expect((await post(next, sheetRow)).status).toBe(200)
  await a.client.hotel.inboundKey.revoke()
  expect((await post(next, sheetRow)).status).toBe(401)
})

test("only the owner manages the key, and it is not stored in clear", async () => {
  const { hotelId, key } = await hotel("inbound-roles")
  const manager = await app.signUp("inbound-manager@ritorno.test")
  const { client } = await app.joinHotel(manager, hotelId, "manager")
  await expect(client.hotel.inboundKey.rotate()).rejects.toThrow()
  expect(
    (await app.services.db.select().from(verification)).some((row) => row.value.includes(key.split(".")[1]!)),
  ).toBe(false)
})

test("the hotel is rate limited", async () => {
  const { key } = await hotel("inbound-limit")
  let last = 200
  for (let i = 0; i < 125; i++) last = (await post(key, { ...sheetRow, phone: "20 123 456" })).status
  expect(last).toBe(429)
})
