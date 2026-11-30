import type { Logger } from '@kit/logger';
import type { CacheClient, QueueJob } from '@kit/ports';
import { type Result, isErr, ok, unwrapOr } from '@kit/result';
import type { WebhookDispatcher } from '@vp/core/ports';
import type { Repositories } from '@vp/core/repositories';
import type { CacheUnavailable, DatabaseUnavailable } from '@vp/error-codes';
import { publishVideoEvent, videoChannel } from '@vp/events';
import type { NotifyJob } from '@vp/job-contracts';
import type { PipelineMetrics } from '@vp/pipeline-metrics';
import { uuidv7 } from 'uuidv7';
import { createWebhookFanout } from './webhook-fanout';

export interface NotifyProcessorDeps {
  repositories: Repositories;
  cache: CacheClient;
  metrics: PipelineMetrics;
  workerId: string;
  logger: Logger;
  webhookDispatcher: WebhookDispatcher;
}

export interface NotifyResult {
  videoId: string;
  published: boolean;
}

export type NotifyFailure = DatabaseUnavailable | CacheUnavailable;

export function createNotifyProcessor(deps: NotifyProcessorDeps) {
  const { repositories, cache, metrics, workerId, logger, webhookDispatcher } = deps;
  const announceWebhooks = createWebhookFanout({
    webhooks: repositories.webhooks,
    dispatcher: webhookDispatcher,
    logger,
  });

  return async function processNotifyJob(
    job: QueueJob<NotifyJob>
  ): Promise<Result<NotifyResult, NotifyFailure>> {
    const { videoId, userId, event, payload } = job.data;
    const attempt = (job.attemptsMade ?? 0) + 1;
    const log = logger.child({ videoId, jobId: job.id, stage: 'notify', attempt });

    log.info({ userId }, 'notify job started');

    const lockToken = uuidv7();
    const claim = await repositories.steps.claim({
      id: uuidv7(),
      videoId,
      step: 'notify',
      rendition: '-',
      jobId: job.id,
      attempt,
      workerId,
      lockToken,
    });
    if (isErr(claim)) return claim;

    if (claim.value.fenced) {
      log.warn({ lockToken }, 'notify step already completed; fenced out');
      return ok({ videoId, published: false });
    }

    const beat = await repositories.steps.heartbeat(lockToken);
    if (isErr(beat)) return beat;

    // A dead event store costs the client its resume id, not its status update.
    const latestId = unwrapOr(await repositories.events.getLatestEventId(videoId), 0);
    const now = Date.now();

    const published = await publishVideoEvent({
      cache,
      videoId,
      event: 'status',
      data: {
        status: (payload['status'] as string) || 'READY',
        playbackUrl: payload['playbackUrl'] as string | undefined,
      },
      id: latestId > 0 ? latestId : undefined,
      ts: now,
    });
    if (isErr(published)) return published;

    const channels = [videoChannel(videoId)];
    log.info({ channels, latestId }, 'published status update to Redis channels');

    metrics.sseEventsPublished.inc({ event: 'status' });

    const completed = await repositories.steps.complete({
      videoId,
      step: 'notify',
      rendition: '-',
      lockToken,
      result: { channels },
    });
    if (isErr(completed)) return completed;

    if (event === 'video.ready') {
      await announceWebhooks(userId, 'video.ready', { videoId, ...payload });
    }
    return ok({ videoId, published: true });
  };
}
