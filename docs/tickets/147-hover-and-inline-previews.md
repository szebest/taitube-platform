# 147: Hover and inline previews - a worker-made preview clip, scrub on hover, in-view playback on touch, one preview at a time, data saver

| Field | Value |
|---|---|
| Phase | 5 - Developer experience & growth |
| Issue | TBD |
| Size | L (one stack of two slices, see *Delivery*) |
| Blocked by | 12 - Fan-out and fan-in with Flows · 13 - Thumbnails · 17 - Housekeeping · 30 - Transactional outbox · 58 - Browse layout and video cards · 68 - PWA and service worker · 97 - Account preferences API · 102 - Shorts · 136 - Front-end UI and feel overhaul |
| Blocks | — |
| Spec | [SDD §8.3 Thumbnails](../SDD.md#83-thumbnails) · [SDD §7 Object storage layout](../SDD.md#7-object-storage-layout) · [SDD §9.2 Job identity and payload contracts](../SDD.md#92-job-identity--payload-contracts) · [SDD §9.3 Fan-out and fan-in with Flows](../SDD.md#93-fan-out--fan-in-with-flows) · [SDD §9.8 Housekeeping](../SDD.md#98-housekeeping-job-schedulers) · [SDD §6.1 Endpoints](../SDD.md#61-endpoints) · [SDD §13.1 Metrics](../SDD.md#131-metrics-catalogue) · [SDD §16.6 Pipeline tuning](../SDD.md#166-pipeline-tuning) · [SDD P9 Local-first](../SDD.md#13-design-principles-used-to-break-ties-throughout) |

**Status:** blocked

> **Why.** A thumbnail is one frame chosen to sell a video, and a viewer deciding between twelve of them wants to
> see a few seconds of the real thing without opening each one. Every large video platform answers this with a
> muted preview on hover, and the good ones also let the pointer skim the video across the thumbnail. Taitube has
> neither: the card's `previewSrc` seam exists and nobody fills it, because the worker makes a poster and a sprite
> sheet and nothing that moves.

> **Builds on, does not redo.** [136](136-frontend-ui-and-feel-overhaul-web-and-studio.md) slice c2 ships hover
> preview v1: the sprite sheet's frames played muted at about 4 frames a second after a 500 ms rest, one preview at a
> time, mouse and fine pointer only, no layout shift, behind a new `hoverPlay` playback field forced off under
> save-data, 2g and reduced motion. It names "a worker-made preview clip (a `preview.mp4` stage, a storage key, a job
> and an SDD change)" as its follow-up. This ticket is that follow-up: the clip, the stage that makes it, the backfill,
> and the client work that makes the clip safe to play on a page of fifty cards (scrub, touch, budgets). 136's sprite
> player stays as the fallback and the first frames; its `hoverPlay` field is the switch this ticket reads. The
> thumbnail stage ([13](13-thumbnails-flow-child.md)) is the shape the new stage copies.

## Today (main cbc9f4f73)

| Need | What main has |
|---|---|
| Card seam | `VideoCard.Thumb` (`packages/client/components/src/video-card/components/video-card-thumb/video-card-thumb.tsx`) takes `previewSrc?` and renders a muted, looping `<video>` that respects `data-motion=reduced`; no caller passes it |
| Hover today | `hoverPreview` (playback catalogue, `packages/universal/domain/src/settings/playback.ts`) only drives the Expanded panel, read in `apps/client/web/src/features/browse/components/feed-video-card/feed-video-card.tsx:26`; `use-video-card-hover` waits 500 ms, mouse only, grid and shelf variants |
| Worker output | `apps/server/worker/src/stages/thumbnail.ts` writes `thumbs/poster.jpg`, `thumbs/sprite.jpg` and `thumbs/sprite.vtt` from the raw source (`packages/server/ffmpeg/src/thumbnail-args.ts`, `sprite-sheet.ts`): 160x90 tiles, 10 columns, one every `SPRITE_INTERVAL_SECONDS` (5). It is a child of `package` with `failParentOnFailure: false` (`probe-enqueue.ts`), registered in `STAGE_REGISTRY` (`registry.ts:279`) with a policy in `packages/server/job-contracts/src/policies.ts` |
| Contracts | `QUEUES` and `ids` in `packages/server/job-contracts/src/index.ts`; keys in `packages/server/storage/src/keys.ts:90-99`; the video resource exposes `posterUrl`, `sprite { url, intervalSec, columns, tileWidth, tileHeight }` and `spriteVttUrl` (`packages/universal/api-contracts/src/video-resource.ts`) |
| Raw source | expires after retention (`apps/server/worker/src/stages/housekeeping/expire-raw.ts`, event `video.raw_expired`), so a backfill cannot rely on it |
| Network and motion | `shouldPrefetch()` in `apps/client/web/src/features/pwa/utils/should-prefetch.ts` reads `saveData` and `effectiveType`; reduced motion is `data-motion` on `<html>`, read by `useReducedMotion` in `features/shorts/hooks/` |
| Service worker | art (poster, sprite, VTT) in the `media` cache, stale-while-revalidate, 100 entries, 30 days (`integrations/service-worker/runtime-caching.ts`); segments never cached at runtime |
| Budgets | web entry 144 KB and initial 549 KB gzip (`apps/client/web/vite.config.ts:8-9`) |

