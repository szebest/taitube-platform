# 148: Watching QoL - resume on any device, speed memory, stable volume, skip intro and recap, quality by network and data saver

| Field | Value |
|---|---|
| Phase | 5 - Developer experience & growth |
| Issue | TBD |
| Size | XL (one stack of three slices, see *Delivery*) |
| Blocked by | 12 - Fan-out and fan-in with Flows · 17 - Housekeeping · 30 - Transactional outbox · 44 - Creator studio video management · 46 - Playlists and watch history engine · 57 - Production video player · 59 - Watch page · 60 - Creator studio dashboard · 97 - Account preferences API · 98 - Realtime user event stream · 136 - Front-end UI and feel overhaul · 145 - Player UI and UX overhaul |
| Blocks | — |
| Spec | [SDD §8.2 Transcode](../SDD.md#82-transcode-one-rendition-to-hls-ts-segments) · [SDD §9.3 Flows](../SDD.md#93-fan-out--fan-in-with-flows) · [SDD §9.8 Housekeeping](../SDD.md#98-housekeeping-job-schedulers) · [SDD §6.1 Endpoints](../SDD.md#61-endpoints) · [SDD §6.2 Error codes](../SDD.md#62-error-codes-stable-machine-readable) · [SDD §10.3 The user stream](../SDD.md#103-the-user-stream) · [SDD §13.1 Metrics](../SDD.md#131-metrics-catalogue) · [SDD §16 Environment variables](../SDD.md#16-environment-variables) · [SDD ADR-24 Result-typed errors](../SDD.md#adr-24--result-typed-error-handling-domain-returns-the-edge-decides) · [SDD P9 Local-first](../SDD.md#13-design-principles-used-to-break-ties-throughout) |

**Status:** blocked

> **Why.** The small things a viewer meets every evening decide whether a player feels like it remembers them. Today
> Taitube stores where you stopped and then ignores it unless the link says `t`; it forgets that you watch one channel
> at 1.5x and another at 1x; a quiet vlog followed by a loud trailer sends a hand to the volume key; a series makes you
> scrub past the same 40 s intro every episode; and a phone on a metered plan pulls 1080p because nothing knows it is on
> cellular. This ticket closes those five gaps with one shared mechanism each, server-side where the data must be
> right and on the device where it is a matter of taste.

> **Builds on, does not redo.** The position store is [46](46-youtube-playlists-watch-history-engine.md)'s
> `watch_history` and its endpoints; the event transport is [98](98-realtime-user-event-stream.md)'s user stream; the
> playback fields are [97](97-account-preferences-api.md)'s catalogue, stored per
> [136](136-frontend-ui-and-feel-overhaul-web-and-studio.md)'s decision (cookie for paint fields, localStorage for the
> rest, merged per field on sign-in); the settings menu sections, the hotkey table, the feedback overlays and the
> seek-bar segment layer are [145](145-player-ui-and-ux-overhaul.md)'s registries, which this ticket adds rows to; the
> network reader is [147](147-hover-and-inline-previews.md)'s `lib/network/network-conditions.ts`; the worker stage
> copies [13](13-thumbnails-flow-child.md)'s non-blocking child; the studio editor is
> [60](60-creator-studio-dashboard-video-management-ui.md)'s, under [44](44-creator-studio-video-management-visibility.md)'s
> `version`. Stored chapters, the revision history and `TimelineRangeEditor` are
> [116](116-video-management-power-tools.md)'s; this ticket does not wait for them (see Open questions).

## Today (main cbc9f4f73)

