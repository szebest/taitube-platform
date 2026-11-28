import { render, screen } from '@testing-library/react';
import { contentSection, type LayoutSection } from '@vp/domain';
import { AppProviders } from '#app/__tests__/providers';
import { SectionPreview } from '../index';

const content = (patch: Partial<ReturnType<typeof contentSection>> = {}) => ({
  ...contentSection('s', { type: 'videos' }, 'Latest'),
  ...patch,
});

const renderPreview = (section: LayoutSection) =>
  render(<SectionPreview section={section} />, { wrapper: AppProviders });

const { presentation, visibility } = content();

describe('apps/client/studio: SectionPreview', () => {
  it('draws a content section in its own layout with a tile for each item up to six', () => {
    const { container } = renderPreview(
      content({ layout: { type: 'grid', columns: 4 }, itemCount: 24 })
    );

    expect(screen.getByRole('heading', { name: 'Latest' })).toBeInTheDocument();
    expect(container.querySelector('[data-layout="grid"]')).not.toBeNull();
    expect(container.querySelectorAll('[data-slot="content-section-item"]')).toHaveLength(6);
  });

  it.each<{ scenario: string; section: LayoutSection; text: string }>([
    {
      scenario: 'rich text',
      section: { kind: 'rich_text', id: 'r', body: 'Hello there', presentation, visibility },
      text: 'Hello there',
    },
    {
      scenario: 'links',
      section: {
        kind: 'links',
        id: 'l',
        links: [{ label: 'Shop', url: 'https://shop.test' }],
        presentation,
        visibility,
      },
      text: 'Shop',
    },
    {
      scenario: 'featured channels',
      section: {
        kind: 'featured_channels',
        id: 'f',
        channelIds: ['a', 'b'],
        presentation,
        visibility,
      },
      text: '2 featured channels',
    },
  ])('draws $scenario', ({ section, text }) => {
    renderPreview(section);

    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('names a section that has no title', () => {
    renderPreview(content({ presentation: { ...presentation, title: null } }));

    expect(screen.getByRole('heading', { name: 'Untitled section' })).toBeInTheDocument();
  });
});
