import { screen } from '@testing-library/react';
import { renderPageBuilder } from '#app/features/page-builder/__tests__/render-page-builder';

const frame = () => screen.getByTitle(/^Channel page preview as/) as HTMLIFrameElement;

describe('apps/client/studio: preview pane', () => {
  it('embeds web page draft as a new visitor, as a subscriber and at phone width, sandboxed', async () => {
    const { user } = await renderPageBuilder();

    const visitor = await screen.findByTitle('Channel page preview as New visitor');
    expect(visitor).toHaveAttribute('sandbox', 'allow-scripts allow-same-origin');
    expect(visitor.getAttribute('src')).toMatch(/\/channels\/creator\?preview=draft&as=visitor/);

    await user.click(screen.getByRole('radio', { name: 'Subscriber' }));
    expect(frame().getAttribute('src')).toMatch(/preview=draft&as=subscriber/);

    await user.click(screen.getByRole('radio', { name: 'Mobile' }));
    expect(frame().getAttribute('src')).toMatch(/as=visitor/);
    expect(frame().style.maxWidth).toBe('390px');
  });
});
