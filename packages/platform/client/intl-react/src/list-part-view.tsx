import type { ListDetail } from '@kit/intl';
import { type Align, MoreDisclosure, type Side } from '@kit/ui';
import type { ReactNode } from 'react';

/**
 * How the "and N more" of a list opens its items; any field left out keeps the default.
 * @public
 */
export interface MoreTooltip {
  readonly trigger?: (more: string) => ReactNode;
  readonly content?: (detail: ListDetail) => ReactNode;
  readonly side?: Side;
  readonly align?: Align;
  readonly openDelay?: number;
}

export interface ListPartViewProps {
  readonly detail: ListDetail;
  /** `false` renders the text alone. */
  readonly moreTooltip?: false | MoreTooltip;
}

function withKeys<T>(entries: readonly T[], keyOf: (entry: T) => string) {
  const seen = new Map<string, number>();
  return entries.map((entry) => {
    const identity = keyOf(entry);
    const occurrence = (seen.get(identity) ?? 0) + 1;
    seen.set(identity, occurrence);
    return { key: `${identity}:${occurrence}`, entry };
  });
}

function AllItems({ detail }: { detail: ListDetail }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {withKeys([...detail.visible, ...detail.hidden], (item) => item).map(({ key, entry }) => (
        <li key={key}>
          <bdi>{entry}</bdi>
        </li>
      ))}
    </ul>
  );
}

/** A list as segments: items isolated for their own direction, the "more" as a disclosure. */
export function ListPartView({ detail, moreTooltip }: ListPartViewProps) {
  if (moreTooltip === false) return <>{detail.text}</>;

  const { trigger, content, ...placement } = moreTooltip ?? {};

  return (
    <>
      {withKeys(detail.segments, ({ type, value }) => `${type}:${value}`).map(
        ({ key, entry: { type, value } }) => {
          if (type === 'literal') return value;
          if (type === 'item') return <bdi key={key}>{value}</bdi>;
          return (
            <MoreDisclosure
              key={key}
              content={content?.(detail) ?? <AllItems detail={detail} />}
              {...placement}
            >
              {trigger?.(value) ?? value}
            </MoreDisclosure>
          );
        }
      )}
    </>
  );
}
