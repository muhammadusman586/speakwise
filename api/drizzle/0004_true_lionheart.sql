CREATE TABLE "mentor_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"problem_id" text NOT NULL,
	"solved" boolean NOT NULL,
	"lines_dictated" integer DEFAULT 0 NOT NULL,
	"check_ins" integer DEFAULT 0 NOT NULL,
	"test_runs" integer DEFAULT 0 NOT NULL,
	"best_passed" integer DEFAULT 0 NOT NULL,
	"total_tests" integer DEFAULT 0 NOT NULL,
	"time_sec" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "mentor_attempts_user_idx" ON "mentor_attempts" USING btree ("user_id","created_at" DESC NULLS LAST);