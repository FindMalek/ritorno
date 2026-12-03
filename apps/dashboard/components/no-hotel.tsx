import { Button } from "@ritorno/ui/components/button"
import { PageState } from "@ritorno/ui/components/page-state"
import { BuildingIcon } from "lucide-react"
import Link from "next/link"
import { getTranslations } from "next-intl/server"
import { call, currentHotel } from "@/lib/api"

/** What every hotel page shows when no hotel is on screen. Returns null with one, so a page starts with `const none = await noHotelState(); if (none) return none`. */
export async function noHotelState(): Promise<React.ReactElement | null> {
  if (await currentHotel()) return null
  const [t, me] = await Promise.all([getTranslations("noHotel"), call((api) => api.me.get())])
  const admin = me.role === "admin"
  return (
    <div className="p-4 md:p-6">
      <PageState
        kind="empty"
        icon={<BuildingIcon />}
        title={t("title")}
        description={admin ? t("admin") : t("member")}
        action={
          admin ? (
            <Button render={<Link href="/admin/hotels" />} nativeButton={false}>
              {t("open")}
            </Button>
          ) : undefined
        }
      />
    </div>
  )
}
