import { listWatchParties } from '@vp/api-contracts';
import { mockEndpoint, partyCard } from '@vp/web-testing';
import { serverRender } from '@vp/web-testing/server';
import { HttpResponse } from 'msw/http';
import { headOf } from '#app/__tests__/head-tags';
import { loaderApi } from '#app/__tests__/loader-api';
import { getRouter } from '#app/router';

async function renderParties(path: string) {
  const asked: string[] = [];
  const rendered = await serverRender(getRouter, path, {
    handlers: [
      mockEndpoint(listWatchParties, ({ request }) => {
        asked.push(new URL(request.url).search);
        return HttpResponse.json({
          items: [partyCard({ name: 'Friday film' }), partyCard({ name: 'Late quiz' })],
          nextCursor: null,
        });
      }),
      ...loaderApi(),
    ],
  });
  return { ...rendered, asked };
}

describe('apps/client/web: /parties', () => {
  it('server-renders the rooms from one list request, the bare path asking for no filter', async () => {
    const { status, main, asked } = await renderParties('/parties');

    expect(status).toBe(200);
    expect(main).toContain('Friday film');
    expect(main).toContain('Late quiz');
    expect(asked).toEqual(['']);
  });

  it('asks for exactly the filters of a shared URL', async () => {
    const { main, asked } = await renderParties(
      '/parties?status=lobby&language=pl&space=true&kind=playlist&sort=newest&q=Film%20Night'
    );

    expect(main).toContain('Friday film');
    expect(asked).toEqual([
      '?q=film+night&status=lobby&language=pl&kind=playlist&sort=newest&space=true',
    ]);
  });

  it.each([
    {
      label: 'an unknown status',
      path: '/parties?status=soon&sort=newest',
      canonical: '/parties?sort=newest',
    },
    {
      label: 'a category that is not an id',
      path: '/parties?category=music',
      canonical: '/parties',
    },
    { label: 'a flag that is not true', path: '/parties?space=maybe', canonical: '/parties' },
  ])('sends $label to the URL with the defaults', async ({ path, canonical }) => {
    const { status, location } = await renderParties(path);

    expect(status).toBe(307);
    expect(location).toBe(canonical);
  });

  it('is indexable, and every filtered variant names /parties as its canonical', async () => {
    const { html } = await renderParties('/parties?status=now&sort=trending');

    const head = headOf(html);
    expect(head).toContain('<link rel="canonical" href="http://localhost:5173/parties">');
    expect(head).toContain('<meta name="robots" content="index, follow">');
    expect(head).toContain('<title>Watch parties</title>');
  });
});
