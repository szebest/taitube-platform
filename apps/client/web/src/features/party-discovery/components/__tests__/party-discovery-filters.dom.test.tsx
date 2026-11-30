import { screen, waitFor } from '@testing-library/react';
import { renderPartyDiscovery } from '#app/features/party-discovery/__tests__/render-party-discovery';

describe('apps/client/web: the discovery filters', () => {
  it('puts a typed search in the URL on Enter, normalised, and asks for it', async () => {
    const { user, asked, router } = await renderPartyDiscovery();

    await user.type(
      await screen.findByRole('searchbox', { name: 'Search by room, host or video' }),
      '  Movie Night{Enter}'
    );

    await waitFor(() => expect(asked.at(-1)).toBe('?q=movie+night'));
    expect(router.state.location.search).toEqual({ q: 'Movie Night' });
  });

  it('narrows by status from the chips, and the default status leaves no trace in the URL', async () => {
    const { user, asked, router } = await renderPartyDiscovery();

    await user.click(await screen.findByRole('radio', { name: 'Lobby' }));
    await waitFor(() => expect(asked.at(-1)).toBe('?status=lobby'));
    expect(router.state.location.search).toEqual({ status: 'lobby' });

    await user.click(screen.getByRole('radio', { name: 'All' }));
    await waitFor(() => expect(router.state.location.search).toEqual({}));
  });

  it('turns on a free seat from the filter panel, and offers "followed" only to a signed-in viewer', async () => {
    const { user, asked } = await renderPartyDiscovery();

    await user.click(await screen.findByRole('button', { name: 'Filters' }));
    expect(
      screen.queryByRole('switch', { name: 'From channels I follow' })
    ).not.toBeInTheDocument();
    await user.click(await screen.findByRole('switch', { name: 'Only with a free seat' }));

    await waitFor(() => expect(asked.at(-1)).toBe('?space=true'));
  });

  it('sorts from the menu', async () => {
    const { user, asked } = await renderPartyDiscovery();

    await user.click(await screen.findByRole('button', { name: 'Most watching' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Newest' }));

    await waitFor(() => expect(asked.at(-1)).toBe('?sort=newest'));
  });
});
