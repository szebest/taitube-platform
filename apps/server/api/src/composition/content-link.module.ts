import type { Container } from '@kit/composition';
import { Adapters } from '@vp/adapters/composition';
import { ContentLinkCache } from '../services/content-link-cache';
import { ContentLinkNotifier } from '../services/content-link-notifier';
import { ContentLinkReads } from '../services/content-link-reads';
import { ContentLinkService } from '../services/content-link-service';
import { ContentLinkSuggestionService } from '../services/content-link-suggestion-service';
import { VideoEndScreenService } from '../services/video-end-screen-service';
import { Services } from './service-tokens';

export function registerContentLinkServices(c: Container): Container {
  return c
    .provide(Services.ContentLinkCache, (c) => new ContentLinkCache(c.get(Adapters.Cache)))
    .provide(
      Services.ContentLinkService,
      (c) =>
        new ContentLinkService({
          links: c.get(Adapters.Repositories).contentLinks,
          refs: c.get(Adapters.Repositories).contentRefs,
          channels: c.get(Adapters.Repositories).channels,
          restrictions: c.get(Adapters.Repositories).channelUserRestrictions,
          stats: c.get(Adapters.Repositories).contentLinkStats,
          cache: c.get(Services.ContentLinkCache),
          notifier: new ContentLinkNotifier({
            channels: c.get(Adapters.Repositories).channels,
            members: c.get(Adapters.Repositories).channelMembers,
            notifications: c.get(Adapters.Repositories).notifications,
            audit: c.get(Adapters.Repositories).channelAudit,
          }),
          now: Date.now,
        })
    )
    .provide(
      Services.ContentLinkReads,
      (c) =>
        new ContentLinkReads({
          links: c.get(Adapters.Repositories).contentLinks,
          refs: c.get(Adapters.Repositories).contentRefs,
          clips: c.get(Adapters.Repositories).clips,
          watchHistory: c.get(Adapters.Repositories).watchHistory,
          cache: c.get(Services.ContentLinkCache),
        })
    )
    .provide(
      Services.ContentLinkSuggestionService,
      (c) =>
        new ContentLinkSuggestionService({
          videos: c.get(Adapters.Repositories).videos,
          posts: c.get(Adapters.Repositories).channelPosts,
          threads: c.get(Adapters.Repositories).videoThreads,
          playlists: c.get(Adapters.Repositories).playlists,
          links: c.get(Adapters.Repositories).contentLinks,
          dismissals: c.get(Adapters.Repositories).contentLinkDismissals,
        })
    )
    .provide(
      Services.VideoEndScreenService,
      (c) =>
        new VideoEndScreenService({
          endScreens: c.get(Adapters.Repositories).videoEndScreens,
          videos: c.get(Adapters.Repositories).videos,
          links: c.get(Adapters.Repositories).contentLinks,
          refs: c.get(Adapters.Repositories).contentRefs,
          watchHistory: c.get(Adapters.Repositories).watchHistory,
          playlists: c.get(Adapters.Repositories).playlists,
          audit: c.get(Adapters.Repositories).channelAudit,
        })
    );
}
