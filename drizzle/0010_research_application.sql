CREATE TYPE "public"."research_draft_status" AS ENUM('draft', 'submitted');--> statement-breakpoint
CREATE TYPE "public"."research_recommender_status" AS ENUM('pending', 'submitted');--> statement-breakpoint
ALTER TYPE "public"."form_type" ADD VALUE 'research_application' BEFORE 'mbal_lekeaka_fund_application';--> statement-breakpoint
CREATE TABLE "research_application_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"code_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "research_application_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"answers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"eligibility" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"current_step" integer DEFAULT 0 NOT NULL,
	"eligibility_passed" boolean DEFAULT false NOT NULL,
	"status" "research_draft_status" DEFAULT 'draft' NOT NULL,
	"submission_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "research_application_drafts_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "research_applications" (
	"submission_id" uuid PRIMARY KEY NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"phone" text NOT NULL,
	"email" text NOT NULL,
	"university" text NOT NULL,
	"field_of_study" text NOT NULL,
	"year_of_study" text NOT NULL,
	"answers" jsonb NOT NULL,
	"eligibility" jsonb NOT NULL,
	"recommender_name" text,
	"recommender_email" text
);
--> statement-breakpoint
CREATE TABLE "research_recommenders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"draft_id" uuid NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"email" text NOT NULL,
	"token_jti" text NOT NULL,
	"status" "research_recommender_status" DEFAULT 'pending' NOT NULL,
	"blob_pathname" text,
	"original_filename" text,
	"mime_type" text,
	"file_size" integer,
	"notified_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "research_application_drafts" ADD CONSTRAINT "research_application_drafts_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_applications" ADD CONSTRAINT "research_applications_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_recommenders" ADD CONSTRAINT "research_recommenders_draft_id_research_application_drafts_id_fk" FOREIGN KEY ("draft_id") REFERENCES "public"."research_application_drafts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "research_codes_email_idx" ON "research_application_codes" USING btree ("email");--> statement-breakpoint
CREATE INDEX "research_drafts_status_idx" ON "research_application_drafts" USING btree ("status");--> statement-breakpoint
CREATE INDEX "research_recommenders_draft_id_idx" ON "research_recommenders" USING btree ("draft_id");