# AGENTS.md — @kit/security-headers (CSP nonce and response headers)

> Tier rules for this directory: [../AGENTS.md](../../../client/AGENTS.md) · full tier & layer reference: [packages/AGENTS.md](../../../AGENTS.md)

Owner: ticket [75](../../../../docs/tickets/75-fullstack-e2e-playwright-security-perf-validation.md). `client` tier,
layer T2 (it depends on `@kit/result`).

## What it holds

- `securityHeadersMiddleware`: the TanStack Start request middleware every client app mounts from its
  `src/start.ts`. It makes a nonce per request, hands it to the render as `context.nonce`, and sets the CSP
  (`script-src 'nonce-…' 'strict-dynamic'`, `worker-src` and `manifest-src` `'self'`, `frame-ancestors 'none'`), `X-Frame-Options: DENY`,
  `X-Content-Type-Options` and `Referrer-Policy` on the response. `createSecurityHeadersMiddleware({ embeddablePrefix })` lets one path
  prefix be framed by any site (`frame-ancestors *`, no `X-Frame-Options`): the viewer app's `/embed/`, through `clientAppRequestMiddlewareFor`. `draftPreview: { pathPrefix, framedBy }` does the same for one origin on a request under the prefix with `?preview=draft` (`frame-ancestors <origin>`, no `X-Frame-Options`, `Cache-Control: no-store`, `X-Robots-Tag: noindex`): the viewer app's channel page drawn inside the studio's preview pane.
- `requestNonce()`: the nonce of the request being rendered, `undefined` on the client and outside a request.
  The app's router factory passes it to `ssr.nonce`, so every script Start renders carries it.
- `clientAppRequestMiddleware`: the CSRF check (`Sec-Fetch-Site`, else `Origin`) on every server function
  and every request that is not a `GET` or `HEAD`, the writes through the app's `/api` proxy among them, then
  the headers; every app's `src/start.ts` hands it to `createStart` ahead of `sessionMiddleware`.

- `withStaticAssets({ dir, hashedPrefix }, app)`: what an app's `src/server.ts` wraps its Start `fetch` in. It serves the client build, the
  content-hashed files under `hashedPrefix` (the app names it, for example `/assets/`) with `Cache-Control: max-age=31536000, immutable` and everything else (the service worker,
  the offline page) with none, and hands any request with no file to the app.

## What does not belong here

- Middleware one app alone needs (a redirect, a rewrite): it joins the list in that app's `src/start.ts`.
- Anything that reads app config. A policy that has to differ per app takes an argument; it never reads
  `import.meta.env`.

```bash
pnpm --filter @kit/security-headers typecheck
pnpm --filter @kit/security-headers test
```

## Install and use

Install:

```sh
pnpm add @kit/security-headers @tanstack/react-start srvx
```

Tokens: none. Registries: none. The app hands it the options of `createSecurityHeadersMiddleware`, and the build directory and hashed path prefix of `withStaticAssets`.

```ts
import { clientAppRequestMiddleware } from '@kit/security-headers';
import { withStaticAssets } from '@kit/security-headers/static-assets';

createStart(() => ({ requestMiddleware: clientAppRequestMiddleware }));

export const fetch = withStaticAssets({ dir: buildDir, hashedPrefix: '/assets/' }, handler);
```
