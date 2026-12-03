CREATE TYPE "public"."conversation_channel" AS ENUM('email', 'whatsapp');--> statement-breakpoint
CREATE TYPE "public"."conversation_direction" AS ENUM('inbound', 'outbound');--> statement-breakpoint
CREATE TYPE "public"."conversation_media_kind" AS ENUM('image', 'audio', 'video', 'document', 'sticker');--> statement-breakpoint
CREATE TYPE "public"."conversation_message_kind" AS ENUM('text', 'image', 'audio', 'video', 'document', 'sticker', 'location', 'contact', 'email', 'system');--> statement-breakpoint
CREATE TYPE "public"."conversation_message_status" AS ENUM('received', 'queued', 'sent', 'delivered', 'read', 'failed');--> statement-breakpoint
CREATE TABLE "conversation_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hotel_id" text NOT NULL,
	"message_id" uuid NOT NULL,
	"kind" "conversation_media_kind" NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer,
	"file_name" text,
	"width" integer,
	"height" integer,
	"duration_ms" integer,
	"provider_media_id" text,
	"storage_key" text,
	"transcript" text,
	"metadata" jsonb,
	"expires_at" timestamp with time zone DEFAULT now() + interval '90 days' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversation_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hotel_id" text NOT NULL,
	"conversation_id" uuid NOT NULL,
	"thread_id" uuid,
	"channel" "conversation_channel" NOT NULL,
	"direction" "conversation_direction" NOT NULL,
	"kind" "conversation_message_kind" NOT NULL,
	"status" "conversation_message_status" NOT NULL,
	"body" text,
	"provider_id" text,
	"reply_to_id" uuid,
	"message_id" uuid,
	"staff_user_id" text,
	"error_code" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"delivered_at" timestamp with time zone,
	"read_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"body_purge_at" timestamp with time zone DEFAULT now() + interval '12 months' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conversation_messages_id_hotel_unique" UNIQUE("id","hotel_id")
);
--> statement-breakpoint
CREATE TABLE "conversation_reactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hotel_id" text NOT NULL,
	"message_id" uuid NOT NULL,
	"from" "conversation_direction" NOT NULL,
	"emoji" text NOT NULL,
	"staff_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conversation_reactions_side_unique" UNIQUE("message_id","from")
);
--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hotel_id" text NOT NULL,
	"guest_id" uuid,
	"phone_e164" text,
	"email" text,
	"whatsapp_number_id" uuid,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_inbound_at" timestamp with time zone,
	"staff_read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conversations_id_hotel_unique" UNIQUE("id","hotel_id")
);
--> statement-breakpoint
CREATE TABLE "email_threads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hotel_id" text NOT NULL,
	"conversation_id" uuid NOT NULL,
	"subject" text NOT NULL,
	"root_message_id" text,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_threads_id_hotel_unique" UNIQUE("id","hotel_id")
);
--> statement-breakpoint
CREATE TABLE "media_deletions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hotel_id" text NOT NULL,
	"storage_key" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_deletions_storage_key_unique" UNIQUE("storage_key")
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hotel_id" text NOT NULL,
	"user_id" text NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_subscriptions_endpoint_unique" UNIQUE("endpoint")
);
--> statement-breakpoint
CREATE TABLE "unrouted_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phone_number_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"phone_e164" text,
	"kind" "conversation_message_kind" NOT NULL,
	"body" text,
	"received_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone DEFAULT now() + interval '7 days' NOT NULL,
	CONSTRAINT "unrouted_messages_provider_id_unique" UNIQUE("provider_id")
);
--> statement-breakpoint
CREATE TABLE "whatsapp_numbers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phone_number_id" text NOT NULL,
	"hotel_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "whatsapp_numbers_phone_number_id_unique" UNIQUE("phone_number_id"),
	CONSTRAINT "whatsapp_numbers_hotel_unique" UNIQUE("hotel_id")
);
--> statement-breakpoint
ALTER TABLE "conversation_media" ADD CONSTRAINT "conversation_media_message_id_hotel_id_conversation_messages_id_hotel_id_fk" FOREIGN KEY ("message_id","hotel_id") REFERENCES "public"."conversation_messages"("id","hotel_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_messages" ADD CONSTRAINT "conversation_messages_staff_user_id_user_id_fk" FOREIGN KEY ("staff_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_messages" ADD CONSTRAINT "conversation_messages_conversation_id_hotel_id_conversations_id_hotel_id_fk" FOREIGN KEY ("conversation_id","hotel_id") REFERENCES "public"."conversations"("id","hotel_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_messages" ADD CONSTRAINT "conversation_messages_thread_id_hotel_id_email_threads_id_hotel_id_fk" FOREIGN KEY ("thread_id","hotel_id") REFERENCES "public"."email_threads"("id","hotel_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_messages" ADD CONSTRAINT "conversation_messages_message_id_hotel_id_messages_id_hotel_id_fk" FOREIGN KEY ("message_id","hotel_id") REFERENCES "public"."messages"("id","hotel_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_reactions" ADD CONSTRAINT "conversation_reactions_staff_user_id_user_id_fk" FOREIGN KEY ("staff_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_reactions" ADD CONSTRAINT "conversation_reactions_message_id_hotel_id_conversation_messages_id_hotel_id_fk" FOREIGN KEY ("message_id","hotel_id") REFERENCES "public"."conversation_messages"("id","hotel_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_hotel_id_organization_id_fk" FOREIGN KEY ("hotel_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_whatsapp_number_id_whatsapp_numbers_id_fk" FOREIGN KEY ("whatsapp_number_id") REFERENCES "public"."whatsapp_numbers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_guest_id_hotel_id_guests_id_hotel_id_fk" FOREIGN KEY ("guest_id","hotel_id") REFERENCES "public"."guests"("id","hotel_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_threads" ADD CONSTRAINT "email_threads_conversation_id_hotel_id_conversations_id_hotel_id_fk" FOREIGN KEY ("conversation_id","hotel_id") REFERENCES "public"."conversations"("id","hotel_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_hotel_id_organization_id_fk" FOREIGN KEY ("hotel_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whatsapp_numbers" ADD CONSTRAINT "whatsapp_numbers_hotel_id_organization_id_fk" FOREIGN KEY ("hotel_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "conversation_media_message_idx" ON "conversation_media" USING btree ("message_id");--> statement-breakpoint
CREATE INDEX "conversation_media_expires_idx" ON "conversation_media" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "conversation_messages_provider_unique" ON "conversation_messages" USING btree ("hotel_id","channel","provider_id") WHERE "conversation_messages"."provider_id" is not null;--> statement-breakpoint
CREATE INDEX "conversation_messages_conversation_idx" ON "conversation_messages" USING btree ("conversation_id","at");--> statement-breakpoint
CREATE INDEX "conversation_messages_thread_idx" ON "conversation_messages" USING btree ("thread_id","at");--> statement-breakpoint
CREATE INDEX "conversation_messages_purge_idx" ON "conversation_messages" USING btree ("body_purge_at");--> statement-breakpoint
CREATE UNIQUE INDEX "conversations_hotel_guest_unique" ON "conversations" USING btree ("hotel_id","guest_id") WHERE "conversations"."guest_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "conversations_hotel_phone_unique" ON "conversations" USING btree ("hotel_id","phone_e164") WHERE "conversations"."guest_id" is null and "conversations"."phone_e164" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "conversations_hotel_email_unique" ON "conversations" USING btree ("hotel_id","email") WHERE "conversations"."guest_id" is null and "conversations"."email" is not null;--> statement-breakpoint
CREATE INDEX "conversations_hotel_last_idx" ON "conversations" USING btree ("hotel_id","last_message_at");--> statement-breakpoint
CREATE INDEX "email_threads_conversation_idx" ON "email_threads" USING btree ("conversation_id","last_message_at");--> statement-breakpoint
CREATE UNIQUE INDEX "email_threads_root_unique" ON "email_threads" USING btree ("hotel_id","root_message_id") WHERE "email_threads"."root_message_id" is not null;--> statement-breakpoint
CREATE INDEX "media_deletions_created_idx" ON "media_deletions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "push_subscriptions_hotel_user_idx" ON "push_subscriptions" USING btree ("hotel_id","user_id");--> statement-breakpoint
CREATE INDEX "unrouted_messages_expires_idx" ON "unrouted_messages" USING btree ("expires_at");