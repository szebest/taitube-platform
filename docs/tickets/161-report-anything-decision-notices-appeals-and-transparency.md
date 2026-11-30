# 161: Report anything - videos, channels, posts and live streams, with a reason on every decision, an appeal and a public transparency page

| Field | Value |
|---|---|
| Phase | 5 - Developer experience & growth |
| Issue | TBD |
| Size | M |
| Blocked by | 61 - Administrator control panel · 76 - Live streaming · 99 - Notifications · 103 - Comment reports and the moderation queue · 112 - Upload screening · 113 - Channel comment moderation · 117 - Channel team roles · 120 - Community posts · 160 - Rights claims and strikes |
| Blocks | — |
| Spec | [PRD §6 Functional requirements](../PRD.md#6-functional-requirements) · [SDD §11 Security](../SDD.md#11-security) · [SDD ADR-24 Result-typed errors](../SDD.md#adr-24--result-typed-error-handling-domain-returns-the-edge-decides) |

**Status:** blocked

> **Low priority, drafted from a gap analysis against YouTube.** Renumbering may be needed if other PRs took the number.
>
> **Why.** The only thing a viewer can report today is a comment ([103](103-comment-hearts-reports-creator-inbox.md)). A
> video, a channel, a community post ([120](120-community-posts-and-threads.md)), a live stream
> ([76](76-live-streaming-rtmp-whip-llhls-packaging-chat.md)) or a user's profile cannot be reported at all, so a human only
> sees a bad video if the screening catches it ([112](112-upload-screening.md)). When a moderator does act, the creator gets
> no reason and has nowhere to answer.

## Today

| Need | What main has |
|---|---|
| Reports | `comment_reports` and the creator inbox (103), the admin queue for comments (61) |
| Decisions | admin takedown to `REJECTED` (44); 112's hold and appeal; 113's channel actions; 160's rights cases |
| Notices | none outside the cases above |

## Product decisions

| Question | Decision |
|---|---|
| What can be reported | video, short, clip, channel, community post, live stream, playlist, comment (existing). One `ReportTarget` union in `@vp/domain`, one table, one queue |
| Reasons | one short literal union: `spam`, `harassment`, `hate`, `violent`, `sexual`, `child_safety`, `self_harm`, `misinformation`, `impersonation`, `rights` (hands off to 160's claim form), `other`. A note up to 500 characters |
| Who decides | `MODERATOR` in the admin queue, or the channel's own moderators for content in their channel (113, 117) when the reason is not `child_safety` or `rights` |
| Every decision gets a notice | The affected creator receives a plain notice: what happened, which rule, the words the moderator wrote, whether it can be appealed and by when. Same shape for every action, from a hide to a takedown |
| Appeal | One appeal per notice, decided by a different moderator, with a written result. Same model as 112's and 160's appeals: one `appeals` table, not three |
| Reporter feedback | The reporter sees "open", "action taken" or "no action" for their own reports, never who or what happened to whom |
| Transparency | A public page with monthly counts: reports by reason, actions by type, appeals and how many were reversed, median time to decide. Counts only, no names |

## Why this is better than YouTube

- **A reason every time.** YouTube often shows a generic policy name. Here a notice always carries the moderator's own
  sentence and the appeal path.
- **Reporters are told the outcome**, which YouTube mostly does not do.
- **One queue and one appeal model** for reports, screening holds and rights cases, so a moderator sees a channel's whole
  history in one place and a creator answers from one page.
- **A public page with real numbers**, from the instance's own data, with no account needed to read it.

## What to build

1. `POST /v1/reports { targetType, targetId, reason, note? }` with one open report per reporter and target and the
   existing per-user rate limit; `GET /v1/me/reports`. A `rights` reason returns the URL of 160's claim form.
2. Generalise 103's queue into one `/admin/moderation` list: filter by target type, reason, state; counts per target so ten
   reports on one video are one row. Actions: dismiss, hide (`unlisted`/`private`), restrict (160's age or 162's age
   restriction when that lands), takedown, ban channel (always a second moderator for a channel). Each action is a CAS plus
   an audit row.
3. `moderation_notices` (target, action, rule, message, `appealable_until`) and a notice page in Studio and web; bell (99)
   on every notice.
4. `appeals`: shared with 112 and 160 (this ticket moves their forms onto the shared table; 112 and 160 keep their own
   rules).
5. `GET /v1/transparency` (counts by month, cached) and a public web page.

## Acceptance criteria

- [ ] Each target type can be reported once per reporter; a duplicate returns the existing report; the rate limit holds.
- [ ] One video with ten reports is one queue row with a count; dismissing it closes all ten and tells each reporter.
- [ ] Each action produces a notice with the moderator's message; an appeal is decided by a different moderator; a
      non-moderator gets `403` (`@vp/permissions` specs).
- [ ] The transparency endpoint is correct against a seeded fixture and contains no user ids.
- [ ] A channel moderator can act on their own channel's reports but not on `child_safety` or `rights`.
- [ ] `make smoke-offline`, typecheck, lint, tests, `test:architecture` green, output in the PR.

## Out of scope

- Automatic action from report counts, reporter reputation scores, and a legal-request workflow with courts or
  authorities (the operator's own process).
- Anything about scoring or ranking individual moderators.

## Open questions

- Open: `child_safety` reports need an operator process outside the software (who is told, how fast). The ticket only
  guarantees the highest queue priority and a second-moderator rule.
- Decided: the appeal table is shared; 112 and 160 are edited, not duplicated.

## Definition of Done

- [ ] All acceptance criteria proved with command output in the PR.
- [ ] `docs/SDD.md`, `README.md` and `ARCHITECTURE.md` updated.
- [ ] Ticket status set to `done` and `python3 docs/tickets/gen-index.py` re-run.
