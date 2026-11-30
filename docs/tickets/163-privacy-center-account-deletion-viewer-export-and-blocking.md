# 163: Privacy center - account and channel deletion, a viewer data export, retention you can see and blocking other users

| Field | Value |
|---|---|
| Phase | 5 - Developer experience & growth |
| Issue | TBD |
| Size | M |
| Blocked by | 17 - Housekeeping · 38 - User identity · 41 - Subscriptions · 46 - Playlists and watch history · 97 - Account preferences API · 99 - Notifications · 113 - Channel comment moderation · 118 - Creator data portability · 125 - Viewer activity · 129 - Multiple accounts and channels |
| Blocks | — |
| Spec | [PRD §6 Functional requirements](../PRD.md#6-functional-requirements) · [SDD §11 Security](../SDD.md#11-security) · [SDD P9 Local-first](../SDD.md#13-design-principles-used-to-break-ties-throughout) |

**Status:** blocked

> **Low priority, drafted from a gap analysis against YouTube.** Renumbering may be needed if other PRs took the number.
>
> **Why.** A person can export a channel's analytics ([118](118-creator-data-portability-and-api.md)) and manage their
> own history ([125](125-viewer-activity-search-history-likes-comments.md)), but nothing deletes an account, nothing
> exports a viewer's own data (125 names it as later), nothing says how long anything is kept, and a viewer cannot block
> someone who bothers them. A channel owner cannot delete a channel.

## Product decisions

| Question | Decision |
|---|---|
| Account deletion | Request, confirm with the password or the dev login, 14 day grace period during which the account is deactivated and can be restored, then a housekeeping stage ([17](17-housekeeping-reconciler-purge.md)) removes or anonymises. Comments become "deleted user" unless the owner chose to delete them; likes and views are removed from the personal side and stay as counts |
| Channel deletion | Same flow per channel (129); a channel with videos asks what to do: delete them, or transfer the channel to a member with the manager role (117) |
| Viewer export | One archive: profile, preferences, subscriptions, playlists, history, likes, comments, search history, as JSON and CSV, built by a worker job, download link valid 24 hours, available to the account only |
| Retention page | One screen that lists each kind of data, how long it is kept, and a delete button next to it (history, search history, watch positions, notifications) |
| Blocking | A viewer blocks a channel or a user: their comments, replies and community posts are hidden from the blocker, they cannot reply to the blocker's comments or mention them, and the blocked person is not told. A block list in settings |

## Why this is better than YouTube

- **Delete means delete,** with a real date and the list of what is removed, not a hidden "pause".
- **Export in one click, in open formats,** and nothing leaves the machine.
- **Blocking is a viewer power,** not only a creator tool, and it is silent and reversible.
- **The retention page is generated from the same config the housekeeping stage uses,** so it cannot drift from what the
  system really does.

## What to build

1. `DELETE /v1/me` and `DELETE /v1/me/channels/:id` with the grace period state, restore endpoint, and a purge stage
   with fenced steps that is idempotent and resumable.
2. `POST /v1/me/export` and the worker job; reuse 118's export machinery and 125's keyset lists.
3. `GET /v1/me/retention` from config and the settings screen.
4. `user_blocks` table, the filter in comment, reply and post queries (SQL pushdown), settings UI.

## Acceptance criteria

- [ ] A deleted account is unreachable at once, restorable for 14 days, and fully purged afterwards; a purge test lists
      every table that carries a user id and asserts none keeps one.
- [ ] A channel with videos cannot be deleted without choosing delete or transfer.
- [ ] An export of a seeded account contains every list and nothing belonging to another account.
- [ ] A blocked user's comments are absent for the blocker on every comment and post endpoint and the blocked user
      sees no difference.
- [ ] Typecheck, lint, tests, `test:architecture`, `make smoke-offline` green, output in the PR.

## Out of scope

- Legal compliance claims, data processing agreements and consent banners (the app sets no tracking cookies; see 65).
- Importing data from another service.

## Open questions

- Open: whether comments of a deleted account vanish or become anonymous. Default above; the owner may prefer removal.

## Definition of Done

- [ ] All acceptance criteria proved with command output in the PR.
- [ ] `docs/SDD.md`, `README.md` and `ARCHITECTURE.md` updated.
- [ ] Ticket status set to `done` and `python3 docs/tickets/gen-index.py` re-run.
