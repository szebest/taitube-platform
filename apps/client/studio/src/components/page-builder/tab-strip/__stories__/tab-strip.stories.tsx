import type { Meta, StoryObj } from '@storybook/react-vite';
import { FALLBACK_ACTIVE_LOCALE, IntlProvider } from '@vp/queries/intl';
import { STUDIO_MESSAGES } from '#app/lib/messages';
import { TabStrip } from '../index';

const meta = {
  title: 'Studio/TabStrip',
  component: TabStrip.Root,
  args: {
    'aria-label': 'Tabs',
    ids: ['home', 'videos', 'episodes', 'about'],
    value: 'home',
    onValueChange: () => {},
    onReorder: () => {},
  },
  render: (args) => (
    <IntlProvider
      messages={STUDIO_MESSAGES}
      locale={FALLBACK_ACTIVE_LOCALE.locale}
      catalogues={FALLBACK_ACTIVE_LOCALE.catalogues}
      timeZone="UTC"
    >
      <TabStrip.Root {...args}>
        <TabStrip.Tab id="home" label="Home" />
        <TabStrip.Tab id="videos" label="Videos" hidden />
        <TabStrip.Tab id="episodes" label="Episodes" />
        <TabStrip.Tab id="about" label="About" />
        <TabStrip.Add>Add tab</TabStrip.Add>
      </TabStrip.Root>
    </IntlProvider>
  ),
} satisfies Meta<typeof TabStrip.Root>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const SecondSelected: Story = { args: { value: 'episodes' } };
