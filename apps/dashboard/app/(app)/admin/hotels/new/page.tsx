import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { AdminHotelWizard } from "@/components/admin-hotel-wizard"
import { PageHeader } from "@/components/page-header"
import { requireAdmin } from "@/lib/api"

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("adminWizard"))("title") }
}

export default async function NewHotelPage() {
  await requireAdmin()
  const t = await getTranslations("adminWizard")
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <div className="p-4 md:p-6">
        <AdminHotelWizard />
      </div>
    </>
  )
}
