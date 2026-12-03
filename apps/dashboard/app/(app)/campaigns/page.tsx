import { isForbidden } from "@ritorno/orpc/errors"
import { Button } from "@ritorno/ui/components/button"
import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { PlusIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { getTranslations } from "next-intl/server"
import { CampaignsForbidden } from "@/components/campaigns-forbidden"
import { CampaignsList } from "@/components/campaigns-list"
import { noHotelState } from "@/components/no-hotel"
import { PageHeader } from "@/components/page-header"
import { call, getQueryClient, serverOrpc } from "@/lib/api"

export const metadata: Metadata = { title: "Campaigns" }

export default async function CampaignsPage() {
  const none = await noHotelState()
  if (none) return none
  const t = await getTranslations("campaigns")
  const queryClient = getQueryClient()
  // Not `prefetchQuery`: it swallows the refusal, and the list then fetches during the server render and never loads.
  const allowed = await call(() => queryClient.fetchQuery(serverOrpc.campaigns.list.queryOptions())).then(
    () => true,
    (error) => {
      if (isForbidden(error)) return false
      throw error
    },
  )
  if (!allowed) return <CampaignsForbidden />
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        action={
          <Button render={<Link href="/campaigns/new" />} nativeButton={false}>
            <PlusIcon data-icon="inline-start" />
            {t("new")}
          </Button>
        }
      />
      <div className="p-4 md:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <CampaignsList />
        </HydrationBoundary>
      </div>
    </>
  )
}
