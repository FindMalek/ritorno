import { afterAll, beforeAll, expect, test } from "bun:test"
import { LOGO_MAX_BYTES } from "@ritorno/common/hotel"
import { auditLog, hotelSettings, invitation, member, offers, organization } from "@ritorno/db"
import type { Storage } from "@ritorno/storage"
import { eq, sql } from "drizzle-orm"
import { createTestApp, type TestApp } from "../../testing"

const objects = new Map<string, { size: number; type: string }>()
const storage: Storage = {
  bucket: "test",
  prefix: "pr-1/",
  put: async () => {},
  url: (key) => `https://s3.test/${key}`,
  presignPut: (key) => `https://s3.test/${key}?signed`,
  stat: async (key) => objects.get(key) ?? null,
  remove: async (key) => void objects.delete(key),
}

let app: TestApp
beforeAll(async () => {
  app = await createTestApp({ storage })
})
afterAll(() => app.close())

const base = { name: "Dar Zarrouk", slug: "dar-zarrouk", ownerEmail: "Owner@Dar-Zarrouk.test" }

test("one call makes the hotel, its branding, first offer and owner invitation, and answers with the links", async () => {
  const admin = await app.signUp("create-admin@ritorno.test", { role: "admin" })
  const created = await admin.client.admin.hotels.create({
    ...base,
    primaryColor: "#0a7c66",
    accentColor: "#f2b134",
    replyToEmail: "hello@dar-zarrouk.test",
    defaultLanguage: "ar",
    logo: { type: "image/png", size: 2000 },
    firstOffer: { title: "Free mint tea", text: "At the bar", promoCode: "tea" },
  })

  expect(created.hotel).toMatchObject({
    slug: "dar-zarrouk",
    primaryColor: "#0a7c66",
    replyToEmail: "hello@dar-zarrouk.test",
    defaultLanguage: "ar",
  })
  expect(created.capturePageUrl).toBe("http://localhost:3000/h/dar-zarrouk?src=desk")
  expect(created.invitation).toMatchObject({
    email: "owner@dar-zarrouk.test",
    url: `http://localhost:3002/accept-invitation/${created.invitation.id}`,
    emailed: true,
  })
  expect(created.logoUpload?.key).toStartWith(`pr-1/hotels/${created.hotel.id}/public/logo-`)

  objects.set(created.logoUpload!.key, { size: 2000, type: "image/png" })
  const withLogo = await admin.client.admin.hotels.logoSet({ id: created.hotel.id, key: created.logoUpload!.key })
  expect(withLogo.logoKey).toBe(created.logoUpload!.key)

  const [offer] = await app.services.db.select().from(offers).where(eq(offers.hotelId, created.hotel.id))
  expect(offer).toMatchObject({ id: created.offerId, promoCode: "TEA", trigger: "welcome", active: true })
  const [invite] = await app.services.db.select().from(invitation).where(eq(invitation.id, created.invitation.id))
  expect(invite).toMatchObject({ role: "owner", status: "pending", organizationId: created.hotel.id })
  expect(await app.services.db.select().from(member).where(eq(member.organizationId, created.hotel.id))).toHaveLength(0)

  const log = await app.services.db.select().from(auditLog)
  const mine = log.filter((row) => (row.metadata as { hotelId?: string } | null)?.hotelId === created.hotel.id)
  expect(mine.map((row) => row.action).sort()).toEqual(["hotel.create", "hotel.invitation-create", "hotel.logo-set"])
  expect(JSON.stringify(log)).not.toContain("dar-zarrouk.test")
})

test("a taken slug, a bad email, a bad logo and a non-admin are refused and leave no hotel behind", async () => {
  const admin = await app.signUp("refuse-admin@ritorno.test", { role: "admin" })
  const input = { ...base, slug: "refused-one" }
  await admin.client.admin.hotels.create(input)
  await expect(admin.client.admin.hotels.create({ ...input, ownerEmail: "other@x.test" })).rejects.toMatchObject({
    code: "CONFLICT",
  })

  await expect(
    admin.client.admin.hotels.create({ ...input, slug: "refused-two", ownerEmail: "nope" }),
  ).rejects.toThrow()
  await expect(
    admin.client.admin.hotels.create({ ...input, slug: "refused-two", replyToEmail: "nope" }),
  ).rejects.toThrow()
  await expect(
    admin.client.admin.hotels.create({ ...input, slug: "refused-two", logo: { type: "image/svg+xml", size: 100 } }),
  ).rejects.toThrow()
  await expect(
    admin.client.admin.hotels.create({
      ...input,
      slug: "refused-two",
      logo: { type: "image/png", size: LOGO_MAX_BYTES + 1 },
    }),
  ).rejects.toThrow()
  expect((await admin.client.admin.hotels.slugAvailable({ slug: "refused-two" })).available).toBe(true)

  const made = await admin.client.admin.hotels.create({
    ...input,
    slug: "bad-file",
    logo: { type: "image/png", size: 10 },
  })
  objects.set(made.logoUpload!.key, { size: LOGO_MAX_BYTES + 5, type: "image/png" })
  await expect(
    admin.client.admin.hotels.logoSet({ id: made.hotel.id, key: made.logoUpload!.key }),
  ).rejects.toMatchObject({ code: "UNPROCESSABLE_CONTENT" })

  const owner = await app.signUp("create-nonadmin@ritorno.test")
  await expect(owner.client.admin.hotels.create({ ...input, slug: "refused-three" })).rejects.toMatchObject({
    code: "FORBIDDEN",
  })
  await expect(owner.client.admin.hotels.logoSet({ id: made.hotel.id, key: "x" })).rejects.toMatchObject({
    code: "FORBIDDEN",
  })
})

