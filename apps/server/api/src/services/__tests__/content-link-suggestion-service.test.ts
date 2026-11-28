import { expectErr, expectOk } from '@kit/testing/result';
import { contentRefKey } from '@vp/domain';
import { ErrorCodes } from '@vp/errors';
import { uuidv7 } from 'uuidv7';
import { ContentLinkSuggestionService } from '../content-link-suggestion-service';
import {
  acting,
  CHANNEL_A,
  CHANNEL_B,
  CREATOR_A,
  CREATOR_B,
  linkHarness,
  VIEWER,
  video,
} from './content-link-harness';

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
  describe('series of the acting channel', () => {
    const EDITOR = {
      id: '00000000-0000-7000-8000-0000000d0001',
      role: 'CREATOR' as const,
      memberships: { [CHANNEL_A]: { role: 'editor' as const, ownerId: CREATOR_A.id } },
    };

    const seedSeries = async (videoIds: string[]) => {
      const id = uuidv7();
      expectOk(
        await h.repositories.playlists.create({
          id,
          ownerId: CREATOR_A.id,
          title: 'Series',
          description: '',
          visibility: 'public',
          kind: 'series',
        })
      );
      expectOk(
        await h.repositories.playlists.appendItems(
          id,
          videoIds.map((videoId) => ({ id: uuidv7(), videoId, addedBy: CREATOR_A.id })),
          CREATOR_A.id
        )
      );
    };
    const signals = async (user: typeof EDITOR | typeof CREATOR_A) =>
      expectOk(await service.suggestions(user, ownChannel)).map(({ signal }) => signal);

    it('reads the series of the channel owner when an editor asks', async () => {
      await seedSeries([video('a', 1).id, video('a', 2).id]);

      expect(await signals(EDITOR)).toContain('series_order');
    });

    it('leaves out an episode that belongs to another channel', async () => {
      await h.seed(video('b', 1), CREATOR_B, CHANNEL_B);
      await seedSeries([video('a', 1).id, video('b', 1).id]);

      expect(await signals(CREATOR_A)).not.toContain('series_order');
    });
  });

  it('reads the threads of the acting channel only, never those of its viewers', async () => {
    await h.seed(video('a', 3), CREATOR_A, CHANNEL_A);
    const viewerChannel = uuidv7();
    expectOk(
      await h.repositories.channels.create({
        id: viewerChannel,
        userId: VIEWER.id,
        handle: 'viewer',
        displayName: 'viewer',
      })
    );
    const threadBy = async (authorId: string, authorChannelId: string) =>
      expectOk(
        await h.repositories.videoThreads.create(
          {
            id: uuidv7(),
            videoId: video('a', 1).id,
            channelId: CHANNEL_A,
            authorId,
            authorChannelId,
            anchorMs: 1_000,
            title: 'Thread',
            body: `see https://taitube.example/watch/${video('a', 3).id}`,
            moderation: {
              moderationState: 'published',
              moderationDisclosure: null,
              heldReason: null,
              looksLikeQuestion: false,
            },
          },
          5
        )
      );
    await threadBy(VIEWER.id, viewerChannel);

    const fromViewer = expectOk(await service.suggestions(CREATOR_A, ownChannel));
    await threadBy(CREATOR_A.id, CHANNEL_A);
    const withOwn = expectOk(await service.suggestions(CREATOR_A, ownChannel));

    expect(
      fromViewer.filter(({ target }) => contentRefKey(target) === contentRefKey(video('a', 3)))
    ).toEqual([]);
    expect(
      withOwn.filter(({ target }) => contentRefKey(target) === contentRefKey(video('a', 3)))
    ).toHaveLength(1);
  });
});
