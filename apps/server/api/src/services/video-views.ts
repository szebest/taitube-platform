import type { DatabaseUnavailable } from '@kit/errors';
import { type Result, map } from '@kit/result';
import type { ChannelRepositoryPort, RenditionRecord, VideoRecord } from '@vp/core/repositories';
import {
  type ChannelCard,
  type Chapter,
  type ExperimentVariantId,
  THUMBNAIL_PROGRESS,
  type VideoFormat,
  type VideoStatus,
  type VideoVisibility,
  toChannelCard,
} from '@vp/domain';
import type { AppConfig, CdnBase } from '@vp/env-schema';
import { masterPlaylistKey } from '@vp/storage';

interface VideoLadderEntry {
  name: string;
  width: number;
  height: number;
  videoKbps?: number;
  audioKbps?: number;
}

interface VideoProgressView {
  overall: number;
  byRendition: Record<string, number>;
}

interface VideoErrorView {
  code: string;
  message: string;
}

interface VideoRenditionView {
  name: string;
  status: string;
  playlistUrl?: string;
}

/** The running test whose variant a response shows; absent without a viewer session. */
export interface ExperimentTag {
  id: string;
  variantId: ExperimentVariantId;
}

export interface VideoDetailView {
  id: string;
  ownerId: string;
  channelId: string;
  title: string | null;
  description: string | null;
  visibility: VideoVisibility;
  status: VideoStatus;
  format: VideoFormat;
  progress: VideoProgressView;
  durationMs?: number;
  width?: number;
  height?: number;
  fps?: number;
  ladder?: VideoLadderEntry[];
  renditions: VideoRenditionView[];
  playbackUrl?: string;
  posterUrl?: string;
  spriteUrl?: string;
  sprite?: VideoSpriteView;
  spriteVttUrl?: string;
  thumbnailUrl?: string;
  categoryId: string | null;
  tags: string[];
  commentsEnabled: boolean;
  chapters: Chapter[];
  passwordProtected: boolean;
  shareLinkId?: string;
  experiment?: ExperimentTag;
  channel?: ChannelCard | null;
  liveStreamId?: string | null;
  viewsCount: number;
  likesCount: number;
  dislikesCount: number;
  error?: VideoErrorView;
  version: number;
  createdAt: string;
  updatedAt: string;
  readyAt?: string;
}

export type SpriteGeometry = AppConfig['sprite'];

interface VideoSpriteView extends SpriteGeometry {
  url: string;
}

export interface ViewerProgressView {
  progressSeconds: number;
  watchedAt: string;
}

export interface VideoSummaryView {
  id: string;
  ownerId: string;
  channelId: string;
  title: string | null;
  description: string | null;
  visibility: VideoVisibility;
  status: VideoStatus;
  format: VideoFormat;
  durationMs?: number;
  posterUrl?: string;
  thumbnailUrl?: string;
  sprite?: VideoSpriteView;
  channel: ChannelCard | null;
  playbackUrl?: string;
  viewsCount?: number;
  likesCount?: number;
  dislikesCount?: number;
  categoryId?: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  readyAt?: string;
  experiment?: ExperimentTag;
  viewer?: ViewerProgressView | null;
}

export interface CreatorVideoView extends VideoSummaryView {
  commentsCount: number;
  tags: string[];
  commentsEnabled: boolean;
}

export function cdnUrl(cdn: CdnBase, key: string): string {
  return `${cdn}/${key.replace(/^\/+/, '')}`;
}

