import { type DatabaseUnavailable, databaseUnavailable } from '@kit/errors';
import { type Result, err, fromPromise, map, ok } from '@kit/result';
import {
  type ListPublicVideosOptions,
  type ListPublicVideosResult,
  type ListVideosOptions,
  type NewVideoInput,
  type TransitionVideoOptions,
  type VideoRecord,
  VideoRepository,
  type VideoScan,
  type VideoWithDetails,
} from '@vp/core/repositories';
import * as schema from '@vp/db';
import { type NewChannelAuditEntry, publicFeedWalkInstant } from '@vp/domain';
import { type SQL, and, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { toVideoRecord } from '../mappers/video.mapper';
import {
  drizzleWhere,
  keysetBefore,
  msTimestamp,
  notDeletedScope,
  ownerScope,
  videoReadScope,
} from '../scopes/index';
import { appendChannelAudit } from './channel-audit-writes';
import { publicFeedCursorScope, publicFeedOrderBy, publicFeedScope } from './public-feed-query';
import type { PostgresDatabase } from './types';
import { videoScanScope } from './video-scan-query';
import { commitVideoTransition } from './video-transition';

const { videos: v, videoEvents: ve, processingSteps: ps, renditions: rn, liveStreams: ls } = schema;

export class PostgresVideoRepository extends VideoRepository {
  constructor(private readonly db: PostgresDatabase) {
    super();
  }

  async findById(id: string): Promise<Result<VideoRecord | null, DatabaseUnavailable>> {
    const rows = await fromPromise(
      () => this.db.select().from(v).where(eq(v.id, id)).limit(1),
      databaseUnavailable.during('findById')
    );

    return map(rows, ([row]) => (row ? toVideoRecord(row) : null));
  }

  async listReadyAfter(
    videoIds: readonly string[],
    readyAfter: Date
  ): Promise<Result<VideoRecord[], DatabaseUnavailable>> {
    if (videoIds.length === 0) return ok([]);
    const rows = await fromPromise(
      () =>
        this.db
          .select()
          .from(v)
          .where(and(inArray(v.id, [...videoIds]), gt(v.readyAt, readyAfter))),
      databaseUnavailable.during('listReadyAfter')
    );
    return map(rows, (found) => found.map(toVideoRecord));
  }

  async findWithDetails(id: string): Promise<Result<VideoWithDetails | null, DatabaseUnavailable>> {
    const found = await this.findById(id);
    if (!found.ok) return found;
    if (!found.value) return ok(null);

    const video = found.value;
    const details = await fromPromise(
      () =>
        Promise.all([
          this.db.select().from(rn).where(eq(rn.videoId, id)),
          this.db.select().from(ps).where(eq(ps.videoId, id)),
          this.db.select().from(ve).where(eq(ve.videoId, id)),
          this.db.select({ id: ls.id }).from(ls).where(eq(ls.videoId, id)),
        ]),
      databaseUnavailable.during('findWithDetails')
    );

    return map(details, ([renditions, steps, events, [stream]]) => ({
      video,
      renditions,
      steps,
      events,
      liveStreamId: stream?.id ?? null,
    }));
  }

  async create(
    data: NewVideoInput,
    audit?: NewChannelAuditEntry
  ): Promise<Result<VideoRecord, DatabaseUnavailable>> {
    const rows = await fromPromise(
      () =>
        this.db.transaction(async (tx) => {
          const inserted = await tx.insert(v).values(data).returning();
          if (audit) await appendChannelAudit(tx, audit);
          return inserted;
        }),
      databaseUnavailable.during('create')
    );

    if (!rows.ok) return rows;
    const [created] = rows.value;
    return created
      ? ok(toVideoRecord(created))
      : err(databaseUnavailable('create', 'insert returned no row'));
  }

  async listByOwner(
    options: ListVideosOptions
  ): Promise<Result<VideoRecord[], DatabaseUnavailable>> {
    const { ownerId, viewer, cursor, limit, status } = options;
    const whereClause = drizzleWhere(
      ownerScope(v, ownerId),
      videoReadScope(viewer ?? null),
      status ? eq(v.status, status) : notDeletedScope(v),
      keysetBefore(
        msTimestamp(v.createdAt),
        v.id,
        cursor && { sort: cursor.createdAt, tie: cursor.id }
      )
    );

    const rows = await fromPromise(
      () =>
        this.db
          .select()
          .from(v)
          .where(whereClause)
          .orderBy(desc(msTimestamp(v.createdAt)), desc(v.id))
          .limit(limit + 1),
      databaseUnavailable.during('listByOwner')
    );
    return map(rows, (found) => found.map(toVideoRecord));
  }

  async listPublic(
    options: ListPublicVideosOptions
  ): Promise<Result<ListPublicVideosResult, DatabaseUnavailable>> {
    const scope = publicFeedScope(options);
    const instantMs = publicFeedWalkInstant(options.cursor);
    const instant = new Date(instantMs);

    const total = await this.count('listPublic', scope);
    if (!total.ok) return total;

    const rows = await fromPromise(
      () =>
        this.db
          .select()
          .from(v)
          .where(drizzleWhere(scope, publicFeedCursorScope(options, instant)))
          .orderBy(...publicFeedOrderBy(options, instant))
          .limit(options.limit + 1),
      databaseUnavailable.during('listPublic')
    );

    return map(rows, (found) => ({
      items: found.map(toVideoRecord),
      total: total.value,
      instant: instantMs,
    }));
  }

  async transition(options: TransitionVideoOptions): Promise<Result<boolean, DatabaseUnavailable>> {
    return fromPromise(
      () => this.db.transaction((tx) => commitVideoTransition(tx, options)),
      databaseUnavailable.during('transition')
    );
  }

  async scan(filter: VideoScan): Promise<Result<VideoRecord[], DatabaseUnavailable>> {
    const rows = await fromPromise(
      () =>
        this.db
          .select()
          .from(v)
          .where(videoScanScope(filter, new Date()))
          .for('update', { skipLocked: true })
          .limit(filter.limit),
      databaseUnavailable.during('scan')
    );

    return map(rows, (found) => found.map(toVideoRecord));
  }

  async hardDelete(id: string): Promise<Result<boolean, DatabaseUnavailable>> {
    const rows = await fromPromise(
      () =>
        this.db
          .delete(v)
          .where(and(eq(v.id, id), eq(v.status, 'DELETED')))
          .returning({ id: v.id }),
      databaseUnavailable.during('hardDelete')
    );

    return map(rows, (found) => found.length > 0);
  }

  async countInFlightByOwner(ownerId: string): Promise<Result<number, DatabaseUnavailable>> {
    return this.count(
      'countInFlightByOwner',
      drizzleWhere(
        ownerScope(v, ownerId),
        inArray(v.status, ['PROBING', 'PROCESSING']),
        notDeletedScope(v)
      )
    );
  }

  private async count(
    operation: string,
    where: SQL | undefined
  ): Promise<Result<number, DatabaseUnavailable>> {
    const rows = await fromPromise(
      () =>
        this.db
          .select({ count: sql<number>`count(*)::int` })
          .from(v)
          .where(where),
      databaseUnavailable.during(operation)
    );
    return map(rows, ([row]) => row?.count ?? 0);
  }

  async countByStatus(): Promise<Result<Record<string, number>, DatabaseUnavailable>> {
    const rows = await fromPromise(
      () =>
        this.db
          .select({ status: v.status, count: sql<number>`count(*)::int` })
          .from(v)
          .groupBy(v.status),
      databaseUnavailable.during('countByStatus')
    );

    return map(rows, (found) => Object.fromEntries(found.map((row) => [row.status, row.count])));
  }

  async updateReactionCounters(
    videoId: string,
    likesCount: number,
    dislikesCount: number
  ): Promise<Result<void, DatabaseUnavailable>> {
    const updated = await fromPromise(
      () =>
        this.db
          .update(v)
          .set({ likesCount, dislikesCount, updatedAt: new Date() })
          .where(eq(v.id, videoId)),
      databaseUnavailable.during('updateReactionCounters')
    );

    return map(updated, () => undefined);
  }
}
