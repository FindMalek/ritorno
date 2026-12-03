import type { HotelLanguage } from "@ritorno/common/hotel"
import { PATHNAME_HEADER } from "@ritorno/i18n"
import { LinkIcon, QrCodeIcon } from "lucide-react"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { getTranslations } from "next-intl/server"
import { GuestShell } from "@/components/guest-shell"
import { GuestState } from "@/components/guest-state"
import { type GuestKind, parseGuestPath } from "@/lib/guest"
import { resolveGuestLanguage } from "@/lib/guest-language"

export const metadata: Metadata = { robots: { index: false, follow: false } }

/** What each kind of guest link says when nothing is behind it. */
async function copy(kind: GuestKind, locale: HotelLanguage) {
  if (kind === "u") {
    const t = await getTranslations({ locale, namespace: "unsubscribe" })
    return { title: t("invalidTitle"), body: t("invalid"), icon: <LinkIcon /> }
  }
  if (kind === "s") {
    const t = await getTranslations({ locale, namespace: "survey" })
    return { title: t("invalidTitle"), body: t("invalid"), icon: <LinkIcon /> }
  }
  if (kind === "o") {
    const t = await getTranslations({ locale, namespace: "offer" })
    return { title: t("invalidTitle"), body: t("invalid"), icon: <LinkIcon /> }
  }
  const t = await getTranslations({ locale, namespace: "guest" })
  if (kind === "r") return { title: t("reviewInvalidTitle"), body: t("reviewInvalid"), icon: <LinkIcon /> }
  if (kind === "q") return { title: t("codeMissingTitle"), body: t("codeMissing"), icon: <QrCodeIcon /> }
  return { title: t("hotelMissingTitle"), body: t("hotelMissing"), icon: <QrCodeIcon /> }
}

/** A guest link that leads nowhere answers 404 in the guest's language, with the language switcher so a wrong guess is one tap. */
export default async function GuestNotFound() {
  const [language, list] = await Promise.all([resolveGuestLanguage(), headers()])
  const { kind } = parseGuestPath(list.get(PATHNAME_HEADER) ?? "")
  const { title, body, icon } = await copy(kind, language)
  return (
    <GuestShell hotel={null} language={language}>
      <GuestState heading="h1" icon={icon} title={title} body={body} />
    </GuestShell>
  )
}