| Need | What main has |
|---|---|
| Positions | `watch_history` (`packages/server/db/src/library-schema.ts:65`): one row per user and video, `progressSeconds`, `durationSeconds`, `watchedAt`; heartbeats buffered in Redis and flushed at most once a minute, pause and end write through; `GET /v1/me/history/:videoId` returns `{ playhead }` (`packages/universal/api-contracts/src/watch-history.ts:62`); `resumeAtSeconds` and the 0.92 completion ratio in `packages/universal/domain/src/watch-history.ts` |
| Resume on the page | none: `routes/watch.$videoId.tsx:33` reads `t`, `watch-page.tsx:23` passes it on; only history and library rows link with `t` (`history-video-row.tsx:21`, `library-video-row.tsx:59`). No local copy for guests or offline |
| Progress writer | `features/library/hooks/use-progress-writer.ts`: every 10 s of playhead change, on pause and on end; skipped for guests and under `historyPaused` |
| Speed | one global `speed` in `PLAYBACK_SETTINGS` (`packages/universal/domain/src/settings/playback.ts`), stored in the `vp.device` cookie (`features/account/utils/device-preferences.ts`) |
| Loudness | none: audio is `-c:a aac -b:a Nk -ac 2 -ar 48000` (`packages/server/ffmpeg/src/transcode-args.ts:67`); no measurement, column or field |
| Skippable parts | none; chapters exist only as description timecodes (`features/watch/utils/timecodes.ts:87`) |
| Network | `quality` is one rung for every connection; `shouldPrefetch()` (`features/pwa/utils/should-prefetch.ts`, moved by 147) gates route preload in `router.tsx:14` |

## Product decisions

| Question | Decision |
|---|---|
| When does a video resume | When no `t` is given, the saved position is at least 15 s in, at least 15 s from the end, and the video is not completed by the existing 0.92 rule. Clips and embeds never resume |
| How does the viewer know | A chip, "Resumed at 12:34 · Start over", for 8 s on 145's feedback layer; Start over seeks to 0 |
| A late answer | If the position arrives after playback has run 3 s, the player does not jump; the chip offers "Resume at 12:34" instead |
| Guests | A local copy on the device (last 200 videos), so a guest resumes too; members keep the same copy for instant and offline resume, the newer of local and server wins |
| `historyPaused` | Stops the local copy as well as the server write, because the viewer asked not to be tracked |
| Another device | When the same account plays a video on another device within the last 2 minutes and this tab is visible and idle, a prompt offers "Continue <title> at 12:34"; on by default, a playback field turns it off |
| Speed memory | `speedMemory`: `global` (default) or `channel`. Under `channel`, a speed chosen in the menu is remembered for that channel on this device; under `global`, a menu change lasts for the session and the saved default changes only in settings, so one 2x lecture does not make every video 2x tomorrow. Live always starts at 1x |
| Stable volume | On by default. Each video's loudness is measured once in the worker; the player applies a gain toward -14 LUFS through Web Audio. The encoded audio is never altered |
| Which parts skip | Intro, recap and credits, marked by the creator. No sponsor kind: there is no sponsorship system, and a crowd-sourced one needs moderation that does not exist |
| Auto-skip | Off by default; when on, intro and recap skip with a 3 s "Skipping intro, Cancel" chip. Credits never auto-skip: skipping them ends the video, which 145's end screen and autoplay already handle |
| Quality on cellular | A separate `qualityCellular` (default "same as quality"), applied where `navigator.connection.type` reports `cellular` |
| Data saver | `dataSaver`: `auto` (default, on when the browser sends Save-Data), `on`, `off`, on this device only. When on: quality capped at 480p, 147's previews, ambient sampling, route prefetch, the next short's preload and autoplay of the next video all off |

## Where the code lives

