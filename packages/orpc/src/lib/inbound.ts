import { createHash, randomBytes, timingSafeEqual } from "node:crypto"
import { guestFromInboundPayload, INBOUND_MAX_GUESTS } from "@ritorno/common/inbound-guest"
import { type Db, hotelSettings, verification } from "@ritorno/db"
import { eq, sql } from "drizzle-orm"
import type { Services } from "../context"
import { upsertGuest } from "./guests"
import { proxyHopIp, RATE_LIMITS } from "./rate-limit"

/*
 * The key of a hotel is one row of better-auth's `verification` table (identifier `inbound-guests:<hotelId>`, value the
 * sha256 of the secret), so it needs no migration. The token is `rit_<hotelId>.<secret>`: the hotel id finds the row,
 * the secret is only ever compared as a hash. The row never expires (the table is a key value store here).
 */
const PREFIX = "rit_"
const NEVER = new Date("2999-01-01T00:00:00Z")
const identifier = (hotelId: string) => `inbound-guests:${hotelId}`
const hashOf = (secret: string) => createHash("sha256").update(secret).digest("hex")

export async function inboundKeyStatus(db: Db, hotelId: string): Promise<{ createdAt: Date } | null> {
  const [row] = await db
    .select({ createdAt: verification.createdAt })
    .from(verification)
    .where(eq(verification.identifier, identifier(hotelId)))
  return row ?? null
}

