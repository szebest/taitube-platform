import { expectOk } from '@kit/testing/result';
import { VideoEndScreenService } from '../video-end-screen-service';
import { CHANNEL_A, CREATOR_A, linkHarness, video } from './content-link-harness';

const source = video('a', 1);
const body = {
  layout: 'grid' as const,
  startsAtMs: 590_000,
  items: [{ type: 'subscribe' as const }],
  showSubscribe: false,
  version: 0,
};

describe('apps/server/api/services: VideoEndScreenService', () => {
  it('audits a replaced end screen on the channel of the video', async () => {
    const { repositories, seed } = await linkHarness();
    await seed(source, CREATOR_A, CHANNEL_A);
    const service = new VideoEndScreenService({
      endScreens: repositories.videoEndScreens,
      videos: repositories.videos,
      links: repositories.contentLinks,
      refs: repositories.contentRefs,
      watchHistory: repositories.watchHistory,
      audit: repositories.channelAudit,
    });

    expectOk(await service.replace(CREATOR_A, source.id, body));

    const entries = expectOk(
      await repositories.channelAudit.list(CHANNEL_A, { cursor: null, limit: 10 })
    );
    expect(entries).toMatchObject([
      { action: 'end_screen.replaced', targetType: 'video', targetId: source.id },
    ]);
  });
});
