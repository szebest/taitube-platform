import type { Failure } from '@kit/errors';
import { ErrorCodes } from '@vp/errors';

export type VideoScheduleReason = 'in_past' | 'not_more_visible';

export type VideoScheduleInvalid = Failure<
  typeof ErrorCodes.VIDEO_SCHEDULE_INVALID,
  { reason: VideoScheduleReason }
>;

export function videoScheduleInvalid(reason: VideoScheduleReason): VideoScheduleInvalid {
  return {
    code: ErrorCodes.VIDEO_SCHEDULE_INVALID,
    message: 'The video cannot be scheduled that way',
    reason,
  };
}
