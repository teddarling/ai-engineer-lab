CREATE TABLE "device_profiles" (
	"id" text PRIMARY KEY,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"model_id" text NOT NULL,
	"device" text NOT NULL,
	"dtype" text NOT NULL,
	"tokens_per_sec" double precision NOT NULL,
	"bench" jsonb NOT NULL,
	"profile" jsonb NOT NULL,
	"trace_id" text
);
--> statement-breakpoint
CREATE TABLE "spans" (
	"id" text PRIMARY KEY,
	"trace_id" text NOT NULL,
	"parent_id" text,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"start_ms" double precision NOT NULL,
	"end_ms" double precision,
	"status" text NOT NULL,
	"attrs" jsonb NOT NULL,
	"input" jsonb,
	"output" jsonb,
	"error" jsonb
);
--> statement-breakpoint
CREATE TABLE "traces" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"duration_ms" double precision,
	"status" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX "spans_trace_id_idx" ON "spans" ("trace_id");--> statement-breakpoint
ALTER TABLE "device_profiles" ADD CONSTRAINT "device_profiles_trace_id_traces_id_fkey" FOREIGN KEY ("trace_id") REFERENCES "traces"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "spans" ADD CONSTRAINT "spans_trace_id_traces_id_fkey" FOREIGN KEY ("trace_id") REFERENCES "traces"("id") ON DELETE CASCADE;