| What | Where |
|---|---|
| Resume and speed rules | `packages/universal/domain/src/watch-history.ts` gains `resumeStartFor`; new `playback-speed.ts` (`speedFor`), `playback-gain.ts` (`gainDbFor`), `video-segments.ts` (kinds, `activeSegment`) |
| Catalogue | `packages/universal/domain/src/settings/playback.ts`: `speedMemory`, `stableVolume`, `autoSkipSegments`, `continuePrompt`, `qualityCellular`, `dataSaver` |
| Segment rules | new `packages/universal/domain-rules/src/video/decide-segments.ts` (input plus the video's duration, returning `Result`) |
| Contracts | `watch-history.ts` (optional `deviceId` on the progress body), `events.ts` (`history.progress`), `video-resource.ts` (`loudness`, `segments`), new `video-segments.ts` (the `PUT`) |
| Job contract | `packages/server/job-contracts/src/index.ts`: `QUEUES.loudness`, `LoudnessJob`, `LoudnessResult`, `ids.loudness`; `policies.ts` |
| FFmpeg | new `packages/server/ffmpeg/src/loudness-args.ts`, `loudness.ts`; `MediaTools.loudness` |
| Worker | new `apps/server/worker/src/stages/loudness.ts`; `registry.ts`; the child in `probe-enqueue.ts`; `stages/housekeeping/backfill-loudness.ts` |
| Schema | `schema.ts`: `loudness_lufs real null`, `true_peak_dbtp real null` on `videos`; new `video_segments` table; one migration at the next free number |
| API | `routes/watch-history.ts` and its service publish `history.progress`; new `routes/video-segments.ts` and `services/video-segments-service.ts`; the presenter |
| Errors | `packages/universal/errors/src/api-error-codes.ts`, `retry-class.ts`: `VIDEO_SEGMENTS_INVALID`, `AUDIO_STREAM_MISSING` (permanent) |
| Player | `lib/player/player-port.ts` gains `setGainDb(db \| null)` and `setQualityCap(height \| null)`, implemented in `integrations/video-js/video-js-engine.tsx`; new `components/player/taitube-player/components/skip-segment-pill/` |
| Web features | new `features/watch/hooks/use-resume-start.ts`, `use-speed-memory.ts`, `use-continue-prompt.ts`; `features/library/utils/local-progress-store.ts`; `lib/network/network-conditions.ts` gains `useDataSaver` |
| Studio | new `apps/client/studio/src/features/videos/components/segments-editor/` in `edit-video-page` |
| Copy | `packages/universal/messages/src/en/` and `pl/` (watch, settings, studio) |

## What to build

### 1. Resume on any device

- `resumeStartFor({ t, playhead, local, durationMs, context })` returns `{ startAt, reason: 'link' | 'resume' |
  'start' }` as one pure table: `t` wins, clips and embeds start at `t` or 0, otherwise the newer of server and local
  playhead under the thresholds above.
- The watch loader starts `GET /v1/me/history/:videoId` beside the video query for a member without awaiting it; the
  player mounts after hydration (57), and `use-resume-start` reads whatever has arrived. The local copy answers first,
  offline too, which covers 68's saved videos.
- `local-progress-store.ts` writes `{ videoId: { s, d, at } }` through 136's storage backend, LRU at 200, from the same
  progress writer, for guests and members; cleared on sign-out and account switch (134's reset); not written under
  `historyPaused`.
- **Handoff.** The writer sends a `deviceId` (a random id kept in device storage, never shown, never joined to anything
  else). Each write-through or flush publishes `history.progress { videoId, progressSeconds, durationSeconds, deviceId,
  at }` on the user stream (SDD §10.3), at most once a minute per video, which the flush cadence already gives.
  `use-continue-prompt` ignores its own `deviceId`, completed videos, events older than 2 minutes, a tab that is hidden
  or playing, and a video it prompted for in the last hour; the prompt is a toast with Continue (opens
  `/watch/$id?t=<s>`) and Dismiss. 146's mini player reuses the same event to offer a pick-up.

### 2. Speed memory

`speedFor({ defaultSpeed, memory, channelSpeeds, sessionSpeed, live })` decides the start rate. The per-channel map
lives in device storage only, LRU at 200: it is a map, not a fixed-shape setting, so it does not belong in 97's
sections (the same reason 140 kept personal controls out). The speed section in 145's settings menu gains a one-line
note when the speed came from channel memory ("Remembered for this channel"), and a Forget action.

### 3. Stable volume

- **Measure.** A `loudness` stage, a non-blocking child of `package` beside `thumbnail`: `ffmpeg -i <source> -map 0:a:0
  -vn -af loudnorm=print_format=json -f null -`, whose JSON block (`input_i`, `input_tp`, `input_lra`) is read with
  `JSON.parse` after locating the block, never a regex over the log. Audio-only decoding runs far faster than real time.
  No audio stream is `AUDIO_STREAM_MISSING`, permanent, and the video simply has no loudness. Id `${v}--loudness--g${g}`;
  3 attempts.
- **Store.** `loudness_lufs` and `true_peak_dbtp` through the fenced commit, with a `video.loudness_measured` event;
  `backfill-loudness` in housekeeping works like 147's backfill (20 per run, outbox, the top rendition's audio after
  `video.raw_expired`).
- **Expose.** `loudness: { integratedLufs, truePeakDbtp } | null` on the video resource.
- **Apply.** `gainDbFor({ integratedLufs, truePeakDbtp, target: -14 })` = the smaller of `target - I` and `-1 - TP`,
  clamped to -20 to +6 dB, as one table. The adapter creates one `MediaElementAudioSourceNode` and `GainNode` per element
  (the persistent player keeps one element, so once per session), resumes the `AudioContext` on the first play gesture,
  and leaves the graph unbuilt where `createMediaElementSource` is missing; the toggle then shows as unavailable with the
  reason. Live videos and videos without a measurement get no gain.
- **Show.** A Stable volume switch as a section in 145's settings menu and a playback row; the stats overlay shows
  "Content loudness -9.2 LUFS, gain -4.8 dB".

### 4. Skip intro, recap and credits

- **Model.** `video_segments (video_id, kind, start_ms, end_ms)`, kinds `intro`, `recap`, `credits`, at most one of each.
  `decideSegments(segments, durationMs)` returns a `Result` with each failure named: under 5 s, overlapping, out of range,
  `credits` not ending within 2 s of the end, a duplicate kind.
- **API.** `PUT /v1/creator/videos/:id/segments` replaces the set under the video's `version` (409 on conflict, 44's
  optimistic lock), authorised through the existing `update` rule on `Video` in `@vp/permissions` with no new hand check;
  the resource gains `segments`. The response is the new `version`.
