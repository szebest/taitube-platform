# 169: Operator console - instance settings, storage quotas and usage, announcements, legal pages and verified channels

| Field | Value |
|---|---|
| Phase | 5 - Developer experience & growth |
| Issue | TBD |
| Size | M |
| Blocked by | 17 - Housekeeping · 33 - Cost guardrails and runbooks · 35 - Local-first offline mode · 37 - Admin category management · 39 - Permissions · 61 - Administrator control panel · 99 - Notifications · 117 - Channel team roles |
| Blocks | — |
| Spec | [PRD §6 Functional requirements](../PRD.md#6-functional-requirements) · [SDD §11 Security](../SDD.md#11-security) · [SDD P9 Local-first](../SDD.md#13-design-principles-used-to-break-ties-throughout) |

**Status:** blocked

> **Low priority, drafted from a gap analysis against YouTube.** Renumbering may be needed if other PRs took the number.
>
> **Why.** The admin panel ([61](61-admin-control-panel-category-moderation-ui.md)) manages categories and moderation, and
> there is one global size cap per user. Someone running Taitube for a school or a club cannot set a storage quota per
> channel, see who uses the disk, post a notice to everyone, publish their own terms and guidelines, or mark an
> organisation's channel as official.

## Product decisions

| Question | Decision |
|---|---|
| Instance settings | A single `instance_settings` row set edited in the console: name, logo, accent, default locale, sign-up mode (open, invite only, closed), default quota, default upload limits. Env keys stay for what must be known at boot; these are runtime settings |
| Quotas | Per channel: storage bytes (sources, renditions, thumbnails, captions), counted by housekeeping, shown to the creator in Studio with a bar and the largest videos; at 90 percent a notice, at 100 percent new uploads are refused with a clear message and nothing is deleted |
| Usage | An admin table of channels by storage and bandwidth for the last 30 days, for capacity planning, not for judging anyone: no ranking by "productivity", only bytes |
| Announcements | An admin writes a banner (info, warning), with a start, an end and an audience (everyone, creators); shown at the top of web and Studio, dismissible, and sent to the bell once |
| Legal pages | Terms, privacy, community guidelines, contact: Markdown pages edited in the console, versioned, shown in the footer and at sign-up; the version a user accepted is recorded |
| Verified channels | An admin can grant a verification mark to a channel with a stated reason, shown next to the name; revocable; listed in the audit log. Not for sale and not a ranking signal |
| Admin audit log | Every console action writes a row in the existing audit log shape (117) |

## Why this is better than YouTube

- **An operator can run it as their own place** (name, rules, sign-up) from a screen, not from a config repo.
- **Quotas are visible and gentle:** a bar and a message, never a silent deletion.
- **Verification is a free, reasoned, reversible mark,** with the reason on record.
- **Terms are versioned** and the accepted version is stored per user.

## What to build

1. `instance_settings`, `quotas`, `announcements`, `legal_pages`, `verifications` tables; repositories; services.
2. Quota counting in housekeeping and the check at upload create and multipart start.
3. Console screens in `apps/client/studio` admin area; the banner and footer in web and Studio; sign-up acceptance step.
4. Permissions in `@vp/permissions` (`manage Instance` for `ADMIN` only).

## Acceptance criteria

- [ ] A quota at 100 percent refuses a new upload with the stated message and leaves existing videos untouched; raising
      the quota lifts it.
- [ ] An announcement appears in its window only, can be dismissed, and reaches the bell once.
- [ ] A legal page edit creates a version; a new sign-up records the accepted version.
- [ ] A verification mark appears and disappears with grant and revoke, each audited with its reason.
- [ ] A non-admin gets `403` on every console route.
- [ ] Typecheck, lint, tests, `test:architecture`, `make smoke-offline` green, output in the PR.

## Out of scope

- Billing, plans and any quota sold for money; multi-tenant organisations (PRD non-goal).
- Per-person productivity or activity reports.

## Open questions

- Open: sign-up modes touch 38 and 56; the console only stores the mode, the auth change is a small follow-up there.

## Definition of Done

- [ ] All acceptance criteria proved with command output in the PR.
- [ ] `docs/SDD.md`, `README.md` and `ARCHITECTURE.md` updated.
- [ ] Ticket status set to `done` and `python3 docs/tickets/gen-index.py` re-run.
