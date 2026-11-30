import { SectionError } from '@kit/components';
import { useNavigate } from '@tanstack/react-router';
import type { PartyDiscoveryFilters } from '@vp/queries';
import { FeedSentinel } from '#app/components/feed/feed-sentinel';
import { useOnlineStatus } from '#app/hooks/use-online-status';
import { useT } from '#app/lib/messages';
import { useNow } from '../hooks/use-now';
import { usePartyDiscovery } from '../hooks/use-party-discovery';
import { useStartParty } from '../hooks/use-start-party';
import { isNarrowed } from '../utils/discovery-search';
import { PartyDiscoveryCard } from './party-discovery-card';
import {
  PartyDiscoveryEmpty,
  PartyDiscoveryEmptyFiltered,
  PartyDiscoveryNewPill,
  PartyDiscoveryNotice,
} from './party-discovery-states';

const GRID =
  'm-0 grid list-none grid-cols-[repeat(auto-fill,minmax(var(--layout-card-min),1fr))] gap-x-grid-x gap-y-grid-y p-0';

export interface PartyDiscoveryListProps {
  filters: PartyDiscoveryFilters;
}

/** The grid of one filtered view and every state around it: empty, empty with filters, offline, paused, more to load. */
export function PartyDiscoveryList({ filters }: PartyDiscoveryListProps) {
  const { tOr } = useT();
  const online = useOnlineStatus();
  const now = useNow(1000);
  const navigate = useNavigate();
  const {
    items,
    ended,
    freshCount,
    showFresh,
    live,
    hasNextPage,
    isFetching,
    isError,
    fetchNextPage,
  } = usePartyDiscovery(filters);

  if (items.length === 0) {
    return isNarrowed(filters) ? (
      <PartyDiscoveryEmptyFiltered
        onClear={() => navigate({ to: '/parties', search: {}, replace: true })}
      />
    ) : (
      <NoPartiesYet />
    );
  }

  return (
    <div className="flex flex-col gap-stack">
      {!online && <PartyDiscoveryNotice kind="offline" />}
      {online && !live && <PartyDiscoveryNotice kind="paused" />}
      <div className="relative">
        {freshCount > 0 && (
          <PartyDiscoveryNewPill count={freshCount} onShow={() => void showFresh()} />
        )}
        <ul aria-label={tOr('party.discoveryGrid', {}, '')} className={GRID}>
          {items.map((card) => (
            <li key={card.id}>
              <PartyDiscoveryCard card={card} ended={ended.has(card.id)} now={now} />
            </li>
          ))}
        </ul>
      </div>
      {isError && (
        <SectionError.Root role="alert" retrying={isFetching} onRetry={() => fetchNextPage()}>
          <SectionError.Message>
            {tOr('party.discoveryLoadMoreFailed', {}, '')}
          </SectionError.Message>
        </SectionError.Root>
      )}
      {hasNextPage && !isFetching && !isError && (
        <FeedSentinel onNear={() => fetchNextPage({ cancelRefetch: false })} />
      )}
    </div>
  );
}

function NoPartiesYet() {
  const { start, isPending, isError } = useStartParty();

  return <PartyDiscoveryEmpty onStart={start} starting={isPending} failed={isError} />;
}
