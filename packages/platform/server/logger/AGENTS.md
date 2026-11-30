# AGENTS.md — @kit/logger (the one logger)

> Tier rules for this directory: [../AGENTS.md](../../../server/AGENTS.md) · full tier & layer reference: [packages/AGENTS.md](../../../AGENTS.md)

---

## 1. Scope

Every log line in this repo is written through `createLogger` here: the two deployables, the CLIs, the
migrate and seed runners, `scripts/` and the e2e runner. No other package imports `pino`, and nothing
calls `console` (`zero-matches.test.ts`).

- `format: 'json'` is for a deployable: one JSON object per line on stdout, credential headers redacted,
  the active trace and span ids and the `LogContext` bindings (the request id a job carries) on every line.
- `format: 'pretty'` is for a person at a terminal: `level message key=value` on stderr, then the error
  and its cause chain. A CLI's own output, such as a minted token, is written to stdout, not logged.

Tier `server`, `vp.layer` 1; its dependencies are in [package.json](package.json).

- `src/logger.ts` - `createLogger(config)` and the `Logger` type. A spec hands a `destination` stream it
  reads back.
- `src/pretty-destination.ts` and `src/pretty-line.ts` - the `pretty` format is a pino destination of
  our own that rewrites each JSON record; there is no `pino-pretty` and no worker thread.
- `src/log-context.ts` - `LogContext`, `AsyncLocalStorage` bindings that `run(bindings, work)` adds to
  every `json` line written inside `work`.
- `src/credentials.ts` - the redacted headers: `authorization`, `cookie`, `x-admin-token`.

## 2. Rules

- The caller passes `format` and `level`, from config or a CLI flag. The package reads no environment.
- Log an error, or a returned `Failure`, as a field: `log.error({ err }, 'could not mint token')`,
  never `err: failure.message`. `serializeError` (`src/serialize-error.ts`), the `err` serializer for both
  formats, is the one place either becomes text: message, error code, stack and causes. Never format
  one by hand.
- Do not repeat a key the child logger already binds; the bound one is on every line.
- A message is a fixed lowercase string, and what varies goes in the fields:
  `log.info({ videoId }, 'probe queued')`, never a template string (`log-calls.test.ts`).

## 3. Local Commands

```bash
pnpm --filter @kit/logger test
bun test packages/platform/server/logger
```

## 4. Install and use

Install:

```sh
pnpm add @kit/logger pino @opentelemetry/api
```

Tokens and registries: none. `createLogger` takes a `LoggerConfig`; `LogContext` carries bindings across async calls.

```ts
import { createLogger } from '@kit/logger';

const log = createLogger({ service: 'api', level: 'info', format: 'json' });
log.info({ videoId: 'v1' }, 'video accepted');
```
