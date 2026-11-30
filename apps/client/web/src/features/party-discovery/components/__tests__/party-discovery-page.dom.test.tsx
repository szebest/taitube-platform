import { axeViolations } from '@kit/web-testing/dom';
import { screen } from '@testing-library/react';
import { partyCard } from '@vp/web-testing';
import { renderPartyDiscovery } from '#app/features/party-discovery/__tests__/render-party-discovery';

describe('apps/client/web: PartyDiscoveryPage', () => {
  it('has the heading, the filters and the grid, and passes axe', async () => {
    await renderPartyDiscovery({ pages: [[partyCard({ name: 'Friday film' })]] });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Watch parties' })
    ).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Watch parties' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('opens the same view from a copied filtered URL', async () => {
    const { asked } = await renderPartyDiscovery({
      path: '/parties?status=now&sort=trending&access=password',
    });

    await screen.findByRole('heading', { name: 'Nothing matches these filters' });
    expect(asked).toEqual(['?status=now&access=password&sort=trending']);
    expect(screen.getByRole('radio', { name: 'Now playing' })).toBeChecked();
  });

  it('shows an error with a way to retry when the list cannot be read', async () => {
    await renderPartyDiscovery({ fail: true });

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
