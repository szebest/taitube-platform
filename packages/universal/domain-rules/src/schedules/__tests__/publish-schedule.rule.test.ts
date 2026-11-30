import { isErr, isOk } from '@kit/result';
import type { PublishScheduleTarget, VideoStatus, VideoVisibility } from '@vp/domain';
import { ErrorCodes } from '@vp/errors';
import { decideVideoPublish, decideVideoScheduleRequest } from '../publish-schedule.rule';

const NOW = new Date('2026-06-01T12:00:00.000Z');
const LATER = new Date(NOW.getTime() + 3_600_000);
const LONG_AGO = new Date(NOW.getTime() - 3_600_000);

describe('@vp/domain-rules: decideVideoScheduleRequest', () => {
  it.each<{ name: string; currentVisibility: VideoVisibility; target: PublishScheduleTarget }>([
    { name: 'private to unlisted', currentVisibility: 'private', target: 'unlisted' },
    { name: 'private to public', currentVisibility: 'private', target: 'public' },
    { name: 'unlisted to public', currentVisibility: 'unlisted', target: 'public' },
  ])('accepts $name', ({ currentVisibility, target }) => {
    const result = decideVideoScheduleRequest({
      currentVisibility,
      target,
      publishAt: LATER,
      now: NOW,
    });

    expect(isOk(result) && result.value).toEqual({ publishAt: LATER, visibility: target });
  });

  it.each<{
    name: string;
    currentVisibility: VideoVisibility;
    target: PublishScheduleTarget;
    publishAt: Date;
    reason: string;
  }>([
    {
      name: 'a video that is already public',
      currentVisibility: 'public',
      target: 'public',
      publishAt: LATER,
      reason: 'not_more_visible',
    },
    {
      name: 'public going back to unlisted',
      currentVisibility: 'public',
      target: 'unlisted',
      publishAt: LATER,
      reason: 'not_more_visible',
    },
    {
      name: 'unlisted to unlisted',
      currentVisibility: 'unlisted',
      target: 'unlisted',
      publishAt: LATER,
      reason: 'not_more_visible',
    },
    {
      name: 'a time in the past',
      currentVisibility: 'private',
      target: 'public',
      publishAt: LONG_AGO,
      reason: 'in_past',
    },
  ])('refuses $name', ({ currentVisibility, target, publishAt, reason }) => {
    const result = decideVideoScheduleRequest({ currentVisibility, target, publishAt, now: NOW });

    expect(isErr(result) && result.error).toMatchObject({
      code: ErrorCodes.VIDEO_SCHEDULE_INVALID,
      reason,
    });
  });
});

describe('@vp/domain-rules: decideVideoPublish', () => {
  const video = (
    status: VideoStatus,
    visibility: VideoVisibility = 'private',
    deletedAt?: Date
  ) => ({
    status,
    visibility,
    deletedAt,
  });

  it.each([
    {
      name: 'a ready private video',
      video: video('READY'),
      target: 'public',
      expected: { action: 'publish' },
    },
    {
      name: 'a ready unlisted video',
      video: video('READY', 'unlisted'),
      target: 'public',
      expected: { action: 'publish' },
    },
    {
      name: 'a video already as visible',
      video: video('READY', 'public'),
      target: 'unlisted',
      expected: { action: 'skip' },
    },
    {
      name: 'a missing video',
      video: null,
      target: 'public',
      expected: { action: 'fail', reason: 'deleted' },
    },
    {
      name: 'a soft-deleted video',
      video: video('READY', 'private', NOW),
      target: 'public',
      expected: { action: 'fail', reason: 'deleted' },
    },
    {
      name: 'a deleted video',
      video: video('DELETED'),
      target: 'public',
      expected: { action: 'fail', reason: 'deleted' },
    },
    {
      name: 'a video held by screening',
      video: video('HELD'),
      target: 'public',
      expected: { action: 'fail', reason: 'screening_held' },
    },
    {
      name: 'a rejected video',
      video: video('REJECTED'),
      target: 'public',
      expected: { action: 'fail', reason: 'rejected' },
    },
    {
      name: 'a video still processing',
      video: video('PROCESSING'),
      target: 'public',
      expected: { action: 'fail', reason: 'not_ready' },
    },
    {
      name: 'a video still uploading',
      video: video('UPLOADING'),
      target: 'public',
      expected: { action: 'fail', reason: 'not_ready' },
    },
    {
      name: 'a failed video',
      video: video('FAILED'),
      target: 'public',
      expected: { action: 'fail', reason: 'not_ready' },
    },
  ] as const)('decides $name', ({ video: found, target, expected }) => {
    expect(decideVideoPublish(found, target)).toEqual(expected);
  });
});