## Product decisions

| Question | Decision |
|---|---|
| What plays on hover | A worker-made clip of three short excerpts, muted, looping, never the HLS stream: a native `<video>` plays an MP4 with no hls.js on a card page, and a 300 KB file costs less than a manifest, a segment and a player |
| Which moments | 2 s each from 25 %, 50 % and 75 % of the duration, which skips most intros and end screens; a video under 20 s gets one excerpt from 0 up to 6 s |
| Hover timing | 136's 500 ms rest starts its sprite frames; the clip's download starts at that moment and the clip cross-fades in on its first `playing` event, so a slow network still shows motion and a fast one never shows a blank |
| Scrub | Moving the pointer across the thumbnail switches the card from the clip to the sprite tile under the pointer, with a progress line and a time chip; a click while scrubbing opens the watch page at that time |
| Touch | In-view playback is off by default and a viewer turns it on (`touchPreview`); when on, the most visible card in the viewport plays its clip, one at a time |
| Data | Never under save-data, 2g, reduced motion, `hoverPlay` off or 148's data saver; a per-page byte budget hands back to 136's sprite frames when spent |
| Sound | Never. A preview has no audio track at all |
| Views | A preview is not a view, not a history entry and not playback telemetry, by construction: it is a plain `<video>`, never `TaitubePlayer` |
| Which videos | `READY`, not live, and visible to the caller under the same rule as the poster; Shorts get a vertical clip |

## Where the code lives

| What | Where |
|---|---|
| Excerpt plan, size fallback | new `packages/universal/domain/src/preview.ts` (`planPreviewExcerpts(durationMs, tuning)`, `previewFallback(attempt)`), pure |
| Job contract | `packages/server/job-contracts/src/index.ts`: `QUEUES.preview`, `PreviewJob`, `PreviewResult`, `ids.preview`; `policies.ts` gains `preview`; a `ChildResult` entry is not needed (`package` never reads it) |
| FFmpeg | new `packages/server/ffmpeg/src/preview-args.ts`, `preview.ts`; `MediaTools.preview` in `index.ts` |
| Stage | new `apps/server/worker/src/stages/preview.ts`; `registry.ts` (`stageOf('preview', ...)`); the flow child in `probe-enqueue.ts` and its non-flow fallback |
| Backfill | new `apps/server/worker/src/stages/housekeeping/backfill-previews.ts`, scheduled with the others in `housekeeping/index.ts` |
| Storage key | `packages/server/storage/src/keys.ts`: `previewKey(videoId, generation)` returning `<videoPrefix>thumbs/g<generation>/preview.mp4` |
| Schema | `packages/server/db/src/schema.ts` gains `preview_key text null` and `preview_duration_ms integer null` on `videos`; one migration at the next free number in `packages/server/db/drizzle/` |
| Config | `packages/server/env-schema/src/app-env.ts` (`PREVIEW_ENABLED`), `tuning.ts` (`PREVIEW`), `.env.example` |
| API | `video-resource.ts` and the summary schema gain `preview`; `apps/server/api/src/routes/videos.presenter.ts` builds it beside `posterUrl` |
| Card | `packages/client/components/src/video-card/`: `Thumb` keeps `previewSrc`, gains a `Thumb.Scrub` part; new `utils/preview-controller.ts` (the one-at-a-time store) and `hooks/use-in-view-preview.ts` |
| Policy | new `apps/client/web/src/lib/network/network-conditions.ts` (moved from `features/pwa/utils/should-prefetch.ts`, which then imports it); new `apps/client/web/src/features/browse/components/preview-policy-provider/` reading `hoverPlay`, `touchPreview`, motion, network and 148's data saver |
| Settings | `PLAYBACK_SETTINGS.touchPreview`; a row in `features/account/components/playback-rows/` |
| Service worker | `integrations/service-worker/route-matchers.ts` (preview clips bypass the runtime caches) |
| Design | `docs/design/apps/web/video-card.md` (the preview and scrub states) |

