import { isErr, ok, type Result } from '@kit/result';
import {
  type OutboxRepository,
  type ResolvePublishScheduleInput,
  type SetPublishScheduleInput,
  VideoPublishScheduleRepository,
} from '@vp/core/repositories';
import { PUBLISH_CLAIM_TTL_MS, type VideoPublishSchedule } from '@vp/domain';
import type { DatabaseUnavailable } from '@vp/errors';
import { scheduleNotificationJobs } from '@vp/job-contracts';
import { type Clock, realClock } from './clock';

export class InMemoryVideoPublishScheduleRepository extends VideoPublishScheduleRepository {
  private readonly schedules = new Map<string, VideoPublishSchedule>();

  constructor(
    private readonly outbox: Pick<OutboxRepository, 'enqueue'>,
    private readonly now: Clock = realClock
  ) {
    super();
  }

  async findByVideoIds(
    videoIds: readonly string[]
  ): Promise<Result<VideoPublishSchedule[], DatabaseUnavailable>> {
    return ok(
      videoIds.flatMap((videoId) => {
        const found = this.schedules.get(videoId);
        return found ? [{ ...found }] : [];
      })
    );
  }

  async set(
    input: SetPublishScheduleInput
  ): Promise<Result<VideoPublishSchedule | null, DatabaseUnavailable>> {
    const existing = this.schedules.get(input.videoId);
    if (existing?.status === 'publishing') return ok(null);
    const at = new Date(this.now());
    const schedule: VideoPublishSchedule = {
      ...input,
      status: 'pending',
      failureReason: null,
      claimedAt: null,
      resolvedAt: null,
      createdAt: existing?.createdAt ?? at,
      updatedAt: at,
    };
    this.schedules.set(input.videoId, schedule);
    return ok({ ...schedule });
  }

  async cancel(videoId: string): Promise<Result<boolean, DatabaseUnavailable>> {
    const existing = this.schedules.get(videoId);
    if (!existing) return ok(true);
    if (existing.status === 'publishing') return ok(false);
    this.update(existing, {
      status: 'cancelled',
      failureReason: null,
      resolvedAt: new Date(this.now()),
    });
    return ok(true);
  }

  async claimDue(
    now: Date,
    limit: number
  ): Promise<Result<VideoPublishSchedule[], DatabaseUnavailable>> {
    const staleClaim = now.getTime() - PUBLISH_CLAIM_TTL_MS;
    const due = [...this.schedules.values()]
      .filter(
        (schedule) =>
          schedule.publishAt <= now &&
          (schedule.status === 'pending' ||
            (schedule.status === 'publishing' && (schedule.claimedAt?.getTime() ?? 0) < staleClaim))
      )
      .sort((a, b) => a.publishAt.getTime() - b.publishAt.getTime())
      .slice(0, limit);
    return ok(
      due.map((schedule) => ({
        ...this.update(schedule, { status: 'publishing', claimedAt: now }),
      }))
    );
  }

  async resolve(input: ResolvePublishScheduleInput): Promise<Result<boolean, DatabaseUnavailable>> {
    const { videoId, claimedAt, resolution } = input;
    const held = this.heldClaim(videoId, claimedAt);
    if (!held) return ok(false);
    for (const job of scheduleNotificationJobs(videoId, resolution.status)) {
      const enqueued = await this.outbox.enqueue(job);
      if (isErr(enqueued)) return enqueued;
    }
    this.update(held, {
      status: resolution.status,
      failureReason: resolution.status === 'failed' ? resolution.reason : null,
      claimedAt: null,
      resolvedAt: new Date(this.now()),
    });
    return ok(true);
  }

  async release(videoId: string, claimedAt: Date): Promise<Result<boolean, DatabaseUnavailable>> {
    const held = this.heldClaim(videoId, claimedAt);
    if (!held) return ok(false);
    this.update(held, { status: 'pending', claimedAt: null });
    return ok(true);
  }

  clear(): void {
    this.schedules.clear();
  }

  private heldClaim(videoId: string, claimedAt: Date): VideoPublishSchedule | undefined {
    const found = this.schedules.get(videoId);
    const held =
      found?.status === 'publishing' && found.claimedAt?.getTime() === claimedAt.getTime();
    return held ? found : undefined;
  }

  private update(
    schedule: VideoPublishSchedule,
    patch: Partial<VideoPublishSchedule>
  ): VideoPublishSchedule {
    const updated = { ...schedule, ...patch, updatedAt: new Date(this.now()) };
    this.schedules.set(schedule.videoId, updated);
    return updated;
  }
}
