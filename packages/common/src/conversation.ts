import { MESSAGE_CHANNELS } from "./consent"

export const CONVERSATION_CHANNELS = MESSAGE_CHANNELS
export const CONVERSATION_DIRECTIONS = ["inbound", "outbound"] as const
export type ConversationDirection = (typeof CONVERSATION_DIRECTIONS)[number]

/** `received` is an inbound message, the others follow an outbound one forward only. */
export const CONVERSATION_MESSAGE_STATUSES = ["received", "queued", "sent", "delivered", "read", "failed"] as const
export type ConversationMessageStatus = (typeof CONVERSATION_MESSAGE_STATUSES)[number]

export const CONVERSATION_MESSAGE_KINDS = [
  "text",
  "image",
  "audio",
  "video",
  "document",
  "sticker",
  "location",
  "contact",
  "email",
  "system",
] as const
export type ConversationMessageKind = (typeof CONVERSATION_MESSAGE_KINDS)[number]

export const CONVERSATION_MEDIA_KINDS = ["image", "audio", "video", "document", "sticker"] as const

/** Photos and other media go after 90 days, text after 12 months, a message nobody could route after 7 days. */
export const MEDIA_RETENTION_DAYS = 90
export const TEXT_RETENTION_MONTHS = 12
export const UNROUTED_RETENTION_DAYS = 7

/** A shared number routes a sender to the one hotel it had contact with within this many days. */
export const ROUTING_WINDOW_DAYS = 30
