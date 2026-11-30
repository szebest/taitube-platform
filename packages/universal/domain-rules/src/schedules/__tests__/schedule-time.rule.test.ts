import { isErr, isOk } from '@kit/result';
import { SCHEDULE_CLOCK_SKEW_MS, decideScheduleTime } from '../schedule-time.rule';

const NOW = new Date('2026-06-01T12:00:00.000Z');
const at = (offsetMs: number) => new Date(NOW.getTime() + offsetMs);

describe('@vp/domain-rules: decideScheduleTime', () => {
  it.each([
    { name: 'a time ahead', offsetMs: 3_600_000 },
    { name: 'exactly now', offsetMs: 0 },
    { name: 'a time inside the clock skew', offsetMs: -SCHEDULE_CLOCK_SKEW_MS + 1 },
    { name: 'a time at the edge of the clock skew', offsetMs: -SCHEDULE_CLOCK_SKEW_MS },
  ])('accepts $name', ({ offsetMs }) => {
    expect(isOk(decideScheduleTime({ publishAt: at(offsetMs), now: NOW }))).toBe(true);
  });

  it.each([
    { name: 'a time just past the clock skew', offsetMs: -SCHEDULE_CLOCK_SKEW_MS - 1 },
    { name: 'a time a day ago', offsetMs: -86_400_000 },
  ])('refuses $name', ({ offsetMs }) => {
    const result = decideScheduleTime({ publishAt: at(offsetMs), now: NOW });

    expect(isErr(result) && result.error).toEqual({ reason: 'in_past' });
  });
});
