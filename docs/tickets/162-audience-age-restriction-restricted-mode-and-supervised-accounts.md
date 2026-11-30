# 162: Audience and age - age-restricted videos, a made-for-kids setting, restricted mode and supervised accounts

| Field | Value |
|---|---|
| Phase | 5 - Developer experience & growth |
| Issue | TBD |
| Size | M |
| Blocked by | 38 - User identity · 39 - Permissions · 44 - Creator studio video management · 47 - Multi-resource search · 57 - Video player · 72 - Settings · 97 - Account preferences API · 100 - Home shelves · 102 - Shorts · 133 - SEO and embed route |
| Blocks | — |
| Spec | [PRD §6 Functional requirements](../PRD.md#6-functional-requirements) · [SDD §11 Security](../SDD.md#11-security) · [SDD P9 Local-first](../SDD.md#13-design-principles-used-to-break-ties-throughout) |

**Status:** ready

> **Low priority, drafted from a gap analysis against YouTube.** Renumbering may be needed if other PRs took the number.
>
> **Why.** Every video is for everyone. A creator cannot say "this is for adults", a family cannot say "show my child only
> what is suitable", and 112 can hold an explicit video but nothing lets a legitimate adult video stay up with a gate. There
> is no restricted mode and no audience field.

## Today

| Need | What main has |
|---|---|
| Per-video audience | none |
| Viewer preferences | the account preferences API ([97](97-account-preferences-api.md)) and settings UI ([72](72-frontend-settings-customization-system.md)) |
| Where lists are built | feeds and shelves (100, 102), search (47), related, embeds (133): each takes its own filter, so a rule must be applied in one place |

## Product decisions

| Question | Decision |
|---|---|
| Audience values | `general` (default), `mature` (age gate), `kids` (made for children: comments and notifications off, no personalised shelves). The creator picks when uploading; a moderator can raise `general` to `mature` with a notice (161's shape) |
| Age check | Self-declared, per account, stored as a year of birth only. No document, no face, no third party, no check against anything: the platform says plainly it cannot verify. Signed out viewers get a click-through gate |
| What a gate does | A `mature` video is not in feeds or search for signed-out viewers, under-age accounts or restricted mode; its page shows a gate; the embed shows a gate; its poster is blurred in lists for those who may see it only when they chose "blur mature thumbnails" |
| Restricted mode | A viewer preference (97) that hides `mature` and `kids`-incompatible items and comments. Default off |
| Supervised accounts | A guardian account creates a child account with settings the child cannot change: restricted mode on, search on or off, comments off, watch time limits as a reminder, not a lock. The guardian sees the child's channel list and settings, never their watch history |

## Why this is better than YouTube

- **No ID or face scan.** YouTube estimates age from account data and asks for ID; here the year is self-declared and
  nothing leaves the machine, in line with local-first.
- **The family dashboard shows no watch history.** A child's history stays theirs; the guardian controls settings.
- **One rule, in one place.** The gate is a single `audience` predicate in `@vp/permissions` and `@vp/core`, applied by
  feeds, search, related, embeds and the API, so nothing leaks through a side door.

## What to build

1. `videos.audience` column, creator form and bulk-edit field (116), API field, a `set-audience` moderator action with a
   notice.
2. `birth_year` on the account (optional), and `restricted_mode`, `blur_mature` in 97's catalogue.
3. One `visibleTo(viewer, video)` rule in `@vp/permissions` that every list query uses (SQL pushdown as 108), with a
   test that walks every list endpoint (feed, shelves, shorts, search, related, playlist, channel, embed, oEmbed, sitemap)
   against a `mature` fixture.
4. Gate UI on watch, embed and shorts; kids videos disable comments and the heart actions; kids videos excluded from
   personalised shelves.
5. Supervised accounts: `guardian_links`, a guardian settings page, locked preferences enforced server side.

## Acceptance criteria

- [ ] A `mature` fixture is absent from every list endpoint for a signed-out viewer, an account under the age, and
      restricted mode; present for an adult; the embed and oEmbed show a gate.
- [ ] A `kids` fixture has comments disabled server side and never appears in a personalised shelf.
- [ ] A supervised account cannot change locked settings through the API (403), and the guardian cannot read its history.
- [ ] The sitemap and JSON-LD omit `mature` for crawlers' default view.
- [ ] Typecheck, lint, tests, `test:architecture`, `make smoke-offline` green, output in the PR.

## Out of scope

- Age verification by document, face, card or any external service; legal compliance claims for any jurisdiction.
- A separate kids app. Screen time enforcement beyond a reminder.

## Open questions

- Open: the age of consent differs by country; default 18 for `mature` and a config value for the operator.

## Definition of Done

- [ ] All acceptance criteria proved with command output in the PR.
- [ ] `docs/SDD.md`, `README.md` and `ARCHITECTURE.md` updated.
- [ ] Ticket status set to `done` and `python3 docs/tickets/gen-index.py` re-run.
