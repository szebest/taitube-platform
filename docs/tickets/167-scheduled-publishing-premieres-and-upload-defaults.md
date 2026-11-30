# 167: Scheduled publishing, premieres and upload defaults

| Field | Value |
|---|---|
| Phase | 5 - Developer experience & growth |
| Issue | TBD |
| Size | M |
| Blocked by | 17 - Housekeeping · 30 - Transactional outbox · 44 - Creator studio video management · 60 - Creator studio dashboard · 98 - Realtime user event stream · 99 - Notifications · 116 - Video management power tools · 140 - Watch parties |
| Blocks | — |
| Spec | [SDD §3.5 State machine](../SDD.md#35-state-machine) · [SDD §9 Job contracts](../SDD.md#92-job-identity--payload-contracts) · [SDD P9 Local-first](../SDD.md#13-design-principles-used-to-break-ties-throughout) |

**Status:** blocked

> **Low priority, drafted from a gap analysis against YouTube.** Renumbering may be needed if other PRs took the number.
>
> **Why.** Posts can be scheduled ([120](120-community-posts-and-threads.md), [121](121-channel-page-builder.md)) and
> watch-party rooms can be ([140](140-watch-parties.md)), but a video cannot: a video goes public when its visibility is
> changed by hand. [116](116-video-management-power-tools.md) names scheduled publishing as "a separate ticket", and
> this is it. There is also no premiere, and every upload starts from empty fields.

## Product decisions

| Question | Decision |
|---|---|
| Schedule | A `publish_at` on a video in a private state; a housekeeping scheduler flips it to public at that minute through the normal CAS with a `video_events` row. A time zone is the creator's; the UI shows both zones |
| Premiere | A scheduled video with `premiere: true` gets a public countdown page, a chat, and starts for everyone at the same second. It reuses 140's room engine (shared clock, lobby, chat) with the creator as the owner, so there is no second synchronisation system. Afterwards it is a normal video |
| Missed schedule | A schedule that fires during an outage runs on recovery, once (idempotent by job id), and the creator is told it was late |
| Upload defaults | Per channel: default visibility, category, tags, description template with variables (`{title}`, `{date}`), comment setting, licence (160 when it lands), audience (162 when it lands). Applied at upload; editable per video |
| Drafts | Several drafts can wait with their own `publish_at`; a calendar in Studio shows what goes out when |

## Why this is better than YouTube

- **A premiere is a watch party,** so the same room tools work and no separate premiere engine is maintained.
- **The schedule survives outages** and says if it was late.
- **Both time zones are shown,** every time, in the editor and the calendar.

## What to build

1. `publish_at` column, state transitions, a scheduler stage with a deterministic job id per video and time.
2. Premiere page and room link to 140; notifications (99) at creation, 10 minutes before and at start.
3. Upload defaults table and form; description template renderer (pure).
4. Studio calendar and the schedule field in the edit form and bulk edit (116).

## Acceptance criteria

- [ ] A video scheduled for a minute ahead goes public in that minute, exactly once, with a `video_events` row; a
      cancelled schedule does not fire.
- [ ] A scheduler paused across the time fires on resume once and records `late`.
- [ ] A premiere's viewers see the same playback position within the 140 tolerance and the chat opens at the start.
- [ ] Defaults apply to a new upload and are editable; template variables render.
- [ ] Typecheck, lint, tests, `test:architecture`, `make smoke-offline` green, output in the PR.

## Out of scope

- Recurring series automation and paid early access (164 covers members-first release).

## Open questions

- Decided: the premiere is a 140 room, not a new engine.

## Definition of Done

- [ ] All acceptance criteria proved with command output in the PR.
- [ ] `docs/SDD.md`, `README.md` and `ARCHITECTURE.md` updated.
- [ ] Ticket status set to `done` and `python3 docs/tickets/gen-index.py` re-run.
