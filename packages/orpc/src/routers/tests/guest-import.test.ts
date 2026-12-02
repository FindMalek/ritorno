import { afterAll, beforeAll, expect, test } from "bun:test"
import { GUEST_IMPORT_MAX_ROWS } from "@ritorno/common/schemas"
import { createTestApp, type TestApp } from "../../testing"

let app: TestApp
beforeAll(async () => {
  app = await createTestApp()
})
afterAll(() => app.close())

const hotel = async (slug: string) => {
  const owner = await app.signUp(`${slug}@ritorno.test`)
  const hotelId = await app.createHotel(slug, owner)
  return (await app.joinHotel(owner, hotelId, "owner")).client
}

test("duplicates merge, bad phones are rejected with their line, and no consent column grants nothing", async () => {
  const client = await hotel("import-edge")
  await client.guests.create({
    name: "Existing",
    phone: "+21620111111",
    language: "fr",
    source: "staff",
    consents: { email: false, whatsapp: false, profile: false },
  })

  const result = await client.guests.import({
    rows: [
      { line: 2, name: "Amel", phone: "20 222 222", email: "amel@example.test" },
      { line: 3, name: "Amel again", phone: "+216 20 222 222" },
      { line: 4, name: "Existing", phone: "20111111" },
      { line: 5, name: "Nobody", phone: "123" },
      { line: 6, name: "", phone: "20 333 333" },
    ],
    defaultLanguage: "fr",
    confirmConsent: true,
  })

  expect(result).toMatchObject({ created: 1, merged: 2, consentKept: 0 })
  expect(result.errors.map((error) => error.line)).toEqual([5, 6])
  const [amel] = await client.guests.find({ q: "20222222" })
  expect((await client.guests.get({ id: amel!.id })).consents).toMatchObject({ email: false, whatsapp: false })
})

test("a file over the row limit is refused before anything is saved", async () => {
  const client = await hotel("import-huge")
  const rows = Array.from({ length: GUEST_IMPORT_MAX_ROWS + 1 }, (_, i) => ({
    line: i + 2,
    name: "G",
    phone: `20${String(100000 + i)}`,
  }))
  await expect(client.guests.import({ rows, defaultLanguage: "fr", confirmConsent: false })).rejects.toThrow()
  expect(await client.guests.find({ q: "20100000" })).toHaveLength(0)
})
