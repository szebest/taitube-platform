import type { VideoVisibility } from '../status-vocabulary';
import {
  type PublishScheduleStatus,
  type VideoPublishSchedule,
  isMoreVisible,
  toPublishScheduleView,
} from '../video-publish-schedule';

const PUBLISH_AT = new Date('2026-06-01T12:00:00.000Z');

const schedule = (
  status: PublishScheduleStatus,
  failureReason: VideoPublishSchedule['failureReason'] = null
): VideoPublishSchedule => ({
  videoId: 'video-1',
  publishAt: PUBLISH_AT,
  targetVisibility: 'public',
  status,
  failureReason,
  createdBy: 'user-1',
  claimedAt: null,
  resolvedAt: null,
  createdAt: PUBLISH_AT,
  updatedAt: PUBLISH_AT,
});

describe('@vp/domain: video publish schedule', () => {
  it.each<{ target: VideoVisibility; current: VideoVisibility; expected: boolean }>([
    { target: 'unlisted', current: 'private', expected: true },
    { target: 'public', current: 'private', expected: true },
    { target: 'public', current: 'unlisted', expected: true },
    { target: 'unlisted', current: 'unlisted', expected: false },
    { target: 'unlisted', current: 'public', expected: false },
    { target: 'private', current: 'public', expected: false },
  ])('$target is more visible than $current: $expected', ({ target, current, expected }) => {
    expect(isMoreVisible(target, current)).toBe(expected);
  });

  it.each([
    { name: 'a pending schedule', found: schedule('pending'), status: 'pending', reason: null },
    { name: 'one being published', found: schedule('publishing'), status: 'pending', reason: null },
    {
      name: 'a failed schedule',
      found: schedule('failed', 'screening_held'),
      status: 'failed',
      reason: 'screening_held',
    },
  ])('shows $name to the studio', ({ found, status, reason }) => {
    expect(toPublishScheduleView(found)).toEqual({
      publishAt: PUBLISH_AT.toISOString(),
      visibility: 'public',
      status,
      reason,
    });
  });

  it.each([
    { name: 'no schedule', found: null },
    { name: 'a published one', found: schedule('published') },
    { name: 'a skipped one', found: schedule('skipped') },
    { name: 'a cancelled one', found: schedule('cancelled') },
  ])('hides $name', ({ found }) => {
    expect(toPublishScheduleView(found)).toBeNull();
  });
});
