import { type Result, andThen, err, isErr, ok } from '@kit/result';
import type { Video, VideoStatus } from '@vp/domain';
import {
  type UserContext,
  canDeleteVideo,
  canModerateVideo,
  canUpdateVideo,
} from '@vp/permission-rules';
import { type AuthorizationFailure, authorize } from '../authorize';
import {
  type VideoNotFound,
  type VideoStatusNotEligible,
  videoNotFound,
  videoStatusNotEligible,
} from './failures';
import { VIDEO_LIFECYCLE } from './video-lifecycle.machine';

/**
 * A reprocess re-runs the pipeline over the same source, so the source has to have survived.
 * @internal
 */
export const REPROCESSABLE_STATUSES: readonly VideoStatus[] = VIDEO_LIFECYCLE.sources('reprocess');

/** @internal */
export const DELETABLE_STATUSES: readonly VideoStatus[] = VIDEO_LIFECYCLE.sources('delete');

export interface VideoLifecycleInput {
  readonly actor: UserContext | null;
  readonly video: Video | null;
  readonly videoId: string;
}

export type VideoLifecycleFailure = AuthorizationFailure | VideoNotFound | VideoStatusNotEligible;

/**
 * Order matters. Authentication first, so an anonymous caller cannot probe which ids exist;
 * absence next, because a permission computed against a video that is not there is always `false`
 * and would report every missing video as forbidden; the permission last, over a real entity.
 */
function decide(
  input: VideoLifecycleInput,
  permits: (video: Video) => boolean,
  action: string,
  eligible: readonly VideoStatus[]
): Result<Video, VideoLifecycleFailure> {
  const context = { action, subject: 'Video' };

  const signedIn = authorize(input.actor, true, context);
  if (isErr(signedIn)) return signedIn;

  const video = input.video;
  if (!video) return err(videoNotFound(input.videoId));

  return andThen(
    authorize(signedIn.value, permits(video), context),
    (): Result<Video, VideoStatusNotEligible> =>
      eligible.includes(video.status)
        ? ok(video)
        : err(videoStatusNotEligible(input.videoId, video.status, eligible))
  );
}

export function decideVideoReprocess(
  input: VideoLifecycleInput
): Result<Video, VideoLifecycleFailure> {
  return decide(
    input,
    (video) => canUpdateVideo({ user: input.actor, video }),
    'reprocess',
    REPROCESSABLE_STATUSES
  );
}

export function decideVideoDelete(
  input: VideoLifecycleInput
): Result<Video, VideoLifecycleFailure> {
  return decide(
    input,
    (video) => canDeleteVideo({ user: input.actor, video }),
    'delete',
    DELETABLE_STATUSES
  );
}

export function decideVideoTakedown(
  input: VideoLifecycleInput
): Result<Video, VideoLifecycleFailure> {
  return decide(
    input,
    (video) => canModerateVideo({ user: input.actor, video }),
    'moderate',
    DELETABLE_STATUSES
  );
}
