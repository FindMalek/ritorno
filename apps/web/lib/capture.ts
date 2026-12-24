import "server-only"
import { invalidField } from "@ritorno/common/field-errors"
import type { CaptureInput, LeadInput, SignUpPerk } from "@ritorno/common/schemas"
import { cache } from "react"
import { guestApi as api } from "./api"

export const getPublicHotel = cache((slug: string) => api.public.hotel({ slug }).catch(() => null))

export const getWhatsAppLink = (input: Parameters<typeof api.public.whatsappLink>[0]) =>
  api.public
    .whatsappLink(input)
    .then((link) => link.url)
    .catch(() => null)

/** `invalid:phone` names the field the api refused, the form shows the error there. */
export type CaptureResult = "done" | "invalid" | `invalid:${string}` | "tooMany"

const FORM_FIELDS = ["name", "hotel", "phone", "city", "email", "birthday", "stayCheckOut", "consents.whatsapp"]

function invalid(error: unknown): "invalid" | `invalid:${string}` {
  const field = invalidField(error)
  return field && FORM_FIELDS.includes(field) ? `invalid:${field}` : "invalid"
}

export type CaptureState = { status: CaptureResult | "failed"; perk: SignUpPerk | null }

/** "failed" is everything that is not the guest's input or the limit: nothing was saved, they can try again. */
export async function submitCapture(input: CaptureInput): Promise<CaptureState> {
  try {
    const { perk } = await api.public.capture(input)
    return { status: "done", perk }
  } catch (error) {
    const { code } = error as { code?: string }
    if (code === "TOO_MANY_REQUESTS") return { status: "tooMany", perk: null }
    return { status: code === "BAD_REQUEST" ? invalid(error) : "failed", perk: null }
  }
}

export async function submitLead(input: LeadInput): Promise<CaptureResult> {
  try {
    await api.leads.request(input)
    return "done"
  } catch (error) {
    return (error as { code?: string }).code === "TOO_MANY_REQUESTS" ? "tooMany" : invalid(error)
  }
}
