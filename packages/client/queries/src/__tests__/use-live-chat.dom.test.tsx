import { act, renderHook } from '@testing-library/react';
import { createApiClient } from '@vp/api-client';
import { createLiveChatTicket } from '@vp/api-contracts';
import { ErrorCodes } from '@vp/error-codes';
import {
  account,
  apiServer,
  chatLine,
  LOCAL_API_BASE_URL,
  mockEndpoint,
  problemReply,
} from '@vp/web-testing';
import { mockLiveChatSocket } from '@vp/web-testing/dom';
import { HttpResponse } from 'msw/http';
import type { PropsWithChildren } from 'react';
import { ApiProvider } from '../api-provider';
import { GUEST, type Session } from '../session';
import { SessionProvider } from '../session-provider';
import { useLiveChat } from '../use-live-chat';
import { scriptSockets } from './scripted-socket';

const STREAM_ID = '0190c3a0-5e1d-7000-8000-00000000e001';
const SIGNED_IN: Session = { status: 'signed-in', account: account() };

const ticket = mockEndpoint(createLiveChatTicket, () =>
  HttpResponse.json({ ticket: 'ticket-1', expiresAt: '2026-11-05T10:00:30.000Z' }, { status: 201 })
);

function renderChat({
  session = SIGNED_IN,
  lines = [chatLine(1, 'Hello there')],
  ticketReplies = [ticket],
} = {}) {
  const socket = mockLiveChatSocket(lines, { canSend: session.status === 'signed-in' });
  apiServer.use(...ticketReplies, socket.handler);
  const api = createApiClient({ baseUrl: LOCAL_API_BASE_URL });
  const wrapper = ({ children }: PropsWithChildren) => (
    <ApiProvider api={api}>
      <SessionProvider session={session}>{children}</SessionProvider>
    </ApiProvider>
  );
  const rendered = renderHook(
    () => useLiveChat({ liveStreamId: STREAM_ID, apiUrl: LOCAL_API_BASE_URL }),
    { wrapper }
  );
  return { ...rendered, socket };
}

const HELLO = {
  type: 'hello',
  resume: 'fresh',
  mode: { slowModeSeconds: 0, subscribersOnly: false },
  canSend: false,
  canModerate: false,
};

describe('packages/queries: useLiveChat', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    { viewer: 'a signed-in viewer', session: SIGNED_IN, query: '?ticket=ticket-1', canSend: true },
    { viewer: 'a guest', session: GUEST, query: '', canSend: false },
  ])('opens the socket on the API origin for $viewer', async ({ session, query, canSend }) => {
    const { result, socket } = renderChat({ session });

    await vi.waitFor(() => expect(result.current.lines).toHaveLength(1));

    expect(socket.urls).toEqual([`ws://localhost:3000/v1/live/${STREAM_ID}/chat${query}`]);
    expect(result.current).toMatchObject({ connection: 'open', canSend });
    expect(result.current.lines[0]).toMatchObject({ text: 'Hello there', state: 'sent' });
  });

  it('sends a line as a pending line with a ref the socket can answer', async () => {
    const { result, socket } = renderChat({ lines: [] });
    await vi.waitFor(() => expect(result.current.connection).toBe('open'));

    act(() => result.current.send('hi'));

    expect(result.current.lines).toEqual([
      expect.objectContaining({ text: 'hi', state: 'pending' }),
    ]);
    await vi.waitFor(() =>
      expect(socket.received).toEqual([
        { type: 'send', ref: result.current.lines[0]?.key, message: 'hi' },
      ])
    );
  });

  it('removes a line through the socket', async () => {
    const { result, socket } = renderChat();
    await vi.waitFor(() => expect(result.current.lines).toHaveLength(1));

    act(() => result.current.remove('line-1'));

    await vi.waitFor(() => expect(socket.received).toEqual([{ type: 'remove', id: 'line-1' }]));
  });

  it('retries a pass the API did not issue, showing the chat closed meanwhile, never reading as a guest', async () => {
    let asked = 0;
    const refusedOnce = mockEndpoint(createLiveChatTicket, () => {
      asked += 1;
      return asked === 1
        ? problemReply(ErrorCodes.CACHE_UNAVAILABLE)
        : HttpResponse.json(
            { ticket: 'ticket-1', expiresAt: '2026-11-05T10:00:30.000Z' },
            { status: 201 }
          );
    });
    const { result, socket } = renderChat({ ticketReplies: [refusedOnce] });

    await vi.waitFor(() => expect(result.current.connection).toBe('closed'));
    expect(socket.urls).toEqual([]);

    await vi.waitFor(() => expect(result.current.connection).toBe('open'), { timeout: 3000 });
    expect(socket.urls).toEqual([`ws://localhost:3000/v1/live/${STREAM_ID}/chat?ticket=ticket-1`]);
  });

  it('waits longer before each reconnect until the socket says hello, then starts over', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const sockets = scriptSockets();
    renderChat({ session: GUEST });
    const reconnectsAfter = async (ms: number, { hello = false } = {}) => {
      const opened = sockets.length;
      const socket = sockets.at(-1);
      act(() => {
        socket?.open();
        if (hello) socket?.speak(HELLO);
        socket?.drop();
      });
      await act(() => vi.advanceTimersByTimeAsync(ms - 1));
      expect(sockets).toHaveLength(opened);
      await act(() => vi.advanceTimersByTimeAsync(1));
      expect(sockets).toHaveLength(opened + 1);
    };

    await reconnectsAfter(1_000);
    await reconnectsAfter(2_000);
    await reconnectsAfter(4_000);
    await reconnectsAfter(1_000, { hello: true });
  });
});
