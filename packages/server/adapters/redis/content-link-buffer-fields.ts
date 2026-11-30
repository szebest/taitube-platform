import type { ContentLinkBufferEvent } from '@vp/core/ports';
import {
  CONTENT_LINK_MEASURES,
  type ContentLinkCount,
  type ContentLinkMeasure,
  NO_CONTENT_LINK_COUNTS,
  mergeContentLinkCounts,
} from '@vp/domain';
import { SEPARATOR } from './view-buffer-fields';

const CONTENT_LINK_TAG = 'cl:';

/** Keyed by the link where the others key by the video, and tagged so no other parser reads it. */
export function contentLinkField(event: Omit<ContentLinkBufferEvent, 'amount'>): string {
  return [event.linkId, event.viewDate, event.measure, CONTENT_LINK_TAG].join(SEPARATOR);
}

function isContentLinkMeasure(value: string): value is ContentLinkMeasure {
  return CONTENT_LINK_MEASURES.some((measure) => measure === value);
}

/** Reads the link fields of a drained views hash, one count per link and day. */
export function contentLinksFromBuffer(hash: Readonly<Record<string, string>>): ContentLinkCount[] {
  const counts = Object.entries(hash).flatMap(([field, raw]): ContentLinkCount[] => {
    const [linkId, viewDate, measure, tag, ...rest] = field.split(SEPARATOR);
    const amount = Number.parseInt(raw, 10);
    if (!(linkId && viewDate && measure && tag === CONTENT_LINK_TAG) || rest.length > 0) return [];
    if (!isContentLinkMeasure(measure) || Number.isNaN(amount) || amount <= 0) return [];
    return [
      {
        ...NO_CONTENT_LINK_COUNTS,
        linkId,
        viewDate,
        [measure === 'watch' ? 'watchSeconds' : measure]: amount,
      },
    ];
  });
  return mergeContentLinkCounts(counts);
}
