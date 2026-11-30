import type { DatabaseUnavailable } from '@kit/errors';
import type { Result } from '@kit/result';
import type {
  NewChannelAuditEntry,
  PublicFeedCursor,
  PublicFeedFilter,
  PublicFeedSort,
  Video,
  VideoFormat,
  VideoStatus,
  VideoTransitionTarget,
  VideoVisibility,
} from '@vp/domain';
import type { ErrorCode } from '@vp/errors';
import type { UserContext } from '@vp/permissions';
import type { VideoEventRecord } from './event-repository';
import type { NewOutboxInput } from './outbox-repository';
import type { RenditionRecord } from './rendition-repository';
import type { ProcessingStepRecord } from './step-repository';
import type { UploadRecord } from './upload-repository';

export type VideoRecord = Video;

export interface NewVideoInput {
  id: string;
  ownerId: string;
  channelId: string;
  title?: string;
  description?: string;
  visibility?: VideoVisibility;
  status?: VideoStatus;
  format?: VideoFormat;
  sourceKey: string;
  sourceSizeBytes?: number | null;
  durationMs?: number | null;
  width?: number | null;
  height?: number | null;
  fps?: number | null;
  ladder?: unknown;
  masterPlaylistKey?: string | null;
  posterKey?: string | null;
  spriteKey?: string | null;
  viewsCount?: number;
  likesCount?: number;
  dislikesCount?: number;
  commentsCount?: number;
  commentsEnabled?: boolean;
  categoryId?: string | null;
  tags?: string[];
  errorCode?: ErrorCode | null;
  errorMessage?: string | null;
  generation?: number;
  readyAt?: Date | null;
  deletedAt?: Date | null;
}

export interface ListVideosOptions {
  ownerId: string;
  viewer?: UserContext | null;
  cursor?: {
    createdAt: Date;
    id: string;
  } | null;
  limit: number;
  status?: VideoStatus;
}

export interface ListPublicVideosOptions extends PublicFeedFilter {
  cursor?: PublicFeedCursor | null;
  limit: number;
  sort?: PublicFeedSort;
}

export interface ListPublicVideosResult {
  items: VideoRecord[];
  total: number;
  /** The instant every row on this page was ranked against; the next cursor carries it on. */
  instant: number;
}

/** One compare-and-set over the lifecycle: the update lands only while the video is in the edge's sources. */
export type TransitionVideoOptions = VideoTransitionTarget & {
  videoId: string;
  /** Fences the move to this run: a job a reprocess superseded moves nothing. */
  generation?: number;
  eventPayload?: Record<string, unknown>;
  traceId?: string | null;
  patch?: Partial<
    Omit<
      VideoRecord,
      'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt' | 'version' | 'errorCode'
    > & { errorCode: ErrorCode | null }
  >;
  outbox?: NewOutboxInput;
};

type VideoIdleClock = 'updatedAt' | 'deletedAt' | 'readyAt';

export type VideoScanAbsence =
  | { type: 'step'; step: string }
  | { type: 'event'; event: string; forCurrentGeneration?: boolean };

export interface VideoScan {
  status: VideoStatus;
  idleFor?: { since: VideoIdleClock; ms: number };
  minGeneration?: number;
  without?: VideoScanAbsence;
  limit: number;
}

export interface VideoWithDetails {
  video: VideoRecord;
  renditions: RenditionRecord[];
  steps: ProcessingStepRecord[];
  events: VideoEventRecord[];
  upload?: UploadRecord | null;
  /** The broadcast this video records; null for every other video. */
  liveStreamId: string | null;
}

/**
 * Absence is not a failure: `findById` and `findWithDetails` answer `ok(null)` for a row that is
 * not there, and the rule that asked decides whether that is an error. Metadata edits live on
 * `VideoStudioRepository`.
 */
export abstract class VideoRepository {
  abstract findById(id: string): Promise<Result<VideoRecord | null, DatabaseUnavailable>>;
  /** Of `videoIds`, the videos ready strictly after `readyAfter`, in one read. */
  abstract listReadyAfter(
    videoIds: readonly string[],
    readyAfter: Date
  ): Promise<Result<VideoRecord[], DatabaseUnavailable>>;
  abstract findWithDetails(
    id: string
  ): Promise<Result<VideoWithDetails | null, DatabaseUnavailable>>;
  /** `audit` is written with the video, never without it. */
  abstract create(
    data: NewVideoInput,
    audit?: NewChannelAuditEntry
  ): Promise<Result<VideoRecord, DatabaseUnavailable>>;
  abstract listByOwner(
    options: ListVideosOptions
  ): Promise<Result<VideoRecord[], DatabaseUnavailable>>;
  abstract listPublic(
    options: ListPublicVideosOptions
  ): Promise<Result<ListPublicVideosResult, DatabaseUnavailable>>;
  abstract transition(
    options: TransitionVideoOptions
  ): Promise<Result<boolean, DatabaseUnavailable>>;
  /**
   * Housekeeping sweep. `idleFor` measures from `COALESCE(since, updatedAt)`, and a row a
   * concurrent scan already holds is skipped, so two housekeeping runs never pick the same one.
   */
  abstract scan(filter: VideoScan): Promise<Result<VideoRecord[], DatabaseUnavailable>>;
  abstract hardDelete(id: string): Promise<Result<boolean, DatabaseUnavailable>>;
  abstract countByStatus(): Promise<Result<Record<string, number>, DatabaseUnavailable>>;
  abstract countInFlightByOwner(ownerId: string): Promise<Result<number, DatabaseUnavailable>>;
  abstract updateReactionCounters(
    videoId: string,
    likesCount: number,
    dislikesCount: number
  ): Promise<Result<void, DatabaseUnavailable>>;
}
