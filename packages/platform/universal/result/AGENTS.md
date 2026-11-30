# AGENTS.md - @kit/result (Result type & combinators)

Instructions for any coding agent working on `@kit/result`.

> Tier rules for this directory: [../AGENTS.md](../../../universal/AGENTS.md) · full tier & layer reference: [packages/AGENTS.md](../../../AGENTS.md)

---

## 1. Scope & Purpose

`@kit/result` is the mechanism every layer below the edge uses to return a failure instead of throwing it (SDD
ADR-24). It is `Result<T, E>` with `ok` / `err` and `isOk` / `isErr` (`result.ts`), `map`, `andThen`,
`unwrapOr`, `all` and `ignore` (`combinators.ts`), `andThenAsync` (`async.ts`), `tryCatch`, `fromPromise` and
`parseJson` (`try-catch.ts`), and `assertNever` (`assert-never.ts`).

It knows nothing about `ErrorCode`, HTTP, BullMQ or this domain. If a change here needs to name a video, a
status or a retry class, it belongs in `@kit/errors`, the app's
error vocabulary and rules, or an edge, not here.

The authority on how the three layers use it is
[docs/standards/error-handling.md](../../../../docs/standards/error-handling.md).

---

## 2. Invariants

- **Zero runtime dependencies, forever.** T1 universal. It must typecheck with `"types": []` and no
  `@types/node`, and run unchanged in a browser, under `vitest` and under `bun test`.
- **No `ResultAsync` class.** Async code returns `Promise<Result<T, E>>`, so a plain `await` is always legal.
  `andThenAsync` takes and returns promises; nothing here is chainable through a wrapper object.
- **`tryCatch` / `fromPromise` are the only sanctioned `catch` outside an adapter or an entrypoint.**
  `tests/architecture/catch-confinement.test.ts` enforces that: its homes are this package,
  `packages/server/adapters/` and the files listed in `tests/architecture/entrypoints.ts`.
- **A dropped `Result` is named.** `ignore(result, reason)` takes a non-empty string literal `reason`;
  `src/__tests__/type-fixtures/ignore-reason.ts` proves a variable does not compile.
- **`assertNever` is the only `throw` in this package**, and the only one the no-domain-throw sweep
  allows a caller to reach.
- Every source file except the `index.ts` barrel has its own `__tests__/<name>.test.ts`, and every
  compile-time guarantee has a `@ts-expect-error` fixture in `src/__tests__/type-fixtures/`. A guarantee
  asserted only at runtime is not the guarantee this package promises, so `pnpm --filter @kit/result typecheck`
  is part of its test suite, not a separate step.

---

## 3. Local Commands

```bash
pnpm --filter @kit/result typecheck
pnpm --filter @kit/result test
bun test packages/platform/universal/result
```

## 4. Install and use

Install:

```sh
pnpm add @kit/result
```

Tokens: none. Registries: none.

```ts
import { err, fromPromise, isOk, map, ok, parseJson, tryCatch, type Result } from '@kit/result';

const half = (n: number): Result<number, 'odd'> => (n % 2 === 0 ? ok(n / 2) : err('odd'));

map(half(8), (value) => value + 1); // ok(5)
parseJson('{"a":1}'); // ok({ a: 1 })
tryCatch(() => JSON.parse('x'), () => 'bad json'); // err('bad json')
await fromPromise(fetch('/x'), () => 'network'); // Result<Response, 'network'>
```
