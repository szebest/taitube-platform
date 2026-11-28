import { all, andThenAsync, isErr, ok, type Result } from '@kit/result';
import type { SuggestedLink } from '@vp/api-contracts';
import type {
  ChannelPostRepositoryPort,
  ContentLinkDismissalRepositoryPort,
  ContentLinkRepositoryPort,
  PlaylistRepositoryPort,
  VideoRepository,
  VideoThreadRepositoryPort,
} from '@vp/core/repositories';
import { type ActingChannel, LINK_SUGGESTION_WINDOW, postTitleOf } from '@vp/domain';
import {
  type AuthorizationFailure,
  decideLinkWrite,
  type SuggestionText,
  type SuggestionVideo,
  type SuggestionVideoShare,
  suggestCreatorLinks,
  suggestionKey,
} from '@vp/domain-rules';
import type { DatabaseUnavailable } from '@vp/errors';
import type { UserContext } from '@vp/permissions';

export interface ContentLinkSuggestionServiceDeps {
  videos: Pick<VideoRepository, 'listByOwner'>;
  posts: Pick<ChannelPostRepositoryPort, 'listManaged'>;
  threads: Pick<VideoThreadRepositoryPort, 'listByVideo'>;
  playlists: Pick<PlaylistRepositoryPort, 'listOwned' | 'findItems'>;
  links: Pick<ContentLinkRepositoryPort, 'listBySourceChannel'>;
  dismissals: ContentLinkDismissalRepositoryPort;
}

export type LinkSuggestionsFailure = AuthorizationFailure | DatabaseUnavailable;

const THREAD_VIDEOS = 20;

/** The suggestions a creator sees over their last 200 items, computed on demand. */
export class ContentLinkSuggestionService {
  constructor(private readonly deps: ContentLinkSuggestionServiceDeps) {}

  async suggestions(
    user: UserContext,
    acting: ActingChannel
  ): Promise<Result<SuggestedLink[], LinkSuggestionsFailure>> {
    const allowed = decideLinkWrite(user, acting, 'link');
    if (isErr(allowed)) return allowed;

    const [videos, posts, series, existing, dismissed] = await Promise.all([
      this.deps.videos.listByOwner({
        ownerId: acting.ownerId,
        viewer: user,
        limit: LINK_SUGGESTION_WINDOW,
        status: 'READY',
      }),
      this.deps.posts.listManaged(acting.channelId, {
        status: 'published',
        cursor: null,
        limit: LINK_SUGGESTION_WINDOW,
      }),
      this.seriesOf(user, acting),
      this.deps.links.listBySourceChannel(
        acting.channelId,
        ['active', 'pending', 'suggested', 'broken'],
        5000
      ),
      this.deps.dismissals.dismissedKeys(acting.channelId),
    ]);
    if (isErr(videos)) return videos;
    if (isErr(posts)) return posts;
    if (isErr(series)) return series;
    if (isErr(existing)) return existing;
    if (isErr(dismissed)) return dismissed;

    const own = videos.value.filter(({ channelId }) => channelId === acting.channelId);
    const ownIds = new Set(own.map(({ id }) => id));
    const threads = await this.threadTexts(
      user,
      acting,
      own.slice(0, THREAD_VIDEOS).map(({ id }) => id)
    );
    return andThenAsync(threads, (threadTexts) => {
      const videoShares: SuggestionVideoShare[] = posts.value.flatMap(({ id, payload }) =>
        payload.kind === 'video_share' && payload.startMs !== null
          ? [{ postId: id, videoId: payload.videoId, startMs: payload.startMs }]
          : []
      );
      const texts: SuggestionText[] = [
        ...posts.value.map((post) => ({
          ref: { type: 'post' as const, id: post.id },
          text: postTitleOf(post.payload),
        })),
        ...threadTexts,
      ];
      const suggestionVideos: SuggestionVideo[] = own.map((video) => ({
        id: video.id,
        format: video.format,
        tags: video.tags ?? [],
        description: video.description ?? '',
        createdAt: video.createdAt,
      }));
      const drafts = suggestCreatorLinks({
        videos: suggestionVideos,
        texts,
        series: series.value.map((entry) => ({
          ...entry,
          videoIds: entry.videoIds.filter((id) => ownIds.has(id)),
        })),
        videoShares,
        existing: new Set(
          existing.value.map(({ source, target, params }) =>
            suggestionKey(source, target, params.relation)
          )
        ),
        dismissed: dismissed.value,
      });
      return ok(drafts);
    });
  }

  async dismiss(
    user: UserContext,
    acting: ActingChannel,
    key: string
  ): Promise<Result<void, LinkSuggestionsFailure>> {
    const allowed = decideLinkWrite(user, acting, 'link');
    if (isErr(allowed)) return allowed;
    return this.deps.dismissals.dismiss(acting.channelId, key, user.id);
  }

  private async seriesOf(
    user: UserContext,
    acting: ActingChannel
  ): Promise<Result<{ playlistId: string; videoIds: string[] }[], DatabaseUnavailable>> {
    const owned = await this.deps.playlists.listOwned({ ...user, id: acting.ownerId }, null);
    if (isErr(owned)) return owned;
    const series = owned.value.filter(({ kind }) => kind === 'series');
    const items = await Promise.all(series.map(({ id }) => this.deps.playlists.findItems(id)));
    const resolved = all(items);
    if (isErr(resolved)) return resolved;
    return ok(
      series.map(({ id }, index) => ({
        playlistId: id,
        videoIds: (resolved.value[index] ?? [])
          .filter(({ videoId }) => videoId !== null)
          .sort((a, b) => a.position - b.position)
          .map(({ videoId }) => videoId ?? ''),
      }))
    );
  }

  private async threadTexts(
    user: UserContext,
    acting: ActingChannel,
    videoIds: readonly string[]
  ): Promise<Result<SuggestionText[], DatabaseUnavailable>> {
    const lists = await Promise.all(
      videoIds.map((videoId) => this.deps.threads.listByVideo(videoId, { viewer: user, limit: 50 }))
    );
    const resolved = all(lists);
    if (isErr(resolved)) return resolved;
    return ok(
      resolved.value
        .flat()
        .filter(({ thread }) => thread.authorChannelId === acting.channelId)
        .map(({ thread }) => ({
          ref: { type: 'thread' as const, id: thread.id },
          text: thread.body,
        }))
    );
  }
}
