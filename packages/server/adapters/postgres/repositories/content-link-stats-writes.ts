import type { ContentLinkDayCounts } from '@vp/core/repositories';
import * as schema from '@vp/db';
import { inArray, sql } from 'drizzle-orm';
import type { PostgresDatabase } from './types';

const { contentLinkStatsDaily: stats, contentLinks: links } = schema;

function mergeDays(counts: readonly ContentLinkDayCounts[]): ContentLinkDayCounts[] {
  const merged = new Map<string, ContentLinkDayCounts>();
  for (const count of counts) {
    const key = `${count.linkId}:${count.day}`;
    const held = merged.get(key);
    merged.set(key, {
      ...count,
      impressions: (held?.impressions ?? 0) + count.impressions,
      clicks: (held?.clicks ?? 0) + count.clicks,
      watchSeconds: (held?.watchSeconds ?? 0) + count.watchSeconds,
    });
  }
  return [...merged.values()];
}

/** Adds each count to its link's day; a link deleted since the beacon is left out, as the view counts leave out a deleted video. */
export async function applyContentLinkStats(
  db: PostgresDatabase,
  counts: readonly ContentLinkDayCounts[]
): Promise<void> {
  if (counts.length === 0) return;
  const existing = await db
    .select({ id: links.id })
    .from(links)
    .where(inArray(links.id, [...new Set(counts.map(({ linkId }) => linkId))]));
  const live = new Set(existing.map(({ id }) => id));
  const rows = mergeDays(counts.filter(({ linkId }) => live.has(linkId)));
  if (rows.length === 0) return;
  await db
    .insert(stats)
    .values(rows)
    .onConflictDoUpdate({
      target: [stats.linkId, stats.day],
      set: {
        impressions: sql`${stats.impressions} + excluded.impressions`,
        clicks: sql`${stats.clicks} + excluded.clicks`,
        watchSeconds: sql`${stats.watchSeconds} + excluded.watch_seconds`,
      },
    });
}
