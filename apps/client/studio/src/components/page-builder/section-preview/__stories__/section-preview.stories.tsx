import type { Meta, StoryObj } from '@storybook/react-vite';
import { contentSection } from '@vp/domain';
import { FALLBACK_ACTIVE_LOCALE, IntlProvider } from '@vp/queries/intl';
import { STUDIO_MESSAGES } from '#app/lib/messages';
import { SectionPreview } from '../index';

const section = contentSection('latest', { type: 'videos' }, 'Latest uploads');

const meta = {
  title: 'Studio/SectionPreview',
  component: SectionPreview,
  args: { section },
  render: (args) => (
    <IntlProvider
      messages={STUDIO_MESSAGES}
      locale={FALLBACK_ACTIVE_LOCALE.locale}
      catalogues={FALLBACK_ACTIVE_LOCALE.catalogues}
      timeZone="UTC"
    >
      <SectionPreview {...args} />
    </IntlProvider>
  ),
} satisfies Meta<typeof SectionPreview>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Shelf: Story = {};

export const Grid: Story = {
  args: { section: { ...section, layout: { type: 'grid', columns: 3 } } },
};

export const Hero: Story = {
  args: { section: { ...section, layout: { type: 'hero' }, itemCount: 1 } },
};
