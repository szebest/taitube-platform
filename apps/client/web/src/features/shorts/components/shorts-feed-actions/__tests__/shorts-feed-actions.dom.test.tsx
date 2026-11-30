import { screen, within } from '@testing-library/react';
import { type ContractResult, getMyReaction, setReaction } from '@vp/api-contracts';
import { ErrorCodes } from '@vp/error-codes';
import { account, mockEndpoint, problemReply } from '@vp/web-testing';
import { heldReply } from '@vp/web-testing/dom';
import { HttpResponse } from 'msw/http';
import { SHORTS } from '#app/__tests__/short-fixtures';
import { renderShorts } from '#app/features/shorts/__tests__/render-shorts';

vi.mock(import('#app/components/player/taitube-player/taitube-player'), async () => ({
  TaitubePlayer: (await import('#app/features/shorts/__tests__/stub-short-player')).StubShortPlayer,
}));

const FIRST = SHORTS[0]?.id ?? '';

function likeAnswered() {
  let reaction: 'LIKE' | null = null;
  const held = heldReply(() => {
    reaction = 'LIKE';
    return HttpResponse.json<ContractResult<typeof setReaction>>({
      videoId: FIRST,
      reaction,
      likesCount: 25,
      dislikesCount: 0,
    });
  });
  return {
    held,
    handlers: [
      mockEndpoint(setReaction, held.answer),
      mockEndpoint(getMyReaction, () => HttpResponse.json({ videoId: FIRST, reaction })),
    ],
  };
}

describe('apps/client/web: the Shorts actions', () => {
  it('asks a guest who presses Like to sign in, on this Short', async () => {
    const { router, user } = await renderShorts({ path: `/shorts/${FIRST}` });

    await user.click(screen.getByRole('button', { name: 'Like 24' }));

    expect(await screen.findByRole('dialog', { name: 'Sign in to like this' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/shorts/${FIRST}`);
  });

  it('likes at once and settles on the count the API answers', async () => {
    const { held, handlers } = likeAnswered();
    const { user } = await renderShorts({ viewer: account(), handlers });

    await user.click(screen.getByRole('button', { name: 'Like 24' }));
    held.release();

    expect(await screen.findByRole('button', { name: 'Like 25' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('takes the like back and says so when the API refuses it', async () => {
    const { user } = await renderShorts({
      viewer: account(),
      handlers: [mockEndpoint(setReaction, () => problemReply(ErrorCodes.INTERNAL))],
    });

    await user.click(screen.getByRole('button', { name: 'Like 24' }));

    expect(await screen.findByText('Your reaction could not be saved')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Like 24' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  it('shares the /shorts link of the Short in a dialog', async () => {
    const { user } = await renderShorts();

    await user.click(screen.getByRole('button', { name: 'Share' }));

    const dialog = await screen.findByRole('dialog', { name: 'Share this short' });
    expect(within(dialog).getByRole('textbox', { name: 'Link' })).toHaveTextContent(
      `http://localhost:3000/shorts/${FIRST}`
    );
  });

  it('keeps the arrow keys inside the share dialog from moving the player', async () => {
    const { router, user } = await renderShorts({ path: `/shorts/${FIRST}` });
    await user.click(screen.getByRole('button', { name: 'Share' }));
    const dialog = await screen.findByRole('dialog', { name: 'Share this short' });
    within(dialog).getByRole('button', { name: 'Copy' }).focus();

    await user.keyboard('{ArrowDown}');

    expect(router.state.location.pathname).toBe(`/shorts/${FIRST}`);
  });

  it.each([
    { viewer: 'a guest', as: undefined, offered: true },
    { viewer: 'a member', as: account(), offered: true },
  ])('offers $viewer Save: $offered', async ({ as, offered }) => {
    await renderShorts({ viewer: as });

    expect(screen.queryByRole('button', { name: 'Save' }) !== null).toBe(offered);
  });
});
