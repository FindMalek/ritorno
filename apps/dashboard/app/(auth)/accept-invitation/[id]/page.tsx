import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { InvitationCard } from "@/components/invitation-card"
import { call } from "@/lib/api"

export async function generateMetadata({ params }: PageProps<"/accept-invitation/[id]">): Promise<Metadata> {
  const [{ id }, t] = await Promise.all([params, getTranslations("titles")])
  const invitation = await call((api) => api.me.invitation({ id })).catch(() => null)
  return { title: invitation ? t("invitation", { hotel: invitation.organizationName }) : t("invitationGeneric") }
}

export default async function AcceptInvitationPage({ params }: PageProps<"/accept-invitation/[id]">) {
  const { id } = await params
  return <InvitationCard id={id} />
}
