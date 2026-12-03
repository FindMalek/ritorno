import {
  CONVERSATION_CHANNELS,
  CONVERSATION_DIRECTIONS,
  CONVERSATION_MEDIA_KINDS,
  CONVERSATION_MESSAGE_KINDS,
  CONVERSATION_MESSAGE_STATUSES,
} from "@ritorno/common/conversation"
import { sql } from "drizzle-orm"
import {
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { user } from "./auth"
import { guests } from "./guests"
import { messages } from "./messages"
import { organization } from "./orgs"

export const conversationChannel = pgEnum("conversation_channel", CONVERSATION_CHANNELS)
export const conversationDirection = pgEnum("conversation_direction", CONVERSATION_DIRECTIONS)
export const conversationMessageStatus = pgEnum("conversation_message_status", CONVERSATION_MESSAGE_STATUSES)
export const conversationMessageKind = pgEnum("conversation_message_kind", CONVERSATION_MESSAGE_KINDS)
export const conversationMediaKind = pgEnum("conversation_media_kind", CONVERSATION_MEDIA_KINDS)

/**
 * A WhatsApp business number (Meta's phone number id). `hotelId` null is the shared number: the hotel is then found
 * per message by the routing function. A number bound to a hotel always routes to it. One bound number per hotel.
 */
export const whatsappNumbers = pgTable(
  "whatsapp_numbers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    phoneNumberId: text("phone_number_id").notNull().unique(),
    hotelId: text("hotel_id").references(() => organization.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("whatsapp_numbers_hotel_unique").on(t.hotelId)],
)

/**
 * One per person per hotel, for WhatsApp and email together. A known guest is found by `guestId`; a sender who is not
 * a guest (no guest, no consent) by the phone or email they wrote from. Removed with the guest.
 */
export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    hotelId: text("hotel_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    guestId: uuid("guest_id"),
    /** Only for a sender who is not a guest. A guest's own number and email live on the guest. */
    phoneE164: text("phone_e164"),
    email: text("email"),
    /** The WhatsApp number the last message went through, so a reply leaves from the same one. */
    whatsappNumberId: uuid("whatsapp_number_id").references(() => whatsappNumbers.id, { onDelete: "set null" }),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull().defaultNow(),
    /** The last message from the guest: WhatsApp allows free text only 24 hours after it. */
    lastInboundAt: timestamp("last_inbound_at", { withTimezone: true }),
    /** When staff last opened it. Unread is a guest message after this. */
    staffReadAt: timestamp("staff_read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({ columns: [t.guestId, t.hotelId], foreignColumns: [guests.id, guests.hotelId] }).onDelete("cascade"),
    unique("conversations_id_hotel_unique").on(t.id, t.hotelId),
    uniqueIndex("conversations_hotel_guest_unique").on(t.hotelId, t.guestId).where(sql`${t.guestId} is not null`),
    uniqueIndex("conversations_hotel_phone_unique")
      .on(t.hotelId, t.phoneE164)
      .where(sql`${t.guestId} is null and ${t.phoneE164} is not null`),
    uniqueIndex("conversations_hotel_email_unique")
      .on(t.hotelId, t.email)
      .where(sql`${t.guestId} is null and ${t.email} is not null`),
    index("conversations_hotel_last_idx").on(t.hotelId, t.lastMessageAt),
  ],
)

/** One email subject inside a conversation. WhatsApp messages have no thread. */
export const emailThreads = pgTable(
  "email_threads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    hotelId: text("hotel_id").notNull(),
    conversationId: uuid("conversation_id").notNull(),
    subject: text("subject").notNull(),
    /** The RFC 5322 `Message-ID` of the first email, what `In-Reply-To` and `References` point back to. */
    rootMessageId: text("root_message_id"),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.conversationId, t.hotelId],
      foreignColumns: [conversations.id, conversations.hotelId],
    }).onDelete("cascade"),
    unique("email_threads_id_hotel_unique").on(t.id, t.hotelId),
    index("email_threads_conversation_idx").on(t.conversationId, t.lastMessageAt),
    uniqueIndex("email_threads_root_unique").on(t.hotelId, t.rootMessageId).where(sql`${t.rootMessageId} is not null`),
  ],
)

/**
 * Every message of a conversation, both ways, both channels. `messages` stays the send ledger (cost, template,
 * delivery) and `messageId` points an outbound row at it. The text goes after 12 months (`bodyPurgeAt`): the row
 * stays so the thread keeps its shape, with `body` null.
 */
