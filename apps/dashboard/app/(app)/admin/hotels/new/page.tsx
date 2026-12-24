import type { Metadata } from "next"
import { AdminHotelWizard } from "@/components/admin-hotel-wizard"
import { requireAdmin } from "@/lib/api"

export const metadata: Metadata = { title: "New hotel" }

export default async function NewHotelPage() {
  await requireAdmin()
  return <AdminHotelWizard />
}
