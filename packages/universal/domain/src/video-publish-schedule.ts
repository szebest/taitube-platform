import type { VideoVisibility } from './status-vocabulary';

export const PUBLISH_SCHEDULE_TARGETS = ['unlisted', 'public'] as const;
export type PublishScheduleTarget = (typeof PUBLISH_SCHEDULE_TARGETS)[number];

export const PUBLISH_SCHEDULE_STATUSES = [
  'pending',
  'publishing',
  'published',
  'skipped',
  'failed',
  'cancelled',
] as const;
export type PublishScheduleStatus = (typeof PUBLISH_SCHEDULE_STATUSES)[number];

export const PUBLISH_SCHEDULE_FAILURES = [
  'deleted',
  'screening_held',
  'rejected',
  'not_ready',
  'not_permitted',
] as const;
export type PublishScheduleFailure = (typeof PUBLISH_SCHEDULE_FAILURES)[number];

/** A `publishing` row older than this was claimed by a run that died, and is claimed again. */
export const PUBLISH_CLAIM_TTL_MS = 5 * 60 * 1000;

export interface VideoPublishSchedule {
  videoId: string;
  publishAt: Date;
  targetVisibility: PublishScheduleTarget;
  status: PublishScheduleStatus;
  failureReason: PublishScheduleFailure | null;
  createdBy: string;
  claimedAt: Date | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** What the studio shows of a schedule that is still waiting or ended without publishing. */
export interface VideoPublishScheduleView {
  publishAt: string;
  visibility: PublishScheduleTarget;
  status: 'pending' | 'failed';
  reason: PublishScheduleFailure | null;
}

const VISIBILITY_RANK: Record<VideoVisibility, number> = { private: 0, unlisted: 1, public: 2 };

export function isMoreVisible(target: VideoVisibility, current: VideoVisibility): boolean {
  return VISIBILITY_RANK[target] > VISIBILITY_RANK[current];
}

/** The studio sees a schedule that is waiting or failed; one that published, was skipped or cancelled is history. */
export function toPublishScheduleView(
  schedule: VideoPublishSchedule | null | undefined
): VideoPublishScheduleView | null {
  if (!schedule) return null;
  const view = {
    publishAt: schedule.publishAt.toISOString(),
    visibility: schedule.targetVisibility,
  };
  switch (schedule.status) {
    case 'pending':
    case 'publishing':
      return { ...view, status: 'pending', reason: null };
    case 'failed':
      return { ...view, status: 'failed', reason: schedule.failureReason };
    case 'published':
    case 'skipped':
    case 'cancelled':
      return null;
  }
}
