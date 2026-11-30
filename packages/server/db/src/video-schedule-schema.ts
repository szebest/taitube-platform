import {
  PUBLISH_SCHEDULE_FAILURES,
  PUBLISH_SCHEDULE_STATUSES,
  PUBLISH_SCHEDULE_TARGETS,
  type PublishScheduleFailure,
  type PublishScheduleStatus,
  type PublishScheduleTarget,
} from '@vp/domain';
import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { listOf, timestamptz } from './columns';
import { users, videos } from './schema';

export const videoPublishSchedules = pgTable(
  'video_publish_schedules',
  {
    videoId: uuid('video_id')
      .primaryKey()
      .references(() => videos.id, { onDelete: 'cascade' }),
    publishAt: timestamptz('publish_at').notNull(),
    targetVisibility: text('target_visibility').$type<PublishScheduleTarget>().notNull(),
    status: text('status').$type<PublishScheduleStatus>().notNull(),
    failureReason: text('failure_reason').$type<PublishScheduleFailure>(),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    claimedAt: timestamptz('claimed_at'),
    resolvedAt: timestamptz('resolved_at'),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    updatedAt: timestamptz('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('video_publish_schedules_due_idx')
      .on(table.publishAt)
      .where(sql`${table.status} IN ('pending', 'publishing')`),
    check(
      'video_publish_schedules_target_check',
      sql`${table.targetVisibility} IN (${listOf(PUBLISH_SCHEDULE_TARGETS)})`
    ),
    check(
      'video_publish_schedules_status_check',
      sql`${table.status} IN (${listOf(PUBLISH_SCHEDULE_STATUSES)})`
    ),
    check(
      'video_publish_schedules_reason_check',
      sql`(${table.status} = 'failed') = (${table.failureReason} IS NOT NULL) AND (${table.failureReason} IS NULL OR ${table.failureReason} IN (${listOf(PUBLISH_SCHEDULE_FAILURES)}))`
    ),
  ]
);