- **Studio.** A Segments section in the editor: a row per kind with start and end time fields, a sprite thumbnail of each
  time (`sprite-frame` maths), validation messages from the failure codes, and the version conflict dialog that exists.
- **Player.** `activeSegment(segments, time)` drives a `SkipSegmentPill` at the inline end above the controls, focusable,
  shown for the whole range ("Skip intro", "Skip recap", "Skip credits"); `s` is a row in `PLAYER_HOTKEYS`; segments draw
  as tinted ranges on 145's seek-bar segment layer; auto-skip as decided above, announced politely.

### 5. Quality by network, and data saver

- `network-conditions.ts` reports `cellular` where `navigator.connection.type` exists; the start quality reads
  `qualityCellular` on cellular and `quality` otherwise, re-evaluated on the connection's `change` for the next video only.
- `useDataSaver()` resolves `dataSaver` against Save-Data; when on, the player calls `setQualityCap(480)` (hls.js
  `autoLevelCapping` inside the adapter), and the readers listed in the decision check it: 147's policy, 136's ambient
  sampling, `router.tsx`'s preload, 136's next-short preload and the autoplay countdown. A "Data saver" badge sits in the
  quality section of the menu while the cap holds.

## Delivery

One stack, `feat/148-watching-qol`, three slices, each green on its own:

1. **148a: Resume, handoff, speed, network and data saver.** `resumeStartFor`, the local store, the loader prefetch, the
   chip, `deviceId`, `history.progress` and the prompt, `speedFor` and the channel map, `qualityCellular`, `dataSaver`,
   the catalogue fields and rows, SDD §6.1 and §10.3.
2. **148b: Stable volume.** Stage, args, contract, columns, backfill, field, `gainDbFor`, `setGainDb`, the menu section,
   the stats line, SDD §5, §8, §9, §13.1.
3. **148c: Skip segments.** Table, rule, endpoint, studio section, pill, hotkey row, seek-bar ranges, auto-skip, SDD §5,
   §6.1, §6.2; ticket set to `done`.

## Acceptance criteria

### 148a: Resume, handoff, speed, network and data saver

- [ ] `resumeStartFor` as one `it.each`: `t` present; no playhead; 10 s in; 15 s from the end; completed; local newer
      than server and the reverse; a clip; an embed.
- [ ] E2E: a member watches to 2:00 in one browser context, opens the same video in a second context without `t`, and it
      starts at 2:00 with the chip; Start over goes to 0; a guest gets the same from the local copy after a reload.
- [ ] A position arriving after 3 s of playback shows "Resume at" and never seeks on its own (fake timers).
- [ ] `historyPaused` writes neither the server nor the local copy; sign-out clears the local copy.
- [ ] Handoff: two contexts on one account with different device ids, the first plays, the second (idle, visible) shows
      the prompt within one flush; the same device id, a hidden tab, a playing tab or a completed video shows none.
- [ ] `speedFor` table: global, channel with and without a remembered speed, a session change under global, live.
- [ ] `qualityCellular` and `dataSaver` tables over connection type, Save-Data and the setting; under data saver the
      player's cap is 480p and no preview, prefetch or autoplay request leaves the page (e2e network assertion).

