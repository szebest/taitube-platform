import {
  type Account,
  createWatchParty,
  getWatchParty,
  listWatchParties,
  type WatchPartyCardView,
  type WatchPartyDiscoveryEvent,
} from '@vp/api-contracts';
import { ErrorCodes } from '@vp/errors';
import { mockEndpoint, partyCard, partyPreview, partyRoom, problemReply } from '@vp/web-testing';
import { renderRoute, stubEventSource } from '@vp/web-testing/dom';
import { type HttpHandler, HttpResponse } from 'msw/http';
import { loaderApi } from '#app/__tests__/loader-api';
import { signInBrowser } from '#app/__tests__/providers';
import { getRouter } from '#app/router';

interface DiscoveryOptions {
  path?: string;
  /** The pages the API answers, in order: the first for no cursor, then one for each cursor it hands out. */
  pages?: readonly WatchPartyCardView[][];
  viewer?: Account;
  /** Fails the list request instead of answering it. */
  fail?: boolean;
  handlers?: HttpHandler[];
}

/**
 * `/parties` over `pages`: every list request is recorded in `asked`, the stream is the spec's to `emit`
 * on, and a started room is recorded in `created`.
 */
export async function renderPartyDiscovery({
  path = '/parties',
  pages = [[]],
  viewer,
  fail = false,
  handlers = [],
}: DiscoveryOptions = {}) {
  const events = stubEventSource();
  const asked: string[] = [];
  const created: unknown[] = [];

  const rendered = await renderRoute(getRouter, path, {
    handlers: [
      ...handlers,
      ...(viewer ? [signInBrowser(viewer)] : []),
      mockEndpoint(listWatchParties, ({ request }) => {
        const { search, searchParams } = new URL(request.url);
        asked.push(search);
        if (fail) return problemReply(ErrorCodes.DATABASE_UNAVAILABLE);

        const index = Number(searchParams.get('cursor') ?? 0);
        const items = pages[index] ?? [];
        return HttpResponse.json({
          items,
          nextCursor: index + 1 < pages.length ? String(index + 1) : null,
        });
      }),
      mockEndpoint(createWatchParty, async ({ request }) => {
        created.push(await request.json());
        return HttpResponse.json(partyRoom(), { status: 201 });
      }),
      mockEndpoint(getWatchParty, () => HttpResponse.json(partyPreview())),
      ...loaderApi(),
    ],
  });

  const send = (event: WatchPartyDiscoveryEvent) => events.emit(event.type, event);

  return { ...rendered, events, send, asked, created, partyCard };
}
