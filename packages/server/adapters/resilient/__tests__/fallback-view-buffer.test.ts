import { CircuitBreaker } from '@kit/concurrency';
import { type Result, err } from '@kit/result';
import { expectOk } from '@kit/testing/result';
import type { ViewEvent, ViewRecordOutcome } from '@vp/core/ports';
import { type CacheUnavailable, cacheUnavailable } from '@vp/errors';
import { type PipelineMetrics, createPipelineMetrics } from '@vp/pipeline-metrics';
import { InMemoryViewBuffer } from '../../in-memory/in-memory-view-buffer';
import { FallbackViewBuffer } from '../fallback-view-buffer';

class FlakyBuffer extends InMemoryViewBuffer {
  down = false;
  readonly failing: boolean[] = [];

  override async recordAll(
    views: readonly ViewEvent[]
  ): Promise<Result<ViewRecordOutcome[], CacheUnavailable>> {
    const fails = this.failing.shift() ?? this.down;
    return fails ? err(cacheUnavailable('recordViews')) : super.recordAll(views);
  }
}

const DAY = '2026-03-10';
const HOUR = '2026-03-10T13:00:00.000Z';

describe('FallbackViewBuffer', () => {
  let now: number;
  let primary: FlakyBuffer;
  let metrics: PipelineMetrics;
  let buffer: FallbackViewBuffer;
  let viewers: number;

  beforeEach(() => {
    now = 0;
    viewers = 0;
    primary = new FlakyBuffer();
    metrics = createPipelineMetrics();
    buffer = new FallbackViewBuffer({
      primary,
      breaker: new CircuitBreaker({ failureThreshold: 2, cooldownMs: 1_000, now: () => now }),
      capacity: 3,
      metrics,
    });
  });

  const view = (viewerId = `viewer-${++viewers}`): ViewEvent => ({
    videoId: 'video-1',
    viewerId,
    viewDate: DAY,
    viewHour: HOUR,
  });

  const record = async (event = view()) => expectOk(await buffer.record(event));

  const circuitOpen = async () => (await metrics.viewBufferCircuitOpen.get()).values[0]?.value ?? 0;

  const drained = async () => expectOk(await primary.snapshot('batch'))?.counts ?? [];

  it('records through the primary while it answers', async () => {
    expect(await record()).toBe('counted');
    expect(await drained()).toEqual([
      { videoId: 'video-1', viewDate: DAY, views: 1, watchSeconds: 0 },
    ]);
  });

  it('holds views in process while the primary is down, and never fails the beacon', async () => {
    primary.down = true;
    const repeat = view();

    expect([await record(repeat), await record(repeat), await record()]).toEqual([
      'deferred',
      'duplicate',
      'deferred',
    ]);
  });

  it('opens the circuit after the threshold, so the primary is not asked until the cooldown', async () => {
    primary.down = true;
    await record();
    await record();
    primary.down = false;

    expect(await record()).toBe('deferred');
    expect(await circuitOpen()).toBe(1);
  });

  it('hands the held views to the primary once a trial call reaches it', async () => {
    primary.down = true;
    await record();
    await record();
    primary.down = false;
    now = 1_000;

    expect(await record()).toBe('counted');
    expect(await circuitOpen()).toBe(0);
    expect(await drained()).toEqual([
      { videoId: 'video-1', viewDate: DAY, views: 3, watchSeconds: 0 },
    ]);
  });

  it('keeps the held views when the hand-back fails, for the next call to retry', async () => {
    primary.down = true;
    await record();
    primary.down = false;
    primary.failing.push(false, true);
    await record();

    await record();

    expect(await drained()).toEqual([
      { videoId: 'video-1', viewDate: DAY, views: 3, watchSeconds: 0 },
    ]);
  });

  it('drops a view once the hold is full, still answering the beacon', async () => {
    primary.down = true;
    for (let i = 0; i < 3; i++) await record();

    expect(await record()).toBe('dropped');
  });

  it('records retention, playback, link opens, test and playlist events through the primary alone', async () => {
    expectOk(await buffer.recordRetention({ videoId: 'video-1', sessionId: 's1', percent: 5 }));
    expect(
      expectOk(
        await buffer.recordPlayback({
          videoId: 'video-1',
          sessionId: 's1',
          viewDate: DAY,
          viewHour: HOUR,
          device: 'tablet',
          watchedSeconds: 9,
          requiredSeconds: 5,
          shareLinkId: null,
          experiment: null,
        })
      )
    ).toBe('counted');
    expect(
      expectOk(
        await buffer.recordShareLinkOpen({
          targetId: 'video-1',
          linkId: 'link-1',
          viewerKey: 'viewer-1',
          viewDate: DAY,
        })
      )
    ).toBe('counted');
    expectOk(
      await buffer.recordExperimentEvents([
        {
          videoId: 'video-1',
          experimentId: 'exp-1',
          variantId: 'b',
          viewDate: DAY,
          measure: 'impressions',
        },
      ])
    );
    expectOk(
      await buffer.recordPlaylistOpen({
        playlistId: 'list-1',
        viewerKey: 'viewer-1',
        viewDate: DAY,
      })
    );
    expectOk(
      await buffer.recordPlaylistEvents([{ measure: 'forks', playlistId: 'list-1', viewDate: DAY }])
    );
    expectOk(
      await buffer.recordContentLinkEvents([
        { linkId: 'link-2', viewDate: DAY, measure: 'clicks', amount: 1 },
      ])
    );

    expect(expectOk(await primary.snapshot('batch'))).toMatchObject({
      counts: [{ views: 1, watchSeconds: 9 }],
      devices: [{ device: 'tablet', views: 1 }],
      shareLinks: [{ linkId: 'link-1', viewDate: DAY, opens: 1 }],
      experiments: [{ experimentId: 'exp-1', variantId: 'b', impressions: 1 }],
      retention: [{ percent: 0 }, { percent: 5 }],
      playlists: [{ playlistId: 'list-1', viewDate: DAY, opens: 1, forks: 1 }],
      contentLinks: [{ linkId: 'link-2', viewDate: DAY, clicks: 1 }],
    });
  });

  it('drains through the primary alone', async () => {
    await record();

    const batch = expectOk(await buffer.snapshot('batch-1'));
    expectOk(await buffer.release('batch-1'));

    expect(batch?.batchId).toBe('batch-1');
    expect(expectOk(await primary.snapshot('batch-2'))).toBeNull();
  });

  it('does not count again a viewer it held once the hold is handed back', async () => {
    const heldViewer = view();
    primary.down = true;
    await record(heldViewer);
    primary.down = false;
    await record();

    expect(await record(heldViewer)).toBe('duplicate');
    expect(await drained()).toEqual([
      { videoId: 'video-1', viewDate: DAY, views: 2, watchSeconds: 0 },
    ]);
  });

  it('holds a whole set of views when the primary cannot take them', async () => {
    primary.down = true;

    expect(expectOk(await buffer.recordAll([view(), view()]))).toEqual(['deferred', 'deferred']);
  });
});
