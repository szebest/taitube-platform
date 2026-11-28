import { ok } from '@kit/result';
import { expectErr, expectOk } from '@kit/testing/result';
import type { ReplaceEndScreenBody } from '@vp/api-contracts';
import { type LinkPolicy, NO_ANCHORS } from '@vp/domain';
import { ErrorCodes } from '@vp/errors';
import { uuidv7 } from 'uuidv7';
import { VideoEndScreenService } from '../video-end-screen-service';
import {
  CHANNEL_A,
  CHANNEL_B,
  CREATOR_A,
  CREATOR_B,
  VIEWER,
  linkHarness,
  video,
} from './content-link-harness';

const source = video('a', 1);
const next = video('a', 2);
const foreign = video('b', 1);
const body = (items: ReplaceEndScreenBody['items']) => ({
  layout: 'grid' as const,
  startsAtMs: 590_000,
  items,
  showSubscribe: false,
  version: 0,
});

describe('apps/server/api/services: VideoEndScreenService', () => {
  let h: Awaited<ReturnType<typeof linkHarness>>;
  let service: VideoEndScreenService;

  beforeEach(async () => {
    h = await linkHarness();
    const { repositories } = h;
    service = new VideoEndScreenService({
      endScreens: repositories.videoEndScreens,
      videos: repositories.videos,
      links: repositories.contentLinks,
      refs: repositories.contentRefs,
      watchHistory: repositories.watchHistory,
      playlists: repositories.playlists,
      audit: repositories.channelAudit,
    });
    await h.seed(source, CREATOR_A, CHANNEL_A);
    await h.seed(next, CREATOR_A, CHANNEL_A);
    await h.seed(foreign, CREATOR_B, CHANNEL_B);
  });

  it('audits a replaced end screen on the channel of the video', async () => {
    expectOk(await service.replace(CREATOR_A, source.id, body([{ type: 'subscribe' }])));

    const entries = expectOk(
      await h.repositories.channelAudit.list(CHANNEL_A, { cursor: null, limit: 10 })
    );
    expect(entries).toMatchObject([
      { action: 'end_screen.replaced', targetType: 'video', targetId: source.id },
    ]);
  });

  describe('a pick from another channel', () => {
    const replaceWith = async (policy: LinkPolicy, linked: boolean) => {
      expectOk(await h.repositories.contentLinks.setLinkPolicy(CHANNEL_B, policy));
      if (linked) {
        expectOk(
          await h.repositories.contentLinks.insertGuarded(
            {
              id: uuidv7(),
              source,
              target: foreign,
              params: { relation: 'related' },
              anchors: NO_ANCHORS,
              status: 'active',
              sourceChannelId: CHANNEL_A,
              targetChannelId: CHANNEL_B,
              origin: 'creator',
              createdBy: CREATOR_A.id,
              decidedBy: null,
              createdAt: new Date(),
            },
            () => ok(undefined)
          )
        );
      }
      return service.replace(CREATOR_A, source.id, body([{ type: 'content', ref: foreign }]));
    };

    it.each([
      { policy: 'block' as const, linked: false, allowed: false },
      { policy: 'block' as const, linked: true, allowed: false },
      { policy: 'approve' as const, linked: false, allowed: false },
      { policy: 'approve' as const, linked: true, allowed: true },
      { policy: 'allow' as const, linked: false, allowed: true },
    ])(
      'under $policy, with an active link $linked, is allowed: $allowed',
      async ({ policy, linked, allowed }) => {
        const result = await replaceWith(policy, linked);

        if (allowed) expectOk(result);
        else expect(expectErr(result).code).toBe(ErrorCodes.END_SCREEN_INVALID);
      }
    );
  });

  it('names the next episode of the series that holds the video, with no link between them', async () => {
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
        [source, next].map(({ id: videoId }) => ({ id: uuidv7(), videoId, addedBy: CREATOR_A.id })),
        CREATOR_A.id
      )
    );
    expectOk(await service.replace(CREATOR_A, source.id, body([{ type: 'next_episode' }])));

    const read = expectOk(await service.read(VIEWER, source.id));

    expect(read.endScreen?.items).toMatchObject([{ type: 'next_episode', ref: next }]);
  });
});
