import type { DatabaseUnavailable } from '@kit/errors';
import type { Result } from '@kit/result';
import { expectOk } from '@kit/testing/result';
import type { VideoRecord, VideoRepository, VideoWithDetails } from '@vp/core/repositories';
import * as schema from '@vp/db';
import type { VideoStatus } from '@vp/domain';
import {
  HOUR_MS,
  OTHER_OWNER_ID,
  OWNER_CHANNEL_ID,
  OWNER_ID,
  VIDEO_IDS,
  idsOf,
  publicVideo,
  seedOwners,
} from './fixtures';
import { SHARED_MILLISECOND, walkByCreatedAt } from './keyset-walk';
import type { MakeRepositoriesSubject, RepositoriesSubject } from './subjects';
import type { VideoContractContext } from './video-contract-context';
import { describeVideoFeedContract } from './video-feed.contract';
import { describeVideoLifecycleContract } from './video-lifecycle.contract';

export function describeVideoRepositoryContract(makeSubject: MakeRepositoriesSubject): void {
  describe('VideoRepository contract', () => {
    let subject: RepositoriesSubject;
    let videos: VideoRepository;
    const ctx: VideoContractContext = {
      get subject() {
        return subject;
      },
      get videos() {
        return videos;
      },
    };

    beforeAll(async () => {
      subject = await makeSubject();
    });

    afterAll(async () => {
      await subject.close();
    });

    beforeEach(async () => {
      await subject.reset();
      videos = subject.repositories.videos;
      await seedOwners(subject.repositories);
    });

    describe('create and read', () => {
      it('round-trips a created video through findById', async () => {
        const created = expectOk(
          await videos.create(
            publicVideo({ id: VIDEO_IDS.a, title: 'Round trip', status: 'UPLOADING' })
          )
        );
        const found = expectOk(await videos.findById(VIDEO_IDS.a));

        expect(found).not.toBeNull();
        expect(found?.ownerId).toBe(OWNER_ID);
        expect(found?.title).toBe('Round trip');
        expect(found?.status).toBe('UPLOADING');
        expect(found?.visibility).toBe('public');
        expect(found?.version).toBe(created.version);
      });

      it('writes the audit row it is handed with the video', async () => {
        const uploaded = {
          channelId: OWNER_CHANNEL_ID,
          actorUserId: OWNER_ID,
          action: 'video.uploaded',
          targetType: 'video',
          targetId: VIDEO_IDS.a,
          meta: {},
        } as const;

        expectOk(await videos.create(publicVideo({ id: VIDEO_IDS.a }), uploaded));

        const audit = expectOk(
          await subject.repositories.channelAudit.list(OWNER_CHANNEL_ID, { cursor: null, limit: 5 })
        );
        expect(audit).toEqual([expect.objectContaining(uploaded)]);
      });

      it('exposes the video with its details', async () => {
        expectOk(await videos.create(publicVideo({ id: VIDEO_IDS.a })));
        const details = expectOk(await videos.findWithDetails(VIDEO_IDS.a));

        expect(details?.video.id).toBe(VIDEO_IDS.a);
        expect(details?.renditions).toEqual([]);
        expect(details?.steps).toEqual([]);
        expect(details?.liveStreamId).toBeNull();
      });

      it.each<{
        name: string;
        read: (
          r: VideoRepository
        ) => Promise<Result<VideoRecord | VideoWithDetails | null, DatabaseUnavailable>>;
      }>([
        { name: 'findById', read: (r) => r.findById(VIDEO_IDS.f) },
        { name: 'findWithDetails', read: (r) => r.findWithDetails(VIDEO_IDS.f) },
      ])('answers ok(null) from $name for an unknown id', async ({ read }) => {
        expect(expectOk(await read(videos))).toBeNull();
      });
    });

    describe('listReadyAfter', () => {
      it('answers only the listed videos ready after the cutoff, in one read', async () => {
        const cutoff = new Date(Date.now() - 48 * HOUR_MS);
        await videos.create(
          publicVideo({ id: VIDEO_IDS.a, readyAt: new Date(Date.now() - HOUR_MS) })
        );
        await videos.create(publicVideo({ id: VIDEO_IDS.b, readyAt: cutoff }));
        await videos.create(publicVideo({ id: VIDEO_IDS.c, status: 'UPLOADING' }));
        await videos.create(
          publicVideo({ id: VIDEO_IDS.d, readyAt: new Date(Date.now() - HOUR_MS) })
        );

        const found = expectOk(
          await videos.listReadyAfter([VIDEO_IDS.a, VIDEO_IDS.b, VIDEO_IDS.c, VIDEO_IDS.e], cutoff)
        );

        expect(idsOf(found)).toEqual([VIDEO_IDS.a]);
      });

      it('answers nothing for no ids', async () => {
        expect(expectOk(await videos.listReadyAfter([], new Date(0)))).toEqual([]);
      });
    });

    describe('listByOwner', () => {
      beforeEach(async () => {
        const now = Date.now();
        await subject.seedVideo(publicVideo({ id: VIDEO_IDS.a }), new Date(now - 1 * HOUR_MS));
        await subject.seedVideo(
          publicVideo({ id: VIDEO_IDS.b, status: 'PROCESSING' }),
          new Date(now - 2 * HOUR_MS)
        );
        await subject.seedVideo(
          publicVideo({ id: VIDEO_IDS.c, ownerId: OTHER_OWNER_ID }),
          new Date(now - 3 * HOUR_MS)
        );
      });

      it.each<{ scenario: string; status?: VideoStatus; expected: string[] }>([
        {
          scenario: 'returns only the owner rows, newest first',
          expected: [VIDEO_IDS.a, VIDEO_IDS.b],
        },
        { scenario: 'filters by status', status: 'PROCESSING', expected: [VIDEO_IDS.b] },
      ])('$scenario', async ({ status, expected }) => {
        const rows = expectOk(await videos.listByOwner({ ownerId: OWNER_ID, limit: 10, status }));
        expect(idsOf(rows)).toEqual(expected);
      });

      it('walks on from a cursor through videos created within one millisecond', async () => {
        const tied = [VIDEO_IDS.d, VIDEO_IDS.e, VIDEO_IDS.f];
        for (const id of tied) await subject.seedVideo(publicVideo({ id }), SHARED_MILLISECOND);
        await subject.spreadAcrossMicroseconds({
          stamp: schema.videos.createdAt,
          key: schema.videos.id,
          ids: tied,
          at: SHARED_MILLISECOND,
        });

        const served = await walkByCreatedAt(async (cursor) =>
          expectOk(await videos.listByOwner({ ownerId: OWNER_ID, cursor, limit: 1 }))
        );

        expect(served.sort()).toEqual([VIDEO_IDS.a, VIDEO_IDS.b, ...tied].sort());
      });
    });

    describe('counters', () => {
      it('counts videos by status', async () => {
        expectOk(await videos.create(publicVideo({ id: VIDEO_IDS.a, status: 'READY' })));
        expectOk(await videos.create(publicVideo({ id: VIDEO_IDS.b, status: 'READY' })));
        expectOk(await videos.create(publicVideo({ id: VIDEO_IDS.c, status: 'PROCESSING' })));

        expect(expectOk(await videos.countByStatus())).toMatchObject({ READY: 2, PROCESSING: 1 });
      });

      it('counts only the in-flight videos of one owner', async () => {
        expectOk(await videos.create(publicVideo({ id: VIDEO_IDS.a, status: 'PROCESSING' })));
        expectOk(await videos.create(publicVideo({ id: VIDEO_IDS.b, status: 'PROBING' })));
        expectOk(await videos.create(publicVideo({ id: VIDEO_IDS.c, status: 'READY' })));
        expectOk(
          await videos.create(
            publicVideo({ id: VIDEO_IDS.d, ownerId: OTHER_OWNER_ID, status: 'PROCESSING' })
          )
        );

        expect(expectOk(await videos.countInFlightByOwner(OWNER_ID))).toBe(2);
      });

      it('persists reaction counters', async () => {
        expectOk(await videos.create(publicVideo({ id: VIDEO_IDS.a })));
        expectOk(await videos.updateReactionCounters(VIDEO_IDS.a, 7, 2));

        const found = expectOk(await videos.findById(VIDEO_IDS.a));
        expect(found?.likesCount).toBe(7);
        expect(found?.dislikesCount).toBe(2);
      });
    });

    describeVideoFeedContract(ctx);
    describeVideoLifecycleContract(ctx);
  });
}
