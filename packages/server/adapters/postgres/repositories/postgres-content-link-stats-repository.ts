import { fromPromise, map, ok, type Result } from '@kit/result';
import type {
  ContentLinkDayCounts,
  ContentLinkStatCounts,
  ContentLinkStatsRepositoryPort,
} from '@vp/core/repositories';
import * as schema from '@vp/db';
import { type DatabaseUnavailable, databaseUnavailable } from '@vp/errors';
import { inArray, sql } from 'drizzle-orm';
import { applyContentLinkStats } from './content-link-stats-writes';
import type { PostgresDatabase } from './types';

const { contentLinkStatsDaily: stats } = schema;

export class PostgresContentLinkStatsRepository implements ContentLinkStatsRepositoryPort {
  constructor(private readonly db: PostgresDatabase) {}

  async addDaily(
    counts: readonly ContentLinkDayCounts[]
  ): Promise<Result<void, DatabaseUnavailable>> {
    return map(
      await fromPromise(
        () => applyContentLinkStats(this.db, counts),
        databaseUnavailable.during('addContentLinkStats')
      ),
      () => undefined
    );
  }

  async totalsFor(
    linkIds: readonly string[]
  ): Promise<Result<Map<string, ContentLinkStatCounts>, DatabaseUnavailable>> {
    const totals = new Map<string, ContentLinkStatCounts>(
      linkIds.map((id) => [id, { impressions: 0, clicks: 0, watchSeconds: 0 }])
    );
    if (linkIds.length === 0) return ok(totals);
    const rows = await fromPromise(
      () =>
        this.db
          .select({
            linkId: stats.linkId,
            impressions: sql<number>`sum(${stats.impressions})::float8`,
            clicks: sql<number>`sum(${stats.clicks})::float8`,
            watchSeconds: sql<number>`sum(${stats.watchSeconds})::float8`,
          })
          .from(stats)
          .where(inArray(stats.linkId, [...linkIds]))
          .groupBy(stats.linkId),
      databaseUnavailable.during('contentLinkTotals')
    );
    return map(rows, (found) => {
      for (const { linkId, ...counts } of found) totals.set(linkId, counts);
      return totals;
    });
  }
}
