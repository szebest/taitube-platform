import {
  suggestCreatorLinks,
  type CreatorSuggestionInput,
  type SuggestionVideo,
} from '../link-suggestions.rule';

const at = (hours: number) => new Date(Date.UTC(2026, 10, 1, hours));
const video = (id: string, over: Partial<SuggestionVideo> = {}): SuggestionVideo => ({
  id,
  format: 'standard',
  tags: [],
  description: '',
  createdAt: at(0),
  ...over,
});
const input = (over: Partial<CreatorSuggestionInput>): CreatorSuggestionInput => ({
  videos: [],
  texts: [],
  series: [],
  videoShares: [],
  existing: new Set(),
  dismissed: new Set(),
  ...over,
});

describe('@vp/domain-rules: suggestCreatorLinks', () => {
  it.each([
    {
      scenario: 'a description with a watch URL and a t parameter',
      over: {
        videos: [
          video('a', { description: 'Part 2 of https://taitube.example/watch/b?t=90 enjoy' }),
          video('b'),
        ],
      },
      expected: {
        signal: 'watch_url',
        relation: 'related',
        targetStartMs: 90_000,
        reason: 'Its text links to this video at 1:30',
      },
    },
    {
      scenario: 'a Short whose description points at a video',
      over: {
        videos: [
          video('a', { format: 'short', description: 'Full: https://taitube.example/watch/b' }),
          video('b'),
        ],
      },
      expected: { signal: 'watch_url', relation: 'full_video', targetStartMs: null },
    },
    {
      scenario: 'a post that mentions a watch URL',
      over: {
        videos: [video('b')],
        texts: [
          {
            ref: { type: 'post' as const, id: 'p' },
            text: 'see https://taitube.example/watch/b?t=5s',
          },
        ],
      },
      expected: { signal: 'watch_url', relation: 'related', targetStartMs: 5_000 },
    },
    {
      scenario: 'consecutive episodes with no previous link',
      over: { series: [{ playlistId: 'pl', videoIds: ['a', 'b'] }] },
      expected: { signal: 'series_order', relation: 'previous', targetStartMs: null },
    },
    {
      scenario: 'a Short and a long video a day apart sharing two tags',
      over: {
        videos: [
          video('s', { format: 'short', tags: ['x', 'y', 'z'], createdAt: at(10) }),
          video('l', { tags: ['x', 'y'], createdAt: at(0) }),
        ],
      },
      expected: { signal: 'short_and_long', relation: 'full_video', targetStartMs: null },
    },
    {
      scenario: 'a post sharing a video at a timestamp',
      over: { videoShares: [{ postId: 'p', videoId: 'v', startMs: 61_000 }] },
      expected: {
        signal: 'video_share',
        relation: 'discussion',
        targetStartMs: 61_000,
        reason: 'The post shares this video at 1:01',
      },
    },
  ])('suggests for $scenario, with its reason', ({ over, expected }) => {
    const [draft] = suggestCreatorLinks(input(over));

    expect(draft).toMatchObject({
      signal: expected.signal,
      params: { relation: expected.relation },
      anchors: { targetStartMs: expected.targetStartMs },
    });
    expect(draft?.reason).toBeTruthy();
    if ('reason' in expected) expect(draft?.reason).toBe(expected.reason);
  });

  it.each([
    {
      scenario: 'one tag in common',
      videos: [video('s', { format: 'short', tags: ['x'] }), video('l', { tags: ['x', 'y'] })],
    },
    {
      scenario: 'more than a day apart',
      videos: [
        video('s', { format: 'short', tags: ['x', 'y'], createdAt: at(30) }),
        video('l', { tags: ['x', 'y'] }),
      ],
    },
    {
      scenario: "a watch URL of a video that is not the creator's",
      videos: [video('a', { description: 'https://t.example/watch/zzz' })],
    },
  ])('suggests nothing for $scenario', ({ videos }) => {
    expect(suggestCreatorLinks(input({ videos }))).toEqual([]);
  });

  it('leaves out what exists, what was dismissed and repeats, ordering shared tags first', () => {
    const videos = [
      video('s1', { format: 'short', tags: ['x', 'y'], createdAt: at(1) }),
      video('s2', { format: 'short', tags: ['x', 'y', 'z'], createdAt: at(2) }),
      video('s3', { format: 'short', tags: ['x', 'y', 'z'], createdAt: at(3) }),
      video('l', { tags: ['x', 'y', 'z'], createdAt: at(0) }),
    ];
    const all = suggestCreatorLinks(input({ videos }));

    const filtered = suggestCreatorLinks(
      input({
        videos,
        existing: new Set([all[0]?.key ?? '']),
        dismissed: new Set([all[1]?.key ?? '']),
      })
    );

    expect(all.map(({ source }) => source)).toEqual([
      { type: 'video', id: 's2' },
      { type: 'video', id: 's3' },
      { type: 'video', id: 's1' },
    ]);
    expect(filtered.map(({ source }) => source)).toEqual([{ type: 'video', id: 's1' }]);
  });
});
