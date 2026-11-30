import { CHANNEL_ID } from '@vp/web-testing';
import { serverRender } from '@vp/web-testing/server';
import { getRouter } from '#app/router';

describe('apps/client/web: /channel/$channelId', () => {
  it('answers 301 to the built page of the channel, without asking the API', async () => {
    const { status, location } = await serverRender(getRouter, `/channel/${CHANNEL_ID}`);

    expect(status).toBe(301);
    expect(location).toBe(`/channels/${CHANNEL_ID}`);
  });
});
