import { ErrorCodes } from '@vp/errors';
import { z } from 'zod';
import { defineEndpoint } from './endpoint';
import {
  PublishScheduleTargetSchema,
  VideoIdParamSchema,
  VideoPublishScheduleSchema,
} from './video-resource';

const SetVideoPublishScheduleSchema = z.object({
  publishAt: z.iso
    .datetime()
    .describe('When the video changes visibility; a minute of clock skew is tolerated'),
  visibility: PublishScheduleTargetSchema,
});

const AUTHENTICATED = {
  400: [ErrorCodes.VALIDATION_FAILED],
  401: [ErrorCodes.UNAUTHORIZED],
  403: [ErrorCodes.FORBIDDEN],
  404: [ErrorCodes.VIDEO_NOT_FOUND],
};

export const setVideoPublishSchedule = defineEndpoint({
  method: 'PUT',
  path: '/v1/videos/:id/publish-schedule',
  scope: 'videos:write',
  tag: 'Videos',
  summary: 'Schedule a video to become more visible',
  description:
    'Creates the schedule or changes its time and visibility, for a private video going unlisted or public and an unlisted one going public. The housekeeping task publish-due-videos applies it through the same edit as a manual change, once. Allowed to whoever may change the visibility of the video.',
  params: VideoIdParamSchema,
  body: SetVideoPublishScheduleSchema,
  status: 200,
  result: VideoPublishScheduleSchema,
  errors: {
    ...AUTHENTICATED,
    409: [ErrorCodes.VERSION_CONFLICT],
    422: [ErrorCodes.VIDEO_SCHEDULE_INVALID, ErrorCodes.VALIDATION_FAILED],
  },
});

export const cancelVideoPublishSchedule = defineEndpoint({
  method: 'DELETE',
  path: '/v1/videos/:id/publish-schedule',
  scope: 'videos:write',
  tag: 'Videos',
  summary: 'Cancel the scheduled visibility change of a video',
  description:
    'Cancels a pending schedule, or clears a failed one the creator has read; a video with no schedule answers the same.',
  params: VideoIdParamSchema,
  status: 204,
  result: z.null().describe('Schedule cancelled'),
  errors: AUTHENTICATED,
});
