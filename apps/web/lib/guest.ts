import { HOTEL_LANGUAGES, type HotelLanguage } from "@ritorno/common/hotel"
import { DEFAULT_LOCALE } from "@ritorno/i18n"

/** Every guest link: the hotel's QR page, short links, and the signed links in messages. They ship none of the site chrome. */
export const GUEST_PATHS = ["/h/", "/q/", "/u/", "/s/", "/o/", "/r/"]

/** Set by the proxy to the `?lang` of a guest link when it names a supported language: the one thing a guest chose. */
export const GUEST_LANG_HEADER = "x-guest-lang"

export type GuestKind = "h" | "q" | "u" | "s" | "o" | "r" | null

export function parseGuestPath(pathname: string): { kind: GuestKind; segment: string | null } {
  const [, kind, segment] = pathname.split("/")
  if (!kind || !GUEST_PATHS.includes(`/${kind}/`)) return { kind: null, segment: null }
  try {
    return { kind: kind as GuestKind, segment: segment ? decodeURIComponent(segment) : null }
  } catch {
    return { kind: kind as GuestKind, segment: null }
  }
}

export const asHotelLanguage = (value: string | null | undefined): HotelLanguage | null =>
  HOTEL_LANGUAGES.find((language) => language === value) ?? null

/**
 * The language of a guest page. `explicit` is `?lang`, `browser` the phone's `Accept-Language`, `own` what the link
 * itself carries (the guest's language behind a message token, the hotel's default). A message was written in the
 * guest's language, so an unsubscribe link ignores the phone; the QR page asks the phone before the hotel.
 */
export function pickGuestLanguage(
  kind: GuestKind,
  {
    explicit,
    browser,
    own,
  }: { explicit: HotelLanguage | null; browser: HotelLanguage | null; own: HotelLanguage | null },
): HotelLanguage {
  const order =
    kind === "u"
      ? [own, explicit, browser]
      : kind === "s" || kind === "o"
        ? [explicit, own, browser]
        : kind === "h"
          ? [explicit, browser, own]
          : [explicit, browser]
  return order.find((language) => language) ?? DEFAULT_LOCALE
}
