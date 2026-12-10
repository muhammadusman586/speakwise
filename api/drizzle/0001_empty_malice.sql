CREATE TABLE "user_profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"english_level" text,
	"level_source" text,
	"level_updated_at" timestamp with time zone,
	"explain_in" text DEFAULT 'en' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "english_level" text;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "hints_used" integer DEFAULT 0 NOT NULL;