# AGENTS.md — @kit/object-storage (Object Headers & Multipart Sizing)

> Tier rules for this directory: [../AGENTS.md](../../../server/AGENTS.md) · full tier & layer reference: [packages/AGENTS.md](../../../AGENTS.md)

---

## 1. Scope & Purpose

Pure functions and constants for an S3-compatible bucket, no SDK. Tier `server`, `vp.layer` 1; its
dependencies are in [package.json](package.json). The app's key layout stays in the app.

- **Headers (`src/mime.ts`):** `getHeaderMapping` gives an object's `Content-Type` and `Cache-Control` by
  extension, `application/octet-stream` for an unknown one.
- **Multipart (`src/multipart.ts`):** a part is a thousandth of the file, clamped to `PartSizeBounds`.

---

## 2. Invariants

- No product value: no key, prefix or host of this product.
- Runs unchanged under Node and Bun.

---

## 3. Local Commands

```bash
pnpm --filter @kit/object-storage typecheck
pnpm --filter @kit/object-storage test
```

## 4. Install and use

Install:

```sh
pnpm add @kit/object-storage
```

Tokens and registries: none. Entry points: `getHeaderMapping`, the `HeaderMapping` shape and the per-kind header
constants, `calculatePartSize` and `calculateTotalParts` with their `PartSizeBounds`, and the
`S3_MAX_KEYS_PER_REQUEST` and `MULTIPART_URL_BATCH_SIZE` limits.

```ts
import { getHeaderMapping } from '@kit/object-storage';

const { contentType, cacheControl } = getHeaderMapping('.m3u8');
```