### 148b: Stable volume

- [ ] The stage on a fixture with a -24 LUFS tone and one at -8 LUFS stores values within 0.5 LU of FFmpeg's own report;
      a silent-video fixture ends with `AUDIO_STREAM_MISSING`, no retry, the video `READY`.
- [ ] `gainDbFor` table: quiet, loud, peak-limited, clamped at both ends, missing values.
- [ ] Browser: with stable volume on, an `AnalyserNode` on the graph shows the loud fixture attenuated by the table's gain
      and the audio is never silent (the CORS and MSE path proved); off, the gain is 0 dB.
- [ ] The backfill measures existing videos, 20 per run, from the top rendition when the raw source has expired.

### 148c: Skip segments

- [ ] `decideSegments` as one `it.each` over every failure and two valid sets; the endpoint returns the 422 Problem with
      the failures, 409 on a stale `version`, 403 for a caller without `update` on the video.
- [ ] The studio section saves, reloads and shows the conflict dialog on a stale version.
- [ ] The pill shows only inside its range, `s` and a click skip to the range end, auto-skip skips intro and recap with a
      cancellable chip and never credits; the ranges draw on the seek bar; axe reports nothing on the pill.
- [ ] Gates on every slice: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:bun`, `pnpm test:architecture`,
      `pnpm boundaries`, `pnpm knip` and `make smoke-offline` green, with output in the PRs.

## Out of scope

- Dynamic range compression ("night mode"): a later section in the same menu once stable volume ships.
- Detecting a series' shared intro automatically by matching sprite frames across 115's episodes: a follow-up once 115
  lands; creators mark segments by hand here.
- Sponsor segments and any crowd-sourced segments.
- Naming devices ("from your phone"): it needs a device registry the platform does not have.
- Resuming live streams and premieres.

## Testing plan

- **Pure**: every rule in `@vp/domain` and `decideSegments` in `@vp/domain-rules` as `it.each` tables, under vitest and
  `bun test`.
- **Worker**: the loudness stage with real FFmpeg on generated fixtures; the backfill against PGlite and the in-memory
  queue; both runtimes.
- **API**: the segments route and the history event through the in-memory app; the event's throttle with fake timers.
- **Web**: hooks through the single render helper; the adapter's gain and cap against a fake engine; Playwright with two
  contexts for resume and handoff, network assertions for data saver, an `AnalyserNode` check for gain.
- **Studio**: the segments section through `renderRoute`.

## Open questions

- Decided: resume thresholds of 15 s at both ends and the existing 0.92 completion ratio, one rule in `@vp/domain`.
- Decided: the local copy also serves members (instant and offline resume) and obeys `historyPaused`.
- Decided: handoff rides the user stream with an opaque per-device id and no device registry.
- Decided: per-channel speed lives on the device only; `global` mode keeps menu changes for the session.
- Decided: loudness is a separate `loudness` stage measured with `loudnorm`'s JSON report, gain applied client-side
  toward -14 LUFS, never baked into the audio, so turning it off restores the creator's mix exactly.
- Decided: intro, recap and credits only; credits never auto-skip.
- **Segments before or after 116.** 116 (blocked) owns stored chapters, the revision history and `TimelineRangeEditor`.
  Options: (a) segments as their own table and editor now, folded into 116's editor and revisions when it lands; (b) wait
  for 116 and make segments a `kind` on its chapters; (c) split slice c into its own ticket blocked by 116. Recommended:
  (a), because it ships the viewer-facing pill without waiting on an XL ticket, and the fold-in is small; 116 should then
  add `video_segments` to its revision snapshot, which is raised in this PR rather than edited into 116.

## Definition of Done

- [ ] All acceptance criteria proved with command output in the PRs.
- [ ] `docs/SDD.md`: §5 (two columns and `video_segments`), §6.1 (the segments endpoint, `deviceId`, `loudness`,
      `segments`), §6.2 (two codes), §8 (the loudness measurement), §9.1 and §9.8 (the queue and the backfill), §10.3
      (`history.progress`), §13.1.
- [ ] `ARCHITECTURE.md` notes the two additive player port commands; `CONTEXT.md` gains segment, handoff and stable volume.
- [ ] Ticket status set to `done` and `python3 docs/tickets/gen-index.py` re-run.
