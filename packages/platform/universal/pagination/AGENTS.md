# AGENTS.md — @kit/pagination (Keyset Cursors & the Paginator)

Instructions for any coding agent working on `@kit/pagination`.

> Tier rules for this directory: [../AGENTS.md](../../../universal/AGENTS.md) · full tier & layer reference: [packages/AGENTS.md](../../../AGENTS.md)

---

## 1. Scope & Purpose

`@kit/pagination` is the one keyset pagination mechanism in the repo: `Paginator`, the `limit + 1`
protocol, and the pluggable `CursorCodec` (default `Base64UrlCursorCodec`) that decides how a cursor
travels over HTTP. `invalidCursor` is its `INVALID_CURSOR` input failure, and `PaginationErrorCodes` is the
one place that code is written: the app spreads it into its error code set.

It is `universal` because both sides of the wire need the same codec: the app's API contract validates an
inbound cursor with `Base64UrlCursorCodec` and its server mints one through a `Paginator` built at the
composition root.

---

## 2. Invariants

1. **One mechanism.** Every paginated endpoint goes through `Paginator`. Repositories return
   `limit + 1` rows and never encode a cursor; the extra row is the only evidence a further page exists
   and it never reaches the client.
2. **One codec, not a copy.** A caller that needs to read a cursor uses `CursorCodec`. Do not
   reimplement base64url decoding anywhere else — that duplication is exactly what this package deleted.
3. **Runtime-agnostic by construction.** `btoa`/`atob` and `TextEncoder`, never `Buffer`, so the codec
   runs unchanged under Node, Bun and the browser.
4. **Page bounds are injected, and this package owns the default.** `PAGE_SIZE_DEFAULT` /
   `PAGE_SIZE_MAX` are exported here and nowhere else: the app builds its page-limit schema from them
   and uses them as the defaults of its configuration, which the composition root resolves once and
   hands to `Paginator`. No call site hard-codes a page size.
5. **A configured maximum clamps, it does not reject.** `Paginator.limit()` trims a request into
   `[1, maxLimit]`, so a deployment running below the advertised maximum serves a shorter page and
   keeps walking with `nextCursor`. That is deliberate — the maximum protects the database, and the
   published contract is not a per-deployment document. `PageLimitSchema`'s description says so.
6. **Relative imports are extensionless** (`./cursor-codec`), as in every tier (`esm-specifiers.test.ts`).

---

## 3. Local Commands

```bash
pnpm --filter @kit/pagination typecheck
pnpm --filter @kit/pagination test
```

## 4. Install and use

Install:

```sh
pnpm add @kit/pagination
```

Tokens: none. The page size bounds are the `defaultLimit` and `maxLimit` options of `Paginator`, which the app
resolves at its composition root. A different wire format is a `CursorCodec` passed as `cursorCodec`.

Registries: none.

```ts
import { Paginator } from '@kit/pagination';

const paginator = new Paginator({ defaultLimit: 20, maxLimit: 100 });

const limit = paginator.limit(requested);
const rows = await load(paginator.window(limit));
const page = paginator.paginate(rows, limit, {
  cursorOf: (row) => ({ createdAt: row.createdAt, id: row.id }),
  toItem: (row) => row,
});
```
