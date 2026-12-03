import { z } from "zod"
import { HOTEL_HEALTHS, HOTEL_LANGUAGES, HOTEL_PLANS, HOTEL_STATUSES, LOGO_MAX_BYTES, LOGO_TYPES } from "../hotel"
import { PROMO_CODE_PATTERN } from "../offers"

const text = (max: number) => z.string().trim().min(1).max(max)
const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null)
    .nullable()

const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a hex color like #1a2b3c.")
  .nullable()

const timezone = z.string().refine((value) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value })
    return true
  } catch {
    return false
  }
}, "Unknown timezone.")

const httpsUrl = z
  .url()
  .max(500)
  .refine((value) => value.startsWith("https://"), "Use an https link.")
  .nullable()

export const hotelBrandingInputSchema = z.object({
  displayName: text(80),
  logoKey: nullableText(300),
  primaryColor: hexColor,
  accentColor: hexColor,
  replyToEmail: z.email().max(200).nullable(),
  defaultLanguage: z.enum(HOTEL_LANGUAGES),
  timezone,
  address: nullableText(200),
  googleReviewUrl: httpsUrl,
  managerWhatsapp: nullableText(40),
})

/** `logoKey` is not editable here: it is only ever set by `hotel.setLogo`, which checks the key belongs to the hotel. */
export const hotelUpdateSchema = hotelBrandingInputSchema
  .omit({ logoKey: true })
  .extend({ lowScoreThreshold: z.number().int().min(0).max(10), weeklyDigest: z.boolean() })
  .partial()

export const logoUploadInputSchema = z.object({
  type: z.enum(Object.keys(LOGO_TYPES) as [string, ...string[]]),
  size: z.number().int().positive().max(LOGO_MAX_BYTES),
})

export const logoUploadSchema = z.object({
  key: z.string(),
  url: z.string(),
  headers: z.record(z.string(), z.string()),
})

/** Printed in every QR code url: changing it on a live hotel breaks the codes already printed. */
const hotelSlug = z
  .string()
  .trim()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Lowercase letters, digits and dashes.")
  .max(60)

export const hotelAdminUpdateSchema = hotelUpdateSchema.extend({
  name: text(80).optional(),
  slug: hotelSlug.optional(),
  plan: z.enum(HOTEL_PLANS).optional(),
  status: z.enum(HOTEL_STATUSES).optional(),
  pilotEndsAt: z.date().nullable().optional(),
})

export const hotelSchema = hotelBrandingInputSchema.extend({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  lowScoreThreshold: z.number().int(),
  weeklyDigest: z.boolean(),
  plan: z.enum(HOTEL_PLANS),
  status: z.enum(HOTEL_STATUSES),
  pilotEndsAt: z.date().nullable(),
  createdAt: z.date(),
})

export const hotelCreateSchema = z.object({
  name: text(80),
  slug: hotelSlug,
  ownerEmail: z.email(),
  displayName: text(80).optional(),
  primaryColor: hexColor.optional(),
  accentColor: hexColor.optional(),
  replyToEmail: z.email().max(200).optional(),
  defaultLanguage: z.enum(HOTEL_LANGUAGES).optional(),
  timezone: timezone.optional(),
  /** Asks for an upload url in the answer: the file goes up after the hotel exists. */
  logo: logoUploadInputSchema.optional(),
  firstOffer: z
    .object({
      title: text(80),
      text: z.string().trim().max(400).default(""),
      promoCode: z.string().trim().toUpperCase().regex(PROMO_CODE_PATTERN, "3 to 24 letters, numbers or dashes"),
    })
    .optional(),
})

export const hotelCreatedSchema = z.object({
  hotel: hotelSchema,
  capturePageUrl: z.string(),
  /** `emailed` is false when no email left: the link is then sent by hand. */
  invitation: z.object({ id: z.string(), url: z.string(), email: z.string(), emailed: z.boolean() }),
  logoUpload: logoUploadSchema.nullable(),
  offerId: z.string().nullable(),
})

export const adminHotelSchema = hotelSchema.extend({
  guestCount: z.number().int(),
  /** Guests who currently agree to email or WhatsApp. */
  consentedCount: z.number().int(),
  guestsLast7Days: z.number().int(),
  /** Days out of the last 7, on the hotel's clock, with at least one guest visit. */
  activeDays: z.number().int(),
  ownerCount: z.number().int(),
  lastGuestAt: z.date().nullable(),
  health: z.enum(HOTEL_HEALTHS),
})

export const adminHotelDetailSchema = adminHotelSchema.extend({
  capturePageUrl: z.string(),
  messageCount: z.number().int(),
  members: z.array(
    z.object({ userId: z.string(), name: z.string(), email: z.string(), role: z.string(), joinedAt: z.date() }),
  ),
  invitations: z.array(
    z.object({ id: z.string(), email: z.string(), role: z.string().nullable(), expiresAt: z.date() }),
  ),
})

export const adminOverviewSchema = z.object({
  hotels: z.object({
    total: z.number().int(),
    pilot: z.number().int(),
    active: z.number().int(),
    suspended: z.number().int(),
    withOwner: z.number().int(),
    withGuests: z.number().int(),
    pilotsEndingSoon: z.number().int(),
  }),
  guests: z.object({ total: z.number().int(), last7Days: z.number().int(), consented: z.number().int() }),
  messages: z.object({ total: z.number().int(), delivered: z.number().int(), failed: z.number().int() }),
  /** Hotels that topped up WhatsApp credit before and are now under the low balance line, lowest first. */
  lowBalance: z.array(z.object({ id: z.string(), displayName: z.string(), balanceMillimes: z.number().int() })),
})

export type Hotel = z.infer<typeof hotelSchema>
