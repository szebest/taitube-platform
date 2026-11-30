import type { CacheUnavailable, DatabaseUnavailable } from '@kit/errors';
import type { Logger } from '@kit/logger';
import { type Result, isErr, map, ok, unwrapOr } from '@kit/result';
import { type StreamResume, UserEventFrameSchema } from '@vp/api-contracts';
import type {
  EventRepository,
  LiveStreamRepositoryPort,
  NotificationRepositoryPort,
  RenditionRecord,
  RenditionRepository,
  UserEventRecord,
  UserEventRepository,
  VideoEventRecord,
  VideoRepository,
} from '@vp/core/repositories';
import { VIDEO_LIFECYCLE_EDGES } from '@vp/domain';
import type { CdnBase } from '@vp/env-schema';
import { partiesChannel, userChannel, videoChannel } from '@vp/events';
import type { UserContext } from '@vp/permissions';
import type { SseFrame, SseLogRead } from './sse-connection';
import type { StreamLimit } from './sse-failures';
import { helloFrame, userFrame } from './sse-frames';
import type { GatedReadFailure, VideoAccess, VideoAccessGate } from './video-access-gate';
import { playbackUrl } from './video-views';

interface SseOpening {
  frames: SseFrame[];
  lastEventId: number;
}

/**
 * A stream the caller has already been cleared for. `open()` stays deferred so the transport can
 * subscribe to the channel before reading state: the other order drops every event published in
 * between. `afterId` is the client's `Last-Event-ID`, `null` on a first connect.
 */
export interface SseSession {
  channel: string;
  userId?: string;
  /** Replaces the per-account stream budget: an anonymous stream is counted by address instead. */
  limit?: StreamLimit;
  /** The broadcast this stream counts a viewer of, while its video is live. */
  live?: { liveStreamId: string; videoId: string };
  open(afterId: number | null): Promise<Result<SseOpening, DatabaseUnavailable>>;
  resync?(afterId: number): Promise<Result<SseLogRead, DatabaseUnavailable>>;
}

export interface SseServiceDeps {
  videos: VideoRepository;
  renditions: RenditionRepository;
  events: EventRepository;
  userEvents: UserEventRepository;
  notifications: Pick<NotificationRepositoryPort, 'unreadCount'>;
  cdn: CdnBase;
  replayLimit: number;
  logger: Logger;
  liveStreams: Pick<LiveStreamRepositoryPort, 'findByVideoId'>;
  liveViewers: (liveStreamId: string) => Promise<Result<number, CacheUnavailable>>;
  gate: VideoAccessGate;
}

/** A lifecycle event replays as its status, `progress` as itself; any other event has no frame. */
function mapEventToSse(record: VideoEventRecord): SseFrame[] {
  if (record.type === 'progress') {
    return [{ id: record.id, event: 'progress', data: record.payload }];
  }
  const status = Object.values(VIDEO_LIFECYCLE_EDGES).find(
    ({ event }) => event === record.type
  )?.to;
  if (status === undefined) return [];

  const text = (key: string): string | undefined => {
    const value: unknown =
      record.payload && typeof record.payload === 'object'
        ? Reflect.get(record.payload, key)
        : undefined;
    return typeof value === 'string' && value !== '' ? value : undefined;
  };
  const error =
    status === 'FAILED'
      ? { error: { code: text('errorCode') ?? 'FAILED', message: text('errorMessage') ?? '' } }
      : {};
  return [{ id: record.id, event: 'status', data: { status, ...error } }];
}

function lastIdOf(frames: SseFrame[], from: number): number {
  return frames.reduce((last, frame) => Math.max(last, frame.id ?? 0), from);
}

function userFrames(rows: UserEventRecord[], logger: Logger): SseFrame[] {
  return rows.flatMap((row) => {
    const parsed = UserEventFrameSchema.safeParse({
      id: row.id,
      type: row.type,
      payload: row.payload,
    });
    if (parsed.success) return [userFrame(parsed.data)];

    logger.warn({ id: row.id, type: row.type }, 'dropped a user event the contract does not know');
    return [];
  });
}

function renditionProgress(
  isReady: boolean,
  renditions: RenditionRecord[]
): { overall: number; byRendition: Record<string, number> } {
  const byRendition: Record<string, number> = {};
  for (const rendition of renditions) {
    byRendition[rendition.name] = rendition.status === 'DONE' ? 100 : 0;
  }

  if (isReady) {
    return { overall: 100, byRendition };
  }

  const done = renditions.filter((rendition) => rendition.status === 'DONE').length;
  const overall = renditions.length > 0 ? Math.round((done * 100) / renditions.length) : 0;
  return { overall, byRendition };
}

