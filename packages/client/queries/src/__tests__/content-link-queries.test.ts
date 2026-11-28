import { getVideoEndScreen, lookupContentLinks, recordLinkEvents } from '@vp/api-contracts';
import { VIDEO_ID, api, apiServer, mockEndpoint } from '@vp/web-testing';
import { HttpResponse } from 'msw/http';
import {
  contentLinkKeys,
  linkedContentQueryOptions,
  recordLinkEvent,
  videoEndScreenQueryOptions,
} from '../content-link-queries';
import { createQueryClient } from '../create-query-client';

const OTHER_ID = '0190c3a0-5e1d-7000-8000-00000000b002';
const LINK_ID = '0190c3a0-5e1d-7000-8000-00000000d001';
const video = (id: string) => ({ type: 'video' as const, id });

describe('@vp/queries: content link queries', () => {
  it('keys a lookup by its items and the viewer, so neither shares an entry', () => {
    const keyOf = (ids: string[], viewer: string | null) =>
      linkedContentQueryOptions(api, ids.map(video), viewer).queryKey;

    expect(keyOf([VIDEO_ID], null)).not.toEqual(keyOf([OTHER_ID], null));
    expect(keyOf([VIDEO_ID], null)).not.toEqual(keyOf([VIDEO_ID], 'viewer-1:primary'));
  });

  it.each([
    {
      query: 'a lookup',
      queryKey: linkedContentQueryOptions(api, [video(VIDEO_ID)], null).queryKey,
    },
    { query: 'an end screen', queryKey: videoEndScreenQueryOptions(api, VIDEO_ID, null).queryKey },
  ])('files $query under the content links key, so one invalidation reaches it', ({ queryKey }) => {
    expect(queryKey.slice(0, contentLinkKeys.all.length)).toEqual([...contentLinkKeys.all]);
  });

  it('asks for nothing when a page shows no item', () => {
    expect(linkedContentQueryOptions(api, [], null).enabled).toBe(false);
  });

  it('reads the links of every item in one call', async () => {
    const bodies: unknown[] = [];
    apiServer.use(
      mockEndpoint(lookupContentLinks, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({
          items: [VIDEO_ID, OTHER_ID].map((id) => ({ ref: video(id), outgoing: [], incoming: [] })),
        });
      })
    );

    const loaded = await createQueryClient().query(
      linkedContentQueryOptions(api, [video(VIDEO_ID), video(OTHER_ID)], null)
    );

    expect(bodies).toEqual([{ refs: [video(VIDEO_ID), video(OTHER_ID)] }]);
    expect(loaded.items).toHaveLength(2);
  });

  it('reads the end screen of a video', async () => {
    apiServer.use(
      mockEndpoint(getVideoEndScreen, () => HttpResponse.json({ endScreen: null, fallback: true }))
    );

    const loaded = await createQueryClient().query(videoEndScreenQueryOptions(api, VIDEO_ID, null));

    expect(loaded).toEqual({ endScreen: null, fallback: true });
  });

  it('sends a link event and never fails the page when it cannot', async () => {
    const received: unknown[] = [];
    apiServer.use(
      mockEndpoint(recordLinkEvents, async ({ request }) => {
        received.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      })
    );

    await recordLinkEvent(api, { linkId: LINK_ID, videoId: VIDEO_ID, kind: 'click' });
    apiServer.use(mockEndpoint(recordLinkEvents, () => HttpResponse.error()));

    await expect(
      recordLinkEvent(api, { linkId: LINK_ID, videoId: VIDEO_ID, kind: 'impression' })
    ).resolves.toBeUndefined();
    expect(received).toEqual([{ items: [{ linkId: LINK_ID, videoId: VIDEO_ID, kind: 'click' }] }]);
  });
});
