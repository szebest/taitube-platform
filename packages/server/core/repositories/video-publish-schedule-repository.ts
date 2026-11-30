import type { Result } from '@kit/result';
import type {
  PublishScheduleFailure,
  PublishScheduleTarget,
  VideoPublishSchedule,
} from '@vp/domain';
import type { DatabaseUnavailable } from '@vp/errors';

export interface SetPublishScheduleInput {
  videoId: string;
  publishAt: Date;
  targetVisibility: PublishScheduleTarget;
  createdBy: string;
}

/** How a claimed schedule ended; the published and failed ones tell the video owner in the same write. */
export type PublishScheduleResolution =
  | { status: 'published' }
  | { status: 'skipped' }
  | { status: 'failed'; reason: PublishScheduleFailure };

export interface ResolvePublishScheduleInput {
  videoId: string;
  /** The claim the promoter holds; a schedule claimed again since, or changed, is left alone. */
  claimedAt: Date;
  resolution: PublishScheduleResolution;
}

/**
 * One schedule per video. Every write is a compare-and-set on `status`: the promoter claims a due
 * schedule (`pending` to `publishing`), so two runs never apply one, and a claim older than
 * `PUBLISH_CLAIM_TTL_MS` belongs to a run that died and is claimed again.
 */
export abstract class VideoPublishScheduleRepository {
  abstract findByVideoIds(
    videoIds: readonly string[]
  ): Promise<Result<VideoPublishSchedule[], DatabaseUnavailable>>;
  /** Creates or replaces the schedule; `null` while a promoter is publishing it. */
  abstract set(
    input: SetPublishScheduleInput
  ): Promise<Result<VideoPublishSchedule | null, DatabaseUnavailable>>;
  /** Cancels a waiting or failed schedule; `false` while a promoter is publishing it. */
  abstract cancel(videoId: string): Promise<Result<boolean, DatabaseUnavailable>>;
  /** Claims up to `limit` schedules due at `now`, oldest first. */
  abstract claimDue(
    now: Date,
    limit: number
  ): Promise<Result<VideoPublishSchedule[], DatabaseUnavailable>>;
  /** `false` when the claim is no longer the one held. */
  abstract resolve(
    input: ResolvePublishScheduleInput
  ): Promise<Result<boolean, DatabaseUnavailable>>;
  /** Hands a claimed schedule back to `pending`, for the next run to try again. */
  abstract release(videoId: string, claimedAt: Date): Promise<Result<boolean, DatabaseUnavailable>>;
}
