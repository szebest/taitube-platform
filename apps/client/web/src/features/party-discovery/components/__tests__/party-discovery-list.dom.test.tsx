import { act, screen, waitFor, within } from '@testing-library/react';
import { PARTY_ID, partyCard } from '@vp/web-testing';
import { renderPartyDiscovery } from '#app/features/party-discovery/__tests__/render-party-discovery';

const cardNamed = (name: string) => screen.getByRole('link', { name }).closest('article');

describe('apps/client/web: the discovery list', () => {
  it('starts a public room from the empty state, with the public preset, and opens it', async () => {
    const { user, created, router } = await renderPartyDiscovery();

    expect(
      await screen.findByRole('heading', { name: 'No parties right now' })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start a party' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/parties/${PARTY_ID}`));
    expect(created).toEqual([{ visibility: 'public', preset: 'public', hostAs: 'user' }]);
  });

  it('says nothing matches the filters, and Clear filters goes back to the whole list', async () => {
    const { user, asked } = await renderPartyDiscovery({ path: '/parties?status=now&space=true' });

    expect(
      await screen.findByRole('heading', { name: 'Nothing matches these filters' })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    await waitFor(() => expect(asked.at(-1)).toBe(''));
    expect(asked[0]).toBe('?status=now&space=true');
  });

  it('keeps the grid and says so when the browser goes offline', async () => {
    await renderPartyDiscovery({ pages: [[partyCard({ name: 'Friday film' })]] });
    await screen.findByRole('link', { name: 'Friday film' });

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });

    expect(await screen.findByText('You are offline. Showing the last list.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Friday film' })).toBeInTheDocument();
  });

  it('quietly says live updates are paused when the stream breaks, and the page still works', async () => {
    const { events } = await renderPartyDiscovery({
      pages: [[partyCard({ name: 'Friday film' })]],
    });
    await screen.findByRole('link', { name: 'Friday film' });

    act(() => events.emit('open', {}));
    expect(screen.queryByText('Live updates paused')).not.toBeInTheDocument();
    act(() => events.emit('error', {}));

    expect(await screen.findByText('Live updates paused')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Friday film' })).toBeInTheDocument();
  });

  it('updates the count of a card when a join elsewhere is pushed', async () => {
    const card = partyCard({ name: 'Friday film', presentCount: 3 });
    const { send } = await renderPartyDiscovery({ pages: [[card]] });
    expect(await screen.findByText('3 watching')).toBeInTheDocument();

    act(() =>
      send({ type: 'party.counts', payload: { counts: [{ id: card.id, presentCount: 4 }] } })
    );

    expect(await screen.findByText('4 watching')).toBeInTheDocument();
  });

  it('turns a closed room to Ended in place, without moving the cards around it', async () => {
    const first = partyCard({ name: 'Friday film' });
    const second = partyCard({ name: 'Late quiz' });
    const { send } = await renderPartyDiscovery({ pages: [[first, second]] });
    await screen.findByRole('link', { name: 'Friday film' });

    act(() => send({ type: 'party.closed', payload: { id: first.id } }));

    const ended = cardNamed('Friday film');
    expect(ended && (await within(ended).findByText('Ended'))).toBeTruthy();
    expect(ended).toHaveAttribute('data-state', 'ended');
    const names = screen
      .getAllByRole('article')
      .map((article) => within(article).getAllByRole('link')[0]?.textContent);
    expect(names).toEqual(['Friday film', 'Late quiz']);
  });

  it('raises a pill for a new matching room over the grid, and fetches only when it is pressed', async () => {
    const existing = partyCard({ name: 'Friday film' });
    const { user, send, asked } = await renderPartyDiscovery({ pages: [[existing]] });
    await screen.findByRole('link', { name: 'Friday film' });

    act(() => send({ type: 'party.opened', payload: { card: partyCard({ name: 'Brand new' }) } }));
    act(() =>
      send({ type: 'party.opened', payload: { card: partyCard({ name: 'Brand newer' }) } })
    );

    const pill = await screen.findByRole('button', { name: '2 new parties' });
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(asked).toHaveLength(1);

    await user.click(pill);

    await waitFor(() => expect(asked).toHaveLength(2));
    expect(screen.queryByRole('button', { name: /new part/ })).not.toBeInTheDocument();
  });

  it('ignores a pushed room the view does not match', async () => {
    const { send } = await renderPartyDiscovery({
      path: '/parties?language=pl',
      pages: [[partyCard({ name: 'Polski seans', language: 'pl' })]],
    });
    await screen.findByRole('link', { name: 'Polski seans' });

    act(() => send({ type: 'party.opened', payload: { card: partyCard({ language: 'en' }) } }));

    expect(screen.queryByRole('button', { name: /new part/ })).not.toBeInTheDocument();
  });
});
