# 149: Queue, library and search QoL - Watch later in one click, a queue that survives a reload, one card menu everywhere, moments in search and player commands in the palette

| Field | Value |
|---|---|
| Phase | 5 - Developer experience & growth |
| Issue | TBD |
| Size | L (one stack of three slices, see *Delivery*) |
| Blocked by | 46 - Playlists and watch history engine · 47 - Multi-resource search engine · 73 - Playlists, library and player queue · 111 - Captions and transcripts · 126 - Recommendation feedback · 136 - Front-end UI and feel overhaul · 145 - Player UI and UX overhaul · 146 - Mini player and picture-in-picture |
| Blocks | — |
| Spec | [SDD §6.1 Endpoints](../SDD.md#61-endpoints) · [SDD §6.2 Error codes](../SDD.md#62-error-codes-stable-machine-readable) · [SDD §5 Domain model](../SDD.md#5-domain-model--database-schema) · [SDD ADR-24 Result-typed errors](../SDD.md#adr-24--result-typed-error-handling-domain-returns-the-edge-decides) · [SDD P9 Local-first](../SDD.md#13-design-principles-used-to-break-ties-throughout) · [design README §9 The polish bar](../design/README.md#9-the-polish-bar) |

**Status:** blocked

> **Why.** The small things a viewer does twenty times a session each cost three clicks or do not exist. Saving a video
> for later means opening the save dialog and finding Watch later in a list. The queue a viewer spent five minutes
> building is gone on a reload or a closed tab. The three-dot menu holds different items on a home card, a search row and
> a recommendation row, and a long-press on a phone does nothing. A viewer who remembers a sentence from a video cannot
> find it: search knows titles and descriptions, not what was said. And with a video playing, the command palette offers
> to switch the theme but not to pause, skip or save it.

> **Builds on, does not redo.** The queue is [73](73-frontend-youtube-playlists-library-player-queue.md)'s
> `PlaybackSession` (`apps/client/web/src/features/watch/utils/playback-session.ts`, under `PlaybackSessionProvider` in
> `__root.tsx`); visible "Add to queue" and "Play next" with Undo, the `Queue` CASL subject and the guest sign-in prompt
> are [136](136-frontend-ui-and-feel-overhaul-web-and-studio.md) slices c1 and c2; Watch later is
> [46](46-youtube-playlists-watch-history-engine.md)'s system playlist; Not interested and Don't recommend channel are
> [126](126-recommendation-feedback-and-new-shelves.md)'s; transcript cues and their `text_vector` are
> [111](111-captions-and-transcripts.md)'s `video_transcript_cues`; the ranking, cursor and recording are
> [47](47-multi-resource-search-engine.md)'s; the player's keys are [145](145-player-ui-and-ux-overhaul.md)'s
> `PLAYER_HOTKEYS`; "Play in mini player" and dragging a card onto the queue are
> [146](146-mini-player-and-picture-in-picture.md)'s; share at a time is 136 d1's `shareUrl` and 145's player context menu.
> Nothing here forks one of them.

## Today (main cbc9f4f73)

| Need | What main has |
|---|---|
| Watch later | A system playlist (`isSystem`, `WATCH_LATER_TITLE` in `packages/universal/domain/src/playlist.ts:12`), one per user, a shelf on the You page (`features/library/components/watch-later-shelf`). Adding goes through `save-to-playlist-dialog` only; no card or player has a one-click action. `GET /v1/me/playlists?videoId=` answers `containsVideo` for one video at a time. |
| Queue | `playbackReducer` (videos, playlistId, shuffle, repeat, played, current, paused), in memory, keyed by account (`PlaybackSessionProvider` remounts on `account?.id`). A reload, a new tab or a closed tab loses it. `usePlaybackQueue().append` has no UI caller until 136 c2. |
| Card menus | `VideoCardMenu` (`packages/client/components/src/video-card/components/video-card-actions/`) takes `onSave`, `onQueue` and `children`; feedback items come from `features/recommendations/components/feedback-menu-items`, shown only with a recommendation reason. Each placement assembles its own list, so the lists differ. No long-press, no `ContextMenu` key handling. |
| Search | `GET /v1/search` with `type` in `SEARCH_TYPES` (`all`, `video`, `channel`, `playlist`, `packages/universal/domain/src/search.ts:3`), a discriminated result union in `packages/universal/api-contracts/src/search.ts:67`. `video_transcript_cues` has a generated `text_vector` with a GIN index (`packages/server/db/src/captions-schema.ts`), searched only inside one video by `GET /v1/videos/:id/transcript?q=`. |
| Palette | `components/shell/command-palette` and `features/search/components/app-command-palette` with `hooks/use-command-actions.ts`: switch theme, switch mode, open history, upload video. No player command. |
| History and search history | Full management exists (125 and 73): per-item remove, clear, pause. Nothing to add. |

## Product decisions

| Question | Decision |
|---|---|
| What is the one-click save? | **Watch later**, a clock button on every card's thumbnail (hover and focus on a fine pointer, always on touch rows), in the player's control bar (145's slot) and as `w` on the watch page. It toggles: a second press removes. A toast confirms with Undo. A guest gets 136's sign-in prompt with the intent replayed. |
| "Play next" and "Play last"? | Two actions, named **Play next** and **Add to queue**; "Add to queue" is play last, so no third label. Both are 136 c2's; this ticket puts them in the one card menu. |
| Does the queue survive a reload? | Yes, on the device: the queue, the current item and its position are kept in `localStorage` per account, restored after hydration paused on the current item, with a "Resume queue" chip in the now playing bar. A sign-out clears the signed-out account's copy. |
| Several tabs? | One queue per device and account: every tab shows the same list, synced through `BroadcastChannel`; playback stays per tab. Whether another tab pauses when this one plays is 146's rule, not this ticket's. |
| Across devices? | No. Resuming a video on another device is [148](148-watching-qol.md)'s; a queue is a short-lived plan, and "Save queue as playlist" is the way to carry one. |
| Right-click on a card | Open product question below. Until it is answered, the menu opens from the three-dot button, a long-press on touch and the `ContextMenu` key or Shift+F10 on a focused card; the browser's own right-click menu stays. |
| What does search find in transcripts? | **Moments**: a video whose transcript matches, with up to three matching lines and their times, each a link to `/watch/$id?t=<s>`. A new search type `moment`, its own tab on `/search`, plus a strip of up to three on the All tab. |

## Where the code lives

| What | Where |
|---|---|
| Card actions, one list | new `apps/client/web/src/features/browse/utils/card-actions.ts` (a pure `cardActions(video, placement, abilities)` returning the ordered, typed items) and `features/browse/components/video-card-actions-menu/` (the menu, the long-press sheet and the key handling), used by every card wrapper |
| Watch later | `features/library/hooks/use-watch-later.ts`, `features/library/components/watch-later-button/`; `packages/client/queries/src/watch-later-queries.ts` |
| Queue persistence | `features/watch/utils/stored-queue.ts` (schema, versioned read and write, cap), `features/watch/hooks/use-stored-queue.ts`; the reducer gains `restore` and `clear` |
| Save queue as playlist | `features/watch/components/save-queue-dialog/` |
| Moments | `packages/universal/domain/src/search.ts` (`moment` kind), `packages/universal/api-contracts/src/search.ts`, `packages/server/adapters/postgres/repositories/search-sources.ts` and `search-query.ts`, `apps/server/api/src/services/search-service.ts`; web `features/search/components/moment-result/` |
| Palette | `features/search/hooks/use-player-command-actions.ts`, joined into `use-command-actions.ts` |
| Copy | `packages/universal/messages/src/en/` and `pl/` (`library.ts`, `search.ts`, `watch.ts`) |
| Design | `docs/design/apps/web/video-card.md` (the action row and the one menu), `queue.md` (restore and save), new `docs/design/apps/web/moment-result.md`, `command-palette.md` (the player group) |

## What to build

### 1. Watch later in one click

- `GET /v1/me/watch-later/video-ids`: the ids in the caller's Watch later, newest first, at most 5000 (Watch later's own
  cap if 46 sets a lower one), with an `ETag`. In `@vp/api-contracts` and SDD §6.1; the owner check through
  `@vp/permissions`. Writes reuse 46's `POST /v1/playlists/:id/items` and `DELETE /v1/playlists/:id/items/:videoId`, both
  already idempotent; the system playlist's id comes from the same read (`watchLaterId` in the response).
- `useWatchLater()` loads the set lazily, on the first hover, focus or press of a Watch later control by a signed-in
  viewer, never on page load, and updates it optimistically; a failed write rolls back and says so in the toast.
- `WatchLaterButton` in `@vp/components` (a toggle with `aria-pressed`, the `clock` and `clock-check` icons, 44 px on
  touch) over `VideoCard.Thumb`, the player slot and the engagement bar; `w` is registered in 145's `PLAYER_HOTKEYS` and
  on a focused card (section 3).

### 2. A queue that survives a reload

- `stored-queue.ts` owns one `localStorage` key per account (`vp.queue.<accountId>`) holding
  `{ schema: 1, items: VideoSummary[], playlistId, shuffle, repeat, currentIndex, positionSeconds, savedAt }`, at most
  200 items (the oldest played items are dropped first), read through Zod per field (an invalid item is dropped, not the
  queue), written at most once a second and on `pagehide`. Every access is in `try`/`catch`; a throwing storage means an
  in-memory queue, as today.
- Restore runs after mount, never during render, so server and client markup match: the session takes `restore`, the
  current item is paused at `positionSeconds`, and the now playing bar shows the "Resume queue" chip. A queue older than 7
  days is not restored.
- **Staleness**: a stored item that is now private, deleted or failed is found when it is opened (the watch page's own
  read) and is shown as "Unavailable", skipped by next and previous, and removable; nothing batch-reads the queue.
- **Cross-tab**: a `BroadcastChannel('vp.queue')` message `{ accountId, version }` makes other tabs re-read; each write
  bumps `version` and re-reads before writing, so a stale tab cannot overwrite a newer queue.
- **Clear queue** in the queue header, with an Undo toast that restores the exact list and position.
- **Save queue as playlist**: a dialog (title, visibility, defaulting to private) calling `POST /v1/playlists` with a new
  optional `videoIds` (up to 200), created in one transaction; videos the caller may not watch are skipped and listed in the
  result (`skipped: { videoId, code }[]`), never failing the request. 46's create contract and SDD §6.1 change together.

### 3. One card menu everywhere

- `cardActions(video, placement, abilities)` is the only source of a card's items, in this order: Play next, Add to
  queue, Play in mini player (146), Watch later, Save to playlist, Share, Copy link, Copy link at my position (when the
  card carries progress, 100's field), Not interested and Don't recommend channel (only where 126 shows them today, and
  only with `can('create', 'RecommendationFeedback')`), Go to channel. Each item is a tagged union member with its
  ability check; the guest rows come from 136's prompt, never a hidden item.
- Every placement (home, related, search rows, channel grids, playlist rows, history rows, shelves) renders
  `VideoCardActionsMenu` with that list; `VideoCardMenu`'s `onSave` and `onQueue` props go, replaced by the items prop.
- Opened by the three-dot button, a 500 ms long-press on touch (a bottom sheet on compact, cancelled by any movement over
  10 px so scrolling never opens it), and the `ContextMenu` key or Shift+F10 on a focused card. A focused card also takes
  `w` (Watch later) and `q` (Add to queue), shown in 145's `?` overlay under "Cards".

### 4. Moments in search

- `SEARCH_TYPES` gains `moment`; `SearchResultItemSchema` gains
  `{ type: 'moment', data: { video: VideoSummary, lines: { startMs, segments: { text, match: boolean }[] }[] } }` with at
  most three lines per video.
- `search-sources.ts` adds the moment source: cues whose `text_vector` matches `websearch_to_tsquery` (the configuration
  search uses), joined to captions that are `ready` and published and to videos through the same public scope the video
  source uses; ranked by the best `ts_rank_cd` per video, blended with popularity the way 47 blends videos; the best three
  cues per video by a window function over the top 500 matching cues. Highlights come from `ts_headline` with sentinel
  delimiters split into `segments` on the server, so no HTML crosses the API.
- `type=all` is unchanged (moments do not join the mixed ranking). `/search` gets a Moments tab, and the All tab a
  "Found in what was said" strip that fetches `type=moment&limit=3` after the main results paint, only for a query of two
  words or more.
- Sorts: `relevance` and `date`; `views` falls back to `relevance` for moments and says so in the contract description.
  The cursor is 47's, bound to the sort. Search history records the query as usual.
- `MomentResult` renders the video row with its lines; each line is a link to `/watch/$id?t=<seconds>`, the time through
  `@vp/intl-react`'s duration formatter.

### 5. Player commands in the palette

- `use-player-command-actions.ts` contributes a "Now playing" group when the session has a current video: Play or Pause,
  Next, Previous, Watch later, Save to playlist, Toggle captions, Open queue, Copy link at the current time, Search in this
  video's transcript (opens 111's transcript panel with the query, on the watch page), Play in mini player and
  Picture-in-picture (146). Each shows its key from `PLAYER_HOTKEYS` and runs through the player channel or the port,
  never a hand-built call.

## Delivery

One stack, `feat/149-queue-library-search-qol`, three slices, each green on its own:

1. **149a: Moments in search.** Domain kind, contract, the moment source and its ranking, the service, SDD §6.1, the
   Moments tab and the All strip, `MomentResult`, design doc, copy.
2. **149b: Watch later and the stored queue.** The ids endpoint, `useWatchLater`, `WatchLaterButton` on cards, player and
   engagement bar, `w`; `stored-queue.ts`, restore, cross-tab, clear with Undo, save queue as playlist (46's create body).
3. **149c: One card menu and palette commands.** `cardActions`, `VideoCardActionsMenu` in every placement, long-press and
   keys, the `VideoCardMenu` prop change, the "Now playing" palette group, the e2e flows, the ticket set to `done`.

## Acceptance criteria

### 149a: Moments in search

- [ ] A fixture video whose transcript says "sourdough starter" is found by `GET /v1/search?q=sourdough starter&type=moment`
      with the line, its `startMs` and the matched words marked in `segments`; a private, unlisted, unready or
      caption-unpublished video never appears (one `it.each` over the four).
- [ ] At most three lines per video and one result per video, ranked by the best cue; a cursor from page 1 gives page 2
      with no repeat (PGlite).
- [ ] `type=all` returns exactly what it returned before this ticket (a contract snapshot of the response for a fixture).
- [ ] `segments` never contains markup: a cue containing `<b>` comes back as plain text with `match` flags.
- [ ] The Moments tab and the All strip render; activating a line opens `/watch/<id>?t=<s>` and the player starts there;
      the strip does not request for a one-word query.

### 149b: Watch later and the stored queue

- [ ] The Watch later button toggles on a card, in the player and on the engagement bar, with `aria-pressed`, a toast and
      Undo; `w` toggles it on the watch page and on a focused card; a guest gets the sign-in prompt and, after signing in,
      the video is in Watch later once.
- [ ] The ids set is requested only after the first interaction with a Watch later control (a network spy on page load
      sees no request), and a failed write rolls the button back.
- [ ] A queue of 5 with the third playing at 1:23 survives a reload: the same list, the third item paused at 1:23, the
      "Resume queue" chip; a queue saved 8 days ago is not restored; a corrupt item is dropped and the rest restored (an
      `it.each` over the stored shapes).
- [ ] Two tabs: adding in one shows in the other within a second; a stale tab's write never replaces a newer queue.
- [ ] Sign-out removes the account's stored queue; another account never sees it.
- [ ] Clear queue with Undo restores the list and position; Save queue as playlist creates a private playlist with every
      watchable video in order and lists the skipped ones.

### 149c: One card menu and palette commands

- [ ] One `it.each` over every placement asserts the same item order from `cardActions`, with the feedback items only where
      126 allows them.
- [ ] The menu opens from the button, a long-press on touch (Playwright touch emulation) and Shift+F10 or the
      `ContextMenu` key on a focused card; a scroll that starts on a card never opens it.
- [ ] With a video playing, the palette's "Now playing" group runs play and pause, next, Watch later, captions and copy
      link at the current time, each showing its key; with nothing playing the group is absent.
- [ ] Axe reports nothing on the card menu, the sheet, the Moments results and the palette, in Sand and Nocturne, dark
      and light.
- [ ] Gates: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:bun`, `pnpm test:architecture`, `pnpm boundaries`,
      `pnpm knip`, the bundle budgets (web 144/549 KB gzip) and `make smoke-offline` green, with output in each PR.

## Out of scope

- A queue synced across devices, and queue history beyond 73's played items (low value: watch history already lists
  what played).
- Dragging a card onto the queue or the mini player, and "Play in mini player" itself (146).
- Share at the current time from the player (145's context menu) and the share dialog (136 d1).
- Search history and watch history management (exist: 125 and 73).
- Moments for live chat and for clips; transcripts of live streams do not exist (111).
- A server-side "queue" resource.

## Testing plan

- **Pure**: `cardActions` as one `it.each` over placements, abilities and progress; `stored-queue` read, migrate and cap as
  `it.each` tables; the reducer's `restore` and `clear`; the `ts_headline` sentinel split.
- **Repositories**: the moment source against PGlite with fixture cues (visibility, publish state, ranking, the
  three-line cap, keyset); the ids read; create-with-items with a skipped video.
- **API**: routes through the in-memory app for the ids endpoint, the extended create and `type=moment`, plus the
  unchanged `type=all` snapshot.
- **Web**: specs through the suite's one render helper for `WatchLaterButton`, `VideoCardActionsMenu`, `MomentResult` and
  the palette group; `use-stored-queue` with a fake storage that throws and a fake `BroadcastChannel`.
- **E2E**: add three to the queue, reload, resume; two tabs; Watch later from a card and with `w`; a long-press menu on
  a touch context; a moment search that lands on the right second.

## Open questions

- **Right-click on a card: open our menu or keep the browser's?** Options: (a) our menu on right-click, with Shift+right
  click for the browser's, which matches the card's own items but takes away "Open link in new tab" and "Copy link
  address" until the viewer learns the escape; (b) keep the browser's right-click, and reach ours by the button, a
  long-press and the keyboard; (c) a setting, default (b). Recommendation: (b), because a link card's native menu is what
  people use to open many tabs from a feed, and the same items are one tap away; (c) adds a setting nobody looks for.
- Decided: Watch later is the one-click save, not a generic "save to last used playlist", because it is the list every
  account has and the one people mean by "later".
- Decided: the membership set is one ids read loaded on first use, not a field on every `VideoSummary`, so the shared feed
  caches stay viewer-independent.
- Decided: the stored queue is device-local `localStorage`, not the account, because a queue is a plan for this sitting;
  Save queue as playlist carries one further.
- Decided: stored items are snapshots revalidated when opened, not batch-read on restore, so a restore costs no request.
- Decided: moments extend 47's Postgres engine over 111's existing `text_vector`; no search service is added (local-first),
  and `type=all` keeps its ranking so mixed results are not flooded by transcript lines.
- Decided: highlights travel as `segments`, never HTML.
- Decided: `w` and `q` are single keys on a focused card and `w` on the watch page, registered with 145's key map so the
  `?` overlay lists them and no key is taken twice.

## Definition of Done

- [ ] All acceptance criteria proved with command output in the PRs.
- [ ] `docs/SDD.md` §6.1 (the ids endpoint, the create body, `type=moment` and its result), the committed OpenAPI document
      (`pnpm gen:contracts`), `CONTEXT.md` (moment, stored queue), the web `AGENTS.md` row for the one card action list.
- [ ] Design docs for the card actions, the queue restore and save, moment results and the palette group in
      `docs/design/apps/web/`, meeting the [polish bar](../design/README.md#9-the-polish-bar).
- [ ] Ticket status set to `done` and `python3 docs/tickets/gen-index.py` re-run.
