import { type Result, err, isErr, ok } from '@kit/result';
import {
  type PublishScheduleFailure,
  type PublishScheduleTarget,
  type Video,
  type VideoStatus,
  type VideoVisibility,
  isMoreVisible,
} from '@vp/domain';
import { type VideoScheduleInvalid, videoScheduleInvalid } from './failures';
import { decideScheduleTime } from './schedule-time.rule';

export interface VideoScheduleRequest {
  readonly currentVisibility: VideoVisibility;
  readonly target: PublishScheduleTarget;
  readonly publishAt: Date;
  readonly now: Date;
}

export interface VideoScheduleDecision {
  readonly publishAt: Date;
  readonly visibility: PublishScheduleTarget;
}

/** A schedule only ever makes a video more visible, and only at a time that is not already gone. */
export function decideVideoScheduleRequest(
  request: VideoScheduleRequest
): Result<VideoScheduleDecision, VideoScheduleInvalid> {
  const { currentVisibility, target, publishAt, now } = request;
  if (!isMoreVisible(target, currentVisibility))
    return err(videoScheduleInvalid('not_more_visible'));
  const timed = decideScheduleTime({ publishAt, now });
  if (isErr(timed)) return err(videoScheduleInvalid(timed.error.reason));
  return ok({ publishAt: timed.value, visibility: target });
}

type PublishableVideo = Pick<Video, 'status' | 'visibility' | 'deletedAt'>;

export type VideoPublishDecision =
  | { readonly action: 'publish' }
  | { readonly action: 'skip' }
  | { readonly action: 'fail'; readonly reason: PublishScheduleFailure };

const BLOCKING_STATUS: Partial<Record<VideoStatus, PublishScheduleFailure>> = {
  DELETED: 'deleted',
  HELD: 'screening_held',
  REJECTED: 'rejected',
};

/**
 * Whether a video whose schedule came due may go out: one that is gone, held, taken down or not
 * finished processing fails with the reason the creator reads, and one that is already as visible as
 * the schedule wanted has nothing left to publish.
 */
export function decideVideoPublish(
  video: PublishableVideo | null,
  target: PublishScheduleTarget
): VideoPublishDecision {
  if (!video || video.deletedAt) return { action: 'fail', reason: 'deleted' };
  const blocked = BLOCKING_STATUS[video.status];
  if (blocked) return { action: 'fail', reason: blocked };
  if (video.status !== 'READY') return { action: 'fail', reason: 'not_ready' };
  return isMoreVisible(target, video.visibility) ? { action: 'publish' } : { action: 'skip' };
}
