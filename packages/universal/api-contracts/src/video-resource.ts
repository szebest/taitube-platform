import {
  EXPERIMENT_VARIANT_IDS,
  PUBLISH_SCHEDULE_FAILURES,
  PUBLISH_SCHEDULE_TARGETS,
  VIDEO_FORMATS,
  VIDEO_STATUSES,
  VIDEO_VISIBILITIES,
} from '@vp/domain';
import { z } from 'zod';
import { ChannelCardSchema } from './channels';

export { VIDEO_VISIBILITIES };

export const VideoStatusSchema = z
  .enum(VIDEO_STATUSES)
  .describe('Current pipeline lifecycle state');

export const VideoFormatSchema = z
  .enum(VIDEO_FORMATS)
  .describe('standard, or short for a portrait video of at most three minutes');

export const VideoVisibilitySchema = z.enum(VIDEO_VISIBILITIES).describe('Access visibility level');

export const PublishScheduleTargetSchema = z
  .enum(PUBLISH_SCHEDULE_TARGETS)
  .describe('The visibility the video takes when its schedule comes due');

export const VideoPublishScheduleSchema = z
  .object({
    publishAt: z.string().describe('ISO 8601 time the video is due to change visibility'),
    visibility: PublishScheduleTargetSchema,
    status: z
      .enum(['pending', 'failed'])
      .describe('pending while it waits, failed when the video could not go out at its time'),
    reason: z
      .enum(PUBLISH_SCHEDULE_FAILURES)
      .nullable()
      .describe('Why a failed schedule did not publish; null while pending'),
  })
  .meta({
    id: 'VideoPublishSchedule',
    description: 'A scheduled visibility change of a video, shown to those who may edit it',
  });

export const TitleFilterSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .optional()
  .describe('Only videos whose title contains this text, ignoring case');

const VideoLadderEntrySchema = z
  .object({
    name: z.string().describe('Rendition name'),
    width: z.number().describe('Width in pixels'),
    height: z.number().describe('Height in pixels'),
    videoKbps: z.number().optional().describe('Video bitrate in kbps'),
    audioKbps: z.number().optional().describe('Audio bitrate in kbps'),
  })
  .describe('Transcoding ladder entry');

const VideoProgressSchema = z
  .object({
    overall: z.number().min(0).max(100).describe('Overall encoding progress percentage 0-100'),
    byRendition: z
      .record(z.string(), z.number().min(0).max(100))
      .describe('Encoding progress per rendition name'),
  })
  .describe('Encoding progress');

const VideoErrorSchema = z
  .object({
    code: z.string().describe('Machine-readable failure error code'),
    message: z.string().describe('Human-readable error details'),
  })
  .describe('Failure error details');

const RenditionViewSchema = z.object({
  name: z.string().describe('Rendition name (e.g. 1080p, 720p, 480p)'),
  status: z.string().describe('Rendition encoding status (PENDING, RUNNING, DONE, FAILED)'),
  playlistUrl: z.string().optional().describe('URL to the rendition HLS playlist index.m3u8'),
});

const VideoSpriteSchema = z
  .object({
    url: z.string().describe('Public CDN URL of the sprite sheet'),
    intervalSec: z.number().positive().describe('Seconds of video between two tiles'),
    columns: z.number().int().positive().describe('Tiles per row, filled left to right'),
    tileWidth: z.number().int().positive().describe('Tile width in pixels'),
    tileHeight: z.number().int().positive().describe('Tile height in pixels'),
  })
  .meta({
    id: 'VideoSprite',
    description:
      'The thumbnail sprite sheet and its geometry for a hover preview, absent until the thumbnail stage has run',
  });

export const VideoChapterSchema = z.object({
  startMs: z.number().int().nonnegative().describe('Where the chapter starts'),
  title: z.string().describe('Chapter title, 1 to 60 characters'),
});

const ExperimentTagSchema = z
  .object({
    id: z.uuid(),
    variantId: z.enum(EXPERIMENT_VARIANT_IDS),
  })
  .describe(
    'The running test whose variant this response shows; absent without a viewer session, so the beacon reports only what was shown'
  );

