import { Button } from "@ritorno/ui/components/button"
import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { PlusIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { getTranslations } from "next-intl/server"
import { GuideLink } from "@/components/guide-link"
import { OffersBoard } from "@/components/offers-board"
import { PageHeader } from "@/components/page-header"
import { call, getQueryClient, serverOrpc } from "@/lib/api"

export const metadata: Metadata = { title: "Offers" }

export default async function OffersPage() {
  const t = await getTranslations("offers")
  const queryClient = getQueryClient()
  // `fetchQuery`, not `prefetchQuery`: a swallowed failure leaves the suspense query loading forever.
  const [mine] = await Promise.all([
    call((api) => api.hotel.mine()),
    call(() => queryClient.fetchQuery(serverOrpc.offers.list.queryOptions())),
    call(() => queryClient.fetchQuery(serverOrpc.offers.redemptionStats.queryOptions())),
  ])
  const canEdit = mine.role !== "staff"
  return (
    <>
      <PageHeader
        title={t("title")}
        description={
          <>
            {t("description")} <GuideLink section="offers" />
          </>
        }
        action={
          canEdit ? (
            <Button render={<Link href="/offers/new" />} nativeButton={false}>
              <PlusIcon data-icon="inline-start" />
              {t("add")}
            </Button>
          ) : null
        }
      />
      <div className="p-4 md:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <OffersBoard canEdit={canEdit} />
        </HydrationBoundary>
      </div>
    </>
  )
}
