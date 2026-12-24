import "server-only"
import { createServerClient } from "@ritorno/orpc/server"
import { headers } from "next/headers"
import { cache } from "react"

/** The api does the work; the web app only renders. Calls fail soft so a down api never blanks the page. */
const api = createServerClient()

/** For guest writes: forwards the guest's ip so the api rate limits the guest, not this server. */
export const guestApi = createServerClient(async (): Promise<Record<string, string>> => {
  const forwarded = (await headers()).get("x-forwarded-for")
  return forwarded ? { "x-forwarded-for": forwarded } : {}
})

export const getServices = () => api.status.services().catch(() => null)

/** Cached per request: the root layout, the page and its not found state all ask for the same link. */
export const getUnsubscribePage = cache((token: string) => api.public.unsubscribe.get({ token }).catch(() => null))

export const getOfferPage = cache((token: string) => api.public.offer({ token }).catch(() => null))
export const updateChannels = (token: string, choices: { email?: boolean; whatsapp?: boolean }) =>
  api.public.unsubscribe.update({ token, ...choices })
export const stopEverything = (token: string) => api.public.unsubscribe.all({ token })

export const getSurveyPage = cache((token: string) => api.public.survey.get({ token }).catch(() => null))
export const submitSurvey = (input: Parameters<typeof api.public.survey.submit>[0]) =>
  guestApi.public.survey.submit(input)
export const getReviewUrl = (token: string) => api.public.survey.review({ token }).catch(() => null)

/** `null` is a code nobody has. A down api throws, so the guest is told to try again, not that the code is wrong. */
export const getShortLink = (code: string) =>
  guestApi.public.shortLink({ code }).catch((error: { code?: string }) => {
    if (error.code === "NOT_FOUND" || error.code === "BAD_REQUEST") return null
    throw error
  })
