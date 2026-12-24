import type { Metadata } from "next"
import { connection } from "next/server"
import { getTranslations } from "next-intl/server"
import { getServices } from "@/lib/api"
import { SITE } from "@/lib/site"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("status")
  return { title: t("title"), description: t("description", { brand: SITE.name }) }
}

export default async function StatusPage() {
  await connection()
  const [t, services] = await Promise.all([getTranslations("status"), getServices()])
  const allUp = services?.every((s) => s.ok)
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-12">
      <h1 className="font-heading font-semibold text-3xl tracking-tight">{t("title")}</h1>
      <p className="text-muted-foreground">{!services ? t("unreachable") : allUp ? t("allUp") : t("someDown")}</p>
      <div className="flex flex-col divide-y border bg-card font-mono text-sm">
        {(services ?? []).map((s) => (
          <div key={s.name} className="flex items-center justify-between px-4 py-3">
            <span>{s.name}</span>
            <span className="inline-flex items-center gap-2">
              <span className={s.ok ? "size-1.5 bg-primary" : "size-1.5 bg-destructive"} />
              {s.ok ? (s.ms === null ? t("ok") : `${t("ok")} · ${s.ms} ms`) : t("down")}
            </span>
          </div>
        ))}
      </div>
    </main>
  )
}
