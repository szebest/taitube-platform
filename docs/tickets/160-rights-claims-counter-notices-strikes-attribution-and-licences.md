# 160: Rights - claims, counter-notices, strikes with escalation, original-uploader attribution and licence declarations

| Field | Value |
|---|---|
| Phase | 5 - Developer experience & growth |
| Issue | TBD |
| Size | L (one stack of two slices, see *Delivery*) |
| Blocked by | 38 - User identity · 39 - Permissions · 44 - Creator studio video management · 61 - Administrator control panel · 81 - CASL permissions refactor · 98 - Realtime user event stream · 99 - Notifications · 103 - Comment reports and the moderation queue · 112 - Upload screening · 113 - Channel comment moderation · 117 - Channel team roles |
| Blocks | 161 |
| Spec | [PRD §6 Functional requirements](../PRD.md#6-functional-requirements) · [SDD P9 Local-first](../SDD.md#13-design-principles-used-to-break-ties-throughout) · [SDD §3.5 State machine](../SDD.md#35-state-machine) · [SDD §11 Security](../SDD.md#11-security) · [SDD ADR-24 Result-typed errors](../SDD.md#adr-24--result-typed-error-handling-domain-returns-the-edge-decides) |

**Status:** blocked

> **Low priority, drafted from a gap analysis against YouTube.** Picked up only after the rest of the product, and
> renumbering may be needed if other PRs took the number first.
>
> **Why.** [112](112-upload-screening.md) finds re-uploads and partial copies inside the catalogue and holds them for a
> moderator, and stops there on purpose: its Out of scope names strikes and account penalties, and it never says who the
> original uploader was. Nothing lets a person who owns a work say so, nothing lets the accused answer, and nothing records
> what a channel has done before. A video is either held or it is not, and a channel with five confirmed copies is treated
> like a first offender. Every creator who publishes also has no way to say what others may do with the video: a Creative
> Commons talk and a stolen film look the same.
>
> **Builds on, does not redo.** 112 owns fingerprints, the matcher, the `HELD` state and the held-case queue. This ticket
> reads 112's `video_screenings` rows and its matched-video evidence and adds the human process around them. It does not
> fingerprint anything, and it matches against Taitube's own catalogue only (no Content ID against the world, SDD P9).

## Today

| Need | What main has |
|---|---|
| Takedown | one admin action, `moderate Video`, a CAS to `REJECTED` ([44](44-creator-studio-video-management-visibility.md), [61](61-admin-control-panel-category-moderation-ui.md)); no reason a creator can read, no appeal |
| Duplicate detection | [112](112-upload-screening.md): hash and audio match, a hold or a flag, evidence for moderators only |
| Reports | comments only ([103](103-comment-hearts-reports-creator-inbox.md)); there is no way to report a video |
| Channel history | the channel audit log of [117](117-channel-team-roles.md), moderation actions from [113](113-channel-comment-moderation.md); nothing about rights |
| Licence | none. A video has no field that says what others may do with it |

## Product decisions

| Question | Decision |
|---|---|
| Who can claim | Any signed-in account, for a video they say contains their work. A claim needs the claimed video, the claimant's own video (optional, the best evidence), time ranges, a statement and a typed name. No upload of identity documents, ever |
| Is a claim a takedown | No. A claim opens a case. The video keeps playing unless the claim carries a 112 match with coverage over the duplicate threshold, or a moderator decides; then it is held with `RIGHTS_CLAIM`, never deleted |
| Counter-notice | The uploader answers in the case, in the same page, with a statement. The claimant sees the answer. A moderator decides; the decision is never automatic and states the reason in plain words |
| Strikes | Per channel, three tiers of consequence in a ladder that is data (`strike_ladder` in config): the first strike is a warning, the second locks new uploads to unlisted for 30 days, the third is a channel suspension that a second moderator confirms. Strikes expire after 90 days of good standing and the creator sees the date. A strike is opened by a moderator after a claim stands, never by a machine |
| Who sees what | The creator sees their own strikes, the claimant's name only when the claimant agrees to be named, and never the thresholds. A claimant sees the status of their own claims. Moderators see everything |
| Original uploader | When 112 matches a new upload to an earlier video, the earlier one becomes a *possible original*. The earlier uploader is notified (opt in) and the watch page of the later video shows "Also published by [channel] on [date]" once a moderator confirms the match. Earliest confirmed upload wins; this is attribution, not ownership |
| Licence | Every video has a licence: `own` (all rights reserved, the default), `cc_by`, `cc_by_sa`, `cc_by_nc`, `cc_by_nd`, `cc0`, `licensed` (a third party's, with a credit line). The declaration is the uploader's and is not verified |
| Credit | A video can credit sources: title, author, a link and the licence. Credits are shown under the description and in the embed. A CC-licensed video that is quoted or clipped carries the credit automatically |

## Why this is better than YouTube

- **A claim is not a sentence.** On YouTube a claim can demonetise or block a video within minutes and the uploader
  answers into a form that the claimant can overrule. Here nothing leaves public view without a person, the uploader
  answers in the open, and a moderator gives a reason either way.
- **No money to fight over.** There is no revenue share to divert, so a claim cannot be used to take income. The only
  stake is the video, which makes bad-faith claims cheaper to dismiss. A claimant with three dismissed claims in 90 days
  has new claims queued behind everyone else's, visible to moderators, never auto-rejected.
- **Strikes you can read.** The ladder, the expiry date and the exact reason are on one page for the creator. No hidden
  "limited features" tier.
- **Free licence tagging, free credit.** Licence and credit are fields, shown the same on web, embeds and API, and
  filterable in search (165). YouTube has two licences and a hidden Creative Commons filter.
- **Local, private matching.** Fingerprints stay on the machine (112), and a claimant never learns who else uploaded
  something.

## Where the code lives

| What | Where |
|---|---|
| Case rules: claim validity, counter-notice window, strike ladder, expiry | `packages/universal/domain-rules`, pure, returning `Result` (ADR-24); the ladder defaults in `packages/server/env-schema/src/tuning.ts` (tuning, not env keys, the schema is closed) |
| Types: `RightsClaim`, `RightsCase`, `Strike`, `LicenceKind`, `Credit` | `packages/universal/domain` |
| Tables | `packages/server/db`: `rights_claims`, `rights_cases` (state, decided_by, reason), `rights_counter_notices`, `channel_strikes`, `video_licences` (or two columns on `videos`), `video_credits`; repositories in `packages/server/core/repositories`, each in its own file, Postgres and in-memory |
| Services | `apps/server/api/src/composition/services.module.ts`; routes under `/v1/rights/*`, `/v1/creator/rights/*`, `/v1/admin/rights/*` |
| Permissions | `@vp/permissions`: `file Claim` for any account, `answer Claim` for the uploaded channel's owner and managers (117), `decide Claim` and `issue Strike` for `MODERATOR`; no inline role check |
| Evidence link | reads `video_screenings` from 112 through its repository interface, never its tables |
| Studio and admin | `apps/client/studio` (rights page, strike page, licence and credit fields in the edit form); `apps/client/web` (claim form from the watch page menu, attribution line); admin case queue joins `/admin/moderation` |

## What to build

### 1. Claims and cases

- `POST /v1/videos/:id/rights-claims { ranges?, ownVideoId?, statement, typedName }`: rate limited, one open claim per
  claimant and video. Opens a case in `OPEN`.
- States: `OPEN -> ANSWERED` (counter-notice) `-> UPHELD | DISMISSED`; `OPEN -> UPHELD | DISMISSED` when nobody answers
  within 10 days of the notice (a moderator still decides, the clock only moves it to the top of the queue); `UPHELD ->
  REVERSED` on a creator appeal that a different moderator accepts. Each transition is a CAS that appends a `video_events`
  row and a channel audit row in the same transaction (rule 6).
- A claim with a 112 `DUPLICATE` match and a claimant whose video is the earlier one holds the claimed video with
  `RIGHTS_CLAIM` (112's `HELD` state, same approve and reject edges); nothing else changes visibility.
- `UPHELD` can remove the video (`REJECTED`, with the reason), restrict it to unlisted, or add attribution only (the
  moderator picks; "attribution only" is for partial copies and quotes).

### 2. Counter-notice and appeal

- The channel owner, a manager or an editor with the right sees the case in the studio: the claim, the ranges, the
  statement, and the claimant's evidence video when it is public. They answer once with a statement; the claimant sees it.
- After `UPHELD` the creator can appeal once with a message; a different moderator decides. No third round.

### 3. Strikes

- `POST /v1/admin/rights/cases/:id/strike`, only after `UPHELD`: writes a strike row with the ladder step, the reason and
  `expires_at`. The studio's rights page shows the active strikes, the date each ends and what the next step is.
- Consequences are data in `strike_ladder`: a visibility lock on new public uploads for N days, then a suspension that
  needs a second moderator's confirmation. A strike does not delete anything and never reaches the viewer side.
- Strikes expire; an expired strike stays in the audit log. A reversed case removes its strike and the consequence.
- A strike never touches a comment ban or a 113 action: different ledger.

### 4. Original-uploader attribution

- When 112 flags `DUPLICATE` or `PARTIAL_MATCH` with an earlier video, a moderator can confirm "same work". The earlier
  uploader may opt in (a channel setting) to be told with a bell notification (99) and to show the line "Also published
  by". The later video shows the earlier channel and date on its page, in the embed and in the API, as attribution.
- No automatic confirmation, no automatic notification to the uploader of the later video that a match exists beyond the
  normal hold reason.

### 5. Licences and credits

- `PATCH /v1/creator/videos/:id { licence, credits[] }`; the upload form and bulk edit ([116](116-video-management-power-tools.md))
  carry the same fields; the default is a channel setting.
- The watch page, the embed, the oEmbed response ([133](133-seo-channel-meta-without-an-extra-request-embed-route-and-web-url.md))
  and the JSON-LD (`license`) read the one field. A clip of a CC video inherits the licence and the credit.
- A video under a `cc_by_*` licence shows a "Use this video" panel: the credit line to copy and the licence link.

### 6. Notifications and the queue

- Bell and user event stream (98, 99) tell the claimant, the uploader and moderators about every state change. The admin
  queue is a tab in 61's `/admin/moderation`: open cases first, oldest first, the 112 evidence beside the claim.

## Delivery

One stack of two slices. Slice 1: schema, domain rules, claims, cases, counter-notice, appeal and the admin tab. Slice 2:
strikes, licences and credits, attribution and the Studio and web screens.

## Acceptance criteria

- [ ] A claim on a fixture video opens a case; the uploader answers; a moderator upholds; the video is `REJECTED` with the
      reason visible to the creator; every edge is table-tested and writes a `video_events` row.
- [ ] A claim whose evidence is a 112 match over the threshold holds the video with `RIGHTS_CLAIM`; a claim without one
      leaves it public.
- [ ] A stale moderator loses the CAS; a non-moderator calling `decide` or `strike` is `403` (`@vp/permissions` specs); an
      editor cannot answer unless the matrix of 117 gives them the right.
- [ ] Three upheld cases walk the ladder: warning, lock, suspension awaiting a second moderator; an expired strike no longer
      counts; a reversed case removes its strike.
- [ ] Confirming a match shows "Also published by" on the later video's page and API; the earlier uploader's opt-in
      controls whether they are notified.
- [ ] A CC-licensed fixture shows the licence on the watch page, in the embed, oEmbed and JSON-LD; a clip inherits it.
- [ ] The creator never sees thresholds or the claimant's name unless the claimant opted in; a test asserts the payload.
- [ ] `make smoke-offline` passes; `local-first-check` passes; `pnpm typecheck`, `lint`, `knip`, `test`, `test:bun`,
      `test:architecture` green, output in the PR.

## Out of scope

- Content ID against content outside Taitube, an external rights database, DMCA agent registration and legal advice. The
  ticket gives the process a platform needs; the operator decides what law applies to their instance.
- Automatic claims, automatic strikes, revenue splits, and any score for a creator or a claimant.
- Audio-only claims for music (covered by 112's audio match only as evidence).

## Open questions

- Decided: a claim opens a case and never removes anything by itself. The only automatic effect is 112's existing hold.
- Decided: strikes are issued by a person after a claim is upheld; the ladder is data so an operator can change the
  numbers without code.
- Open: the legal wording of the claim form and the strike notices belongs to the operator. The ticket ships plain defaults
  the owner should read once.
- Open: whether the claimant's evidence video may be private. Default: the moderator can see it, the uploader cannot.

## Definition of Done

- [ ] All acceptance criteria proved with command output in the PR.
- [ ] `docs/SDD.md` (§3.5, §5, §6.1, §11), `README.md` and `ARCHITECTURE.md` updated; the strike ladder documented.
- [ ] Ticket status set to `done` and `python3 docs/tickets/gen-index.py` re-run.
