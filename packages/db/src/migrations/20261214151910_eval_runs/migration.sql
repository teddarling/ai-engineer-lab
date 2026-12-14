CREATE TABLE "eval_results" (
	"run_id" text,
	"case_id" text,
	"scorer" text,
	"score" double precision NOT NULL,
	"note" text NOT NULL,
	"trace_id" text,
	"metrics" jsonb NOT NULL,
	CONSTRAINT "eval_results_pkey" PRIMARY KEY("run_id","case_id","scorer")
);
--> statement-breakpoint
CREATE TABLE "eval_runs" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"dataset_id" text NOT NULL,
	"model" text NOT NULL,
	"device" text NOT NULL,
	"dtype" text NOT NULL,
	"variant" text NOT NULL,
	"status" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "eval_results" ADD CONSTRAINT "eval_results_run_id_eval_runs_id_fkey" FOREIGN KEY ("run_id") REFERENCES "eval_runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "eval_results" ADD CONSTRAINT "eval_results_trace_id_traces_id_fkey" FOREIGN KEY ("trace_id") REFERENCES "traces"("id") ON DELETE SET NULL;