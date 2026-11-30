# 165: Discovery - hashtags, topic pages, an explore page and the search filters viewers expect

| Field | Value |
|---|---|
| Phase | 5 - Developer experience & growth |
| Issue | TBD |
| Size | M |
| Blocked by | 47 - Multi-resource search engine · 63 - Video SEO · 74 - Search and discovery UI · 100 - Home shelves · 102 - Shorts · 105 - Clips · 111 - Captions and transcripts · 126 - Recommendation feedback |
| Blocks | — |
| Spec | [PRD §6 Functional requirements](../PRD.md#6-functional-requirements) · [SDD §11 Security](../SDD.md#11-security) |

**Status:** ready

> **Low priority, drafted from a gap analysis against YouTube.** Renumbering may be needed if other PRs took the number.
>
> **Why.** Search works across videos, channels and playlists ([47](47-multi-resource-search-engine.md),
> [74](74-frontend-multi-resource-search-discovery-ui.md)) and the home has shelves ([100](100-home-shelves-related-videos.md)).
> A viewer still cannot follow a topic: there are no hashtags, no page for one, no explore page, and search has no
> filters for duration, upload date, subtitles, live, shorts or licence.

## Product decisions

| Question | Decision |
|---|---|
| Hashtags | Words starting with `#` in a title or description (up to 3 count; the first 3 are shown above the title). Tags (the field) stay separate and are not shown. A hashtag page lists videos, shorts and posts for the tag |
| Topic pages | `/explore` shows categories (37) with their most watched this week, rising videos, and the tags that are rising by a plain count over 7 days. No personalisation on this page |
| Search filters | Type, upload date (hour, day, week, month, year), duration (under 4 min, 4 to 20, over 20), features (captions, live, shorts, clips, chapters), licence (160 when it lands), sort (relevance, date, views). One `SearchFilters` type in `@vp/api-contracts`, reflected in the URL (69) |
| Transcript search | Search also matches caption text (111) and shows the matching timestamp as a result chip |
| Spam control | A hashtag stuffed on 20 videos in an hour is ignored for the rising list; the rule is a pure function with tests |

## Why this is better than YouTube

- **Explore is not personalised** and says so: everyone sees the same rising list.
- **Every filter is a URL**, so a search is a link.
- **Search jumps to the second a word is said,** from the transcript, with the timestamp in the result.
- **Rising means counted, not guessed:** the page shows the count and the window.

## What to build

1. Hashtag extraction in `@vp/domain-rules`, an index table, API `GET /v1/tags/:tag` and counts; backfill by housekeeping.
2. `GET /v1/explore` (cached, keyset pagination) and the page.
3. Search filter params, server pushdown in the search query, filter UI and URL state.
4. Transcript hits in search results with the first matching cue.

## Acceptance criteria

- [ ] A video with `#cats` in the title appears on `/tag/cats`; editing it out removes it; only the first 3 are shown.
- [ ] Each filter changes results correctly against a seeded catalogue, in any combination, and survives reload and share.
- [ ] A transcript phrase finds the video and shows the cue time; the link opens the player at that time.
- [ ] Stuffed hashtags are ignored by the rising list (unit table).
- [ ] Typecheck, lint, tests, `test:architecture`, `make smoke-offline` green, output in the PR.

## Out of scope

- A trending algorithm with personal signals, country feeds and paid placement.

## Open questions

- Decided: hashtags are derived from text, not a separate field, so there is nothing for a creator to forget to fill in.

## Definition of Done

- [ ] All acceptance criteria proved with command output in the PR.
- [ ] `docs/SDD.md`, `README.md` and `ARCHITECTURE.md` updated.
- [ ] Ticket status set to `done` and `python3 docs/tickets/gen-index.py` re-run.
