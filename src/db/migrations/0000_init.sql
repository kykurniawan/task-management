CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" varchar(255) NOT NULL,
	"workspace_id" varchar(255) NOT NULL,
	"title" varchar(120) NOT NULL,
	"priority" varchar(20) NOT NULL DEFAULT 'MEDIUM',
	"state" varchar(20) NOT NULL,
	"assignee_id" varchar(255),
	"version" integer NOT NULL DEFAULT 1,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"idempotency_key" varchar(255),
	CONSTRAINT "tasks_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "task_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_type" varchar(50) NOT NULL,
	"task_id" uuid NOT NULL,
	"user_id" varchar(255),
	"payload" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "idempotency_keys" (
	"key" varchar(255) PRIMARY KEY NOT NULL,
	"operation" varchar(50) NOT NULL,
	"params" jsonb NOT NULL,
	"result" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"expires_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_tasks_state" ON "tasks" USING btree ("state");
--> statement-breakpoint
CREATE INDEX "idx_tasks_assignee" ON "tasks" USING btree ("assignee_id");
--> statement-breakpoint
CREATE INDEX "idx_tasks_idempotency" ON "tasks" USING btree ("idempotency_key");
--> statement-breakpoint
CREATE INDEX "idx_tasks_workspace" ON "tasks" USING btree ("workspace_id");
--> statement-breakpoint
CREATE INDEX "idx_task_events_task_id" ON "task_events" USING btree ("task_id", "created_at");
--> statement-breakpoint
CREATE INDEX "idx_idempotency_expires" ON "idempotency_keys" USING btree ("expires_at");
