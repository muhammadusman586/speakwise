CREATE TABLE "notebook_dismissals" (
	"user_id" text NOT NULL,
	"item_id" text NOT NULL,
	"dismissed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notebook_dismissals_user_id_item_id_pk" PRIMARY KEY("user_id","item_id")
);
