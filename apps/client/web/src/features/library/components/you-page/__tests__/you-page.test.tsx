import { account } from '@vp/web-testing';
import { renderPage } from '@vp/web-testing/server';
import { signedInWithToasts } from '#app/__tests__/providers';
import { youCache } from '#app/features/library/__tests__/you-cache';
import { YouPage, YouPageSkeleton } from '../you-page';

describe('apps/client/web: YouPage', () => {
  it('has the heading and its shelves in order, the clips slot last', async () => {
    const viewer = account();
    const markup = await renderPage(
      <YouPage clips={<h2>Your clips</h2>} />,
      signedInWithToasts(viewer),
      {
        queryClient: youCache({ channelId: viewer.channel.id }),
      }
    );

    expect(markup).toContain('>You</h1>');
    const order = [
      '>History<',
      '>Watch later<',
      '>Playlists<',
      '>Your videos<',
      '>Your clips<',
    ].map((heading) => markup.indexOf(heading));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order).not.toContain(-1);
  });

  it('offers the watch parties row, which the compact tab bar has no room for', async () => {
    const markup = await renderPage(<YouPage clips={null} />, signedInWithToasts(account()), {
      queryClient: youCache({ channelId: account().channel.id }),
    });

    expect(markup).toContain('href="/parties"');
    expect(markup).toContain('Watch parties');
  });

  it('holds the place of the shelves while they load', async () => {
    const markup = await renderPage(<YouPageSkeleton />, signedInWithToasts());

    expect(markup.match(/data-slot="shelf-skeleton"/g)).toHaveLength(2);
  });
});
