import { getWatchParty, listWatchParties } from '@vp/api-contracts';
import { api, apiServer, mockEndpoint, PARTY_ID, partyCard, partyRoom } from '@vp/web-testing';
import { HttpResponse } from 'msw/http';
import { createQueryClient } from '../create-query-client';
import {
  myWatchPartiesQueryOptions,
  type PartyDiscoveryFilters,
  partyDiscoveryItems,
  watchPartyDiscoveryQueryOptions,
  watchPartyKeys,
  watchPartyPreviewQueryOptions,
} from '../watch-party-queries';

describe('@vp/queries: watch party queries', () => {
  it('keys a preview by the room and the invite, so an invite never shares an entry with the bare link', () => {
    expect(watchPartyPreviewQueryOptions(api, PARTY_ID).queryKey).not.toEqual(
      watchPartyPreviewQueryOptions(api, PARTY_ID, 'invite-1').queryKey
    );
  });

  it.each([
    { query: 'the preview', queryKey: watchPartyPreviewQueryOptions(api, PARTY_ID).queryKey },
    { query: 'my rooms', queryKey: myWatchPartiesQueryOptions(api).queryKey },
  ])('files $query under the watch parties key', ({ queryKey }) => {
    expect(queryKey.slice(0, watchPartyKeys.all.length)).toEqual([...watchPartyKeys.all]);
  });

  it('loads a preview with the invite as a query parameter', async () => {
    let seen: string | null = null;
    apiServer.use(
      mockEndpoint(getWatchParty, ({ request }) => {
        seen = new URL(request.url).searchParams.get('invite');
        return HttpResponse.json({
          ...partyRoom(),
          features: { voice: false },
          roster: { faces: [], others: 0, discord: 0, guests: 0, total: 0 },
          viewer: {
            memberKey: null,
            permissions: [],
            roleIds: [],
            canJoin: 'yes',
            actions: ['guest', 'sign_in'],
          },
        });
      })
    );

    const loaded = await createQueryClient().query(
      watchPartyPreviewQueryOptions(api, PARTY_ID, 'invite-1')
    );

    expect(seen).toBe('invite-1');
    expect(loaded.name).toBe('Movie night');
  });

  describe('discovery', () => {
    const ALL: PartyDiscoveryFilters = {
      status: 'all',
      access: 'any',
      size: 'any',
      space: false,
      followed: false,
      creator: false,
      kind: 'any',
      sort: 'members',
    };

    it('drops a room that a later keyset page repeats, keeping its first place', () => {
      const [a, b, c] = [partyCard(), partyCard(), partyCard()] as const;

      expect(
        partyDiscoveryItems([{ items: [a, b] }, { items: [b, c] }]).map(({ id }) => id)
      ).toEqual([a.id, b.id, c.id]);
    });

    it.each([
      { scenario: 'every default', filters: {}, query: '' },
      {
        scenario: 'each narrowing filter',
        filters: {
          q: 'film',
          status: 'now',
          category: 'c1',
          language: 'pl',
          access: 'password',
          size: 'small',
          space: true,
          followed: true,
          creator: true,
          kind: 'playlist',
          sort: 'trending',
        },
        query:
          '?q=film&status=now&category=c1&language=pl&access=password&size=small&kind=playlist&sort=trending&space=true&followed=true&creator=true',
      },
    ] as const)('asks for $scenario', async ({ filters, query }) => {
      let seen = '';
      apiServer.use(
        mockEndpoint(listWatchParties, ({ request }) => {
          seen = new URL(request.url).search;
          return HttpResponse.json({ items: [], nextCursor: null });
        })
      );

      await createQueryClient().infiniteQuery(
        watchPartyDiscoveryQueryOptions(api, { ...ALL, ...filters })
      );

      expect(seen).toBe(query);
    });

    it('files each filtered view under its own key inside the watch parties key', () => {
      const keys = [ALL, { ...ALL, status: 'now' as const }].map(
        (filters) => watchPartyDiscoveryQueryOptions(api, filters).queryKey
      );

      expect(keys[0]).not.toEqual(keys[1]);
      expect(keys[0]?.slice(0, watchPartyKeys.all.length)).toEqual([...watchPartyKeys.all]);
    });
  });
});
