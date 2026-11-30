CREATE TABLE "video_publish_schedules" (
	"video_id" uuid PRIMARY KEY NOT NULL,
	"publish_at" timestamp with time zone NOT NULL,
	"target_visibility" text NOT NULL,
	"status" text NOT NULL,
	"failure_reason" text,
	"created_by" uuid NOT NULL,
	"claimed_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "video_publish_schedules_target_check" CHECK ("video_publish_schedules"."target_visibility" IN ('unlisted', 'public')),
	CONSTRAINT "video_publish_schedules_status_check" CHECK ("video_publish_schedules"."status" IN ('pending', 'publishing', 'published', 'skipped', 'failed', 'cancelled')),
	CONSTRAINT "video_publish_schedules_reason_check" CHECK (("video_publish_schedules"."status" = 'failed') = ("video_publish_schedules"."failure_reason" IS NOT NULL) AND ("video_publish_schedules"."failure_reason" IS NULL OR "video_publish_schedules"."failure_reason" IN ('deleted', 'screening_held', 'rejected', 'not_ready', 'not_permitted')))
);
--> statement-breakpoint
ALTER TABLE "video_publish_schedules" ADD CONSTRAINT "video_publish_schedules_video_id_videos_id_fk" FOREIGN KEY ("video_id") REFERENCES "public"."videos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_publish_schedules" ADD CONSTRAINT "video_publish_schedules_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "video_publish_schedules_due_idx" ON "video_publish_schedules" USING btree ("publish_at") WHERE "video_publish_schedules"."status" IN ('pending', 'publishing');