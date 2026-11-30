import { axeViolations } from '@kit/web-testing/dom';
import { screen, within } from '@testing-library/react';
import { partyCard } from '@vp/web-testing';
import { renderPartyDiscovery } from '#app/features/party-discovery/__tests__/render-party-discovery';

async function renderCard(overrides: Parameters<typeof partyCard>[0] = {}) {
  const card = partyCard({ name: 'Friday film', ...overrides });
  await renderPartyDiscovery({ pages: [[card]] });
  return { card, article: await screen.findByRole('article') };
}

describe('apps/client/web: PartyDiscoveryCard', () => {
  it('links the room and offers Join, with the host, the roster and the live count', async () => {
    const { card, article } = await renderCard({
      roster: {
        faces: [{ name: 'Bruno', avatarUrl: null }],
        others: 2,
        discord: 1,
        guests: 4,
        total: 8,
      },
      presentCount: 8,
    });

    const view = within(article);
    expect(view.getByRole('link', { name: 'Friday film' })).toHaveAttribute(
      'href',
      `/parties/${card.id}`
    );
    expect(view.getByRole('link', { name: 'Join' })).toHaveAttribute('href', `/parties/${card.id}`);
    expect(view.getByText('Ana')).toBeInTheDocument();
    expect(view.getByText('8 watching')).toBeInTheDocument();
    expect(view.getByText('+2')).toBeInTheDocument();
    expect(view.getByText('+1 from Discord')).toBeInTheDocument();
    expect(view.getByText('+4 guests')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it.each([
    { scenario: 'a playing room', room: { phase: 'playing' }, pill: 'Now playing' },
    { scenario: 'a lobby', room: { phase: 'lobby' }, pill: 'Waiting to start' },
    {
      scenario: 'a room whose queue finished',
      room: { phase: 'finished' },
      pill: 'The queue is finished',
    },
  ] as const)('shows $scenario as $pill', async ({ room, pill }) => {
    const { article } = await renderCard(room);

    expect(within(article).getByText(pill)).toBeInTheDocument();
  });

  it('shows Full instead of Join on a room at capacity, and the link still opens the room', async () => {
    const { card, article } = await renderCard({
      capacity: 5,
      effectiveCapacity: 5,
      presentCount: 5,
    });

    const view = within(article);
    expect(view.getByText('Full')).toBeInTheDocument();
    expect(view.queryByRole('link', { name: 'Join' })).not.toBeInTheDocument();
    expect(view.getByText('5 / 5')).toBeInTheDocument();
    expect(view.getByRole('link', { name: 'Friday film' })).toHaveAttribute(
      'href',
      `/parties/${card.id}`
    );
  });

  it('marks a locked room, a playlist and a channel host', async () => {
    const { article } = await renderCard({
      hasPassword: true,
      queueLength: 8,
      language: 'pl',
      channel: {
        id: '0190c3a0-5e1d-7000-8000-00000000c001',
        handle: 'ana',
        displayName: 'Ana TV',
        avatarUrl: null,
      },
    });

    const view = within(article);
    expect(view.getByLabelText('Password protected')).toBeInTheDocument();
    expect(view.getByText('Playlist, 8 videos')).toBeInTheDocument();
    expect(view.getByText('PL')).toBeInTheDocument();
    expect(view.getByText('Ana TV hosts')).toBeInTheDocument();
  });
});
