import { z } from "zod"
import type { HotelLanguage } from "./hotel"
import { guestCreateSchema } from "./schemas"

export const INBOUND_MAX_GUESTS = 100

const YES = new Set(["true", "yes", "oui", "1", "y", "نعم"])
const NO = new Set(["false", "no", "non", "0", "n", "لا"])

/** Zapier and Sheets send everything as text, and a phone typed in a cell arrives as a number. */
const text = z.preprocess(
  (value) => (typeof value === "number" ? String(value) : value),
  z
    .string()
    .trim()
    .max(200)
    .transform((value) => value || null)
    .nullish(),
)

/** An explicit answer only: absent stays undefined, anything unclear is an error, never a yes. */
const answer = z
  .union([z.boolean(), z.string(), z.number()])
  .optional()
  .transform((value, ctx) => {
    if (value === undefined || value === "") return undefined
    const word = String(value).trim().toLowerCase()
    if (value === true || YES.has(word)) return true
    if (value === false || NO.has(word)) return false
    ctx.addIssue({ code: "custom", message: 'must be true or false (or "yes" / "no")' })
    return z.NEVER
  })

const payloadSchema = z.object({
  name: text,
  phone: text,
  language: text,
  email: text,
  birthday: text,
  country: text,
  city: text,
  consent: z.preprocess(
    (value) => value ?? {},
    z
      .object({ email: answer, whatsapp: answer, profile: answer })
      .refine((consent) => consent.email !== undefined || consent.whatsapp !== undefined, {
        message: 'send "consent": { "email": true|false, "whatsapp": true|false }. Consent is never assumed',
      }),
  ),
})

export type InboundGuestResult =
  | { ok: true; input: z.output<typeof guestCreateSchema> }
  | { ok: false; message: string }

const describe = (issue: z.core.$ZodIssue) => `${issue.path.join(".") || "body"}: ${issue.message}`

/**
 * One JSON object of a Sheet, Zapier or Make step as the input `guestCreateSchema` checks, so phone, email, consent
 * and stay rules are the importer's. Each channel is granted only by an explicit `true` in `consent`: a body without
 * it is rejected, so nobody gets a consent they did not give.
 */
export function guestFromInboundPayload(payload: unknown, defaultLanguage: HotelLanguage): InboundGuestResult {
  const parsed = payloadSchema.safeParse(payload)
  if (!parsed.success) return { ok: false, message: describe(parsed.error.issues[0]!) }
  const { consent, language, ...fields } = parsed.data
  const input = {
    ...fields,
    name: fields.name ?? "",
    phone: fields.phone ?? "",
    language: language?.toLowerCase() ?? defaultLanguage,
    source: "csv" as const,
    consents: {
      email: consent.email === true,
      whatsapp: consent.whatsapp === true,
      profile: consent.profile === true,
    },
  }
  const checked = guestCreateSchema.safeParse(input)
  if (!checked.success) return { ok: false, message: describe(checked.error.issues[0]!) }
  return { ok: true, input: checked.data }
}
