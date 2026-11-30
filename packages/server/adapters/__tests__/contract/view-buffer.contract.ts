import { randomUUID } from 'node:crypto';
import { expectOk } from '@kit/testing/result';
import type { PlaybackWatch, ViewBufferPort, ViewEvent } from '@vp/core/ports';
import type { ViewBatch, ViewCount } from '@vp/domain';
import { describeViewBufferAccessContract } from './view-buffer-access.contract';
import { describeViewBufferContentLinkContract } from './view-buffer-content-links.contract';
import { describeViewBufferDeviceContract } from './view-buffer-device.contract';
import { describeViewBufferPlaylistContract } from './view-buffer-playlists.contract';
import { describeViewBufferRetentionContract } from './view-buffer-retention.contract';

export interface ViewBufferSubject {
  readonly buffer: ViewBufferPort;
  close(): Promise<void>;
}

export type MakeViewBufferSubject = () => Promise<ViewBufferSubject>;

const DAY = '2026-03-10';
const NEXT_DAY = '2026-03-11';
const HOUR = '2026-03-10T13:00:00.000Z';
const NEXT_HOUR = '2026-03-10T14:00:00.000Z';

export function describeViewBufferContract(makeSubject: MakeViewBufferSubject): void {
  describe('ViewBuffer contract', () => {
    let subject: ViewBufferSubject;
    let buffer: ViewBufferPort;
    let videoId: string;

    beforeAll(async () => {
      subject = await makeSubject();
      buffer = subject.buffer;
    });

    afterAll(async () => {
      await subject.close();
    });

    const drainBatch = async (): Promise<ViewBatch | null> => {
      const batch = expectOk(await buffer.snapshot(randomUUID()));
      if (batch) expectOk(await buffer.release(batch.batchId));
      return batch;
    };

    const drain = async (): Promise<readonly ViewCount[]> => (await drainBatch())?.counts ?? [];

    /**
     * Redis dedups viewers in a HyperLogLog, which can take a random new id for one it holds
     * (about 1 in 16,000 a pair): fixed ids hash the same on every run, so a count never wavers.
     */
    let viewers = 0;
    const nextViewer = () => `viewer-${++viewers}`;

    beforeEach(async () => {
      videoId = randomUUID();
      viewers = 0;
      await drain();
      await drain();
    });

    const view = (overrides: Partial<ViewEvent> = {}): ViewEvent => ({
      videoId,
      viewerId: nextViewer(),
      viewDate: DAY,
      viewHour: HOUR,
      ...overrides,
    });

    it('counts a viewer once per video and day', async () => {
      const viewerId = nextViewer();

      expect(expectOk(await buffer.record(view({ viewerId })))).toBe('counted');
      expect(expectOk(await buffer.record(view({ viewerId })))).toBe('duplicate');

      expect(await drain()).toEqual([{ videoId, viewDate: DAY, views: 1, watchSeconds: 0 }]);
    });

    it('counts the same viewer again on another day', async () => {
      const viewerId = nextViewer();
      expectOk(await buffer.record(view({ viewerId })));

      expect(expectOk(await buffer.record(view({ viewerId, viewDate: NEXT_DAY })))).toBe('counted');
    });

    it('sums distinct viewers of one video and day into one count', async () => {
      for (let viewers = 0; viewers < 3; viewers++) expectOk(await buffer.record(view()));

      expect(await drain()).toEqual([{ videoId, viewDate: DAY, views: 3, watchSeconds: 0 }]);
    });

    it('counts each viewer in the hour the view was counted in, duplicates left out', async () => {
      const viewerId = nextViewer();
      expectOk(await buffer.record(view({ viewerId })));
      expectOk(await buffer.record(view({ viewerId, viewHour: NEXT_HOUR })));
      expectOk(await buffer.record(view()));
      expectOk(await buffer.record(view({ viewHour: NEXT_HOUR })));

      expect((await drainBatch())?.hourly).toEqual(
        expect.arrayContaining([
          { videoId, viewHour: HOUR, views: 2 },
          { videoId, viewHour: NEXT_HOUR, views: 1 },
        ])
      );
    });

    it('snapshots nothing when nothing is buffered', async () => {
      expect(expectOk(await buffer.snapshot(randomUUID()))).toBeNull();
    });

    it('hands back the unreleased batch, and keeps later views for the batch after it', async () => {
      const first = randomUUID();
      expectOk(await buffer.record(view()));
      expectOk(await buffer.snapshot(first));
      expectOk(await buffer.record(view()));

      const retried = expectOk(await buffer.snapshot(randomUUID()));
      expectOk(await buffer.release(first));
      const next = expectOk(await buffer.snapshot(randomUUID()));

      expect(retried).toEqual({
        batchId: first,
        counts: [expect.objectContaining({ views: 1 })],
        retention: [],
        hourly: [{ videoId, viewHour: HOUR, views: 1 }],
        devices: [],
        shareLinks: [],
        experiments: [],
        playlists: [],
        contentLinks: [],
      });
      expect(next?.batchId).not.toBe(first);
      expect(next?.counts).toEqual([expect.objectContaining({ videoId, views: 1 })]);
    });

    it('ignores the release of a batch that is not the pending one', async () => {
      const pending = randomUUID();
      expectOk(await buffer.record(view()));
      expectOk(await buffer.snapshot(pending));

      expectOk(await buffer.release(randomUUID()));

      expect(expectOk(await buffer.snapshot(randomUUID()))?.batchId).toBe(pending);
    });

    it('records many views at once against the same dedup, outcomes in input order', async () => {
      const seen = view();
      expectOk(await buffer.record(seen));

      const outcomes = expectOk(
        await buffer.recordAll([
          view({ viewerId: seen.viewerId }),
          view(),
          view({ viewDate: NEXT_DAY }),
        ])
      );

      expect(outcomes).toEqual(['duplicate', 'counted', 'counted']);
      expect(await drain()).toEqual(
        expect.arrayContaining([
          { videoId, viewDate: DAY, views: 2, watchSeconds: 0 },
          { videoId, viewDate: NEXT_DAY, views: 1, watchSeconds: 0 },
        ])
      );
    });

    it('records an empty set of views as nothing', async () => {
      expect(expectOk(await buffer.recordAll([]))).toEqual([]);
      expect(await drain()).toEqual([]);
    });

    describe('playback', () => {
      const playback = (overrides: Partial<PlaybackWatch> = {}): PlaybackWatch => ({
        videoId,
        sessionId: nextViewer(),
        viewDate: DAY,
        viewHour: HOUR,
        device: 'desktop',
        watchedSeconds: 3,
        requiredSeconds: 5,
        shareLinkId: null,
        experiment: null,
        ...overrides,
      });

      const play = async (event: PlaybackWatch) => expectOk(await buffer.recordPlayback(event));

      it('adds every second played to the day, and counts the view once the session reaches the minimum', async () => {
        const event = playback();

        expect(await play(event)).toBe('pending');
        expect(await play(event)).toBe('counted');
        expect(await play({ ...event, watchedSeconds: 30 })).toBe('pending');

        expect(await drainBatch()).toMatchObject({
          counts: [{ videoId, viewDate: DAY, views: 1, watchSeconds: 36 }],
          hourly: [{ videoId, viewHour: HOUR, views: 1 }],
        });
      });

      it('keeps the watch time of a session that never reaches the minimum, with no view', async () => {
        expect(await play(playback({ watchedSeconds: 2 }))).toBe('pending');

        expect(await drainBatch()).toMatchObject({
          counts: [{ videoId, viewDate: DAY, views: 0, watchSeconds: 2 }],
          hourly: [],
        });
      });

      it('adds up fractions of a second across events instead of rounding each one', async () => {
        const event = playback({ watchedSeconds: 0.6, requiredSeconds: 100 });

        for (let events = 0; events < 5; events++) await play(event);

        expect(await drain()).toEqual([{ videoId, viewDate: DAY, views: 0, watchSeconds: 3 }]);
      });

      it('shares the dedup of a view recorded for the same viewer the same day', async () => {
        const event = playback({ watchedSeconds: 6 });
        expectOk(await buffer.record(view({ viewerId: event.sessionId })));

        expect(await play(event)).toBe('duplicate');

        expect(await drain()).toEqual([{ videoId, viewDate: DAY, views: 1, watchSeconds: 6 }]);
      });

      it('counts two sessions as two views and sums their watch time', async () => {
        await play(playback({ watchedSeconds: 10 }));
        await play(playback({ watchedSeconds: 20 }));

        expect(await drain()).toEqual([{ videoId, viewDate: DAY, views: 2, watchSeconds: 30 }]);
      });
    });
  });

  describeViewBufferRetentionContract(makeSubject);
  describeViewBufferDeviceContract(makeSubject);
  describeViewBufferAccessContract(makeSubject);
  describeViewBufferPlaylistContract(makeSubject);
  describeViewBufferContentLinkContract(makeSubject);
}
