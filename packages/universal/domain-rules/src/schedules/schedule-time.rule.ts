import { type Result, err, ok } from '@kit/result';

export const SCHEDULE_CLOCK_SKEW_MS = 60_000;

export interface ScheduleInPast {
  readonly reason: 'in_past';
}

/**
 * The one rule every scheduled publish shares, so what counts as "in the past" is decided in one
 * place: a time earlier than a minute before now is refused, and a client whose clock runs a little
 * behind still gets "now" accepted.
 */
export function decideScheduleTime(input: {
  readonly publishAt: Date;
  readonly now: Date;
}): Result<Date, ScheduleInPast> {
  const { publishAt, now } = input;
  return publishAt.getTime() < now.getTime() - SCHEDULE_CLOCK_SKEW_MS
    ? err({ reason: 'in_past' })
    : ok(publishAt);
}
