import { PageHeader } from '@kit/components';
import { getRouteApi } from '@tanstack/react-router';
import { SectionBoundary } from '@vp/queries';
import { Suspense } from 'react';
import { useT } from '#app/lib/messages';
import { filtersOf } from '../utils/discovery-search';
import { PartyDiscoveryFilters } from './party-discovery-filters';
import { PartyDiscoveryList } from './party-discovery-list';
import { PartyDiscoveryPageSkeleton } from './party-discovery-states';

const route = getRouteApi('/parties/');

/** `/parties`: the open public rooms, filtered by the URL. */
export function PartyDiscoveryPage() {
  const search = route.useSearch();
  const { tOr } = useT();
  const filters = filtersOf(search);
  const view = JSON.stringify(filters);

  return (
    <section className="flex flex-col gap-section">
      <PageHeader.Root>
        <PageHeader.Title asChild>
          <h1>{tOr('party.title', {}, '')}</h1>
        </PageHeader.Title>
      </PageHeader.Root>
      <PartyDiscoveryFilters filters={filters} />
      <SectionBoundary
        message={tOr('party.discoveryLoadFailed', {}, '')}
        resetKey={view}
        layout="block"
      >
        <Suspense key={view} fallback={<PartyDiscoveryPageSkeleton />}>
          <PartyDiscoveryList key={view} filters={filters} />
        </Suspense>
      </SectionBoundary>
    </section>
  );
}
