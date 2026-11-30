import type { DatabaseUnavailable } from '@kit/errors';
import { err, isErr, ok, type Result } from '@kit/result';
import type {
  EndLiveInput,
  EventRepository,
  GoLiveInput,
  LiveStreamPatch,
  LiveStreamRepositoryPort,
  LiveStreamSeed,
  OutboxRepository,
  UserEventRepository,
  VideoRecord,
} from '@vp/core/repositories';
import {
  type LiveMarker,
  type LiveStream,
  liveStreamCarryOver,
  videoStatusChanged,
} from '@vp/domain';
import type { InMemoryVideoRepository } from './in-memory-video-repository';

interface InMemoryLiveStreamRepositoryDeps {
  videos: Pick<InMemoryVideoRepository, 'create' | 'getAllVideos'>;
  events: EventRepository;
  outbox: OutboxRepository;
  userEvents: UserEventRepository;
}

const copyOf = (stream: LiveStream): LiveStream => ({
  ...stream,
  markers: stream.markers.map((marker) => ({ ...marker })),
});

export class InMemoryLiveStreamRepository implements LiveStreamRepositoryPort {
  private readonly rows = new Map<string, LiveStream>();

  constructor(private readonly deps: InMemoryLiveStreamRepositoryDeps) {}

  async ensureIdle(
    channelId: string,
    seed: LiveStreamSeed
  ): Promise<Result<LiveStream, DatabaseUnavailable>> {
    const open = this.open(channelId);
    if (open) return ok(copyOf(open));

    const now = new Date();
    const stream: LiveStream = {
      ...seed,
      channelId,
      title: '',
      description: '',
      status: 'IDLE',
      visibility: 'public',
      archiveVisibility: 'public',
      currentViewers: 0,
      chatSlowModeSeconds: 0,
      chatSubscribersOnly: false,
      markers: [],
      startedAt: null,
      endedAt: null,
      stopRequestedAt: null,
      videoId: null,
      createdAt: now,
      updatedAt: now,
    };
    this.rows.set(stream.id, stream);
    return ok(copyOf(stream));
  }

  async findById(id: string): Promise<Result<LiveStream | null, DatabaseUnavailable>> {
    return this.found((stream) => stream.id === id);
  }

  async findByKey(streamKey: string): Promise<Result<LiveStream | null, DatabaseUnavailable>> {
    return this.found((stream) => stream.streamKey === streamKey);
  }

  async findOpenByChannel(
    channelId: string
  ): Promise<Result<LiveStream | null, DatabaseUnavailable>> {
    const open = this.open(channelId);
    return ok(open ? copyOf(open) : null);
  }

  async findByVideoId(videoId: string): Promise<Result<LiveStream | null, DatabaseUnavailable>> {
    return this.found((stream) => stream.videoId === videoId);
  }

  async findByToken(
    kind: 'overlay' | 'control',
    token: string
  ): Promise<Result<LiveStream | null, DatabaseUnavailable>> {
    return this.found((stream) =>
      kind === 'overlay' ? stream.overlayToken === token : stream.controlToken === token
    );
  }

  async listLive(limit: number): Promise<Result<LiveStream[], DatabaseUnavailable>> {
    const startedOf = (stream: LiveStream) => stream.startedAt?.getTime() ?? 0;
    const live = [...this.rows.values()]
      .filter((stream) => stream.status === 'LIVE' && stream.visibility === 'public')
      .sort((a, b) => startedOf(b) - startedOf(a) || b.id.localeCompare(a.id));
    return ok(live.slice(0, limit).map(copyOf));
  }

  async goLive(input: GoLiveInput): Promise<Result<LiveStream | null, DatabaseUnavailable>> {
    const { streamId, video, startedAt, outbox } = input;
    const stream = this.rows.get(streamId);
    if (stream?.status !== 'IDLE') return ok(null);

    const steps: (() => Promise<Result<unknown, DatabaseUnavailable>>)[] = [
      () => this.deps.videos.create({ ...video, status: 'LIVE' }),
      () =>
        this.deps.events.create({
          videoId: video.id,
          type: 'video.live',
          payload: { liveStreamId: streamId },
        }),
      ...outbox.map((row) => () => this.deps.outbox.enqueue(row)),
      () =>
        this.deps.userEvents.append({
          userId: video.ownerId,
          ...videoStatusChanged(video.id, 'LIVE'),
        }),
    ];
    for (const step of steps) {
      const done = await step();
      if (isErr(done)) return err(done.error);
    }

    Object.assign(stream, { status: 'LIVE', startedAt, videoId: video.id, updatedAt: startedAt });
    return ok(copyOf(stream));
  }

  async end(input: EndLiveInput): Promise<Result<LiveStream | null, DatabaseUnavailable>> {
    const { streamId, endedAt, nextId } = input;
    const stream = this.rows.get(streamId);
    if (stream?.status !== 'LIVE') return ok(stream?.status === 'ENDED' ? copyOf(stream) : null);

    const next: LiveStream = {
      ...stream,
      ...liveStreamCarryOver(stream),
      id: nextId,
      status: 'IDLE',
      currentViewers: 0,
      markers: [],
      startedAt: null,
      endedAt: null,
      stopRequestedAt: null,
      videoId: null,
      createdAt: endedAt,
      updatedAt: endedAt,
    };
    Object.assign(stream, {
      status: 'ENDED',
      endedAt,
      streamKey: null,
      overlayToken: null,
      controlToken: null,
      updatedAt: endedAt,
    });
    this.rows.set(next.id, next);
    return ok(copyOf(stream));
  }

  async requestStop(id: string, at: Date): Promise<Result<LiveStream | null, DatabaseUnavailable>> {
    const stream = this.rows.get(id);
    if (stream?.status !== 'LIVE') return ok(null);
    stream.stopRequestedAt ??= at;
    stream.updatedAt = at;
    return ok(copyOf(stream));
  }

  async update(
    id: string,
    patch: LiveStreamPatch
  ): Promise<Result<LiveStream | null, DatabaseUnavailable>> {
    const stream = this.rows.get(id);
    if (!stream) return ok(null);
    const updatedAt = new Date();
    Object.assign(stream, patch, { updatedAt });

    const video = stream.status === 'LIVE' && this.liveVideo(stream.videoId);
    if (video) {
      const { title, description, visibility } = patch;
      Object.assign(video, {
        ...(title ? { title } : {}),
        ...(description === undefined ? {} : { description }),
        ...(visibility ? { visibility } : {}),
        version: video.version + 1,
        updatedAt,
      });
    }
    return ok(copyOf(stream));
  }

  async addMarker(
    id: string,
    marker: LiveMarker
  ): Promise<Result<LiveStream | null, DatabaseUnavailable>> {
    const stream = this.rows.get(id);
    if (stream?.status !== 'LIVE') return ok(null);
    stream.markers.push({ ...marker });
    return ok(copyOf(stream));
  }

  getAll(): LiveStream[] {
    return [...this.rows.values()].map(copyOf);
  }

  clear(): void {
    this.rows.clear();
  }

  private liveVideo(videoId: string | null): VideoRecord | undefined {
    return this.deps.videos
      .getAllVideos()
      .find((video) => video.id === videoId && video.status === 'LIVE');
  }

  private open(channelId: string): LiveStream | undefined {
    return [...this.rows.values()].find(
      (stream) => stream.channelId === channelId && stream.status !== 'ENDED'
    );
  }

  private found(
    match: (stream: LiveStream) => boolean
  ): Result<LiveStream | null, DatabaseUnavailable> {
    const stream = [...this.rows.values()].find(match);
    return ok(stream ? copyOf(stream) : null);
  }
}
