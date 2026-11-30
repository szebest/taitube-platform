import { type DatabaseUnavailable, databaseUnavailable } from '@kit/errors';
import { type Result, err, fromPromise, map, ok } from '@kit/result';
import type {
  ChannelImageCommit,
  ChannelImageCompletion,
  ChannelImageRepositoryPort,
  NewChannelImageUpload,
} from '@vp/core/repositories';
import { channelImageUploads as up, channels } from '@vp/db';
import {
  CHANNEL_IMAGE_UPLOAD_EDGES,
  type ChannelImageUpload,
  type PostImageUrls,
  type PostImageVariants,
  type VariantImageKind,
} from '@vp/domain';
import { and, asc, eq, inArray, lt, or, sql } from 'drizzle-orm';
import {
  commitUpload,
  failUpload,
  lockUpload,
  nextVersion,
  toChannelImageUpload,
} from './channel-image-writes';
import type { PostgresDatabase } from './types';

const UNUSED_STATUSES = CHANNEL_IMAGE_UPLOAD_EDGES.purge.from.filter(
  (status): status is Exclude<(typeof CHANNEL_IMAGE_UPLOAD_EDGES.purge.from)[number], 'ready'> =>
    status !== 'ready'
);

const isPurgeable = () =>
  or(
    inArray(up.status, UNUSED_STATUSES),
    and(
      eq(up.status, 'ready'),
      sql`${up.version} < (select case ${up.kind} when 'avatar' then ${channels.avatarVersion} when 'banner' then ${channels.bannerVersion} else 0 end from ${channels} where ${channels.id} = ${up.channelId})`
    )
  );

export class PostgresChannelImageRepository implements ChannelImageRepositoryPort {
  constructor(private readonly db: PostgresDatabase) {}

  async create(
    input: NewChannelImageUpload
  ): Promise<Result<ChannelImageUpload, DatabaseUnavailable>> {
    const rows = await fromPromise(
      () => this.db.insert(up).values(input).returning(),
      databaseUnavailable.during('createChannelImageUpload')
    );
    if (!rows.ok) return rows;
    const [row] = rows.value;
    return row
      ? ok(toChannelImageUpload(row))
      : err(databaseUnavailable('createChannelImageUpload', 'insert returned no row'));
  }

  async findById(id: string): Promise<Result<ChannelImageUpload | null, DatabaseUnavailable>> {
    const rows = await fromPromise(
      () => this.db.select().from(up).where(eq(up.id, id)).limit(1),
      databaseUnavailable.during('findChannelImageUpload')
    );
    return map(rows, ([row]) => (row ? toChannelImageUpload(row) : null));
  }

  queue(
    id: string,
    completion: ChannelImageCompletion
  ): Promise<Result<ChannelImageUpload | null, DatabaseUnavailable>> {
    return this.write('queueChannelImageUpload', async (tx) => {
      const row = await lockUpload(tx, id);
      if (!row || (row.status !== 'issued' && row.status !== 'queued')) return null;
      if (row.status === 'queued') return toChannelImageUpload(row);

      const [queued] = await tx
        .update(up)
        .set({
          ...completion,
          status: 'queued',
          version: await nextVersion(tx, row),
          updatedAt: new Date(),
        })
        .where(and(eq(up.id, id), inArray(up.status, [...CHANNEL_IMAGE_UPLOAD_EDGES.queue.from])))
        .returning();
      return queued ? toChannelImageUpload(queued) : null;
    });
  }

  commit(
    id: string,
    defaultUrl: string,
    variantUrls?: PostImageUrls
  ): Promise<Result<ChannelImageCommit | null, DatabaseUnavailable>> {
    return this.write('commitChannelImageUpload', async (tx) => {
      const row = await lockUpload(tx, id);
      if (!row) return null;
      if (row.status === 'ready' || row.status === 'superseded') {
        return { upload: toChannelImageUpload(row), applied: row.status === 'ready' };
      }
      return row.status === 'queued' ? commitUpload(tx, row, defaultUrl, variantUrls) : null;
    });
  }

  async findReadyImages(
    kind: VariantImageKind,
    channelId: string,
    uploadIds: readonly string[]
  ): Promise<Result<PostImageVariants[], DatabaseUnavailable>> {
    if (uploadIds.length === 0) return ok([]);
    const rows = await fromPromise(
      () =>
        this.db
          .select({ uploadId: up.id, urls: up.variantUrls })
          .from(up)
          .where(
            and(
              eq(up.channelId, channelId),
              eq(up.kind, kind),
              eq(up.status, 'ready'),
              inArray(up.id, [...uploadIds])
            )
          ),
      databaseUnavailable.during('findReadyImages')
    );
    return map(rows, (found) =>
      found.flatMap(({ uploadId, urls }) => (urls ? [{ uploadId, urls }] : []))
    );
  }

  fail(
    id: string,
    reason: string
  ): Promise<Result<ChannelImageUpload | null, DatabaseUnavailable>> {
    return this.write('failChannelImageUpload', async (tx) => {
      const row = await lockUpload(tx, id);
      if (!row) return null;
      const settled = ['ready', 'superseded', 'failed', 'purged'].includes(row.status);
      return settled ? toChannelImageUpload(row) : failUpload(tx, row, reason);
    });
  }

  async listPurgeable(
    olderThan: Date,
    limit: number
  ): Promise<Result<ChannelImageUpload[], DatabaseUnavailable>> {
    const rows = await fromPromise(
      () =>
        this.db
          .select({ upload: up })
          .from(up)
          .where(and(lt(up.updatedAt, olderThan), isPurgeable()))
          .orderBy(asc(up.updatedAt), asc(up.id))
          .limit(limit),
      databaseUnavailable.during('listPurgeableChannelImages')
    );
    return map(rows, (found) => found.map(({ upload }) => toChannelImageUpload(upload)));
  }

  async markPurged(ids: readonly string[]): Promise<Result<void, DatabaseUnavailable>> {
    if (ids.length === 0) return ok();
    const written = await fromPromise(
      () =>
        this.db
          .update(up)
          .set({ status: 'purged', updatedAt: new Date() })
          .where(and(inArray(up.id, [...ids]), isPurgeable())),
      databaseUnavailable.during('markChannelImagesPurged')
    );
    return map(written, () => undefined);
  }

  private write<T>(
    operation: string,
    body: (tx: PostgresDatabase) => Promise<T>
  ): Promise<Result<T, DatabaseUnavailable>> {
    return fromPromise(() => this.db.transaction(body), databaseUnavailable.during(operation));
  }
}
