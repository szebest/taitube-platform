import { act, screen, waitFor } from '@testing-library/react';
import { createWatchParty } from '@vp/api-contracts';
import { ErrorCodes } from '@vp/errors';
import { mockEndpoint, partyCard, problemReply } from '@vp/web-testing';
import { renderPartyDiscovery } from '#app/features/party-discovery/__tests__/render-party-discovery';

describe('apps/client/web: the discovery states', () => {
  it.each([
    { name: 'empty', path: '/parties', heading: 'No parties right now', action: 'Start a party' },
    {
      name: 'filtered',
      path: '/parties?status=now&space=true',
      heading: 'Nothing matches these filters',
      action: 'Clear filters',
    },
  ])('shows the $name state with its one action', async ({ path, heading, action }) => {
    await renderPartyDiscovery({ path });

    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: action })).toBeEnabled();
  });

  it('says the room could not be started when creating it fails, and lets the viewer retry', async () => {
    const { user } = await renderPartyDiscovery({
      handlers: [
        mockEndpoint(createWatchParty, () => problemReply(ErrorCodes.DATABASE_UNAVAILABLE)),
      ],
    });

    await user.click(await screen.findByRole('button', { name: 'Start a party' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Start a party' })).toBeEnabled()
    );
  });

  it.each([
    {
      kind: 'offline',
      text: 'You are offline. Showing the last list.',
      trigger: () => {
        vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
        act(() => {
          window.dispatchEvent(new Event('offline'));
        });
      },
    },
    {
      kind: 'paused',
      text: 'Live updates paused',
      trigger: (events: { emit: (type: string, data: unknown) => void }) =>
        act(() => events.emit('error', {})),
    },
  ])('keeps the grid and shows the $kind notice', async ({ text, trigger }) => {
    const { events } = await renderPartyDiscovery({
      pages: [[partyCard({ name: 'Friday film' })]],
    });
    await screen.findByRole('link', { name: 'Friday film' });

    trigger(events);

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Friday film' })).toBeInTheDocument();
  });
});