/** Replaces any earlier key, so the old one stops working at once. The token is returned here and nowhere else. */
export async function rotateInboundKey(db: Db, hotelId: string, now: Date): Promise<string> {
  const secret = randomBytes(24).toString("base64url")
  await db.transaction(async (tx) => {
    // two rotations at once must not leave two valid keys
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${identifier(hotelId)}))`)
    await tx.delete(verification).where(eq(verification.identifier, identifier(hotelId)))
    await tx.insert(verification).values({
      id: crypto.randomUUID(),
      identifier: identifier(hotelId),
      value: hashOf(secret),
      expiresAt: NEVER,
      createdAt: now,
    })
  })
  return `${PREFIX}${hotelId}.${secret}`
}

export async function revokeInboundKey(db: Db, hotelId: string): Promise<void> {
  await db.delete(verification).where(eq(verification.identifier, identifier(hotelId)))
}

function readToken(request: Request): string | null {
  const bearer = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]
  return (bearer ?? request.headers.get("x-api-key"))?.trim() || null
}

/** The hotel a token belongs to, or null for a wrong, rotated or revoked token. */
async function hotelOfToken(db: Db, token: string): Promise<string | null> {
  if (!token.startsWith(PREFIX)) return null
  const dot = token.lastIndexOf(".")
  if (dot < 0) return null
  const hotelId = token.slice(PREFIX.length, dot)
  const [row] = await db
    .select({ value: verification.value })
    .from(verification)
    .where(eq(verification.identifier, identifier(hotelId)))
  if (!row) return null
  const given = Buffer.from(hashOf(token.slice(dot + 1)))
  const stored = Buffer.from(row.value)
  return given.length === stored.length && timingSafeEqual(given, stored) ? hotelId : null
}

const INBOUND_MAX_BYTES = 256 * 1024

/** The body as text, or null when it is over the cap. Never reads more than the cap, whatever `content-length` says. */
async function readCapped(request: Request): Promise<string | null> {
  if (Number(request.headers.get("content-length")) > INBOUND_MAX_BYTES) return null
  const reader = request.body?.getReader()
  if (!reader) return ""
  const chunks: Uint8Array[] = []
  let size = 0
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    size += part.value.byteLength
    if (size > INBOUND_MAX_BYTES) {
      await reader.cancel()
      return null
    }
    chunks.push(part.value)
  }
  return Buffer.concat(chunks).toString("utf8")
}

const reply = (status: number, body: Record<string, unknown>, headers?: Record<string, string>) =>
  Response.json(body, { status, headers })

const tooMany = (retryAfterMs: number) =>
  reply(
    429,
    { ok: false, message: `Too many requests. Try again in ${Math.ceil(retryAfterMs / 1000)} seconds.` },
    { "retry-after": String(Math.ceil(retryAfterMs / 1000)) },
  )

/**
 * `POST /import/guests`: one guest object or an array of up to 100, from a Sheet, Zapier or Make. The key picks the
 * hotel, so nothing in the body can name another one. A guest is merged by phone, so sending a row twice is safe.
 * Nothing about a guest is logged: errors name the field, never the value.
 */
export async function handleInboundGuests(
  services: Pick<Services, "db" | "rateLimiter" | "now">,
  request: Request,
): Promise<Response> {
  // Only refused keys count against the ip: Zapier, Make and Google share egress ips, so good calls must not.
  const refuse = async (message: string) => {
    const ip = proxyHopIp(request.headers)
    const hit = ip ? await services.rateLimiter.hit(`inbound-ip:${ip}`, RATE_LIMITS.inboundIp) : null
    return hit && !hit.ok ? tooMany(hit.retryAfterMs) : reply(401, { ok: false, message })
  }
  const token = readToken(request)
  if (!token) return refuse("Missing key. Send it as `Authorization: Bearer <key>` or `x-api-key`.")
  const hotelId = await hotelOfToken(services.db, token)
  if (!hotelId) return refuse("This key is wrong or was replaced. Copy the current one from Ritorno.")
  const hit = await services.rateLimiter.hit(`inbound:${hotelId}`, RATE_LIMITS.inboundHotel)
  if (!hit.ok) return tooMany(hit.retryAfterMs)

  const [settings] = await services.db
    .select({ language: hotelSettings.defaultLanguage, status: hotelSettings.status })
    .from(hotelSettings)
    .where(eq(hotelSettings.organizationId, hotelId))
  if (!settings || settings.status === "suspended") {
    return reply(403, { ok: false, message: "This hotel is not active." })
  }

  const text = await readCapped(request)
  if (text === null) {
    return reply(413, {
      ok: false,
      message: `The body is over ${INBOUND_MAX_BYTES / 1024} KB. Send fewer guests per call.`,
    })
  }
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    body = undefined
  }
  if (body === undefined || body === null || typeof body !== "object") {
    return reply(400, { ok: false, message: "Send a JSON body: one guest object or a list of guests." })
  }
  const items = Array.isArray(body) ? body : [body]
  if (!items.length || items.length > INBOUND_MAX_GUESTS) {
    return reply(400, { ok: false, message: `Send between 1 and ${INBOUND_MAX_GUESTS} guests per call.` })
  }

  const result = { created: 0, merged: 0, consentKept: 0, errors: [] as { index: number; message: string }[] }
  for (const [index, item] of items.entries()) {
    const checked = guestFromInboundPayload(item, settings.language)
    if (!checked.ok) {
      result.errors.push({ index, message: checked.message })
      continue
    }
    try {
      const { merged, consentKept } = await services.db.transaction((tx) =>
        upsertGuest(tx, hotelId, checked.input, services.now()),
      )
      // a channel the guest withdrew is not opened again by a push: counted so the sender knows
      if (consentKept) result.consentKept++
      if (merged) result.merged++
      else result.created++
    } catch {
      // The driver's error text can carry the phone number, so it is not logged.
      console.error("[inbound] a guest could not be saved")
      result.errors.push({ index, message: "Could not save this guest. Try again." })
    }
  }
  const failed = result.errors.length > 0
  const kept = result.consentKept
    ? ` ${result.consentKept} guest(s) had withdrawn a channel, which stays withdrawn.`
    : ""
  const message =
    (failed
      ? `${result.errors.length} of ${items.length} not saved. First problem: ${result.errors[0]?.message}`
      : "Saved.") + kept
  return reply(failed && !result.created && !result.merged ? 422 : 200, { ok: !failed, message, ...result })
}