export const conversationMessages = pgTable(
  "conversation_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    hotelId: text("hotel_id").notNull(),
    conversationId: uuid("conversation_id").notNull(),
    threadId: uuid("thread_id"),
    channel: conversationChannel("channel").notNull(),
    direction: conversationDirection("direction").notNull(),
    kind: conversationMessageKind("kind").notNull(),
    status: conversationMessageStatus("status").notNull(),
    body: text("body"),
    /** Meta's message id, or the email `Message-ID`: one row per provider message, a redelivery is dropped. */
    providerId: text("provider_id"),
    /** The message this one quotes. */
    replyToId: uuid("reply_to_id"),
    /** The send ledger row of an outbound message. */
    messageId: uuid("message_id"),
    /** Who on staff wrote it. Null for a guest's message, an automated send, and once that account is deleted. */
    staffUserId: text("staff_user_id").references(() => user.id, { onDelete: "set null" }),
    errorCode: text("error_code"),
    /** When the provider says it was sent or received. */
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    readAt: timestamp("read_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    bodyPurgeAt: timestamp("body_purge_at", { withTimezone: true })
      .notNull()
      .default(sql`now() + interval '12 months'`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.conversationId, t.hotelId],
      foreignColumns: [conversations.id, conversations.hotelId],
    }).onDelete("cascade"),
    foreignKey({ columns: [t.threadId, t.hotelId], foreignColumns: [emailThreads.id, emailThreads.hotelId] }).onDelete(
      "cascade",
    ),
    foreignKey({ columns: [t.messageId, t.hotelId], foreignColumns: [messages.id, messages.hotelId] }),
    unique("conversation_messages_id_hotel_unique").on(t.id, t.hotelId),
    uniqueIndex("conversation_messages_provider_unique")
      .on(t.hotelId, t.channel, t.providerId)
      .where(sql`${t.providerId} is not null`),
    index("conversation_messages_conversation_idx").on(t.conversationId, t.at),
    index("conversation_messages_thread_idx").on(t.threadId, t.at),
    index("conversation_messages_purge_idx").on(t.bodyPurgeAt),
  ],
)

/**
 * A reaction to a message: at most one per side (guest or staff). Removing a reaction deletes the row.
 */
export const conversationReactions = pgTable(
  "conversation_reactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    hotelId: text("hotel_id").notNull(),
    messageId: uuid("message_id").notNull(),
    from: conversationDirection("from").notNull(),
    emoji: text("emoji").notNull(),
    staffUserId: text("staff_user_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.messageId, t.hotelId],
      foreignColumns: [conversationMessages.id, conversationMessages.hotelId],
    }).onDelete("cascade"),
    unique("conversation_reactions_side_unique").on(t.messageId, t.from),
  ],
)

/**
 * What a message carried, never the file: the bytes sit in storage under `storageKey`, which goes with the row after
 * 90 days (`expiresAt`). `storageKey` null means the file is gone.
 */
export const conversationMedia = pgTable(
  "conversation_media",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    hotelId: text("hotel_id").notNull(),
    messageId: uuid("message_id").notNull(),
    kind: conversationMediaKind("kind").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes"),
    fileName: text("file_name"),
    width: integer("width"),
    height: integer("height"),
    durationMs: integer("duration_ms"),
    /** The provider's id to download it with. */
    providerMediaId: text("provider_media_id"),
    storageKey: text("storage_key"),
    transcript: text("transcript"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull().default(sql`now() + interval '90 days'`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.messageId, t.hotelId],
      foreignColumns: [conversationMessages.id, conversationMessages.hotelId],
    }).onDelete("cascade"),
    index("conversation_media_message_idx").on(t.messageId),
    index("conversation_media_expires_idx").on(t.expiresAt),
  ],
)

/**
 * Files to remove from storage. A row here outlives the media row (and the guest, and the hotel), which is why it
 * has no foreign key: the worker deletes the file, then the row.
 */
export const mediaDeletions = pgTable(
  "media_deletions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    hotelId: text("hotel_id").notNull(),
    storageKey: text("storage_key").notNull().unique(),
    attempts: integer("attempts").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("media_deletions_created_idx").on(t.createdAt)],
)

/**
 * A message no hotel could be found for. Kept 7 days (`expiresAt`) for debugging and shown to no hotel. The only
 * table without a hotel: by definition it has none.
 */
export const unroutedMessages = pgTable(
  "unrouted_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    phoneNumberId: text("phone_number_id").notNull(),
    providerId: text("provider_id").notNull().unique(),
    phoneE164: text("phone_e164"),
    kind: conversationMessageKind("kind").notNull(),
    body: text("body"),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull().default(sql`now() + interval '7 days'`),
  },
  (t) => [index("unrouted_messages_expires_idx").on(t.expiresAt)],
)

/** A browser's Web Push subscription of a staff member, for a hotel they belong to. */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    hotelId: text("hotel_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("push_subscriptions_hotel_user_idx").on(t.hotelId, t.userId)],
)
