import type { CircuitBreaker } from '@kit/concurrency';
import { type Result, isOk, map, ok } from '@kit/result';
import type {
  ExperimentEvent,
  PlaybackWatch,
  PlaybackWatchOutcome,
  ContentLinkBufferEvent,
  PlaylistBufferEvent,
  PlaylistOpen,
  RetentionMilestone,
  ShareLinkOpen,
  ViewBufferPort,
  ViewEvent,
  ViewRecordOutcome,
} from '@vp/core/ports';
import type { ViewBatch } from '@vp/domain';
import type { CacheUnavailable } from '@vp/errors';
import type { PipelineMetrics } from '@vp/pipeline-metrics';
import { HeldViews } from './held-views';

export interface FallbackViewBufferConfig {
  primary: ViewBufferPort;
  breaker: CircuitBreaker;
  capacity: number;
  metrics: PipelineMetrics;
}

/**
 * Keeps accepting beacons while the primary buffer is unreachable. Views are held in process,
 * deduplicated per viewer as the primary would, and handed to the primary on the first call that
 * reaches it again. A process that stops while Redis is down loses what it held; `capacity` bounds
 * the memory that costs, and a view past it is dropped rather than failing the request.
 *
 * Draining is the flush's job and has a retry of its own, so `snapshot` and `release` go straight
 * to the primary. A retention step, a playback event's watch time, a share link open, a test
 * impression, a playlist event and a link event are statistics, not counts: while the primary is down they are not held.
 */
export class FallbackViewBuffer implements ViewBufferPort {
  private readonly primary: ViewBufferPort;
  private readonly breaker: CircuitBreaker;
  private readonly metrics: PipelineMetrics;
  private readonly held: HeldViews;

  constructor(config: FallbackViewBufferConfig) {
    this.primary = config.primary;
    this.breaker = config.breaker;
    this.metrics = config.metrics;
    this.held = new HeldViews(config.capacity);
  }

  async record(view: ViewEvent): Promise<Result<ViewRecordOutcome, CacheUnavailable>> {
    return map(await this.recordAll([view]), ([outcome]) => outcome ?? 'dropped');
  }

  async recordAll(
    views: readonly ViewEvent[]
  ): Promise<Result<ViewRecordOutcome[], CacheUnavailable>> {
    if (this.breaker.allows()) {
      const recorded = await this.primary.recordAll(views);
      if (isOk(recorded)) {
        this.succeeded();
        await this.handBack();
        return recorded;
      }
      this.failed();
    }
    return ok(views.map((view) => this.held.record(view)));
  }

  async recordPlayback(
    playback: PlaybackWatch
  ): Promise<Result<PlaybackWatchOutcome, CacheUnavailable>> {
    return this.primary.recordPlayback(playback);
  }

  async snapshot(batchId: string): Promise<Result<ViewBatch | null, CacheUnavailable>> {
    return this.primary.snapshot(batchId);
  }

  async release(batchId: string): Promise<Result<void, CacheUnavailable>> {
    return this.primary.release(batchId);
  }

  async recordRetention(milestone: RetentionMilestone): Promise<Result<void, CacheUnavailable>> {
    return this.primary.recordRetention(milestone);
  }

  async recordShareLinkOpen(
    open: ShareLinkOpen
  ): Promise<Result<ViewRecordOutcome, CacheUnavailable>> {
    return this.primary.recordShareLinkOpen(open);
  }

  async recordExperimentEvents(
    events: readonly ExperimentEvent[]
  ): Promise<Result<void, CacheUnavailable>> {
    return this.primary.recordExperimentEvents(events);
  }

  async recordPlaylistOpen(
    open: PlaylistOpen
  ): Promise<Result<ViewRecordOutcome, CacheUnavailable>> {
    return this.primary.recordPlaylistOpen(open);
  }

  async recordPlaylistEvents(
    events: readonly PlaylistBufferEvent[]
  ): Promise<Result<void, CacheUnavailable>> {
    return this.primary.recordPlaylistEvents(events);
  }

  async recordContentLinkEvents(
    events: readonly ContentLinkBufferEvent[]
  ): Promise<Result<void, CacheUnavailable>> {
    return this.primary.recordContentLinkEvents(events);
  }

  private async handBack(): Promise<void> {
    const views = this.held.drain();
    if (views.length === 0) return;

    const replayed = await this.primary.recordAll(views);
    if (isOk(replayed)) return;
    this.held.restore(views);
    this.failed();
  }

  private succeeded(): void {
    this.breaker.recordSuccess();
    this.metrics.viewBufferCircuitOpen.set(0);
  }

  private failed(): void {
    this.breaker.recordFailure();
    this.metrics.viewBufferCircuitOpen.set(this.breaker.state() === 'open' ? 1 : 0);
  }
}
