import { z } from "zod"
import { audit } from "../lib/audit"
import { inboundKeyStatus, revokeInboundKey, rotateInboundKey } from "../lib/inbound"
import { can, hotelProcedure } from "../procedures"

/** Only the owner holds the key to the hotel's guest list, so it is the `organization: delete` right, which managers lack. */
const ownerOnly = can({ organization: ["delete"] })

export const inboundKeyRouter = {
  status: hotelProcedure
    .use(ownerOnly)
    .route({
      method: "GET",
      path: "/hotel/inbound-key",
      summary: "Whether the hotel has a webhook key for Sheets, Zapier and Make",
      tags: ["hotel"],
    })
    .output(z.object({ createdAt: z.date().nullable(), url: z.string() }))
    .handler(async ({ context }) => ({
      createdAt: (await inboundKeyStatus(context.db, context.hotel.hotelId))?.createdAt ?? null,
      url: `${context.config.apiUrl}/import/guests`,
    })),

  rotate: hotelProcedure
    .use(ownerOnly)
    .route({
      method: "POST",
      path: "/hotel/inbound-key",
      summary: "Create or replace the webhook key. The key is shown once, the old one stops working",
      tags: ["hotel"],
    })
    .output(z.object({ key: z.string() }))
    .handler(async ({ context }) => {
      const key = await rotateInboundKey(context.db, context.hotel.hotelId, context.now())
      await audit(context, { action: "guest.inbound-key-rotate" })
      return { key }
    }),

  revoke: hotelProcedure
    .use(ownerOnly)
    .route({
      method: "DELETE",
      path: "/hotel/inbound-key",
      summary: "Revoke the webhook key",
      tags: ["hotel"],
    })
    .output(z.object({ ok: z.literal(true) }))
    .handler(async ({ context }) => {
      await revokeInboundKey(context.db, context.hotel.hotelId)
      await audit(context, { action: "guest.inbound-key-revoke" })
      return { ok: true as const }
    }),
}