## What to build

### 1. The `preview` stage

- **Contract.** `PreviewJob = Base + { sourceKey: string | null, fallbackPlaylistKey: string, durationMs, orientation:
  'landscape' | 'vertical' }`; `sourceKey` is null once the raw source expired, and the stage then reads the top
  rendition's media playlist (`fallbackPlaylistKey`). `PreviewResult = { type: 'preview', previewKey, durationMs,
  bytes }`. Id `${v}--preview--g${g}`, so a duplicate enqueue is a no-op (SDD §9.2). Policy: 3 attempts, exponential
  backoff from 10 s with jitter 0.5; `PREVIEW_SOURCE_UNREADABLE` (no video stream, unreadable input) is permanent in
  `RETRY_CLASS`.
- **Flow.** A child of `package` beside `thumbnail`, with the same `failParentOnFailure: false` and
  `ignoreDependencyOnFailure: true`: a failed preview never holds a video back from `READY`. `PREVIEW_ENABLED=false`
  leaves it out of the flow, so a small machine can skip the work.
- **Recipe** (`buildPreviewArgs`, one spec per argument group). Each excerpt is its own input with `-ss` and `-t` before
  `-i`, so a presigned source is range-read, then one filter graph:
  `scale=426:240:force_original_aspect_ratio=decrease,pad=426:240:(ow-iw)/2:(oh-ih)/2,fps=24,setsar=1` per input
  (240x426 for vertical), `concat=n=3:v=1:a=0`, and `-an -c:v libx264 -profile:v main -preset veryfast -crf 30
  -maxrate 450k -bufsize 900k -pix_fmt yuv420p -movflags +faststart`. A stream copy is never used: excerpts must start
  on any frame, and the output must be one small baseline-friendly file.
- **Caps.** `PREVIEW.maxBytes` (350 KB) and `PREVIEW.maxDurationMs` (6 s). An output over the byte cap is re-encoded
  once at CRF 34; still over, the first excerpt alone is kept. `previewFallback` holds that ladder as a pure table.
- **Storage.** Uploaded to the public bucket with an immutable `Cache-Control` (the key carries the generation, so a
  re-process writes a new key and no cache can serve a stale clip), then `preview_key` and `preview_duration_ms` set
  through the fenced commit the thumbnail stage uses, appending `video.preview_ready` to `video_events`. A permanent
  failure appends `video.preview_failed`, which the backfill respects.
- **Generations.** A re-process (16) builds a new flow, so it makes a new clip under the new generation; the old
  generation's prefix is purged with the rest of it.

### 2. Backfill

`backfill-previews` runs every 10 minutes in housekeeping: it scans `READY`, non-live videos with no `preview_key` and
neither `video.preview_ready` nor `video.preview_failed` (the `scan({ without })` shape `expire-raw.ts` uses), and
enqueues at most `PREVIEW.backfillPerRun` (20) jobs through the outbox (30) with the deterministic id, newest first, so
the videos people see today get clips first. The API poller exports the remaining count as a gauge, so the backlog is
visible and drains on its own.

### 3. API

`preview: { url: string, durationMs: number } | null` on the video resource and on the summary every card reads,
built by the presenter from `preview_key` exactly where it builds `posterUrl`, so visibility follows the poster's rule
with no second check. Live videos and videos without a clip get `null`. The OpenAPI document is regenerated
(`pnpm gen:contracts`) and SDD §6.1 lists the field.

### 4. One preview controller

- A small store in `@vp/components` (`preview-controller.ts`) owns which card may play: `claim(cardId)` returns a
  release function and revokes the previous holder, so at most one clip plays and at most one downloads across the whole
  page (feed, shelf, search, channel, related, the mini player's queue list).
- A card renders its `<video>` with `preload="none"` and no `src` until it holds the claim; on release it pauses, removes
  `src` and calls `load()`, which aborts the download. Hover leave, scroll out of view, `visibilitychange` to hidden,
  window blur and focus leaving the card all release.
- **Budget.** The controller counts bytes per page session from `preview.durationMs` and the cap (an estimate, not a
  resource-timing read); past `PREVIEW_PAGE_BUDGET_BYTES` (20 MB, a client constant) it stops issuing clip claims and
  136's sprite frames carry on.
- **Policy** comes from the web app through `PreviewPolicyProvider`, never from the component library reading
  preferences: `hover` is on when `hoverPlay` is on and the network and motion allow it, `touch` when `touchPreview` is
  also on. `network-conditions.ts` is the one reader of `navigator.connection` (`saveData`, `effectiveType` 2g and
  slow-2g) and listens for its `change`; 148 adds its data saver switch to the same module.

### 5. Hover, scrub and touch

- **Hover** (fine pointer): at the 500 ms rest 136's sprite frames start and the card claims; the clip cross-fades in on
  `playing` (the `fast` motion token, opacity only); leaving returns the poster with no layout shift.
- **Scrub.** A horizontal pointer move of more than 8 px over the thumbnail releases the clip and shows `Thumb.Scrub`:
  the sprite tile for `x / width * duration` (tile maths shared with the clip editor's `sprite-frame.ts`, moved to
  `@vp/components` rather than copied), a 2 px progress line, and a time chip through `@vp/intl-react`. A click while
  scrubbing navigates to `/watch/$id?t=<seconds>`. Keyboard: with the thumbnail link focused, `Shift+ArrowLeft` and
  `Shift+ArrowRight` step a tenth, the chip is announced through a polite live region, and `Enter` opens at that time;
  plain arrows stay with grid navigation (150).
- **Touch**, only when `touchPreview` is on: `use-in-view-preview` observes cards with one shared
  `IntersectionObserver` (thresholds 0.6 and 0.9) and claims for the card with the largest visible ratio whose centre is
  nearest the viewport centre, after the card has been still for 600 ms (no claim during a fling); a horizontal shelf
  counts only its visible cards. No touch scrub: a horizontal drag on a shelf is a scroll.
- **Shorts** cards play the vertical clip; the `/shorts` player is untouched.

### 6. Service worker and bundle

- Preview clips bypass the runtime caches: a `<video>` sends Range requests, and 100 entries of clips would evict the
  posters and sprites the `media` cache exists for; the immutable HTTP cache holds them.
- The controller, the scrub part and the in-view hook stay under 2.5 KB gzip together, measured in the PR; the entry
  (144 KB) and initial (549 KB) budgets do not move. A `zero-matches` row fails an import of the player, hls.js or the
  telemetry hook from `packages/client/components/src/video-card/`.

### 7. Accessibility

The clip and the scrub layer are `aria-hidden` decoration on top of the poster's alt text; nothing plays under reduced
motion; nothing has sound; focus leaving the card stops it; the scrub's keyboard path is the one above, and its function
(start at a time) is also the watch page's seek.

## Delivery

One stack, `feat/147-previews`, two slices, each green on its own:

1. **147a: The clip.** Domain plan, contract, policy, args, stage, flow child, key, columns and migration, presenter
   and contract field, backfill, env and tuning, metrics (`preview_output_bytes` histogram, `preview_backfill_pending`
   gauge; stage duration and failures come from the generic `job_duration_seconds` and `jobs_processed_total`), SDD
   §5, §6.1, §7, §8 (a new §8.6 Preview clip), §9.8, §13.1, §16.
2. **147b: The cards.** The controller, policy provider, `network-conditions.ts`, hover, scrub, touch, the
   `touchPreview` field and row, the service worker rule, the bundle guard row, the design doc, copy in `en` and `pl`,
   the e2e.

## Acceptance criteria

### 147a: The clip

- [ ] `planPreviewExcerpts` as one `it.each`: 10 s, 19 s, 20 s, 1 min, 2 h and a vertical source give the expected
      starts, lengths and size; no excerpt passes the duration.
- [ ] `buildPreviewArgs` as a table: three inputs with `-ss` and `-t` before `-i`, the scale and pad for each orientation,
      `-an`, `+faststart`, the CRF and `maxrate`; the fallback ladder (CRF 34, then one excerpt) as a table.
- [ ] A fixture source (`gen-video`, 60 s) through the real stage under vitest and `bun test` gives an MP4 of at most
      350 KB and 6 s, no audio stream (ffprobe), 426x240, `moov` before `mdat`.
- [ ] The flow: a preview child that fails permanently leaves the video `READY` with `preview: null` and one
      `video.preview_failed` event; a transient failure retries per the policy.
- [ ] The backfill enqueues at most 20 per run, newest first, skips failed and live videos, uses the top rendition when
      `video.raw_expired` exists, and a second run while jobs are pending enqueues nothing new (deterministic ids).
- [ ] A re-process writes a new key under the new generation; the presenter returns the new URL.
- [ ] `GET /v1/videos/:id` and the feed return `preview { url, durationMs }` for a public `READY` video, `null` for live,
      and nothing a caller could not see through `posterUrl`; contract tests and the regenerated OpenAPI agree.
- [ ] `PREVIEW_ENABLED=false` builds flows with no preview child and the backfill does nothing; `env-key-closure.test.ts`
      passes.

### 147b: The cards

- [ ] Controller spec: a second claim revokes the first; release removes `src` and calls `load()`; hidden tab, blur and
      the byte budget release or refuse, as one `it.each`.
- [ ] Policy table (`it.each`): `hoverPlay`, `touchPreview`, save-data, 2g, reduced motion and 148's data saver against
      hover and touch outcomes.
- [ ] E2E on the demo stack: hovering card A then card B leaves exactly one `<video>` with a `src` in the document, and
      the network log shows A's request aborted; no request for a preview before the 500 ms rest.
- [ ] Scrub: moving across the thumbnail shows the right tile at 0 %, 50 % and 99 %; a click opens `/watch/<id>?t=<s>`;
      `Shift+ArrowRight` steps and `Enter` opens at that time, and the live region says the time.
- [ ] Touch emulation with `touchPreview` on: scrolling a feed plays only the most visible card, none during a fling;
      with it off, nothing plays.
- [ ] No view, history write or playback telemetry is sent during any preview (network assertion in e2e), and the
      `zero-matches` row with a fixture fails a player import into the card folder.
- [ ] The card's box is unchanged by preview and scrub (CLS 0 over the hover path); the bundle numbers before and after
      are in the PR and the budgets hold.
- [ ] Gates: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:bun`, `pnpm test:architecture`, `pnpm boundaries`,
      `pnpm knip` and `make smoke-offline` green, with output in each PR.

