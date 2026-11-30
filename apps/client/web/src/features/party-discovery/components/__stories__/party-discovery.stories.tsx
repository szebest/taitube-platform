import { SectionError } from '@kit/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { withPartyIntl } from '#app/__tests__/with-party-intl';
import { PartyDiscoveryPageSkeleton } from '../party-discovery-page';
import {
  PartyDiscoveryEmpty,
  PartyDiscoveryEmptyFiltered,
  PartyDiscoveryNewPill,
  PartyDiscoveryNotice,
} from '../party-discovery-states';

const meta = {
  title: 'Web/PartyDiscovery',
  decorators: [withPartyIntl],
  tags: ['text'],
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

const noop = () => undefined;

export const Empty: Story = { render: () => <PartyDiscoveryEmpty onStart={noop} /> };

export const EmptyWithFilters: Story = {
  render: () => <PartyDiscoveryEmptyFiltered onClear={noop} />,
};

export const Loading: Story = { render: () => <PartyDiscoveryPageSkeleton /> };

export const Failed: Story = {
  render: () => (
    <SectionError.Root role="alert" layout="block" onRetry={noop}>
      <SectionError.Message>Could not load the parties</SectionError.Message>
    </SectionError.Root>
  ),
};

export const Offline: Story = { render: () => <PartyDiscoveryNotice kind="offline" /> };

export const Partial: Story = { render: () => <PartyDiscoveryNotice kind="paused" /> };

export const NewParties: Story = {
  render: () => (
    <div className="relative h-24">
      <PartyDiscoveryNewPill count={3} onShow={noop} />
    </div>
  ),
};