/**
 * SseService — assembles the state an event stream opens with and the events it
 * replays. Connection lifecycle, backpressure and fan-out stay in SseHub.
 */
export class SseService {
  constructor(private readonly deps: SseServiceDeps) {}

  /** Authorises a single-video stream through the access gate GET /v1/videos/:id runs. */
  async openVideoStream(
    user: UserContext | null,
    videoId: string,
    access: VideoAccess
  ): Promise<Result<SseSession, GatedReadFailure>> {
    const found = await this.deps.videos.findById(videoId);
    if (isErr(found)) return found;

    const gated = await this.deps.gate.read(user, found.value, videoId, access);
    if (isErr(gated)) return gated;
    const { video } = gated.value;

    const stream =
      video.status === 'LIVE' ? await this.deps.liveStreams.findByVideoId(videoId) : null;
    if (stream && isErr(stream)) return stream;
    const liveStreamId = stream?.value?.id;
    const live = liveStreamId === undefined ? undefined : { liveStreamId, videoId };

    return ok({
      channel: videoChannel(videoId),
      ...(user ? { userId: user.id } : {}),
      ...(live ? { live } : {}),
      // A snapshot that cannot read the renditions or the event id still opens the stream on what
      // the video row already said; the live events that follow carry the rest.
      open: async (afterId) => {
        const renditions = unwrapOr(await this.deps.renditions.findByVideoId(videoId), []);
        const lastEventId = unwrapOr(await this.deps.events.getLatestEventId(videoId), 0);
        const url = playbackUrl(video, this.deps.cdn);
        const viewers = live && unwrapOr(await this.deps.liveViewers(live.liveStreamId), 0);
        const snapshot: SseFrame = {
          ...(lastEventId > 0 ? { id: lastEventId } : {}),
          event: 'snapshot',
          data: {
            videoId,
            status: video.status,
            progress: renditionProgress(video.status === 'READY', renditions),
            ...(url ? { playbackUrl: url } : {}),
            ...(live ? { live: { liveStreamId: live.liveStreamId, status: 'LIVE', viewers } } : {}),
          },
        };
        if (afterId === null) return ok({ frames: [snapshot], lastEventId });

        return map(await this.deps.events.findAfterId(videoId, afterId), (rows) => {
          const frames = [snapshot, ...rows.flatMap(mapEventToSse)];
          return { frames, lastEventId: lastIdOf(frames, 0) };
        });
      },
    });
  }

  /** Discovery's stream is anonymous and opens empty: the page it sits on has already read the list. */
  openPartiesStream(ip: string, perIp: number): Pick<SseSession, 'channel' | 'limit' | 'open'> {
    return {
      channel: partiesChannel(),
      limit: { subject: 'ip', key: ip, max: perIp },
      open: async () => ok({ frames: [], lastEventId: 0 }),
    };
  }

  openUserStream(user: UserContext): Required<Omit<SseSession, 'live' | 'limit'>> {
    const { userEvents, notifications, replayLimit } = this.deps;
    const openAtLatest = async (resume: StreamResume) => {
      const lastEventId = await userEvents.latestId(user.id);
      if (isErr(lastEventId)) return lastEventId;

      return map(await notifications.unreadCount(user.id), (unread) => ({
        frames: [helloFrame(resume, unread)],
        lastEventId: lastEventId.value,
      }));
    };

    return {
      channel: userChannel(user.id),
      userId: user.id,
      open: async (afterId) => {
        if (afterId === null) return openAtLatest('fresh');

        const rows = await userEvents.listFrom(user.id, afterId, replayLimit + 2);
        if (isErr(rows)) return rows;
        const [seen, ...missed] = rows.value;
        if (seen?.id !== afterId || missed.length > replayLimit) return openAtLatest('expired');

        const unread = await notifications.unreadCount(user.id);
        if (isErr(unread)) return unread;

        const frames = userFrames(missed, this.deps.logger);
        return ok({
          frames: [helloFrame('replayed', unread.value), ...frames],
          lastEventId: lastIdOf(frames, afterId),
        });
      },
      resync: async (afterId) => {
        const frames: SseFrame[] = [];
        for (let lastId = afterId; ;) {
          const page = await userEvents.listFrom(user.id, lastId + 1, replayLimit);
          if (isErr(page)) return page;
          frames.push(...userFrames(page.value, this.deps.logger));
          lastId = page.value.at(-1)?.id ?? lastId;
          if (page.value.length < replayLimit) return ok({ frames, lastId });
        }
      },
    };
  }
}
