# 168: Listening - audio-only playback, background play and podcast feeds

| Field | Value |
|---|---|
| Phase | 5 - Developer experience & growth |
| Issue | TBD |
| Size | M |
| Blocked by | 12 - Fan-out and fan-in · 17 - Housekeeping · 46 - Playlists · 57 - Video player · 63 - Video SEO and feeds · 68 - PWA and service worker · 73 - Playlists library and queue |
| Blocks | — |
| Spec | [SDD §3.2 Processing pipeline](../SDD.md#32-processing-pipeline-fan-out--fan-in) · [SDD §7 Object storage layout](../SDD.md#7-object-storage-layout) · [SDD P9 Local-first](../SDD.md#13-design-principles-used-to-break-ties-throughout) |

**Status:** ready

> **Low priority, drafted from a gap analysis against YouTube.** Renumbering may be needed if other PRs took the number.
>
> **Why.** Much of what people watch is listened to: talks, music, podcasts. Today every second of audio comes with the
> video bytes, a phone screen locks and playback stops, and a creator who makes a show cannot give it to a podcast app.
> [63](63-tanstack-router-start-ssr-seo-streaming.md) ships feeds for the
> site, not for listening.

## Product decisions

| Question | Decision |
|---|---|
| Audio-only rendition | A cheap AAC rendition (64 kbps) made by the existing ladder as one more Flow child, an HLS audio playlist in the master; the player's "Audio only" toggle selects it and drops video bytes (about 5 times less data) |
| Background play | Media Session API: lock-screen controls, title and poster, and continued playback when the tab is hidden or the screen is off; works for audio-only and for video where the browser allows it. No native app |
| Sleep timer | 5, 15, 30 minutes or end of video |
| Podcast feed | A playlist or a channel can be marked "podcast": `GET /v1/podcast/:id.rss` (RSS 2.0 with iTunes tags) with enclosures pointing at the audio rendition's public URL, chapters from 116, episode order from the playlist. Public videos only; a private or members video never appears |
| Privacy | The feed URL is a plain URL, no per-listener token, no tracking pixel; the only count is the platform's own view counter |

## Why this is better than YouTube

- **Audio-only is free for everyone,** not a paid feature, and works on the web.
- **Your show is a feed you control** and any podcast app can take, with no platform in the middle.
- **No tracking in the feed.**

## What to build

1. An `audio-only` ladder child stage and storage keys; master playlist entry; backfill by housekeeping for old videos
   that still have source or renditions.
2. Player: audio-only toggle, Media Session wiring behind `TaitubePlayer`, sleep timer, the preference in 97.
3. Podcast flag on playlists and channels, the RSS route, validation against the RSS and iTunes spec, Studio screen.

## Acceptance criteria

- [ ] A fixture has an audio rendition under 70 kbps; "Audio only" plays it and the network log shows no video segments.
- [ ] The lock screen shows title, poster and working controls (browser run).
- [ ] The podcast feed validates and contains only public, ready videos in playlist order; a made-private video leaves
      the feed.
- [ ] The sleep timer stops playback at the set time.
- [ ] Typecheck, lint, tests, `test:architecture`, `make smoke-offline` green, output in the PR.

## Out of scope

- Podcast directory submission, listener analytics beyond the view counter, and a native app.

## Open questions

- Open: audio-only for live streams (76); off in v1.

## Definition of Done

- [ ] All acceptance criteria proved with command output in the PR.
- [ ] `docs/SDD.md`, `README.md` and `ARCHITECTURE.md` updated.
- [ ] Ticket status set to `done` and `python3 docs/tickets/gen-index.py` re-run.
