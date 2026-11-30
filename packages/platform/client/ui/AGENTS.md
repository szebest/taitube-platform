# AGENTS.md — @kit/ui (the design system)

> Tier rules for this directory: [../AGENTS.md](../../../client/AGENTS.md) · full tier & layer reference: [packages/AGENTS.md](../../../AGENTS.md)

Owners: tickets [55](../../../../docs/tickets/55-design-system-tailwind-radix-dark-theme.md) and [95](../../../../docs/tickets/95-design-system-2.md). How to add to it: [docs/standards/design-system.md](../../../../docs/standards/design-system.md). `client` tier, layer T3
(it depends on `@kit/design-tokens`, T2, and `@kit/result`).

## What it holds

The primitives every client app renders (`Button`, `Field`, `Select`, `Dialog`, `Drawer`, `Toast`, `Table`,
`SegmentedControl`, ...; the list is `docs/design/primitives/`), `Slot`, `tv` and
`cn`, the token sets and themes, the appearance (provider, cookie, menu, the pre-paint script), the
brand logo, and `readCookie` / `writeCookie` for any other UI state the server must render (web's sidebar).
An app links the stylesheet once, in its `__root.tsx`:

```tsx
import uiStyles from '@kit/ui/styles.css?url';
```

`@kit/ui/styles.css` (`src/styles/index.css`) is Tailwind's own import (theme, preflight, utilities, no prefix), the
fonts (`fonts.css`: the `@fontsource-variable/*` faces the offered typography sets name, bundled, never a CDN),
the generated theme, set and Tailwind CSS, and `base.css`: the animations, `color-scheme` per mode, the
`data-contrast="more"` rule (border and muted text raised), the border colour base, the `focus-ring` utility
and the theme cross-fade's view-transition timing. A font import lives in `fonts.css`, never in a typography
set module, because `pnpm gen:tokens` loads the set modules under tsx, which cannot import CSS.

The token set modules live in `src/tokens/<kebab-group>/<id>/index.ts`, one per implementation, exported as
`@kit/ui/tokens/<kebab-group>/<id>` (`"./tokens/*"` in `exports`). Each is data only, a `defineTokenSet` call
whose values are the image of `docs/design/tokens.json`; typography sets name font families and import no font
package. One spec, `src/tokens/__tests__/token-sets.test.ts`, parses every module and checks its id against its
folder.

Beside them, `src/tokens/ref/` holds the tier 1 ramps through `defineRef` (`ramps`, and `ref('sand.950')`, typed to
the steps they hold) and `src/tokens/scale/` the raw space scale, z layers, breakpoints and layout measures. Each
theme is a folder, `src/themes/<name>/`, whose `index.ts` holds its colour roles per mode, its dataviz palettes
and its `defineTheme` with one default set per group (one file, like a token set, so the folder spec covers it), exported as `@kit/ui/themes/<name>` (`"./themes/*"`). Only a theme picks a ramp step,
through `ref(...)`; a translucent role or a chart colour with no step is a plain hex. `src/themes/__tests__/themes.test.ts`
parses and resolves every theme folder and walks every theme, mode and required contrast pair, and every chart
series at 3:1 on `surface`; a failing pair is fixed in the theme and in `tokens.json`.

`pnpm gen:tokens` (`scripts/gen-tokens.ts`) writes `src/styles/generated/{themes,sets,tailwind-theme}.css` and
`docs/design/tokens.json` from the registry, offered themes and sets only; never edit them by hand, CI's
`pnpm gen:tokens --check` fails on drift. `@kit/ui/styles.css` (`src/styles/index.css`) imports the three.

`pnpm gen:theme <id> [--from sand]` and `pnpm gen:token-set <group> <id> --from <id>` scaffold a theme or a set
from an existing one, register it here and regenerate the CSS; tune the copy's values after.

`src/appearance/registry.ts` (exported as `@kit/ui/appearance/registry`, like `preference` and `resolve` beside it) is the one file that names themes and
sets to ship: `themes`, `defaultTheme` (Sand) and `offer`, the sets a viewer may switch to per group; `preference.ts` (the schema 2 cookie, named by the app's `AppearanceStorage`,
which keeps any well-formed id so one app never drops another's choice, and the legacy cookie read once) and
`resolve.ts` (override, else the app's defaults, else the theme's, an id the registry does not offer counted as
absent, reduced motion forced) build on it. `register-theme.ts` adds a theme that arrives as data: checked by
the contrast gate, installed as a constructed stylesheet, and selectable through `resolveAppearance`'s
`registered`. Changing the default theme is one line there, a theme's
default for a group one line in its `index.ts`, and offering a set one import and one entry.

`UiCopyProvider` (`src/copy/`) holds every word a primitive prints itself (`UI_COPY_KEYS`); a primitive reads
it with `useUiCopy()` and takes no label prop for it, and each app fills it from its own catalogue
(`uiCopyFrom`, one lookup per key). `Icon` (`src/primitives/icon/`) renders an inventory id from `src/icons/inventory.tsx`, the one place a
glyph is chosen, mirroring the directional ones under RTL.

Every primitive is a folder, `src/primitives/<name>/`: `<name>.tsx`, `<name>.variants.ts` when it has `tv()`
variants, `types.ts` for the unions it narrows, `<name>.context.ts` for a compound one, `__stories__/<name>.stories.tsx`
(the app's Storybook workbench shows it under every theme and set), `__tests__/<name>.dom.test.tsx` and an
`index.ts` that exports a compound one as `X = { Root, ...parts }` with its `useX` hook and its styles.
`pnpm gen:component <name> --kind primitive|shared|web|studio [--area <area>] [--compound]` scaffolds that
folder. A root shares its options with its parts through `createCompoundContext(name)` (`src/lib/`), which
names a part used outside its root. The shared UI unions (`FillOption`, `ShapeOption`, `Orientation`,
`Align`, `Side`) are in `src/types/`; a primitive narrows them, and the token unions, in its `types.ts`.

## Rules

- **Tokens** are the colour roles (`ROLES` in `@kit/design-tokens`) and the token sets' variables, written by
  `pnpm gen:tokens`. Components use the role and set utilities (`bg-bg` the page, `bg-surface` a card,
  `bg-raised` menus and dialogs, `text-fg-muted`, `text-danger-ink`, `shadow-2`, `z-popover`),
  never a hex value or a Tailwind palette colour ([docs/design/foundations/color.md](../../../../docs/design/foundations/color.md)).

- **The stylesheet names this package as a Tailwind source** (`@source "../"` in `src/styles/index.css`): an app's build scans its own
  tree, and these primitives sit outside it, so without the line their classes are never generated. The package names no other
  package: each app's `src/styles.css` imports `@kit/ui/styles.css` and adds a `@source` for every package it renders.
- **`tv()` only for real variants.** `tv()` from `tailwind-variants` is for a component that picks its classes
  by a prop (`variant`, `size`, `side`), and its variant names drive the specs' `it.each` through
  `variantNames`. Static classes go inline on the element, with `cn(..., className)` where a caller's class
  merges in. Both come from `src/lib/class-names.ts`, which teaches tailwind-merge the z-index tokens.
- **`MoreDisclosure`** is inline text that discloses a popover: click, tap, Enter, Space and keyboard focus open it,
  a mouse opens it after `openDelay` only for `pointerType === 'mouse'` (so a tap never opens twice), Escape, an
  outside press, blur and a hovering mouse leaving close it. It prints no words and takes its content as a prop;
  focus stays on the trigger, whose text names the dialog.
- **Radix through the one `radix-ui` package**: `import { Dialog as DialogPrimitive } from 'radix-ui'`.
- **The appearance** is the cookie the app's `AppearanceStorage` names (`src/appearance/preference.ts`) the root route reads in
  `beforeLoad` and hands `ThemedDocument`, which renders `data-theme`, `data-mode`, `data-contrast`, `data-density`
  (compact spacing with small sizing, read by `densityOf`) and one `data-<kebab-group>` per token group on `<html>`,
  the accent override and registered themes as inline styles under the request nonce, and a pre-paint script for a
  `system` mode, an `auto` contrast (it follows `prefers-contrast` until the viewer picks `standard` or `more`)
  and reduced motion. `useAppearance()`
  reads the resolved state and changes any axis or override; a change writes the cookie and swaps the attributes
  through a view transition, with no reload. A legacy cookie is rewritten once and deleted.
- **Root providers** (`ThemedDocument`'s `AppearanceProvider`, `TooltipProvider`, `ToastProvider`, and the
  app's `UiCopyProvider` in the router's `Wrap`) are mounted once; a component never mounts its own.
- **Motion** uses the `animate-*` tokens and the `duration-*` and `ease-*` ones, and stops under `motion: reduced`
  and `prefers-reduced-motion` (`motion-reduce:animate-none`, `motion-safe:`). A selection indicator
  (`SegmentedControl`, `Tabs`, single-select `ChipGroup`) slides through `useSlidingIndicator` and
  `slidingIndicatorBase` from `src/lib/sliding-indicator.ts`. Rules: [design-system.md](../../../../docs/standards/design-system.md#motion).
- **No manual memo.** The React Compiler memoizes the compound contexts and every part, so a root builds its
  shared value inline (`const shared = { variant, size }`) after its hooks, never across one (the compiler drops
  a scope that spans a hook call). The exceptions live in `tests/react-compiler/manual-memo-allowlist.json`; a
  part never depends on a context function's identity in an effect (`useEffectEvent`, as `Field` does).
- **`asChild`** is built on `Slot` exported from `@kit/ui`; an app kit component that forwards to a caller's element
  imports it from here, never from `radix-ui`.

## What does not belong here

- Anything that fetches, reads app config or knows a route: a primitive takes its data and its links as props.
- Copy: labels come from the caller, strings from the app's catalogue through `UiCopy`.

## Testing

Node specs (`*.test.ts`) and jsdom specs (`*.dom.test.tsx`, through `@kit/web-testing`'s `jsdom.setup`), each
jsdom spec checking `axeViolations()`, all compiled by the React Compiler. Field, Tabs, Select and Dialog have a
`*.differential.dom.test.tsx` that `vitest.uncompiled.config.ts` runs a second time without it, against the same
snapshot, and Field, Tabs and Select a `*.renders.dom.test.tsx` that counts commits with `createRenderCounter`
(compiled only: it fails without the compiler).

```bash
pnpm --filter @kit/ui typecheck
pnpm --filter @kit/ui test
```

## Tokens and registries

- `AppearanceStorage`: the cookie names the app hands `requestAppearancePreference`; `StoredAppearance` carries them to `AppearanceProvider`.
- `UiCopyProvider`: the words every primitive prints.
- `Logo` takes the product `name` as a prop.

## Install and use

Install:

```sh
pnpm add @kit/ui react react-dom tailwindcss @tanstack/react-router @tanstack/react-start \
  @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities cmdk cookie-es lucide-react radix-ui \
  tailwind-variants zod @fontsource-variable/figtree @fontsource-variable/geist \
  @fontsource-variable/geist-mono @fontsource-variable/newsreader
```

Tokens and seams the app provides:

- `AppearanceStorage` (`cookie`, `legacyCookie`): the cookie names, handed to `requestAppearancePreference` and carried
  by `StoredAppearance` into `AppearanceProvider`.
- `UiCopyProvider` with a `UiCopy` built by `uiCopyFrom`: every word a primitive prints.
- The `name` prop of `Logo`: the product name.
- The app's stylesheet imports `@kit/ui/styles.css` and names the packages it renders with `@source`.

```tsx
import { requestAppearancePreference, ThemedDocument } from '@kit/ui';

const stored = requestAppearancePreference({ cookie: 'app.appearance', legacyCookie: 'app.theme' });

<ThemedDocument stored={stored} lang="en" dir="ltr">...</ThemedDocument>;
```
