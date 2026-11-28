import { err, ok } from '@kit/result';
import { expectOk } from '@kit/testing/result';
import { InMemoryRepositories, InMemoryStorageClient } from '@vp/adapters/in-memory';
import { NO_ANCHORS, videoStatusChanged } from '@vp/domain';
import { storageUnavailable } from '@vp/errors';
import { masterPlaylistKey, renditionPlaylistKey } from '@vp/storage';
import { uuidv7 } from 'uuidv7';
import { type PurgeDeletedOptions, runPurgeDeleted } from '../purge-deleted';
import { hoursAgo, seedVideo } from './housekeeping-harness';

const LOOKUP = { minBandSetBits: 2, minTermSetBits: 4, maxHitsPerKey: 10 };

const PLAYLIST = 'application/vnd.apple.mpegurl';

describe('housekeeping: purge-deleted', () => {
  let repositories: InMemoryRepositories;
  let storage: InMemoryStorageClient;

  const purge = async (overrides: Partial<PurgeDeletedOptions> = {}) =>
    expectOk(
      await runPurgeDeleted({
        repositories,
        storage,
        rawBucket: 'raw',
        publicBucket: 'public',
        thresholdMs: 60_000,
        scanLimit: 100,
        outboxRetentionDays: 7,
        userEventRetentionDays: 7,
        notificationRetentionDays: 90,
        ...overrides,
      })
    );

  const purgedEvents = async (videoId: string) =>
    expectOk(await repositories.events.findByVideoId(videoId)).filter(
      (event) => event.type === 'video.generation_purged'
    );

  const publicKeys = async (prefix: string) =>
    expectOk(await storage.listObjects({ bucket: 'public', prefix, maxKeys: 1500 })).keys;

  const put = async (bucket: string, key: string, contentType = PLAYLIST) =>
    expectOk(await storage.uploadObject({ bucket, key, body: key, contentType }));

  const seedReprocessedVideo = async () =>
    (await seedVideo(repositories, { status: 'READY', generation: 3 })).id;

  async function seedSoftDeleted(): Promise<{ videoId: string; sourceKey: string }> {
    const { id, sourceKey } = await seedVideo(repositories, {
      status: 'DELETED',
      deletedAt: hoursAgo(2),
      idleSince: hoursAgo(2),
    });
    await put('raw', sourceKey, 'video/mp4');
    return { videoId: id, sourceKey };
  }

  beforeEach(() => {
    repositories = new InMemoryRepositories();
    storage = new InMemoryStorageClient();
  });

  it('records the purge of every older generation once', async () => {
    const videoId = await seedReprocessedVideo();

    expect(await purge()).toEqual({ purgedVideosCount: 0, purgedGenerationsCount: 2 });
    expect(await purge()).toEqual({ purgedVideosCount: 0, purgedGenerationsCount: 0 });
    expect(await purgedEvents(videoId)).toHaveLength(1);
  });

  it('records nothing and counts nothing when every purge fails, so the next run retries', async () => {
    const videoId = await seedReprocessedVideo();
    vi.spyOn(storage, 'purgePrefix').mockResolvedValue(err(storageUnavailable('purgePrefix')));
    vi.spyOn(storage, 'deleteObject').mockResolvedValue(err(storageUnavailable('deleteObject')));

    expect(await purge()).toEqual({ purgedVideosCount: 0, purgedGenerationsCount: 0 });
    expect(await purgedEvents(videoId)).toEqual([]);
  });

  it.each([2, 3])(
    'keeps only generation %i, the ready one, of a reprocessed video',
    async (current) => {
      const { id: videoId } = await seedVideo(repositories, {
        status: 'READY',
        generation: current,
      });
      const written = Array.from({ length: current }, (_, index) => index + 1).flatMap(
        (generation) => [
          masterPlaylistKey(videoId, generation),
          renditionPlaylistKey(videoId, '720p', generation),
        ]
      );
      for (const key of written) await put('public', key);

      expect((await purge()).purgedGenerationsCount).toBe(current - 1);

      expect((await publicKeys(`videos/${videoId}/`)).sort()).toEqual(
        [masterPlaylistKey(videoId, current), renditionPlaylistKey(videoId, '720p', current)].sort()
      );

      expect((await purge()).purgedGenerationsCount).toBe(0);
    }
  );

  it('purges no prefix a generation never wrote', async () => {
    const { id: videoId } = await seedVideo(repositories, { status: 'READY', generation: 3 });
    const purgePrefix = vi.spyOn(storage, 'purgePrefix');

    await purge();

    expect(purgePrefix.mock.calls.map(([, prefix]) => prefix)).not.toContain(
      `videos/${videoId}/hls/g1/`
    );
  });

  it('purges every object of a soft-deleted video past one listing page and drops the row', async () => {
    const { videoId, sourceKey } = await seedSoftDeleted();
    const segmentCount = 1050;
    for (let i = 1; i <= segmentCount; i += 1) {
      await put('public', `videos/${videoId}/hls/720p/seg_${String(i).padStart(5, '0')}.ts`);
    }
    await put('public', `videos/${videoId}/hls/master.m3u8`);
    expect(await publicKeys(`videos/${videoId}/`)).toHaveLength(segmentCount + 1);

    expect((await purge()).purgedVideosCount).toBe(1);

    expect(expectOk(await storage.headObject('raw', sourceKey))).toBeNull();
    expect(await publicKeys(`videos/${videoId}/`)).toHaveLength(0);
    expect(expectOk(await repositories.videos.findById(videoId))).toBeNull();
  });

  it('removes the evidence frames and fingerprints of a deleted video, and keeps those of a rejected one', async () => {
    const { videoId } = await seedSoftDeleted();
    const rejected = await seedVideo(repositories, { status: 'REJECTED' });
    for (const id of [videoId, rejected.id]) {
      await put('raw', `evidence/${id}/frame-0.jpg`, 'image/jpeg');
      expectOk(await repositories.fingerprints.storeFrames(id, [{ idx: 0, hash: 9n }]));
    }

    await purge();

    expect(expectOk(await storage.headObject('raw', `evidence/${videoId}/frame-0.jpg`))).toBeNull();
    const hits = expectOk(
      await repositories.fingerprints.findFramesSharingBand([9n], uuidv7(), LOOKUP)
    );
    expect(hits.map((hit) => hit.videoId)).toEqual([rejected.id]);
  });

  it('purges the broadcast a soft-deleted live archive was recorded under', async () => {
    const channel = expectOk(
      await repositories.channels.create({ userId: uuidv7(), handle: 'live', displayName: 'Live' })
    );
    const [streamId, videoId] = [uuidv7(), uuidv7()];
    const seed = { id: streamId, streamKey: 'key', overlayToken: 'o', controlToken: 'c' };
    expectOk(await repositories.liveStreams.ensureIdle(channel.id, seed));
    expectOk(
      await repositories.liveStreams.goLive({
        streamId,
        video: {
          id: videoId,
          ownerId: channel.userId,
          channelId: channel.id,
          sourceKey: `live/${streamId}/`,
        },
        startedAt: hoursAgo(3),
        outbox: [],
      })
    );
    expectOk(await repositories.videos.transition({ videoId, edge: 'finalizeLive' }));
    expectOk(
      await repositories.videos.transition({
        videoId,
        edge: 'delete',
        patch: { deletedAt: hoursAgo(2) },
      })
    );
    await put('public', `live/${streamId}/0/0.m4s`);

    expect((await purge()).purgedVideosCount).toBe(1);
    expect(await publicKeys(`live/${streamId}/`)).toEqual([]);
  });

  it('keeps the soft-deleted row when the public purge fails, so the next run retries', async () => {
    const { videoId } = await seedSoftDeleted();
    const purgePrefix = storage.purgePrefix.bind(storage);
    vi.spyOn(storage, 'purgePrefix').mockImplementation((bucket, prefix) =>
      bucket === 'public'
        ? Promise.resolve(err(storageUnavailable('purgePrefix', '503 Service Unavailable')))
        : purgePrefix(bucket, prefix)
    );

    expect((await purge()).purgedVideosCount).toBe(0);
    expect(expectOk(await repositories.videos.findById(videoId))?.status).toBe('DELETED');
  });

  it('hard-deletes a soft-deleted video exactly once when two purges race', async () => {
    const { videoId } = await seedSoftDeleted();

    const [first, second] = await Promise.all([purge(), purge()]);

    expect(first.purgedVideosCount + second.purgedVideosCount).toBe(1);
    expect(expectOk(await repositories.videos.findById(videoId))).toBeNull();
  });

  it('turns every link into a hard-deleted video broken', async () => {
    const { videoId } = await seedSoftDeleted();
    const source = await seedVideo(repositories, { status: 'READY' });
    const link = {
      id: uuidv7(),
      source: { type: 'video' as const, id: source.id },
      target: { type: 'video' as const, id: videoId },
      params: { relation: 'related' as const },
      anchors: NO_ANCHORS,
      status: 'active' as const,
      sourceChannelId: uuidv7(),
      targetChannelId: uuidv7(),
      origin: 'creator' as const,
      createdBy: null,
      decidedBy: null,
      createdAt: new Date(),
    };
    expectOk(await repositories.contentLinks.insertGuarded(link, () => ok(undefined)));

    await purge();

    expect(expectOk(await repositories.contentLinks.findById(link.id))).toMatchObject({
      status: 'broken',
    });
  });

  it.each([
    ['keeps user events inside their retention', 7, 1],
    ['prunes user events past it', -1, 0],
  ])('%s', async (_label, userEventRetentionDays, left) => {
    const userId = uuidv7();
    const kept = expectOk(
      await repositories.userEvents.append({ userId, ...videoStatusChanged(uuidv7(), 'READY') })
    );

    await purge({ userEventRetentionDays });

    expect(expectOk(await repositories.userEvents.listFrom(userId, kept.id, 10))).toHaveLength(
      left
    );
  });

  it.each([
    ['keeps notifications inside their retention', 90, 1],
    ['prunes notifications past it', -1, 0],
  ])('notifications: %s', async (_label, notificationRetentionDays, left) => {
    const userId = uuidv7();
    expectOk(
      await repositories.notifications.record({
        userId,
        kind: 'processing',
        actorChannelId: null,
        videoId: uuidv7(),
        commentId: null,
        groupKey: null,
        payload: { actor: null, videoTitle: null, excerpt: null, outcome: 'ready' },
      })
    );

    await purge({ notificationRetentionDays });

    expect(
      expectOk(await repositories.notifications.list(userId, { filter: 'all', limit: 10 }))
    ).toHaveLength(left);
  });
});
