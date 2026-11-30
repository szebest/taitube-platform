import type { Meta, StoryObj } from '@storybook/react-vite';
import { withPartyIntl } from '#app/__tests__/with-party-intl';
import { VoiceBar } from '..';

const meta = {
  title: 'Web/VoiceBar',
  decorators: [withPartyIntl],
  component: VoiceBar.Root,
  render: () => (
    <VoiceBar.Root>
      <VoiceBar.Hold held={false} onHeldChange={() => undefined} />
      <VoiceBar.Talking names={['Bruno', 'Ana']} />
      <VoiceBar.Notice action={{ label: 'Reconnect', onAction: () => undefined }}>
        Voice dropped
      </VoiceBar.Notice>
    </VoiceBar.Root>
  ),
} satisfies Meta<typeof VoiceBar.Root>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Idle: Story = {};
