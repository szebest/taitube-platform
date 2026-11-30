import type { Logger } from '@kit/logger';
import type { CacheClient, FlowProducerPort, JobQueue } from '@kit/ports';
import { MS_PER_SECOND } from '@kit/primitives/time';
import { type Result, assertNever, isErr, map, ok } from '@kit/result';
import type { OutboxPayload, Repositories } from '@vp/core/repositories';
import type { CacheUnavailable, DatabaseUnavailable, QueueUnavailable } from '@vp/error-codes';
import type { PipelineMetrics } from '@vp/pipeline-metrics';
import type { Every, Repeating } from '../../heartbeat';

export interface OutboxRelayOptions {
  repositories: Repositories;
  getQueue: (name: string) => JobQueue;
  flowProducer: FlowProducerPort;
  cache: CacheClient;
  batchSize: number;
  intervalMs: number;
  every: Every;
  logger?: Logger;
  metrics: PipelineMetrics;
}

interface DrainOutboxResult {
  processedCount: number;
  successCount: number;
  failureCount: number;
}

async function publish(
  payload: OutboxPayload,
  { getQueue, flowProducer, cache }: OutboxRelayOptions
): Promise<Result<void, QueueUnavailable | CacheUnavailable>> {
  switch (payload.type) {
    case 'queue':
      return map(
        await getQueue(payload.queueName).add(payload.job.name, payload.job.data, payload.job.opts),
        () => undefined
      );
    case 'flow':
      return map(await flowProducer.add(payload.flow), () => undefined);
    case 'pubsub':
      return map(await cache.publish(payload.channel, payload.message), () => undefined);
    default:
      return assertNever(payload, 'OutboxPayload');
  }
}

export class OutboxRelay {
  private repeating: Repeating | undefined;
  private draining = false;

  constructor(private readonly options: OutboxRelayOptions) {}

  /** Drains once straight away, then every `intervalMs`; resolves when that first drain settles. */
  start(): Promise<void> {
    if (this.repeating) return Promise.resolve();
    this.repeating = this.options.every(this.options.intervalMs, () => this.tick());
    return this.tick();
  }

  async drainOnce(): Promise<Result<DrainOutboxResult, DatabaseUnavailable>> {
    const { repositories, batchSize, metrics, logger } = this.options;
    const startMs = Date.now();
    const claimed = await repositories.outbox.claimBatch(batchSize);
    if (isErr(claimed)) return claimed;

    const items = claimed.value;
    let successCount = 0;
    let failureCount = 0;

    for (const item of items) {
      const published = await publish(item.payload, this.options);

      if (isErr(published)) {
        failureCount += 1;
        const recorded = await repositories.outbox.recordAttempt(item.id);
        if (isErr(recorded)) return recorded;
        logger?.error(
          { id: item.id, kind: item.kind, code: published.error.code, status: recorded.value },
          'failed to publish outbox item'
        );
        continue;
      }

      const marked = await repositories.outbox.markPublished(item.id);
      if (isErr(marked)) return marked;

      successCount += 1;
      metrics.outboxEventsPublished.inc({ kind: item.kind });
      logger?.debug({ id: item.id, kind: item.kind }, 'outbox item published successfully');
    }

    if (items.length > 0) {
      metrics.outboxDrainDuration.observe((Date.now() - startMs) / MS_PER_SECOND);
    }

    return ok({ processedCount: items.length, successCount, failureCount });
  }

  isRunning(): boolean {
    return this.repeating !== undefined;
  }

  stop(): void {
    this.repeating?.stop();
    this.repeating = undefined;
  }

  private async tick(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    // A drain that could not read the outbox leaves the rows claimed for the next tick; the
    // loop must keep ticking, so its failure is reported and dropped rather than returned.
    const drained = await this.drainOnce();
    if (isErr(drained)) {
      this.options.logger?.error({ code: drained.error.code }, 'outbox relay loop error');
    }
    this.draining = false;
  }
}
