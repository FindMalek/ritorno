import { buttonVariants } from "@ritorno/ui/components/button"
import { cn } from "@ritorno/ui/lib/utils"
import { QrCodeIcon } from "lucide-react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { GuestShell } from "@/components/guest-shell"
import { GuestState } from "@/components/guest-state"
import { resolveGuestLanguage } from "@/lib/guest-language"

export const metadata: Metadata = { robots: { index: false, follow: false } }

/** Where `/q/<code>` lands when it cannot go on: with `?retry=<code>` the code did not load, without it nobody has the code (404). */
export default async function Page({ searchParams }: PageProps<"/q/invalid">) {
  const { retry } = await searchParams
  if (typeof retry !== "string") notFound()
  const language = await resolveGuestLanguage()
  const t = await getTranslations({ locale: language, namespace: "guest" })
  const again = retry
  return (
    <GuestShell
      hotel={null}
      language={language}
      // switching language must not turn "try again" into "wrong code"
      languageHref={(to) => `?${new URLSearchParams({ lang: to, retry: again })}`}
    >
      <GuestState heading="h1" icon={<QrCodeIcon />} title={t("errorTitle")} body={t("errorBody")} />
      <a
        href={`/q/${encodeURIComponent(again)}?lang=${language}`}
        className={cn(buttonVariants({ size: "lg" }), "min-h-touch w-full")}
      >
        {t("retry")}
      </a>
    </GuestShell>
  )
}
