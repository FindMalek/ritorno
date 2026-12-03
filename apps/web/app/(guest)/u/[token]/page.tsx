import { consentWording } from "@ritorno/common/consent"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { connection } from "next/server"
import { getTranslations } from "next-intl/server"
import { GuestShell } from "@/components/guest-shell"
import { getUnsubscribePage } from "@/lib/api"
import { resolveGuestLanguage } from "@/lib/guest-language"
import { UnsubscribeForm } from "./unsubscribe-form"

const PRIVATE = { robots: { index: false, follow: false }, referrer: "no-referrer" } as const

export async function generateMetadata({ params }: PageProps<"/u/[token]">): Promise<Metadata> {
  const [{ token }, language] = await Promise.all([params, resolveGuestLanguage()])
  const [page, t] = await Promise.all([
    getUnsubscribePage(token),
    getTranslations({ locale: language, namespace: "titles" }),
  ])
  return { ...PRIVATE, title: page ? t("unsubscribe", { hotel: page.hotel.displayName }) : undefined }
}

export default async function Page({ params }: PageProps<"/u/[token]">) {
  await connection()
  const { token } = await params
  const page = await getUnsubscribePage(token)

  if (!page) notFound()

  // The consent log stores the wording in the guest's language, so the page cannot offer another one.
  const language = await resolveGuestLanguage()
  const t = await getTranslations({ locale: language, namespace: "unsubscribe" })
  const hotel = page.hotel.displayName
  return (
    <GuestShell hotel={page.hotel} language={language} languageHref={null}>
      <div className="grid gap-6 pb-6">
        <div className="grid gap-2">
          <h2 className="text-balance font-semibold text-h3 tracking-tight">{t("title", { hotel })}</h2>
          <p className="text-muted-foreground leading-relaxed">{t("intro", { hotel })}</p>
        </div>
        <UnsubscribeForm
          token={token}
          initial={page.channels}
          wording={Object.fromEntries(
            page.channels.map(({ channel }) => [channel, consentWording(channel, language, hotel)]),
          )}
          copy={{
            email: t("email"),
            whatsapp: t("whatsapp"),
            turnsOn: t("consentOn", { wording: "{wording}" }),
            stopAll: t("stopAll"),
            stoppedTitle: t("stoppedTitle"),
            stopped: t("stopped", { hotel }),
            saved: t("saved"),
            error: t("error"),
          }}
        />
      </div>
    </GuestShell>
  )
}
