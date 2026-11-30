import { QueryClient } from '@tanstack/react-query';
import { createActingChannelStore, GUEST } from '@vp/queries';
import { account, api, apiServer } from '@vp/web-testing';
import { servePage } from '#app/features/page-builder/__tests__/page-api.fixture';
import { pageKeys } from '../page-queries';
import { prefetchPageBuilder } from '../prefetch-page-builder';

const TEAM = '0190c3a0-5e1d-7000-8000-0000000fe010';

function prefetch(auth: Parameters<typeof prefetchPageBuilder>[0]['auth'], selected?: string) {
  const queryClient = new QueryClient();
  const actingChannel = createActingChannelStore();
  actingChannel.select(selected);
  onTestFinished(() => actingChannel.select(undefined));
  apiServer.use(...servePage().handlers);
  return {
    queryClient,
    run: () => prefetchPageBuilder({ api, queryClient, auth, actingChannel }),
  };
}

describe('apps/client/studio: prefetchPageBuilder', () => {
  it('fills the draft of the channel the viewer acts on', async () => {
    const { queryClient, run } = prefetch({ status: 'signed-in', account: account() }, TEAM);

    await run();

    expect(queryClient.getQueryData(pageKeys.draft(TEAM))).toBeDefined();
  });

  it('asks nothing of a guest', async () => {
    const { queryClient, run } = prefetch(GUEST);

    await run();

    expect(queryClient.getQueryCache().getAll()).toEqual([]);
  });
});
