ALTER TABLE "eval_results" ADD COLUMN "repeat" integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "repeats" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "tier" text;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "source" text DEFAULT 'local' NOT NULL;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "machine" text;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "dataset_hash" text;--> statement-breakpoint
ALTER TABLE "eval_results" DROP CONSTRAINT "eval_results_pkey";--> statement-breakpoint
ALTER TABLE "eval_results" ADD PRIMARY KEY ("run_id","case_id","scorer","repeat");