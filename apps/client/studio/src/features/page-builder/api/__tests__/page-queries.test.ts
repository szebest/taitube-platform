import { QueryClient } from '@tanstack/react-query';
import { api, apiServer } from '@vp/web-testing';
import { REVISION_IDS, servePage } from '#app/features/page-builder/__tests__/page-api.fixture';
import {
  pageDraftQueryOptions,
  pageKeys,
  pageRevisionsQueryOptions,
  pageSchedulesQueryOptions,
} from '../page-queries';

const FIRST = '0190c3a0-5e1d-7000-8000-0000000fe001';
const SECOND = '0190c3a0-5e1d-7000-8000-0000000fe002';

describe('apps/client/studio: page queries', () => {
  it('keeps every channel and kind of read under its own key', () => {
    const keys = [
      pageKeys.draft(FIRST),
      pageKeys.draft(SECOND),
      pageKeys.revisions(FIRST),
      pageKeys.schedules(FIRST),
    ].map((key) => key.join('/'));

    expect(new Set(keys).size).toBe(keys.length);
  });

  it('reads the draft, the revisions and the schedules from the API', async () => {
    apiServer.use(...servePage({ version: 3 }).handlers);
    const queryClient = new QueryClient();

    const draft = await queryClient.query(pageDraftQueryOptions(api, FIRST));
    const revisions = await queryClient.infiniteQuery(pageRevisionsQueryOptions(api, FIRST));
    const schedules = await queryClient.query(pageSchedulesQueryOptions(api, FIRST));

    expect(draft.version).toBe(3);
    expect(revisions.pages[0]?.items.map(({ id }) => id)).toEqual([...REVISION_IDS]);
    expect(schedules.items).toEqual([]);
  });
});
