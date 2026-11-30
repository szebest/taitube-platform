import type { PersonalControlView } from '@vp/api-contracts';
import type { WatchPartyViewer } from '@vp/permissions';
import type { PartyChatLine, WatchPartyState } from '@vp/queries';
import { PARTY_ID, PARTY_OWNER_KEY } from '@vp/web-testing';
import { PartyRoom, type PartyRoomTab } from '#app/components/party/party-room';
import { partyState } from '#app/features/watch-party/__tests__/party-state';
import { partyViewer, renderParty } from '#app/features/watch-party/__tests__/render-party';
import { PartyPanel } from '../party-panel';

export const BRUNO_KEY = 'user:0190c3a0-5e1d-7000-8000-000000009103';

export const CONTROL = (overrides: Partial<PersonalControlView> = {}): PersonalControlView => ({
  targetKey: BRUNO_KEY,
  roomId: PARTY_ID,
  voiceMuted: false,
  volume: 100,
  hideMessages: false,
  hideReactions: false,
  hideAvatar: false,
  hideRequests: false,
  blockInvites: false,
  favourite: false,
  ...overrides,
});

export const LINE = (overrides: Partial<PartyChatLine> = {}): PartyChatLine => ({
  id: '0190c3a0-5e1d-7000-8000-000000009501',
  author: { memberKey: PARTY_OWNER_KEY, name: 'Ana', avatarUrl: null },
  source: 'app',
  kind: 'text',
  body: 'Starting in a minute',
  system: null,
  videoId: null,
  positionMs: null,
  pinned: false,
  createdAt: '2026-11-05T10:00:00.000Z',
  ...overrides,
});

export function withBruno(): Partial<WatchPartyState> {
  const { roster } = partyState();

  return {
    roster: [
      ...roster,
      {
        memberKey: BRUNO_KEY,
        kind: 'user',
        source: 'app',
        name: 'Bruno',
        avatarUrl: null,
        roleIds: [],
        ready: false,
        sync: 'in_sync',
        voice: 'off',
        away: false,
      },
    ],
  };
}

export function renderPanel(
  state: Partial<WatchPartyState> = {},
  {
    tab = 'chat',
    viewer = partyViewer(['chat.post']),
    voice = false,
    controls = [],
  }: {
    tab?: PartyRoomTab;
    viewer?: WatchPartyViewer;
    voice?: boolean;
    controls?: PersonalControlView[];
  } = {}
) {
  const send = vi.fn(() => true);
  const onSignIn = vi.fn();
  const view = renderParty(
    <PartyRoom.Root>
      <PartyPanel
        roomId={PARTY_ID}
        socket={{
          state: partyState(state),
          serverNow: () => 0,
          send,
          dismissRequest: () => undefined,
        }}
        tab={tab}
        onTabChange={vi.fn()}
        onSignIn={onSignIn}
        voice={voice}
      />
    </PartyRoom.Root>,
    viewer,
    controls
  );

  return { send, onSignIn, unmount: view.unmount };
}
