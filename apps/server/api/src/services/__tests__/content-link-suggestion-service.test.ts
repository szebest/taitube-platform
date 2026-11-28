import { expectErr, expectOk } from '@kit/testing/result';
import { ErrorCodes } from '@vp/errors';
import { ContentLinkSuggestionService } from '../content-link-suggestion-service';
import { acting, CHANNEL_A, CREATOR_A, linkHarness, VIEWER, video } from './content-link-harness';

describe('apps/server/api/services: ContentLinkSuggestionService', () => {
  let h: Awaited<ReturnType<typeof linkHarness>>;
  let service: ContentLinkSuggestionService;
  const ownChannel = acting(CREATOR_A, CHANNEL_A);

  beforeEach(async () => {
    h = await linkHarness();
    service = new ContentLinkSuggestionService({
      videos: h.repositories.videos,
      posts: h.repositories.channelPosts,
      threads: h.repositories.videoThreads,
      playlists: h.repositories.playlists,
      links: h.repositories.contentLinks,
      dismissals: h.repositories.contentLinkDismissals,
    });
    await h.seed(video('a', 2), CREATOR_A, CHANNEL_A);
    await h.seed(video('a', 1), CREATOR_A, CHANNEL_A, {
      description: `The rest: https://taitube.example/watch/${video('a', 2).id}?t=90`,
    });
  });

  it('suggests a link for a watch URL with its stated reason, until it is dismissed or made', async () => {
    const [first] = expectOk(await service.suggestions(CREATOR_A, ownChannel));

    expect(first).toMatchObject({
      signal: 'watch_url',
      source: video('a', 1),
      target: video('a', 2),
      anchors: { targetStartMs: 90_000 },
      reason: 'Its text links to this video at 1:30',
    });

    expectOk(await service.dismiss(CREATOR_A, ownChannel, first?.key ?? ''));
    expect(expectOk(await service.suggestions(CREATOR_A, ownChannel))).toEqual([]);
  });

  it('stops suggesting a link that now exists', async () => {
    expectOk(
      await h.service.create(CREATOR_A, {
        source: video('a', 1),
        target: video('a', 2),
        params: { relation: 'related' },
      })
    );

    expect(expectOk(await service.suggestions(CREATOR_A, ownChannel))).toEqual([]);
  });

  it('refuses a user who may not link', async () => {
    expect(expectErr(await service.suggestions(VIEWER, ownChannel)).code).toBe(
      ErrorCodes.FORBIDDEN
    );
  });
});
