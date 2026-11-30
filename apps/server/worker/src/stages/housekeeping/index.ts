import type { AnyFailure } from '@kit/errors';
import type { Logger } from '@kit/logger';
import type { JobQueue, QueueJob } from '@kit/ports';
import { type Result, assertNever, ok } from '@kit/result';
import type {
  MultipartStorage,
  ReactionCachePort,
  StorageClient,
  ViewBufferPort,
} from '@vp/core/ports';
import type { Repositories } from '@vp/core/repositories';
import {
  CHANNEL_AUDIT_RETENTION_DAYS,
  SCREENING_EVIDENCE_RETENTION_DAYS,
  CHANNEL_IMAGE_RETENTION_DAYS,
  HANDLE_RESERVATION_DAYS,
  SEARCH_HISTORY_RETENTION_DAYS,
} from '@vp/domain';
import type { AppConfig } from '@vp/env-schema';
import type { HousekeepingJob, QueueName } from '@vp/job-contracts';
import type { PipelineMetrics } from '@vp/pipeline-metrics';
import { runExpireRaw } from './expire-raw';
import { runFlushVideoViews } from './flush-video-views';
import { runPromoteLayoutSchedules } from './promote-layout-schedules';
import { runPruneRevisions } from './prune-revisions';
import { runPublishDuePosts } from './publish-due-posts';
import { runPurgeChannelAudit } from './purge-channel-audit';
import { runPurgeChannelImages } from './purge-channel-images';
import { runPurgeCommentModeration } from './purge-comment-moderation';
import { runPurgeDeleted } from './purge-deleted';
import { runPurgeExports } from './purge-exports';
import { runPurgeGenerations } from './purge-generations';
import { runPurgeHandleHistory } from './purge-handle-history';
import { runPurgePlaylistActivity } from './purge-playlist-activity';
import { runPurgeScreeningEvidence } from './purge-screening-evidence';
import { runPurgeSearchHistory } from './purge-search-history';
import { runReconcileCaptions } from './reconcile-captions';
import { runReconcileLive } from './reconcile-live';
import { runReconcileProcessing } from './reconcile-processing';
import { runReconcileReactionCounters } from './reconcile-reaction-counters';
import { runReconcileUploads } from './reconcile-uploads';
import { runTmpSweep } from './tmp-sweep';

export * from './reconcile-uploads';
export * from './reconcile-processing';
export * from './reconcile-live';
export * from './reconcile-reaction-counters';
export * from './purge-deleted';
export * from './expire-raw';
export * from './tmp-sweep';
export * from './outbox-relay';
export * from './flush-video-views';
export * from './reconcile-captions';
export * from './purge-channel-audit';
export * from './purge-comment-moderation';
export * from './purge-screening-evidence';
export * from './purge-channel-images';
export * from './purge-handle-history';
export * from './purge-exports';
export * from './purge-generations';
export * from './purge-playlist-activity';
export * from './prune-revisions';
export * from './promote-layout-schedules';
export * from './publish-due-posts';
export * from './purge-search-history';

interface HousekeepingSettings {
  rawBucket: string;
  publicBucket: string;
  retentionDays: number;
  maxInflightPerUser: number;
  tmpDir: string;
  housekeeping: AppConfig['housekeeping'];
  views: AppConfig['views'];
  captions: AppConfig['captions'];
}

export interface HousekeepingProcessorOptions extends HousekeepingSettings {
  repositories: Repositories;
  storage: StorageClient;
  multipart: MultipartStorage;
  reactionCache: ReactionCachePort;
  viewBuffer: ViewBufferPort;
  getQueue: (name: QueueName) => JobQueue;
  workerId: string;
  metrics: PipelineMetrics;
  now: () => number;
  logger?: Logger;
}

export function housekeepingTasks(housekeeping: AppConfig['housekeeping']) {
  return {
    uploads: {
      uploadingThresholdMs: housekeeping.stuckUploadingAfterMs,
      uploadedThresholdMs: housekeeping.stuckUploadedAfterMs,
      scanLimit: housekeeping.scanLimit,
    },
    processing: {
      thresholdMs: housekeeping.stuckProcessingAfterMs,
      scanLimit: housekeeping.scanLimit,
    },
    purge: {
      thresholdMs: housekeeping.purgeDeletedAfterMs,
      scanLimit: housekeeping.scanLimit,
      outboxRetentionDays: housekeeping.outboxRetentionDays,
      userEventRetentionDays: housekeeping.userEventRetentionDays,
      notificationRetentionDays: housekeeping.notificationRetentionDays,
    },
    expire: { scanLimit: housekeeping.scanLimit },
    duePosts: { scanLimit: housekeeping.scanLimit },
    layoutSchedules: { scanLimit: housekeeping.scanLimit },
    tmpSweep: { thresholdMs: housekeeping.tmpSweepAfterMs },
    reactions: { limit: housekeeping.reactionReconcileLimit },
    captions: {
      thresholdMs: housekeeping.stuckCaptionsAfterMs,
      scanLimit: housekeeping.scanLimit,
    },
    searchHistory: { retentionDays: SEARCH_HISTORY_RETENTION_DAYS },
    channelAudit: { retentionDays: CHANNEL_AUDIT_RETENTION_DAYS },
    screeningEvidence: {
      retentionDays: SCREENING_EVIDENCE_RETENTION_DAYS,
      scanLimit: housekeeping.scanLimit,
    },
    channelImages: {
      retentionDays: CHANNEL_IMAGE_RETENTION_DAYS,
      scanLimit: housekeeping.scanLimit,
    },
    handleHistory: { reservationDays: HANDLE_RESERVATION_DAYS },
    outbox: {
      batchSize: housekeeping.outboxBatchSize,
      intervalMs: housekeeping.outboxRelayIntervalMs,
    },
  } as const;
}

