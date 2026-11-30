# 164: Supporters - tiers, members-only videos and posts, badges, vouchers and a payment port with no processor

| Field | Value |
|---|---|
| Phase | 5 - Developer experience & growth |
| Issue | TBD |
| Size | L |
| Blocked by | 39 - Permissions · 76 - Live streaming · 98 - Realtime user event stream · 99 - Notifications · 113 - Channel comment moderation · 116 - Video management power tools · 117 - Channel team roles · 120 - Community posts |
| Blocks | — |
| Spec | [PRD §6 Functional requirements](../PRD.md#6-functional-requirements) · [SDD P9 Local-first](../SDD.md#13-design-principles-used-to-break-ties-throughout) · [SDD §11 Security](../SDD.md#11-security) |

**Status:** blocked

> **Low priority, drafted from a gap analysis against YouTube. This one needs the owner's yes first** (see *Open
> questions*): the repo says no billing and no ads, so this is only the local, offline half of monetisation.
>
> **Why.** YouTube lets a creator earn from ads, memberships, Super Chat and Super Thanks. Taitube has none of it and
> [116](116-video-management-power-tools.md) names monetisation out of scope. A creator still cannot reward regulars with
> anything. This ticket builds the supporter side that works with no external service: who is a supporter, what they get,
> and how a creator grants it. Taking money stays outside, behind a port.

## Product decisions

| Question | Decision |
|---|---|
| Ads | Out of scope on purpose. No ad server, no tracking, no sponsored slots. A creator may mark a video "includes paid promotion" (a label, shown to viewers) |
| Tiers | Per channel, up to 3 tiers with a name, a price label (text, the platform never charges), perks and a colour |
| Perks | A badge next to the supporter's comments, members-only videos and posts (a visibility `members`), early access with a `publish_at` for members, a members-only chat in live streams (76), custom emoji |
| How someone becomes a supporter | The creator grants a tier by hand, or hands out vouchers (single-use codes with an optional expiry) that a viewer redeems on the channel page. That is the whole local mechanism |
| Payments | A `SupportPayments` port in `@vp/core/ports` with one in-memory double and a `manual` adapter (the creator marks a payment received). No processor adapter ships: an operator who wants one writes it, behind the port. Nothing calls out by default |
| Ledger | A per-channel supporter ledger (who, tier, from, to, source) the creator can export (118) |

## Why this is better than YouTube

- **No cut, no minimum, no eligibility threshold.** Any channel can offer tiers on day one; the platform takes nothing.
- **No demonetisation.** There is nothing for the platform to switch off, and no advertiser opinion about content.
- **Supporters are not tracked.** Members-only content checks one row, not a profile.
- **The creator owns the ledger** and can export it.

## What to build

1. Tables: `support_tiers`, `supporters`, `support_vouchers`, `support_ledger`; repositories, Postgres and in-memory.
2. `members` visibility on videos and posts: one rule in `@vp/permissions` that every list and the player respect (same
   rule family as 162's gate); HLS access for a members video goes through the existing signed-URL path.
3. Creator screens in Studio: tiers, supporters, vouchers, ledger export; viewer screens: channel page "Support" tab,
   redeem, badge.
4. `SupportPayments` port, in-memory and `manual` adapters, selected in `registerAdapters`.

## Acceptance criteria

- [ ] A members-only fixture is absent from feeds and search for non-supporters, plays for a supporter, and stops the
      moment the supporter row ends; the embed shows a "members only" card.
- [ ] A voucher redeems once, expires, and the ledger records the source; a creator export contains the ledger.
- [ ] The badge appears on a supporter's comments and in live chat only for the tier that carries it.
- [ ] No code path makes a network call to a payment provider; `local-first-check` passes.
- [ ] Typecheck, lint, tests, `test:architecture`, `make smoke-offline` green, output in the PR.

## Out of scope

- Ads, revenue share, payouts, taxes, invoices and chargebacks, Super Chat paid by card, shopping and any processor
  adapter.

## Open questions

- Open (owner): ship this at all? Without a processor it is a rewards system the creator operates by hand. The ticket can
  be dropped with no effect on the rest.

## Definition of Done

- [ ] All acceptance criteria proved with command output in the PR.
- [ ] `docs/SDD.md`, `README.md` and `ARCHITECTURE.md` updated.
- [ ] Ticket status set to `done` and `python3 docs/tickets/gen-index.py` re-run.