function isoOf(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

export interface PlayableVideo {
  id: string;
  status: VideoStatus;
  masterPlaylistKey?: string | null;
}

/**
 * The HLS entry point a player is handed. Only a READY video has one, and the
 * key is a fallback for rows written before the packager recorded it.
 */
export function playbackUrl(video: PlayableVideo, cdn: CdnBase): string | undefined {
  if (video.status !== 'READY') return undefined;
  return cdnUrl(cdn, video.masterPlaylistKey || masterPlaylistKey(video.id));
}

export function thumbnailUrl(
  video: { customThumbnailKey?: string | null; posterKey?: string | null },
  cdn: CdnBase
): string | undefined {
  const key = video.customThumbnailKey || video.posterKey;
  return key ? cdnUrl(cdn, key) : undefined;
}

/** A summary before its channel is attached: what a page cache may hold without going stale on a rename. */
export type VideoCardView = Omit<VideoSummaryView, 'channel'>;

export function toVideoCardView(
  v: VideoRecord,
  cdn: CdnBase,
  sprite: SpriteGeometry
): VideoCardView {
  return {
    id: v.id,
    ownerId: v.ownerId,
    channelId: v.channelId,
    title: v.title,
    description: v.description,
    visibility: v.visibility,
    status: v.status,
    format: v.format,
    durationMs: v.durationMs ?? undefined,
    posterUrl: v.posterKey ? cdnUrl(cdn, v.posterKey) : undefined,
    thumbnailUrl: thumbnailUrl(v, cdn),
    sprite: v.spriteKey ? { url: cdnUrl(cdn, v.spriteKey), ...sprite } : undefined,
    playbackUrl: playbackUrl(v, cdn),
    viewsCount: v.viewsCount ?? 0,
    likesCount: v.likesCount ?? 0,
    dislikesCount: v.dislikesCount ?? 0,
    categoryId: v.categoryId ?? null,
    version: v.version,
    createdAt: isoOf(v.createdAt),
    updatedAt: isoOf(v.updatedAt),
    readyAt: v.readyAt ? isoOf(v.readyAt) : undefined,
  };
}

export function toVideoSummaryView(
  v: VideoRecord,
  cdn: CdnBase,
  sprite: SpriteGeometry,
  channel: ChannelCard | null
): VideoSummaryView {
  return { ...toVideoCardView(v, cdn, sprite), channel };
}

export type ChannelOf = (channelId: string) => ChannelCard | null;

export async function loadChannelsOf(
  channels: Pick<ChannelRepositoryPort, 'findByIds'>,
  channelIds: readonly string[]
): Promise<Result<ChannelOf, DatabaseUnavailable>> {
  const found = await channels.findByIds(channelIds);
  return map(found, (list) => {
    const byId = new Map(list.map((channel) => [channel.id, toChannelCard(channel)]));
    return (channelId: string) => byId.get(channelId) ?? null;
  });
}

export function toCreatorVideoView(
  v: VideoRecord,
  cdn: CdnBase,
  sprite: SpriteGeometry,
  channel: ChannelCard | null
): CreatorVideoView {
  return {
    ...toVideoSummaryView(v, cdn, sprite, channel),
    commentsCount: v.commentsCount ?? 0,
    tags: v.tags ?? [],
    commentsEnabled: v.commentsEnabled ?? true,
  };
}

export function toVideoDetailView(
  video: VideoRecord,
  videoRenditions: RenditionRecord[],
  cdn: CdnBase,
  sprite: SpriteGeometry,
  events?: Array<{ type: string; payload: unknown }>
): VideoDetailView {
  const isReady = video.status === 'READY';
  const byRendition: Record<string, number> = {};

  if (Array.isArray(video.ladder)) {
    for (const rung of video.ladder as Array<{ name: string }>) {
      if (rung?.name) byRendition[rung.name] = isReady ? 100 : 0;
    }
  }

  for (const r of videoRenditions) {
    byRendition[r.name] = isReady || r.status === 'DONE' ? 100 : 0;
  }

  if (events) {
    for (const ev of events) {
      if ((ev.type === 'progress' || ev.type === 'transcode.progress') && ev.payload) {
        const p = ev.payload as { rendition?: string; percent?: number };
        if (p.rendition && typeof p.percent === 'number' && byRendition[p.rendition] !== 100) {
          byRendition[p.rendition] = Math.max(byRendition[p.rendition] ?? 0, p.percent);
        }
      }
    }
  }

  let overall = isReady ? 100 : 0;
  if (!isReady) {
    const keys = Object.keys(byRendition).filter((key) => key !== THUMBNAIL_PROGRESS);
    if (keys.length > 0) {
      const sum = keys.reduce((acc, k) => acc + (byRendition[k] ?? 0), 0);
      overall = Math.round(sum / keys.length);
    }
  }

  const renditions = videoRenditions.map((r) => ({
    name: r.name,
    status: r.status,
    playlistUrl: r.playlistKey ? cdnUrl(cdn, r.playlistKey) : undefined,
  }));

  return {
    id: video.id,
    ownerId: video.ownerId,
    channelId: video.channelId,
    title: video.title,
    description: video.description,
    visibility: video.visibility,
    status: video.status,
    format: video.format,
    progress: { overall, byRendition },
    durationMs: video.durationMs ?? undefined,
    width: video.width ?? undefined,
    height: video.height ?? undefined,
    fps: video.fps ?? undefined,
    ladder: (video.ladder as VideoDetailView['ladder']) ?? undefined,
    renditions,
    playbackUrl: playbackUrl(video, cdn),
    posterUrl: video.posterKey ? cdnUrl(cdn, video.posterKey) : undefined,
    spriteUrl: video.spriteKey ? cdnUrl(cdn, video.spriteKey) : undefined,
    sprite: video.spriteKey ? { url: cdnUrl(cdn, video.spriteKey), ...sprite } : undefined,
    spriteVttUrl: video.spriteKey
      ? cdnUrl(cdn, video.spriteKey.replace(/\.[^.]+$/, '.vtt'))
      : undefined,
    thumbnailUrl: thumbnailUrl(video, cdn),
    categoryId: video.categoryId ?? null,
    tags: video.tags ?? [],
    commentsEnabled: video.commentsEnabled ?? true,
    chapters: [],
    passwordProtected: video.passwordProtected ?? false,
    viewsCount: video.viewsCount ?? 0,
    likesCount: video.likesCount ?? 0,
    dislikesCount: video.dislikesCount ?? 0,
    error: video.errorCode
      ? { code: video.errorCode, message: video.errorMessage || '' }
      : undefined,
    version: video.version,
    createdAt: isoOf(video.createdAt),
    updatedAt: isoOf(video.updatedAt),
    readyAt: video.readyAt ? isoOf(video.readyAt) : undefined,
  };
}
