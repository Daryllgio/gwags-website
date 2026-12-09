ALTER TABLE "volunteer_submissions" ALTER COLUMN "date_of_birth" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "volunteer_submissions" ADD COLUMN "age_confirmed" boolean DEFAULT false NOT NULL;