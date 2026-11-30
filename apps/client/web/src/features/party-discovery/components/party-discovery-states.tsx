import { EmptyLibraryIllustration, EmptyState } from '@kit/components';
import { Button, Callout, Skeleton } from '@kit/ui';
import { useT } from '#app/lib/messages';

export interface PartyDiscoveryEmptyProps {
  onStart: () => void;
  starting?: boolean;
  failed?: boolean;
}

/** No room is open: the way forward is to start one, which is public. */
export function PartyDiscoveryEmpty({
  onStart,
  starting = false,
  failed = false,
}: PartyDiscoveryEmptyProps) {
  const { tOr } = useT();

  return (
    <EmptyState.Root size="page">
      <EmptyState.Illustration>
        <EmptyLibraryIllustration />
      </EmptyState.Illustration>
      <EmptyState.Title asChild>
        <h2>{tOr('party.discoveryEmpty', {}, '')}</h2>
      </EmptyState.Title>
      {failed && (
        <EmptyState.Description role="alert">
          {tOr('party.discoveryStartFailed', {}, '')}
        </EmptyState.Description>
      )}
      <EmptyState.Action asChild>
        <Button onClick={onStart} disabled={starting}>
          {tOr('party.startAParty', {}, '')}
        </Button>
      </EmptyState.Action>
    </EmptyState.Root>
  );
}

/** Rooms exist, but none under these filters. */
export function PartyDiscoveryEmptyFiltered({ onClear }: { onClear: () => void }) {
  const { tOr } = useT();

  return (
    <EmptyState.Root size="page">
      <EmptyState.Illustration>
        <EmptyLibraryIllustration />
      </EmptyState.Illustration>
      <EmptyState.Title asChild>
        <h2>{tOr('party.discoveryEmptyFiltered', {}, '')}</h2>
      </EmptyState.Title>
      <EmptyState.Action asChild>
        <Button variant="soft" onClick={onClear}>
          {tOr('party.discoveryClearFilters', {}, '')}
        </Button>
      </EmptyState.Action>
    </EmptyState.Root>
  );
}

/** The grid still works: offline shows the last list, paused is only a quiet line. */
export function PartyDiscoveryNotice({ kind }: { kind: 'offline' | 'paused' }) {
  const { tOr } = useT();

  if (kind === 'offline') {
    return (
      <Callout.Root role="status">
        <Callout.Icon />
        <Callout.Body>{tOr('party.discoveryOffline', {}, '')}</Callout.Body>
      </Callout.Root>
    );
  }

  return (
    <p role="status" className="m-0 text-caption text-fg-muted">
      {tOr('party.discoveryLivePaused', {}, '')}
    </p>
  );
}

/** Floats over the grid's top edge, so a room that opened never moves the cards under the viewer. */
export function PartyDiscoveryNewPill({ count, onShow }: { count: number; onShow: () => void }) {
  const { tOr } = useT();

  return (
    <div className="pointer-events-none sticky top-stack z-lift flex justify-center">
      <Button size="sm" className="pointer-events-auto absolute shadow-raised" onClick={onShow}>
        {tOr('party.discoveryNewParties', { count }, '')}
      </Button>
    </div>
  );
}

export function PartyDiscoveryPageSkeleton() {
  return (
    <ul
      aria-hidden="true"
      className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(var(--layout-card-min),1fr))] gap-x-grid-x gap-y-grid-y p-0"
    >
      {Array.from({ length: 6 }, (_, index) => (
        <li key={index}>
          <Skeleton className="aspect-video w-full" />
          <Skeleton className="mt-stack h-5 w-3/4" />
          <Skeleton className="mt-inline h-4 w-1/2" />
        </li>
      ))}
    </ul>
  );
}