export function createHousekeepingProcessor(
  options: HousekeepingProcessorOptions
): (job: QueueJob<HousekeepingJob>) => Promise<Result<unknown, AnyFailure>> {
  const { repositories, storage, multipart, reactionCache, viewBuffer, getQueue, workerId } =
    options;
  const { metrics, now, logger } = options;
  const { rawBucket, publicBucket, retentionDays, maxInflightPerUser, tmpDir, housekeeping } =
    options;
  const probeQueue = getQueue('probe');
  const tasks = housekeepingTasks(housekeeping);

  return async (job: QueueJob<HousekeepingJob>): Promise<Result<unknown, AnyFailure>> => {
    const { data } = job;
    logger?.info({ task: data.task, jobId: job.id }, 'executing housekeeping task');

    switch (data.task) {
      case 'reconcile-uploads':
        return await runReconcileUploads({
          repositories,
          multipart,
          probeQueue,
          metrics,
          rawBucket,
          maxInflightPerUser,
          ...tasks.uploads,
          logger,
        });

      case 'reconcile-processing':
        return await runReconcileProcessing({
          repositories,
          getQueue,
          workerId,
          ...tasks.processing,
          logger,
        });

      case 'reconcile-live':
        return await runReconcileLive({
          repositories,
          getQueue,
          workerId,
          ...tasks.processing,
          logger,
        });

      case 'purge-deleted':
        return await runPurgeDeleted({
          repositories,
          storage,
          rawBucket,
          publicBucket,
          ...tasks.purge,
          logger,
        });

      case 'expire-raw':
        return await runExpireRaw({
          repositories,
          storage,
          rawBucket,
          retentionDays,
          ...tasks.expire,
          logger,
        });

      case 'tmp-sweep':
        return ok(await runTmpSweep({ tmpDir, ...tasks.tmpSweep, logger }));

      case 'reconcile-reaction-counters':
        return await runReconcileReactionCounters({
          repositories,
          reactionCache,
          ...tasks.reactions,
          logger,
        });

      case 'flush-video-views':
        return await runFlushVideoViews({
          repositories,
          viewBuffer,
          metrics,
          now,
          batchRetentionMs: options.views.batchRetentionMs,
          logger,
        });

      case 'reconcile-captions':
        return await runReconcileCaptions({
          repositories,
          metrics,
          captions: options.captions,
          ...tasks.captions,
          logger,
        });

      case 'purge-search-history':
        return await runPurgeSearchHistory({
          repositories,
          now,
          ...tasks.searchHistory,
          logger,
        });

      case 'purge-channel-audit':
        return await runPurgeChannelAudit({
          repositories,
          now,
          ...tasks.channelAudit,
          logger,
        });

      case 'purge-comment-moderation':
        return await runPurgeCommentModeration({ repositories, now, logger });
      case 'purge-screening-evidence':
        return await runPurgeScreeningEvidence({
          repositories,
          storage,
          rawBucket,
          now,
          ...tasks.screeningEvidence,
          logger,
        });

      case 'purge-channel-images':
        return await runPurgeChannelImages({
          repositories,
          storage,
          rawBucket,
          publicBucket,
          now,
          ...tasks.channelImages,
          logger,
        });

      case 'purge-handle-history':
        return await runPurgeHandleHistory({
          repositories,
          now,
          ...tasks.handleHistory,
          logger,
        });

      case 'purge-exports':
        return await runPurgeExports({
          repositories,
          storage,
          rawBucket,
          now,
          ...tasks.expire,
          logger,
        });

      case 'prune-revisions':
        return await runPruneRevisions({ repositories, logger });

      case 'purge-generations':
        return await runPurgeGenerations({
          repositories,
          storage,
          publicBucket,
          now,
          ...tasks.expire,
          logger,
        });

      case 'purge-playlist-activity':
        return await runPurgePlaylistActivity({ repositories, now, logger });
      case 'publish-due-posts':
        return await runPublishDuePosts({ repositories, now, ...tasks.duePosts, logger });
      case 'promote-layout-schedules':
        return await runPromoteLayoutSchedules({
          repositories,
          now,
          ...tasks.layoutSchedules,
          logger,
        });

      default:
        return assertNever(data.task, 'createHousekeepingProcessor');
    }
  };
}