test("a step that fails after the organization exists leaves nothing behind: slug free, no settings, invitation or audit row", async () => {
  const admin = await app.signUp("rollback-admin@ritorno.test", { role: "admin" })
  const input = { ...base, slug: "rolled-back", ownerEmail: "rollback-owner@dar.test" }
  // Postgres refuses a NUL byte in text, so the offer insert fails after the hotel and its settings were made
  await expect(
    admin.client.admin.hotels.create({ ...input, firstOffer: { title: "a\u0000b", text: "", promoCode: "TEA" } }),
  ).rejects.toThrow()

  const { db } = app.services
  expect(await db.select().from(organization).where(eq(organization.slug, "rolled-back"))).toHaveLength(0)
  expect(await db.select().from(invitation).where(eq(invitation.email, "rollback-owner@dar.test"))).toHaveLength(0)
  const orphans = await db
    .select()
    .from(hotelSettings)
    .where(sql`${hotelSettings.organizationId} not in (select id from organization)`)
  expect(orphans).toHaveLength(0)
  const log = await db.select().from(auditLog)
  expect(log.filter((row) => row.action === "hotel.create" && row.targetId === null)).toHaveLength(0)
  expect(JSON.stringify(log)).not.toContain("rollback-owner")
  expect((await admin.client.admin.hotels.slugAvailable({ slug: "rolled-back" })).available).toBe(true)
  await expect(admin.client.admin.hotels.create(input)).resolves.toMatchObject({ hotel: { slug: "rolled-back" } })
})

test("two creates of one slug at once make one hotel and answer the other with CONFLICT", async () => {
  const admin = await app.signUp("race-admin@ritorno.test", { role: "admin" })
  const results = await Promise.allSettled([
    admin.client.admin.hotels.create({ ...base, slug: "race-slug" }),
    admin.client.admin.hotels.create({ ...base, slug: "race-slug", ownerEmail: "second@dar.test" }),
  ])
  expect(results.filter((row) => row.status === "fulfilled")).toHaveLength(1)
  const failed = results.find((row) => row.status === "rejected") as PromiseRejectedResult
  expect(failed.reason).toMatchObject({ code: "CONFLICT" })
  expect(await app.services.db.select().from(organization).where(eq(organization.slug, "race-slug"))).toHaveLength(1)
})

test("emailed is false when the mail provider throws, and the hotel and its link still exist", async () => {
  const admin = await app.signUp("mail-admin@ritorno.test", { role: "admin" })
  const working = app.services.notification
  app.services.notification = {
    ...working,
    send: async () => {
      throw new Error("provider down for someone@dar.test")
    },
  }
  try {
    const created = await admin.client.admin.hotels.create({ ...base, slug: "mail-down" })
    expect(created.invitation).toMatchObject({ emailed: false, url: expect.stringContaining("/accept-invitation/") })
    const [row] = await app.services.db.select().from(invitation).where(eq(invitation.id, created.invitation.id))
    expect(row?.status).toBe("pending")
  } finally {
    app.services.notification = working
  }
})

test("logoSet refuses a file from another hotel's folder", async () => {
  const admin = await app.signUp("folder-admin@ritorno.test", { role: "admin" })
  const make = (slug: string) =>
    admin.client.admin.hotels.create({ ...base, slug, logo: { type: "image/png", size: 10 } })
  const [a, b] = [await make("folder-a"), await make("folder-b")]
  objects.set(a.logoUpload!.key, { size: 10, type: "image/png" })
  await expect(admin.client.admin.hotels.logoSet({ id: b.hotel.id, key: a.logoUpload!.key })).rejects.toMatchObject({
    code: "FORBIDDEN",
  })
  expect((await admin.client.admin.hotels.list()).find((row) => row.id === b.hotel.id)?.logoKey).toBeNull()
})
