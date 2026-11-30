import { fromPromise, map, ok, type Result } from '@kit/result';
import {
  type ResolvePublishScheduleInput,
  type SetPublishScheduleInput,
  VideoPublishScheduleRepository,
} from '@vp/core/repositories';
import * as schema from '@vp/db';
import { PUBLISH_CLAIM_TTL_MS, type VideoPublishSchedule } from '@vp/domain';
import { type DatabaseUnavailable, databaseUnavailable } from '@vp/errors';
import { scheduleNotificationJobs } from '@vp/job-contracts';
import { and, asc, eq, inArray, lt, lte, ne, or } from 'drizzle-orm';
import { enqueueNotificationJobs } from './notification-jobs';
import type { PostgresDatabase } from './types';

const { videoPublishSchedules: s } = schema;

export class PostgresVideoPublishScheduleRepository extends VideoPublishScheduleRepository {
  constructor(private readonly db: PostgresDatabase) {
    super();
  }

  async findByVideoIds(
    videoIds: readonly string[]
  ): Promise<Result<VideoPublishSchedule[], DatabaseUnavailable>> {
    if (videoIds.length === 0) return ok([]);
    return fromPromise(
      () =>
        this.db
          .select()
          .from(s)
          .where(inArray(s.videoId, [...videoIds])),
      databaseUnavailable.during('findPublishSchedules')
    );
  }

  async set(
    input: SetPublishScheduleInput
  ): Promise<Result<VideoPublishSchedule | null, DatabaseUnavailable>> {
    const fields = {
      publishAt: input.publishAt,
      targetVisibility: input.targetVisibility,
      status: 'pending' as const,
      failureReason: null,
      createdBy: input.createdBy,
      claimedAt: null,
      resolvedAt: null,
      updatedAt: new Date(),
    };
    const rows = await fromPromise(
      () =>
        this.db
          .insert(s)
          .values({ videoId: input.videoId, ...fields })
          .onConflictDoUpdate({
            target: s.videoId,
            set: fields,
            setWhere: ne(s.status, 'publishing'),
          })
          .returning(),
      databaseUnavailable.during('setPublishSchedule')
    );
    return map(rows, ([row]) => row ?? null);
  }

  async cancel(videoId: string): Promise<Result<boolean, DatabaseUnavailable>> {
    const rows = await fromPromise(
      () =>
        this.db
          .update(s)
          .set({
            status: 'cancelled',
            failureReason: null,
            resolvedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(and(eq(s.videoId, videoId), ne(s.status, 'publishing')))
          .returning({ videoId: s.videoId }),
      databaseUnavailable.during('cancelPublishSchedule')
    );
    if (!rows.ok || rows.value.length > 0) return map(rows, () => true);
    return map(await this.findByVideoIds([videoId]), ([found]) => found?.status !== 'publishing');
  }

  async claimDue(
    now: Date,
    limit: number
  ): Promise<Result<VideoPublishSchedule[], DatabaseUnavailable>> {
    const staleClaim = new Date(now.getTime() - PUBLISH_CLAIM_TTL_MS);
    return fromPromise(
      () =>
        this.db.transaction(async (tx) => {
          const due = await tx
            .select({ videoId: s.videoId })
            .from(s)
            .where(
              and(
                lte(s.publishAt, now),
                or(
                  eq(s.status, 'pending'),
                  and(eq(s.status, 'publishing'), lt(s.claimedAt, staleClaim))
                )
              )
            )
            .orderBy(asc(s.publishAt))
            .limit(limit)
            .for('update', { skipLocked: true });
          if (due.length === 0) return [];
          return tx
            .update(s)
            .set({ status: 'publishing', claimedAt: now, updatedAt: now })
            .where(
              inArray(
                s.videoId,
                due.map((row) => row.videoId)
              )
            )
            .returning();
        }),
      databaseUnavailable.during('claimDuePublishSchedules')
    );
  }

  async resolve(input: ResolvePublishScheduleInput): Promise<Result<boolean, DatabaseUnavailable>> {
    const { videoId, claimedAt, resolution } = input;
    const failureReason = resolution.status === 'failed' ? resolution.reason : null;
    return fromPromise(
      () =>
        this.db.transaction(async (tx) => {
          const [resolved] = await tx
            .update(s)
            .set({
              status: resolution.status,
              failureReason,
              claimedAt: null,
              resolvedAt: new Date(),
              updatedAt: new Date(),
            })
            .where(heldClaim(videoId, claimedAt))
            .returning({ videoId: s.videoId });
          if (!resolved) return false;
          await enqueueNotificationJobs(tx, scheduleNotificationJobs(videoId, resolution.status));
          return true;
        }),
      databaseUnavailable.during('resolvePublishSchedule')
    );
  }

  async release(videoId: string, claimedAt: Date): Promise<Result<boolean, DatabaseUnavailable>> {
    const rows = await fromPromise(
      () =>
        this.db
          .update(s)
          .set({ status: 'pending', claimedAt: null, updatedAt: new Date() })
          .where(heldClaim(videoId, claimedAt))
          .returning({ videoId: s.videoId }),
      databaseUnavailable.during('releasePublishSchedule')
    );
    return map(rows, (found) => found.length > 0);
  }
}

function heldClaim(videoId: string, claimedAt: Date) {
  return and(eq(s.videoId, videoId), eq(s.status, 'publishing'), eq(s.claimedAt, claimedAt));
}
