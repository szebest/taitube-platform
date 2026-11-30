import type { Meta, StoryObj } from '@storybook/react-vite';
import { withPartyIntl } from '#app/__tests__/with-party-intl';
import { VoiceTiles } from '..';

const meta = {
  title: 'Web/VoiceTile',
  decorators: [withPartyIntl],
  component: VoiceTiles.Tile,
  args: { name: 'Bruno', speaking: false, muted: false },
  render: (args) => (
    <VoiceTiles.List>
      <VoiceTiles.Tile {...args} />
    </VoiceTiles.List>
  ),
} satisfies Meta<typeof VoiceTiles.Tile>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Quiet: Story = {};
export const Speaking: Story = { args: { speaking: true } };
export const Muted: Story = { args: { muted: true } };