## Out of scope

- Previews with sound, captions on previews, and autoplaying the real stream inline on the home page.
- A preview for a live stream (76's live thumbnail is the place for a refreshing frame).
- Creator-chosen preview moments: the three excerpts are automatic; a "pick the preview range" control belongs to 116's
  editor once it lands.
- A denser storyboard for scrub: the 5 s sprite is enough at card size; 145's seek preview owns any finer one.

## Testing plan

- **Pure**: the excerpt plan and fallback ladder in `@vp/domain` under vitest and `bun test`; the args builder in
  `@vp/ffmpeg`.
- **Worker**: the stage against a generated fixture with real FFmpeg; the flow child's failure isolation; the backfill
  against PGlite with the in-memory queue; both runtimes.
- **API**: presenter and contract tests through the in-memory app.
- **Web**: controller, policy, scrub maths and the in-view hook through the suite's single render helper; Playwright for
  hover, scrub, touch and the network assertions.
- **Measure**: bundle sizes before and after; a 10-card hover sweep's bytes on the network panel in the PR.

## Open questions

- Decided: an MP4 clip, not the HLS stream and not an animated WebP, because a native `<video>` needs no hls.js and an
  MP4 at this size is smaller than an animated image of the same length.
- Decided: three 2 s excerpts at 25, 50 and 75 %, 426x240 (240x426 vertical), 24 fps, no audio, 350 KB and 6 s caps.
- Decided: its own `preview` queue, not a step inside `thumbnail`, so a slow clip encode never delays the poster and
  KEDA scales it alone.
- Decided: the backfill reads the top HLS rendition when the raw source has expired, the way 116's edits do.
- Decided: clips bypass the service worker caches and rely on immutable HTTP caching.
- Decided: `touchPreview` defaults off, because playing video on a phone's data while scrolling is a cost the viewer
  should choose.
- Decided: scrub uses the existing sprite; no new worker output for it.

## Definition of Done

- [ ] All acceptance criteria proved with command output in the PRs.
- [ ] `docs/SDD.md`: §5 (the two columns), §6.1 (`preview`), §7 (the key), a new §8.6 Preview clip, §9.1 (the queue),
      §9.8 (the backfill), §13.1 (the two metrics), §16 (`PREVIEW_ENABLED`), §16.6 (`PREVIEW` tuning).
- [ ] `README.md` lists the stage; `.env.example` carries `PREVIEW_ENABLED`; `docs/design/apps/web/video-card.md`
      documents the preview and scrub states.
- [ ] Ticket status set to `done` and `python3 docs/tickets/gen-index.py` re-run.
