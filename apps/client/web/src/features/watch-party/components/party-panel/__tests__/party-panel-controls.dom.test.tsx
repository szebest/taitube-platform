import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { putWatchPartyControl } from '@vp/api-contracts';
import type { WatchPartyState } from '@vp/queries';
import { apiServer, mockEndpoint, PARTY_ID } from '@vp/web-testing';
import { HttpResponse } from 'msw/http';
import { partyViewer } from '#app/features/watch-party/__tests__/render-party';
import { BRUNO_KEY, CONTROL, LINE, renderPanel, withBruno } from './render-panel';

const LINE_ID = '0190c3a0-5e1d-7000-8000-000000009511';
const LINE_ID_2 = '0190c3a0-5e1d-7000-8000-000000009512';

describe('apps/client/web: PartyPanel personal controls', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("hides a member's lines for the viewer until Show anyway reveals one", async () => {
    renderPanel(
      {
        ...withBruno(),
        lines: [
          LINE({
            id: LINE_ID,
            author: { memberKey: BRUNO_KEY, name: 'Bruno', avatarUrl: null },
            body: 'Secret',
          }),
          LINE({
            id: LINE_ID_2,
            author: { memberKey: BRUNO_KEY, name: 'Bruno', avatarUrl: null },
            body: 'Again',
          }),
        ],
      },
      { controls: [CONTROL({ hideMessages: true })] }
    );

    expect(await screen.findAllByText('Hidden message')).toHaveLength(2);
    expect(screen.queryByText('Secret')).not.toBeInTheDocument();

    const [firstShow] = screen.getAllByRole('button', { name: 'Show anyway' }).slice(0, 1);
    await userEvent.click(firstShow ?? screen.getByRole('button', { name: 'Show anyway' }));

    expect(screen.getByText('Secret')).toBeInTheDocument();
    expect(screen.queryByText('Again')).not.toBeInTheDocument();
  });

  it('saves a room control for an account in this room, and an everywhere one for everywhere', async () => {
    const saved: unknown[] = [];
    apiServer.use(
      mockEndpoint(putWatchPartyControl, async ({ request }) => {
        saved.push(await request.json());
        return HttpResponse.json({ items: [] });
      })
    );
    renderPanel(withBruno(), { tab: 'people' });

    await userEvent.click(screen.getByRole('button', { name: 'Options for Bruno' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'In this room' }));
    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Hide messages' }));

    await vi.waitFor(() =>
      expect(saved).toEqual([
        expect.objectContaining({ targetKey: BRUNO_KEY, roomId: PARTY_ID, hideMessages: true }),
      ])
    );

    await userEvent.click(screen.getByRole('button', { name: 'Options for Bruno' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Everywhere' }));
    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Block invites' }));

    await vi.waitFor(() =>
      expect(saved[1]).toEqual(
        expect.objectContaining({ targetKey: BRUNO_KEY, roomId: null, blockInvites: true })
      )
    );
  });

  it('marks a hidden member in the roster and clears it with one click', async () => {
    const saved: unknown[] = [];
    apiServer.use(
      mockEndpoint(putWatchPartyControl, async ({ request }) => {
        saved.push(await request.json());
        return HttpResponse.json({ items: [] });
      })
    );
    renderPanel(withBruno(), { tab: 'people', controls: [CONTROL({ hideMessages: true })] });

    expect(await screen.findByText('Hidden by you')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Undo for Bruno' }));

    await vi.waitFor(() =>
      expect(saved).toEqual([
        expect.objectContaining({ targetKey: BRUNO_KEY, roomId: PARTY_ID, hideMessages: false }),
      ])
    );
  });

  it("keeps a guest's room-only controls in the browser, across a reload, with no everywhere scope", async () => {
    const guest: Partial<WatchPartyState> = {
      you: { memberKey: 'guest:aGuestIdOfSixteenChars', kind: 'guest', roleIds: [] },
    };
    const first = renderPanel(
      { ...withBruno(), ...guest },
      { tab: 'people', viewer: partyViewer([], { kind: 'guest' }) }
    );

    await userEvent.click(screen.getByRole('button', { name: 'Options for Bruno' }));
    expect(screen.getByRole('menuitem', { name: 'Everywhere (needs an account)' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    await userEvent.click(screen.getByRole('menuitem', { name: 'In this room' }));
    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Hide messages' }));
    first.unmount();

    renderPanel(
      { ...withBruno(), ...guest },
      { tab: 'people', viewer: partyViewer([], { kind: 'guest' }) }
    );

    expect(await screen.findByText('Hidden by you')).toBeInTheDocument();
  });
});
