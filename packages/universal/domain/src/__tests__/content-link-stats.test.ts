import { mergeContentLinkCounts, NO_CONTENT_LINK_COUNTS } from '../content-link-stats';

describe('@vp/domain: content link stats', () => {
  it('adds the counts of one link and day, and keeps other days and links apart', () => {
    const merged = mergeContentLinkCounts([
      { ...NO_CONTENT_LINK_COUNTS, linkId: 'a', viewDate: '2026-11-10', impressions: 2 },
      {
        ...NO_CONTENT_LINK_COUNTS,
        linkId: 'a',
        viewDate: '2026-11-10',
        clicks: 1,
        watchSeconds: 30,
      },
      { ...NO_CONTENT_LINK_COUNTS, linkId: 'a', viewDate: '2026-11-11', clicks: 1 },
      { ...NO_CONTENT_LINK_COUNTS, linkId: 'b', viewDate: '2026-11-10', impressions: 5 },
    ]);

    expect(merged).toEqual([
      { linkId: 'a', viewDate: '2026-11-10', impressions: 2, clicks: 1, watchSeconds: 30 },
      { linkId: 'a', viewDate: '2026-11-11', impressions: 0, clicks: 1, watchSeconds: 0 },
      { linkId: 'b', viewDate: '2026-11-10', impressions: 5, clicks: 0, watchSeconds: 0 },
    ]);
  });
});