export const VideoSchema = z.object({
  id: z.uuid().describe('Video UUIDv7 identifier'),
  ownerId: z.uuid().describe('Owning user UUID, for client-side ownership rules'),
  channelId: z.uuid().describe('The channel the video is published on'),
  title: z.string().nullable().describe('Video title'),
  description: z.string().nullable().describe('Video description'),
  visibility: VideoVisibilitySchema,
  status: VideoStatusSchema,
  format: VideoFormatSchema,
  progress: VideoProgressSchema,
  durationMs: z.number().optional().describe('Video duration in milliseconds'),
  width: z.number().optional().describe('Source video frame width in pixels'),
  height: z.number().optional().describe('Source video frame height in pixels'),
  fps: z.number().optional().describe('Source video frame rate'),
  ladder: z
    .array(VideoLadderEntrySchema)
    .optional()
    .describe('Transcoding ladder configurations computed from probe'),
  renditions: z.array(RenditionViewSchema).describe('List of renditions for this video'),
  playbackUrl: z.string().optional().describe('Public CDN playback URL to master.m3u8 (PRD OQ-2)'),
  posterUrl: z.string().optional().describe('Public CDN URL to poster image'),
  spriteUrl: z.string().optional().describe('Public CDN URL to thumbnail sprite sheet'),
  sprite: VideoSpriteSchema.optional(),
  spriteVttUrl: z.string().optional().describe('Public CDN URL to WebVTT thumbnail cue sheet'),
  thumbnailUrl: z
    .string()
    .optional()
    .describe('Public CDN URL of the thumbnail to show: the custom one if set, else the poster'),
  categoryId: z.uuid().nullable().optional().describe('Category UUID identifier'),
  tags: z.array(z.string()).optional().describe('Tags the creator set'),
  commentsEnabled: z
    .boolean()
    .default(true)
    .describe('false when the creator turned comments off for this video'),
  chapters: z
    .array(VideoChapterSchema)
    .default([])
    .describe('The chapters the creator set, in order; empty when none are stored'),
  passwordProtected: z
    .boolean()
    .default(false)
    .describe('A password guards this unlisted video; the hash is never answered'),
  shareLinkId: z
    .uuid()
    .optional()
    .describe('The share link this read was let through by; the player beacon carries it'),
  experiment: ExperimentTagSchema.optional(),
  publishSchedule: VideoPublishScheduleSchema.nullable()
    .optional()
    .describe('The pending or failed schedule; set only when the caller may edit the video'),
  channel: ChannelCardSchema.nullable()
    .optional()
    .describe('The owner channel; set when one video is read, absent on the studio writes'),
  liveStreamId: z
    .uuid()
    .nullable()
    .optional()
    .describe(
      'The broadcast this video records, for its chat replay; null for any other video, absent on the studio writes'
    ),
  viewsCount: z.number().optional().describe('Total view count'),
  likesCount: z.number().int().nonnegative().default(0).describe('Total like reactions count'),
  dislikesCount: z
    .number()
    .int()
    .nonnegative()
    .default(0)
    .describe('Total dislike reactions count'),
  error: VideoErrorSchema.optional(),
  version: z.number().int().nonnegative().describe('Optimistic locking record version'),
  createdAt: z.string().describe('ISO 8601 creation timestamp'),
  updatedAt: z.string().describe('ISO 8601 last update timestamp'),
  readyAt: z.string().optional().describe('ISO 8601 ready transition timestamp'),
});

const ViewerProgressSchema = z
  .object({
    progressSeconds: z.number().int().nonnegative().describe('Where the caller stopped watching'),
    watchedAt: z.string().describe('ISO 8601 timestamp of the caller playhead'),
  })
  .meta({ id: 'ViewerProgress', description: 'How far the signed-in caller got in this video' });

export const VideoSummarySchema = z.object({
  id: z.uuid().describe('Video UUIDv7 identifier'),
  ownerId: z.uuid().describe('Owning user UUID, for client-side ownership rules'),
  channelId: z.uuid().describe('The channel the video is published on'),
  title: z.string().nullable().describe('Video title'),
  description: z.string().nullable().describe('Video description'),
  visibility: VideoVisibilitySchema,
  status: VideoStatusSchema,
  format: VideoFormatSchema,
  durationMs: z.number().optional().describe('Video duration in milliseconds'),
  posterUrl: z.string().optional().describe('Public CDN URL to poster thumbnail (PRD US-12)'),
  thumbnailUrl: z
    .string()
    .optional()
    .describe('Public CDN URL of the thumbnail to show: the custom one if set, else the poster'),
  sprite: VideoSpriteSchema.optional(),
  channel: ChannelCardSchema.nullable(),
  playbackUrl: z.string().optional().describe('Public CDN playback URL to master.m3u8 if ready'),
  viewsCount: z.number().optional().describe('Total view count'),
  likesCount: z.number().int().nonnegative().optional().describe('Total like reactions count'),
  dislikesCount: z
    .number()
    .int()
    .nonnegative()
    .optional()
    .describe('Total dislike reactions count'),
  categoryId: z.uuid().nullable().optional().describe('Category UUID identifier'),
  version: z.number().int().nonnegative().describe('Optimistic locking record version'),
  createdAt: z.string().describe('ISO 8601 creation timestamp'),
  updatedAt: z.string().describe('ISO 8601 last update timestamp'),
  readyAt: z.string().optional().describe('ISO 8601 ready timestamp if ready'),
  experiment: ExperimentTagSchema.optional(),
  viewer: ViewerProgressSchema.nullable()
    .optional()
    .describe('Absent for an anonymous caller, null when the caller has not watched the video'),
});

export const VideoListResponseSchema = z.object({
  items: z.array(VideoSummarySchema).describe('Page of video summary items'),
  nextCursor: z
    .string()
    .nullable()
    .describe('Opaque base64url keyset pagination cursor for next page'),
});

export const VideoIdParamSchema = z.object({
  id: z.uuid({ error: 'Invalid video ID format' }).toLowerCase(),
});

export type Video = z.infer<typeof VideoSchema>;
export type VideoSummary = z.infer<typeof VideoSummarySchema>;
