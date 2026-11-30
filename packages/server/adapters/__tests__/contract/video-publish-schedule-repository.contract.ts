import { expectOk } from '@kit/testing/result';
import type { VideoPublishScheduleRepository } from '@vp/core/repositories';
import { PUBLISH_CLAIM_TTL_MS } from '@vp/domain';
import { OWNER_ID, VIDEO_IDS, publicVideo, seedOwners } from './fixtures';
import type { MakeRepositoriesSubject, RepositoriesSubject } from './subjects';

const DUE = new Date('2026-06-01T12:00:00.000Z');
const NOW = new Date(DUE.getTime() + 1000);
const LATER = new Date(DUE.getTime() + 3_600_000);

export function describeVideoPublishScheduleRepositoryContract(
  makeSubject: MakeRepositoriesSubject
): void {
  describe('VideoPublishScheduleRepository contract', () => {
    let subject: RepositoriesSubject;
    let schedules: VideoPublishScheduleRepository;

    const schedule = (videoId: string, publishAt = DUE) =>
      schedules.set({ videoId, publishAt, targetVisibility: 'public', createdBy: OWNER_ID });

    const statusOf = async (videoId: string) => {
      const [found] = expectOk(await schedules.findByVideoIds([videoId]));
      return found && { status: found.status, reason: found.failureReason };
    };

    const notifications = async () => {
      const rows = expectOk(await subject.repositories.outbox.claimBatch(50));
      return rows.flatMap((row) =>
        row.kind === 'notification' && row.payload.type === 'queue'
          ? [row.payload.job.opts.jobId]
          : []
      );
    };

    beforeAll(async () => {
      subject = await makeSubject();
    });

    afterAll(async () => {
      await subject.close();
    });

    beforeEach(async () => {
      await subject.reset();
      await seedOwners(subject.repositories);
      await subject.seedVideo(publicVideo({ id: VIDEO_IDS.a, visibility: 'private' }));
      await subject.seedVideo(publicVideo({ id: VIDEO_IDS.b, visibility: 'private' }));
      schedules = subject.repositories.videoPublishSchedules;
    });

    it('creates a schedule, then replaces its time', async () => {
      expectOk(await schedule(VIDEO_IDS.a));
      const changed = expectOk(await schedule(VIDEO_IDS.a, LATER));

      expect(changed).toMatchObject({ publishAt: LATER, status: 'pending', createdBy: OWNER_ID });
      expect(expectOk(await schedules.findByVideoIds([VIDEO_IDS.a, VIDEO_IDS.b]))).toHaveLength(1);
    });

    it('claims a due schedule once, however often it is asked', async () => {
      expectOk(await schedule(VIDEO_IDS.a));
      expectOk(await schedule(VIDEO_IDS.b, LATER));

      const [first, second] = await Promise.all([
        schedules.claimDue(NOW, 10),
        schedules.claimDue(NOW, 10),
      ]);

      const claimed = [...expectOk(first), ...expectOk(second)].map(({ videoId }) => videoId);
      expect(claimed).toEqual([VIDEO_IDS.a]);
      expect(await statusOf(VIDEO_IDS.a)).toEqual({ status: 'publishing', reason: null });
    });

    it('claims again a schedule whose claim outlived its lease', async () => {
      expectOk(await schedule(VIDEO_IDS.a));
      expectOk(await schedules.claimDue(NOW, 10));

      const stillHeld = expectOk(await schedules.claimDue(new Date(NOW.getTime() + 1000), 10));
      const reclaimed = expectOk(
        await schedules.claimDue(new Date(NOW.getTime() + PUBLISH_CLAIM_TTL_MS + 1), 10)
      );

      expect(stillHeld).toEqual([]);
      expect(reclaimed.map(({ videoId }) => videoId)).toEqual([VIDEO_IDS.a]);
    });

    it.each([
      { resolution: { status: 'published' }, reason: null, jobs: ['scheduled'] },
      { resolution: { status: 'skipped' }, reason: null, jobs: [] },
      {
        resolution: { status: 'failed', reason: 'screening_held' },
        reason: 'screening_held',
        jobs: ['schedule_failed'],
      },
    ] as const)(
      'resolves a held claim as $resolution.status, telling the owner $jobs',
      async ({ resolution, reason, jobs }) => {
        expectOk(await schedule(VIDEO_IDS.a));
        await notifications();
        const [claimed] = expectOk(await schedules.claimDue(NOW, 10));
        const claimedAt = claimed?.claimedAt ?? NOW;

        const resolved = await schedules.resolve({ videoId: VIDEO_IDS.a, claimedAt, resolution });
        const again = await schedules.resolve({ videoId: VIDEO_IDS.a, claimedAt, resolution });

        expect([expectOk(resolved), expectOk(again)]).toEqual([true, false]);
        expect(await statusOf(VIDEO_IDS.a)).toEqual({ status: resolution.status, reason });
        expect(await notifications()).toEqual(
          jobs.map((outcome) => expect.stringContaining(`--${outcome}`))
        );
      }
    );

    it('hands a claim back to the queue, and leaves a claim it does not hold', async () => {
      expectOk(await schedule(VIDEO_IDS.a));
      expectOk(await schedules.claimDue(NOW, 10));

      expect(expectOk(await schedules.release(VIDEO_IDS.a, LATER))).toBe(false);
      expect(expectOk(await schedules.release(VIDEO_IDS.a, NOW))).toBe(true);
      expect(await statusOf(VIDEO_IDS.a)).toEqual({ status: 'pending', reason: null });
    });

    it('refuses to change or cancel a schedule while it is being published', async () => {
      expectOk(await schedule(VIDEO_IDS.a));
      expectOk(await schedules.claimDue(NOW, 10));

      expect(expectOk(await schedule(VIDEO_IDS.a, LATER))).toBeNull();
      expect(expectOk(await schedules.cancel(VIDEO_IDS.a))).toBe(false);
      expect(await statusOf(VIDEO_IDS.a)).toEqual({ status: 'publishing', reason: null });
    });

    it('cancels a waiting schedule so it is never claimed, and a missing one answers the same', async () => {
      expectOk(await schedule(VIDEO_IDS.a));

      expect(expectOk(await schedules.cancel(VIDEO_IDS.a))).toBe(true);
      expect(expectOk(await schedules.cancel(VIDEO_IDS.b))).toBe(true);
      expect(expectOk(await schedules.claimDue(NOW, 10))).toEqual([]);
      expect(await statusOf(VIDEO_IDS.a)).toEqual({ status: 'cancelled', reason: null });
    });
  });
}
