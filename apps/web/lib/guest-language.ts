import "server-only"
import { matchLocale, PATHNAME_HEADER } from "@ritorno/i18n"
import { headers } from "next/headers"
import { cache } from "react"
import { getOfferPage, getSurveyPage, getUnsubscribePage } from "./api"
import { getPublicHotel } from "./capture"
import { asHotelLanguage, GUEST_LANG_HEADER, type GuestKind, parseGuestPath, pickGuestLanguage } from "./guest"

async function ownLanguage(kind: GuestKind, segment: string | null) {
  if (!segment) return null
  if (kind === "u") return (await getUnsubscribePage(segment))?.language ?? null
  if (kind === "s") return (await getSurveyPage(segment))?.language ?? null
  if (kind === "o") return (await getOfferPage(segment))?.language ?? null
  if (kind === "h") return (await getPublicHotel(segment))?.defaultLanguage ?? null
  return null
}

/**
 * The language of the guest page being rendered, the same answer for the page, its not found state and the `<html>`
 * of the root layout. The api getters are cached per request, so asking costs no second call.
 */
export const resolveGuestLanguage = cache(async () => {
  const list = await headers()
  const { kind, segment } = parseGuestPath(list.get(PATHNAME_HEADER) ?? "")
  return pickGuestLanguage(kind, {
    explicit: asHotelLanguage(list.get(GUEST_LANG_HEADER)),
    browser: asHotelLanguage(matchLocale(list.get("accept-language"))),
    own: await ownLanguage(kind, segment),
  })
})
