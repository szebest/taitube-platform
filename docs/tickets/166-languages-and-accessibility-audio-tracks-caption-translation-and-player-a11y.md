# 166: Languages and accessibility - audio tracks (dubs and audio description), local caption translation, caption styling and player accessibility

| Field | Value |
|---|---|
| Phase | 5 - Developer experience & growth |
| Issue | TBD |
| Size | L |
| Blocked by | 12 - Fan-out and fan-in · 57 - Video player · 86 - Localisation rollout · 95 - Design system 2 · 111 - Captions and transcripts · 146 - Word-level caption timestamps |
| Blocks | — |
| Spec | [SDD §3.2 Processing pipeline](../SDD.md#32-processing-pipeline-fan-out--fan-in) · [SDD §7 Object storage layout](../SDD.md#7-object-storage-layout) · [SDD P9 Local-first](../SDD.md#13-design-principles-used-to-break-ties-throughout) |

**Status:** blocked

> **Low priority, drafted from a gap analysis against YouTube.** Renumbering may be needed if other PRs took the number.
>
> **Why.** [111](111-captions-and-transcripts.md) ships captions and lists translation and dubbing as out of scope. A
> viewer cannot pick another audio language, hear an audio description, read captions in their own language, or restyle
> captions, and the player's accessibility is checked only by the design system's general rules.

## Product decisions

| Question | Decision |
|---|---|
| Audio tracks | A video can have extra audio tracks: `dub` (a language) and `description` (audio description). The creator uploads an audio file per track in Studio; the worker packs it as an HLS alternate audio group in the master (SDD §3.2), in a new stage that is a Flow child |
| Track picker | The player menu lists tracks by language name and kind; the choice is remembered per language in the preferences (97) |
| Caption translation | A creator can request a translation of a caption into one of 86's locales; the worker runs a local, permissively licensed translation model behind a `Translator` port, with an in-memory double; the result is a draft the creator reviews and publishes. Viewers never get machine text unless the creator published it |
| Caption style | Font size, colour, background, edge, family, and position, in the player settings, saved per account, applying to every caption track |
| Player accessibility | Full keyboard control with a visible shortcut help (`?`), screen reader labels and live-region announcements for state, focus rings that meet contrast, a reduced-motion player, and an accessible transcript panel with word-level highlight (146) |

## Why this is better than YouTube

- **Translation runs on the machine** and is a draft the creator approves; nothing is sent to a cloud translator.
- **Audio description is a first-class track,** uploaded like a dub, not a hidden feature.
- **Caption style applies everywhere** (watch, shorts, embeds) from one setting.
- **The shortcut list is on screen,** and every shortcut is rebindable (see the settings in 72).

## What to build

1. Contracts, a `pack-audio` stage and storage keys; master playlist with `EXT-X-MEDIA` groups; Studio upload form.
2. Player: track picker, the preference, hls.js audio track switching behind `TaitubePlayer`.
3. `Translator` port, a pinned local model in the worker image, API to request, review and publish a translation.
4. Caption style settings and renderer; keyboard, ARIA and transcript panel work with an axe pass in the browser suite.

## Acceptance criteria

- [ ] A fixture with a Spanish dub and an English description track plays each, the choice is remembered, and the master
      validates.
- [ ] A translated caption is a draft until published; an unpublished translation is invisible to viewers.
- [ ] Caption style changes apply on watch, shorts and embed.
- [ ] Every player control is reachable and operable by keyboard; an axe run on the watch page has no serious findings.
- [ ] `local-first-check` passes: the model is baked into the image and checksum-verified; no runtime download.
- [ ] Typecheck, lint, tests, `test:architecture`, `make smoke-offline` green, output in the PR.

## Out of scope

- Automatic dubbing (synthetic voices), sign language video, live translation, and per-viewer auto translate of comments.

## Open questions

- Open (owner): the translation model and its licence; picked with a size and quality check at the start of the work.
- Open: Bun and the model runner; same parity question as 112's ONNX runner.

## Definition of Done

- [ ] All acceptance criteria proved with command output in the PR.
- [ ] `docs/SDD.md`, `README.md` and `ARCHITECTURE.md` updated.
- [ ] Ticket status set to `done` and `python3 docs/tickets/gen-index.py` re-run.
