import {
  type ContentLinkParams,
  type ContentRef,
  contentRefKey,
  type LinkAnchors,
  NO_ANCHORS,
} from '@vp/domain';

export const LINK_SUGGESTION_SIGNALS = [
  'watch_url',
  'series_order',
  'short_and_long',
  'video_share',
] as const;

export type LinkSuggestionSignal = (typeof LINK_SUGGESTION_SIGNALS)[number];

export interface SuggestionVideo {
  readonly id: string;
  readonly format: 'short' | 'standard';
  readonly tags: readonly string[];
  readonly description: string;
  readonly createdAt: Date;
}

/** A post or thread of the channel and the text it carries. */
export interface SuggestionText {
  readonly ref: ContentRef;
  readonly text: string;
}

export interface SuggestionSeries {
  readonly playlistId: string;
  /** In series order. */
  readonly videoIds: readonly string[];
}

export interface SuggestionVideoShare {
  readonly postId: string;
  readonly videoId: string;
  readonly startMs: number;
}

export interface CreatorSuggestionInput {
  readonly videos: readonly SuggestionVideo[];
  readonly texts: readonly SuggestionText[];
  readonly series: readonly SuggestionSeries[];
  readonly videoShares: readonly SuggestionVideoShare[];
  /** The keys of the links that already exist and are not declined. */
  readonly existing: ReadonlySet<string>;
  readonly dismissed: ReadonlySet<string>;
}

export interface SuggestedLinkDraft {
  readonly key: string;
  readonly source: ContentRef;
  readonly target: ContentRef;
  readonly params: ContentLinkParams;
  readonly anchors: LinkAnchors;
  readonly signal: LinkSuggestionSignal;
  readonly reason: string;
}

const DAY_MS = 86_400_000;
const MIN_SHARED_TAGS = 2;
const WATCH_PATH = /^\/watch\/([^/]+)$/;

export function suggestionKey(
  source: ContentRef,
  target: ContentRef,
  relation: ContentLinkParams['relation']
): string {
  return `${contentRefKey(source)}>${contentRefKey(target)}>${relation}`;
}

/** The ids of own videos a text points at with a watch URL, each with the second of its `t` parameter. */
function watchLinksIn(text: string, ownIds: ReadonlySet<string>) {
  const found: { videoId: string; startMs: number | null }[] = [];
  for (const [candidate] of text.matchAll(/https?:\/\/[^\s)>\]]+/g)) {
    const url = URL.canParse(candidate) ? new URL(candidate) : null;
    const id = url && WATCH_PATH.exec(url.pathname)?.[1];
    if (!id || !ownIds.has(id)) continue;
    const seconds = Number.parseInt(url.searchParams.get('t') ?? '', 10);
    found.push({
      videoId: id,
      startMs: Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : null,
    });
  }
  return found;
}

const clock = (ms: number) => {
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

/**
 * The four signals the platform already has, each with a stated reason: a watch URL in the
 * creator's own text, consecutive episodes with no `previous` link, a Short and a long video of
 * one day sharing tags, and a post sharing a video at a timestamp. No model: every rule reads
 * fields that are there.
 */
export function suggestCreatorLinks(input: CreatorSuggestionInput): SuggestedLinkDraft[] {
  const drafts: SuggestedLinkDraft[] = [];
  const seen = new Set<string>();
  const add = (draft: Omit<SuggestedLinkDraft, 'key'>) => {
    const key = suggestionKey(draft.source, draft.target, draft.params.relation);
    if (seen.has(key) || input.existing.has(key) || input.dismissed.has(key)) return;
    seen.add(key);
    drafts.push({ ...draft, key });
  };

  const ownIds = new Set(input.videos.map(({ id }) => id));
  const formatOf = new Map(input.videos.map(({ id, format }) => [id, format]));

  const texts: SuggestionText[] = [
    ...input.videos.map((video) => ({
      ref: { type: 'video', id: video.id } as ContentRef,
      text: video.description,
    })),
    ...input.texts,
  ];
  for (const { ref, text } of texts) {
    for (const { videoId, startMs } of watchLinksIn(text, ownIds)) {
      const target: ContentRef = { type: 'video', id: videoId };
      if (contentRefKey(target) === contentRefKey(ref)) continue;
      const fromShort = ref.type === 'video' && formatOf.get(ref.id) === 'short';
      add({
        source: ref,
        target,
        params: { relation: fromShort ? 'full_video' : 'related' },
        anchors: { ...NO_ANCHORS, targetStartMs: startMs },
        signal: 'watch_url',
        reason:
          startMs === null
            ? 'Its text links to this video'
            : `Its text links to this video at ${clock(startMs)}`,
      });
    }
  }

  for (const { playlistId, videoIds } of input.series) {
    for (let index = 1; index < videoIds.length; index += 1) {
      const current = videoIds[index];
      const before = videoIds[index - 1];
      if (!(current && before)) continue;
      add({
        source: { type: 'episode', playlistId, videoId: current },
        target: { type: 'episode', playlistId, videoId: before },
        params: { relation: 'previous' },
        anchors: NO_ANCHORS,
        signal: 'series_order',
        reason: `Episode ${index + 1} follows episode ${index} in the series and does not say so`,
      });
    }
  }

  const shorts = input.videos.filter(({ format }) => format === 'short');
  const longs = input.videos.filter(({ format }) => format === 'standard');
  const pairs = shorts.flatMap((short) =>
    longs.flatMap((long) => {
      const shared = short.tags.filter((tag) => long.tags.includes(tag)).length;
      const apart = Math.abs(short.createdAt.getTime() - long.createdAt.getTime());
      return shared >= MIN_SHARED_TAGS && apart <= DAY_MS ? [{ short, long, shared }] : [];
    })
  );
  for (const { short, long, shared } of pairs.sort((a, b) => b.shared - a.shared)) {
    add({
      source: { type: 'video', id: short.id },
      target: { type: 'video', id: long.id },
      params: { relation: 'full_video' },
      anchors: NO_ANCHORS,
      signal: 'short_and_long',
      reason: `Uploaded within a day of each other, sharing ${shared} tags`,
    });
  }

  for (const { postId, videoId, startMs } of input.videoShares) {
    add({
      source: { type: 'post', id: postId },
      target: { type: 'video', id: videoId },
      params: { relation: 'discussion' },
      anchors: { ...NO_ANCHORS, targetStartMs: startMs },
      signal: 'video_share',
      reason: `The post shares this video at ${clock(startMs)}`,
    });
  }

  return drafts;
}
