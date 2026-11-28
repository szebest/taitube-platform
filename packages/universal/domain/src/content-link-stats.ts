import type { ViewDate } from './views';

export const CONTENT_LINK_MEASURES = ['impressions', 'clicks', 'watch'] as const;
export type ContentLinkMeasure = (typeof CONTENT_LINK_MEASURES)[number];

/** One link's numbers for one day: how often its chip showed, was followed, and the seconds watched through it. */
export interface ContentLinkCount {
  readonly linkId: string;
  readonly viewDate: ViewDate;
  readonly impressions: number;
  readonly clicks: number;
  readonly watchSeconds: number;
}

export const NO_CONTENT_LINK_COUNTS = { impressions: 0, clicks: 0, watchSeconds: 0 } as const;

/** Adds the counts of the same link and day together, so a batch writes one row each. */
export function mergeContentLinkCounts(counts: readonly ContentLinkCount[]): ContentLinkCount[] {
  const merged = new Map<string, ContentLinkCount>();
  for (const count of counts) {
    const key = `${count.linkId}|${count.viewDate}`;
    const held = merged.get(key);
    merged.set(
      key,
      held
        ? {
            ...held,
            impressions: held.impressions + count.impressions,
            clicks: held.clicks + count.clicks,
            watchSeconds: held.watchSeconds + count.watchSeconds,
          }
        : count
    );
  }
  return [...merged.values()];
}
