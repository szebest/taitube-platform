# AGENTS.md — @vp/web (Frontend Application)

Instructions for any coding agent working on the Taitube web client (`apps/client/web`).

---

## 1. The stack

| Concern | What it is |
|---|---|
| Framework | **TanStack Start** on **Vite 8**, **React 19**, server-rendered and hydrated, compiled by the **Oxc React Compiler** (`clientAppConfig`'s `compiler`, default `'oxc'`): no `useMemo`, `useCallback` or `memo` outside `tests/react-compiler/manual-memo-allowlist.json`, and what it skips is `tests/react-compiler/baseline.json` |
| Routing | file-based **TanStack Router** under `src/routes/`; `src/routeTree.gen.ts` is generated and committed |
| Data | **TanStack Query** (one `QueryClient` per request and per tab, in router context), filled by route loaders; **TanStack Form** for forms |
| Styling | **Tailwind CSS 4** (`@tailwindcss/vite`, plain class names, preflight on) on the colour roles and token sets of `@kit/ui`, with its **Radix** primitives and `@kit/components`; no stylesheet outside `@kit/ui` |
| Playback | `<TaitubePlayer />` from `src/components/player/taitube-player`, on Video.js 10 (`@videojs/react`) and the `hls.js` its `@videojs/hlsjs-video` engine bundles; `integrations/video-js/` is the one folder that imports either, so the engine swaps in one folder, and `video-js-engine.tsx` is the facade the skin imports; the skin in `components/player/` reads it through `usePlayerState` and `usePlayerCommands`, typed by `lib/player/player-port.ts` |
| Tests | Vitest through the app's own Vite config, `globals: true`, in two projects: `node` (`vitest.config.ts`) and `jsdom` (`vitest.jsdom.config.ts`, the `*.dom.test.{ts,tsx}` specs) with Testing Library; MSW answers for the API in both |
| Server | `vite build` writes `dist/client` and `dist/server/server.js` (a fetch handler); `start` serves it with `srvx`, and `src/server.ts` serves `dist/client` ahead of the app, `/assets/` immutable for a year (`withStaticAssets`) |

`apps/client/web` is **tier `client`, layer T6**, the viewer app; the creator surface is `apps/client/studio`
([AGENTS.md](../studio/AGENTS.md)), on the same stack, and `/upload` and `/upload/edit/$videoId` here redirect
to it on `VITE_STUDIO_URL` (`src/lib/config`). It may import `packages/universal/*` and `packages/client/*` only;
`pnpm boundaries` fails on anything else, and `tests/architecture/client-app-duplicates.test.ts` fails a source
file byte-identical between the two apps. The browser-tier packages resolve **from their TypeScript
source** through the aliases `@kit/vite-preset` sets up, so an edit to `@kit/intl-react` hot-reloads the app; `tsc`
still reads their built `.d.ts`, which is why `typecheck` depends on `^build`.

---

## 2. Structure

```
src/
├── routes/               file routes only: params, validateSearch, loader, head, component
│   ├── __root.tsx        the document (ThemedDocument from @kit/ui), global styles, provider stack, the app shell, devtools
│   ├── _authed.tsx       pathless members-only layout: requireSignedIn sends a guest to /login
│   ├── login.tsx         the `LoginPage` wrapper over `@kit/components`' sign-in card, the demo persona switcher behind `VITE_DEMO_PERSONAS`
│   ├── upload/           redirects to the same path on the studio, server render and client navigation alike
│   └── $.tsx             the legacy redirects for unmatched paths
├── features/<feature>/   one folder per domain, isolated: index.ts (its public face), api/ (query options and key
│                         factories), hooks/ (mutations), forms/, utils/, components/<name>/
├── components/<area>/<name>/  the app kit: presentational pieces two or more features use, and the player skin
├── hooks/  utils/        what two or more features share (useStoredState, useVideoPages, useWatchProgress, ...)
├── lib/                  first-party code with no SDK at its edge: config/ (the only reader of import.meta.env,
│                         parsed with Zod), query-keys/, player/ (the port), seo/, preferences/
├── integrations/         adapters at a third-party or platform edge: query/, devtools/, video-js/, service-worker/;
│                         the QueryClient, the API client, the session and the shared queries come from @vp/queries
└── router.tsx            getRouter(): this app's route tree and fallbacks handed to createAppRouter (@vp/queries)
```

The layers, what each may import, the component folder and the names are written once, in
[docs/standards/frontend-structure.md](../../../docs/standards/frontend-structure.md); read it before adding a feature,
a component or a hook.

### A route file stays thin

```tsx
export const Route = createFileRoute('/watch/$videoId')({
  params: {
    parse: ({ videoId }) => ({ videoId: parseParam(VideoIdParamSchema.shape.id, videoId) }),
    stringify: ({ videoId }) => ({ videoId }),
  },
  validateSearch: z.object({}),
  loader: ({ context: { queryClient, api }, params: { videoId } }) =>
    ensureFound(queryClient, videoQueryOptions(api, videoId)),
  component: WatchPage,
});
```

- **Params parse with the contract's own schema.** `parseParam` throws `notFound()` on a segment the
  schema refuses, so a malformed id renders the not-found page and never reaches the API.
- **Every leaf route declares `validateSearch`**, an empty `z.object({})` until the route has search state. URL
  state lives there, never in component state that should survive a refresh or a shared link (69). Every
  value arrives as the text the URL carries (`createAppRouter` parses no JSON), so the schema coerces what is
  not a string: `z.coerce.number()` for a page number. A repeated key (`?t=a&t=b`) keeps only its last value; a
  route that needs an array reads it with `getAll` when that day comes. The root and the layout routes declare
  none: zod types `z.object({})` as `Record<string, never>`, and a parent's schema merges into every child's,
  so typed navigation with any search param would stop compiling.
- **URL modals live in `features/url-modal/`.** A feature adds its modal to the registry in `registry.ts`, an id
  and the zod schema of its own search params (flat keys, coerced like any other), merges `urlModals.searchSchema` into
  its route's `validateSearch` (`TabSchema.and(urlModals.searchSchema)`) and lists `urlModals.retainUrlModal` in the route's
  `search.middlewares`. The page calls `urlModals.useUrlModal('id')` for `{ isOpen, params, open(params), close() }` and
  renders `<urlModals.UrlModal.Root id="id">` with `UrlModal.Content`, `Title`, `Body` and the other parts, which pick a
  Dialog from 600 px and a Drawer below. An id missing from the registry does not compile. Radix portals render
  nothing on the server, so the parts render in place until hydration; the server draws the Dialog.
- **Push or replace.** A modal is a place in history: `open()` pushes, so Back closes it, and `close()` goes
  back when this session opened it and replaces otherwise. A filter, a tab, a chip or a sort is not: its
  `Link` or `navigate` passes `replace`. A route that hosts a modal lists `retainUrlModal` so a link that does not
  mention the modal keys keeps them; a route that does not drops them, which closes the modal when the viewer
  leaves.
- **Data loads in the loader**; the component reads the same options with `useSuspenseQuery`. See
  [Queries, mutations and forms](#queries-mutations-and-forms). The server's fetch is dehydrated into the
  page, and the default `staleTime` keeps the browser from asking again on hydration.
- **Loading and error UI come from the router**: `defaultPendingComponent`, `defaultErrorComponent` and
  `defaultNotFoundComponent` in `router.tsx`, with a pending delay so a fast navigation never flashes.
- **Links are typed against the tree**: `<Link to="/channel/$channelId" params={{ channelId }}>`, never an
  interpolated string. `src/__tests__/router.test.tsx` holds `@ts-expect-error` cases the typecheck keeps.
- **Code splitting is automatic** (the Start router plugin splits each route's component into its own
  chunk). Write no `React.lazy` for a route. The bundle guard from `@kit/vite-preset` fails the build if a route
  lands in the entry chunk, two routes share one, devtools reach the production bundle, or the demo personas reach one built without `VITE_DEMO_PERSONAS=true`,
  or any chunk carries the upload and edit code that moved to the studio (the `forbiddenDirs`).
  - The exception is a dev-only route: its component is a `React.lazy` gated on
    `import.meta.env.DEV`, the pattern `__root.tsx` uses for the devtools, because a static import survives
    tree-shaking in production. Read `import.meta.env.DEV` at the gate itself: Rolldown inlines a constant
    imported from another module but still emits the chunk its dead `import()` names. Never
    `lazyRouteComponent`, which suspends inside hydration.

### Rendering on the server

Everything under `src/` runs on the server first. A component that reads `window`, `localStorage` or
`document` during render breaks every page above it. Reach for:

- **`useStoredState(key, schema, serverValue, clientDefault?)`** from `src/hooks/` for persisted UI state:
  the server and the hydration render `serverValue`, the stored value arrives once the page is live.
- **A cookie read in the root `beforeLoad`** for UI state the first paint must already show, so the page
  does not jump on hydration: the theme (`vp.theme`, `@kit/ui`) and the sidebar (`vp.sidebar`,
  `features/shell/sidebar-state.ts`).
- **`ClientOnly` from TanStack Router** for a browser-only widget, with the server's markup as its
  `fallback`, as `WatchStage` does: the poster in a fixed 16:9 frame renders on the server, and the
  player, a `React.lazy` chunk inside `Suspense` with the same fallback, mounts after hydration. Never a
  route-wide `ssr: false`.

The session is one httpOnly `vp.session.<slot>` cookie per signed-in account (`@vp/queries`, SDD §11), so the
server renders the signed-in page: the root route's `beforeLoad` returns `auth` (`ensureSession`) for the tab's
identity, `_authed`'s `beforeLoad` sends a guest to `/login?redirect=<path>`, and its loaders run on the server with
the slot's token. A browser of two or more accounts keeps each tab's identity in its URL (`/u/<slot>[/c/<handle>]`),
which the router strips and adds back, so a route never sees it; `__root.tsx` hands `SessionProvider` the identity
(`useTabIdentity`) and mounts `useSessionSync`. A link into the studio goes through `useAppLink()` (or `appLink` in a
`beforeLoad`), so it opens as the same identity. No script reads a token: the browser's API calls go to this
origin's `/api` naming their slot, and only server functions (`signOut`, the demo personas' sign-in) set or clear
the cookies. A 401 for a signed-in viewer lands them on `/login` for that slot, and back where they were once
signed in. `/login?add=1` adds an account beside the ones signed in. The shell header mounts `features/account/components/account-menu/`:
a guest's sign-in link, or `@vp/queries`' `AccountSwitcher` with the studio's upload and admin pages and settings
(`useAccountLinks`). The switcher is the one way between identities: `IdentitySwitcherProvider` sits above
`SessionProvider` in `AppLayout` (the shortcut `Alt+Shift+A`, the toast with Undo, the polite announcement and focus on
the page's `h1` after a switch, the app's home as the fallback when the new identity cannot see the page), the
searchable dialog and phone sheet (`IdentitySwitcherSheet`, lazy, loaded on its first open) is in the overlays, the
command palette lists the other identities (`IdentityPaletteGroup`), a long press on the tab bar's You tab opens the
sheet, and `OpenAsLinks` gives every link an "Open as..." menu. A composer that writes as a channel (comment, reply)
draws `ActingAsLine` over `useIdentityGuard`, and `SubscribeAction` guards its write the same way; a write fired after
the identity changed is held and asked again. `/settings/accounts` (`accounts-rows/`, `sign-in-history-row/`) orders and
pins the identities, picks their ring colours, creates and promotes channels and lists the sign-ins. Each sign-out ends
that session on both apps. Locally
`/login` offers the demo personas (Guest, Viewer, Creator, Second creator, Moderator, Admin) in the dev server, where
`pnpm dev` starts `dev-token serve`, and in a build made with `VITE_DEMO_PERSONAS=true`, which `demo/start.sh` makes
and points at `dev-token serve` through `SSR_DEV_TOKEN_URL` (setup in `docs/LOCAL_FIRST.md`). The gate is the literal
`import.meta.env.VITE_DEMO_PERSONAS === 'true'` in `persona-switcher.lazy.ts`; any other build has no sign-in
provider until the OIDC client lands.

### The channel page the creator builds

`/channels/$handle` (the viewer's landing tab) and `/channels/$handle/$slug` (any tab of the response, built-in or custom) render `GET /v1/channels/:idOrHandle/page` on the server: `loadChannelLanding` (`features/channel/utils/`) fetches the channel, then the tab through `channelPageQueryOptions`, and keeps the `seed` of the first answer so every tab of a visit shuffles the same way. `ChannelLanding` draws the header with the tabs the API listed, then `PageTabBody`: Home and a custom tab are `PageSection`s (the kit's `ContentSection` over `PageItemCard`s, `RichTextView`, `SectionBackdrop`; a section accent is a `BrandScope` below the viewer's own), the other built-in tabs are fixed bodies. `?preview=draft&as=visitor|subscriber` asks `GET /v1/me/channel/page/preview` instead, only when `canPreviewDraft` finds a session acting on that channel whose `@vp/permissions` ability lets it edit the channel; for anyone else the parameter is ignored. `start.ts` frames such a request for the studio origin alone (`draftPreview` of `@kit/security-headers`, `no-store`, `noindex`). The older `/@handle` and `/channel/$channelId` pages are unchanged.

### SEO on the server render

`features/seo/` builds a public route's `head()`: `videoHead` (watch), `channelHead` and `feedHead` return the title,
description, canonical link, OpenGraph and Twitter tags and one `application/ld+json` block (`VideoObject`, or an
`ItemList` of them), all absolute on `WEB_URL` (`VITE_WEB_URL`). A route's `head()` reads what its own loader
returned, so the render makes no request for meta; a private or missing video is `notFound()` in the loader, gets
no `head` data and so no OpenGraph tags. A new public route adds its own `xHead` there, not tags in the route file.
`/sitemap.xml` and `/feeds/videos.xml` are Start server routes (`routes/sitemap[.]xml.tsx`) over the anonymous
API client, so they list what the public feed serves: public READY videos. Studio, admin and settings routes carry
no meta.

### Queries, mutations and forms

- **A query is a factory beside its key factory**, in `features/<feature>/api/<feature>-queries.ts`, or in
  `@vp/queries` when the studio reads it too (video detail and list, account): `videoKeys.detail(id)` feeds
  `videoQueryOptions(api, id)`. Every key of a feature starts with `videoKeys.all`, so one
  `invalidateQueries({ queryKey: videoKeys.all })` reaches all of them. A component and a loader never spell a
  key; they call the factory and read `.queryKey` for a cache write.
- **The API client is handed in, never imported.** `getRouter` builds it once (`createAppApiClient` over
  `API_BASE_URL`) and puts it in router context, so a loader reads `context.api`; a component or a hook reads
  the same one with `useApi()`, from the `ApiProvider` `__root.tsx` mounts.
- **The loader fetches the page's primary data**: `ensureFound(queryClient, xQueryOptions(...))` for an entity
  (an API 404 renders the not-found page), `queryClient.query({ ...options, staleTime: 'static' })` for a list,
  `queryClient.infiniteQuery({ ...options, staleTime: 'static' })` for a keyset feed. The component reads it with `useSuspenseQuery`, or
  `useVideoPages` (over `useSuspenseInfiniteQuery`) for a feed of videos. Data only a signed-in viewer has
  (my reaction, is-subscribed) is a plain `useQuery({ ...options, enabled })` in the component that needs it.
- **Keyset feeds** spread `keysetPaging` into `infiniteQueryOptions`: the cursor is the `pageParam` and
  `KEYSET_PAGE_SIZE` is the page size, so the loader and the page ask for the same key.
- **A mutation is `xMutationOptions(api, id)` next to its `useX(id)` hook** in `features/<feature>/hooks/`. The
  callbacks reach the cache through the `client` TanStack Query passes them, never a closed-over client, so
  a spec runs the hook on a `QueryClient` with `runMutation(client, hook, variables, AppProviders)`
  (`@vp/web-testing/dom`, `AppProviders` from `src/__tests__/providers.tsx`).
  Optimistic ones (`useSetReaction`, `useSetSubscription`) snapshot and write in `onMutate`, put the
  snapshot back with `restoreQueryData` in `onError` and invalidate in `onSettled`; the rest invalidate the
  detail and list keys they change. Per-call reactions (a toast, a navigation) go in `mutate(vars, { onSuccess })`.
- **A form is `useAppForm`** from `@kit/forms`, which binds `TextField`, `SelectField`
  and `FileField` to `form.AppField`. A field validator is `validateWith(rule)` over a `@vp/validation`
  rule, so the browser runs the check the API runs. Web has no form today: the upload and edit forms, and
  the video field validators, live in the studio. Gate the submit button on
  `form.Subscribe selector={(state) => state.canSubmit}`; `onMount` validators run after hydration, so a spec
  of that gate is a `*.dom.test.tsx`.

### Settings and preferences (`features/account`)

One preference store behind the settings area, with a catalogue per section in `@vp/domain/settings`
(`appearance`, `playback`, `privacy`, `notifications`); each field says whether the `device`, the `account` or
`both` hold it.

- **The device holds** two stores behind one catalogue, a field's backend being its `device` column in
  `@vp/domain/settings` (`cookie` or `storage`). The `vp.appearance` cookie keeps the appearance fields, which the
  root `beforeLoad` reads so the first paint has the viewer's theme (and which web and studio share); the
  `vp.device` cookie keeps the locale; **everything else is in `localStorage`** (`vp.prefs.device`: the playback
  fields) because the server never needs it. A storage-backed field renders its catalogue default on the server
  and the hydration pass and takes the stored value once mounted, so the markup always matches
  (`DevicePreferencesProvider`; read with `usePlaybackPreference(key)` and `useLocalePreference()`, never a key).
  `lib/preferences/migrations.ts` holds one ordered list of pure steps per backend, run on read; an invalid
  field falls back to its default alone, and a version newer than the code knows is read and left untouched.
  Every write re-reads the stored value first, and a change is posted on `BroadcastChannel('vp.prefs')` (the
  `storage` event is the fallback), so two tabs agree. A cookie costs a request header: the appearance cookie's
  worst case is a test that fails past 1 KB, so a new paint-critical field is a decision, not a default.
- **Guest changes are tracked per field.** A field changed while signed out is in the `dirty` set
  (`dirty-fields.ts`). On sign-in `planMerge` takes the account's value for every other field, uploads a dirty
  field (it wins) and, when the account held another value, raises "Kept your choice for <field>" with Undo.
- **The account holds** all of `privacy` and `notifications`, and a copy of the appearance and playback.
  `useAccountPreference('privacy' | 'notifications', key)` is the saved value or the catalogue default; a guest
  has none to change, and the page wrapper shows the sign-in prompt for them.
- **Sync** is `PreferencesSync` (mounted once, in the root): a signed-in change is debounced into one
  `PATCH /v1/me/preferences` per burst, a version conflict refetches and sends again, and a failure keeps the
  change on the device and marks the row `Not saved to your account` with a retry. On sign-in the merge is per field, as above
  (`merge-account.ts`); a field of a section the account never saved is uploaded as it is when it is not the default.
- **A consumer reads the store, never its own key**: the watch stage hands the player `defaults` (speed,
  quality), `FeedVideoCard` hands the card `expandOnHover`. A new playback default is a catalogue field plus the
  consumer reading `usePlaybackPreference`, never a `localStorage` key.
- **Adding a row**: add the id to `SETTING_ROWS` in `settings-index.ts`, its words to `settings.rowLabel`,
  `rowKeywords` and (for a switch) `rowDescription` in `src/lib/messages/{en,pl}/settings*.ts`, the row component in
  `features/account/components/` over `SettingItem` (or `SettingSwitchRow`), and the row to its page in
  `routes/settings/`. Search, the overview cards and the `#row` highlight come from the index.
- Gaps owned elsewhere: the stats overlay (57) and autoplay next (73's queue) are saved but nothing reads them
  yet.

### The sign-in prompt (`useRequireAccount`)

A guest is never sent to `/login` by an action. Every account action (like, dislike, comment, reply, heart,
subscribe, save, playlist, queue, clip, history, report, the bell, feedback) calls
`useRequireAccount(action)`, which decides with `useCan` over `@vp/permissions` (the rules table is
`lib/account-action/account-actions.ts`, `Queue` is a subject with the `queue` action) and, for a guest, opens
the `sign-in` url-modal with the action's reason (`?modal=sign-in&reason=like&redirect=`). A control a guest
cannot use stays visible. The dialog's one call to action goes to `/login?redirect=` for the page the viewer was
on; an idempotent intent (like, subscribe, save) is remembered in `sessionStorage` and replayed once by
`ReplayIntent` after sign-in. The redirect stays for the member-only routes (`requireSignedIn`), and the header
Sign in link keeps the `redirect` it is already on instead of nesting it. One toast system: `@kit/ui`'s `Toast`.

### Queue and hover preview

`useVideoActions(video)` returns `save`, `enqueue` and `playNext`; each goes through `useRequireAccount` (the `queue`
action on the `Queue` subject), and `enqueue` and `playNext` toast with **Undo** (`Toast`'s one action): Undo takes
a new video out of the queue, or puts a moved one back at its index. A video already queued says so and changes
nothing. They are shown, not only in a menu: `VideoCard.Menu` has Add to queue as a button of its own beside
"More actions" (hover, focus, always on touch) and Play next in the menu, the watch bar has both, and a recommended
row, a search row and a Shorts rail carry them. The queue panel is `Queue` over `PlaybackSession` (persistent, its
own scroll, full height beside the stage, at least a third of the viewport in the phone drawer).

A card that asked for it (`VideoCard.Root previewOnHover`, from `useHoverPlay()`) plays its sprite sheet: after a
500 ms rest, a mouse only, four frames a second as a `translate` over an `overflow: hidden` sheet (`VideoCardFrames`,
no layout shift, no extra request), one card at a time (a document event, no module state). `hoverPlay` is a
playback field (default on) and is forced off under save-data, on 2g and under reduced motion; the expanding
panel keeps its own `hoverPreview`. `previewSrc` stays the seam for a worker-made clip.

### The playback host and the mini player

One engine plays for the whole session. `PlaybackHost` (`features/watch/components/playback-host/`, mounted by
`PlaybackSessionProvider` above the routes) renders `WatchPlayer` once, in a `position: fixed` box, and a page or the
mini player offers a **slot** (`PlayerSlot`, a `size-full` box that registers itself with the session): the host sits
over the latest registered slot with a `translate` from `SlotRectStore` (measured on resize and scroll, right to left
aware). The `<video>` is never reparented, so docking to the stage and undocking to the mini bar neither detaches
nor pauses it, and exactly one `<video>` exists. `data-state` is `docked` (`z-sticky`, on a watch page), `mini` (`z-pip`,
in the now playing bar) or `hidden` (no slot); nothing plays, nothing mounts, and the player chunk stays lazy.
A page with a player of its own (`clip`, `live`, `shorts`) pauses the session player. `useMediaSession` gives the
system the title, channel, poster and the play, pause, previous and next handlers. Picture in picture is on the player
port (`PlayerState.canPictureInPicture` and `pictureInPicture`, `requestPictureInPicture` and `exitPictureInPicture`,
the Video.js adapter in `integrations/video-js/video-js-engine.tsx`), a button in the control bar and in the now playing
bar through the player channel; where the browser has no API nothing is drawn.

### Share and Shorts

`shareUrl(kind, id, { origin, startAt })` (`lib/share/share-url.ts`) is the one builder of a public link: `watch` gives
`/watch/<id>` with `?t=` when `startAt` is above 0, `shorts` gives `/shorts/<id>`. The share dialog is a
`ResponsiveModal` (a drawer under 600 px): the link in a middle-truncated, selectable row with `min-w-0`, Copy with a
toast, a fixed list of plain share URLs (`lib/share/social-targets.ts`, no SDK, no script) and the Web Share API button
where `navigator.share` exists. Every dialog that is not a destructive confirmation or the image cropper is a
`ResponsiveModal`; Popover and HoverCard cap their height at the space Radix reports; `viewport-fit=cover` is on in both apps,
and a fixed bottom surface pads with `env(safe-area-inset-bottom)`.

`/shorts` is `ShortsFeed`: one scroll-snap `region` (it takes focus when it opens) holding a `ShortsSlide` per Short.
The Short on screen and one each side have a player (the neighbours paused and muted), the rest hold their place, so
a step builds no player. Swipe, wheel and trackpad are the browser's scroll; Arrow keys, J and K, M, Space, C and L work
from the first focus. The URL follows with a replace once the feed rests (`useShortsUrl`), and the playhead reaches
only `ShortsFeedProgress`, through the player channel. The player port's `PlaybackControl` takes `speed` and `captions`
beside `paused` and `muted`.

### The library (`features/library`)

The viewer's own lists: the You hub `/feed/you` and `/feed/history` with its Searches, Liked and Comments tabs, all
under `_authed`.

- **One key, `libraryKeys.all`**, beside the factories in `api/library-queries.ts`. A keyset list is an
  `infiniteQueryOptions`, read by `usePagedItems` and ended by `PagedFooter`.
- **A change to a keyset list is `pagedMutationOptions`** (`hooks/paged-mutation.ts`) run by `useListMutation`: the
  cached pages take the edit first (`dropItems`, `emptyPages`), a failure puts them back, and the toast lives in the
  options because the optimistic edit unmounts the row that called `mutate`, which drops a `mutate` callback.
- **The tab and the filter are search params** (`library-search.ts`): the tab replaces the history entry, `q` filters
  the loaded history by title, and the clear-all confirmation is the `clear-history` URL modal.
- **Progress is saved by `useProgressWriter`**, handed to the player by `features/watch/components/watch-player.tsx`:
  a heartbeat per ten seconds of playhead, a write-through on pause and at the end, nothing for a guest or while
  `privacy.historyPaused` is set. A sign-in, a sign-out or a switch swaps in the identity's own cache
  (`settleSession`, `switchIdentity`), so no list outlives its viewer.
- **The playlist page** (`/playlist?list=`, ticket 119): `usePlaylistAccess(playlist)` is the `PlaylistResource` every
  `useCan` on the page takes, with the viewer's own seat read from `GET .../collaborators` (the read carries none, and a
  stranger's 403 there means no seat). Rows merge items and sections by position (`utils/playlist-rows.ts`) on the
  `SortableList`, through `PlaylistItemRow` and `PlaylistSectionRow` (`components/playlist/`); a section folds the videos
  under it and a drag carries them. The sort is the `sort` search param (replace); a non-manual one reads the sorted
  items read-only, and "Save this order" writes it for owner and editors. Every dialog (item note and segment over
  `TimelineRangeEditor`, section, transfer, merge, import and export, collaborators, activity, share links, stats,
  settings, rules) is a lazy `playlist-*` URL modal, mounted by `PlaylistDialogs` only for a viewer who may open it. A share
  link's token is the `s` search param, passed to the read and kept out of the query keys; a dead link renders
  `PlaylistLinkExpired`. `/playlist-invite/$token` (members only) accepts an invite link. The You page shows each pinned
  playlist as a shelf after Watch later, and the followed ones in `FollowingShelf`, a list gone private as "No longer
  available" with Unfollow.
- **A spec renders through `renderLibrary(url, api)`** (`features/library/__tests__/render-library.tsx`), which signs
  the viewer in over `libraryApi` handlers, with `useLibraryClock()` holding `Date` still.

### Live (`features/live`)

`/live` lists the broadcasts live now (`GET /v1/live`, also the home's `LiveNowShelf`) and `/live/$streamId` plays one in
`LiveLayout` (`components/live/live-layout`): the stage, the chat slot docked beside it from expanded up, the details
under it.

- **The player** takes `live` (the control bar shows the live badge, `LiveEdgeButton` from the engine, in place of the
  seek bar and the clock) and an `overlay` drawn inside the element that goes fullscreen. The page reads fullscreen
  through `usePlayerFullscreen()` and a vertical picture from `onQualityChange`; either moves the chat into the
  player's overlay with its opacity slider (`LiveChat.Opacity`). The chat renders once, through a portal into the
  element `useChatDock` moves between the docked slot and the overlay slot, so a fullscreen toggle keeps its socket,
  lines, scroll and opacity; its menu opens in that element, and the overlay slot is `data-interactive`, so the
  player's tap to pause skips it.
- **The chat** is `LiveStreamChat` over `useLiveChat` (`@vp/queries`): the socket goes to the API's public address
  (`API_PUBLIC_URL`, from the build key `VITE_API_PUBLIC_URL`), with a one-time ticket from `POST /api/v1/live/:id/chat/ticket` for a signed-in viewer; a guest
  reads and gets the sign-in link. `LiveChat.List` keeps the reader's place while they are scrolled up.
- **Viewers and status** come from the video's event stream through `useLiveVideoEvents` (`@vp/queries`); an `ENDED`
  status refetches the stream, whose `playbackUrl` becomes the recording once it is ready.
- **Chat replay** on an ended broadcast is `LiveChatReplay` over `useChatReplay`: 30 s windows of
  `GET /v1/live/:id/chat/replay` around the playhead (`usePlayerTime`), lines shown up to it by `offsetMs`.
- **The live role** is the live badge alone: `live-role-confined.test.ts` fails any other `live` tone, `live` utility
  or red value on these surfaces.
- **Specs** render `/live/$streamId` through `renderLive` (`features/live/__tests__/render-live.tsx`), with the player
  module mocked by `StubLivePlayer`, the chat socket by `mockLiveChatSocket` and the event stream by `stubEventSource`
  (both `@vp/web-testing`).

### Notifications (`features/notifications`)

The header bell (`HeaderNotificationCentre`, over the `NotificationCentre` kit in `components/shell/notification-centre`)
for a signed-in viewer ([ticket 99](../../../docs/tickets/99-notifications.md)).

- **The count** is `unreadNotificationCountQueryOptions` from `@vp/queries`, fetched once and then kept by the user
  event stream: `hello`, `notification.created` and `notification.read` write it through `setUnreadCount`, so another
  tab or device marking read clears this badge. The badge stops at "9+".
- **The list** loads only while the centre is open (`NotificationPanel`, behind `notification-panel.lazy.ts` so the
  entry chunk keeps only the bell), keyset-paged per filter under `notificationKeys.lists()`, grouped by calendar day
  (`groupByDay`, the day named by `useFormat`). Opening it marks nothing read: a row does, on open, and so does Mark all
  read (every notification, whatever the filter). `useMarkRead` changes the rows and the badge before the answer.
- **Where a row goes** is `notificationTarget`: the video, a group of uploads the channel, a comment kind the video with
  `?comment=<id>`, which the watch discussion loads at once, scrolls to and marks when that comment is on its first
  pages (a reply inside a thread is not opened).
  `notificationHref` overrides it for what lives in the studio: a team invite opens `/invites`, and a processing
  notification of outcome `held` or `rejected` opens the video's editor there, since a held video is not watchable and
  its appeal is on that page.
- **Arrivals** with the centre closed: a reply or a mention is a toast that opens it, any other kind a polite
  announcement; nothing is said while the centre is open.
- **Per-channel levels** (`all`, `highlights`, `none`) sit on `/settings/notifications` under Channels
  (`ChannelLevels`, `useSetSubscriptionLevel` in `features/subscriptions`).
- **Specs** drive the bell through `renderRoute` with the stream's lock granted and `stubEventSource` emitting the
  events (`features/notifications/components/__tests__/header-notification-centre.dom.test.tsx`).

### The design system (`@kit/ui`)

The primitives, the tokens and the theme live in `@kit/ui`; its [AGENTS.md](../../../packages/platform/client/ui/AGENTS.md)
holds the rules. This app links `@kit/ui/styles.css` and mounts the root providers once, in
`__root.tsx`; every primitive and kit component is shown in the workbench (`@vp/workbench`), not in the app.

The app kit (`src/components/<area>/<name>/`) is built from `@kit/ui` and `@kit/components`, takes data as props and
calls no data hook. A placement is a smart wrapper in the feature that owns its data:
`features/browse/components/feed-video-card.tsx` is the reference, and the shell wrappers (`RootShell`,
`ShellRail`, `ShellAccountMenu`, `ShellTabBar`) mount `AppShell`. A page ticket owns the wrappers it uses.
Forward a caller's element with `Slot` from `@kit/ui`, and honour reduced motion (`VideoCard.Expanded`'s
expand-on-hover, view transitions). How to add any of this:
[docs/standards/design-system.md](../../../docs/standards/design-system.md).

### PWA (`features/pwa`)

`src/sw.ts` is the service worker, built by `vite-plugin-pwa` (`InjectManifest`, wired in `vite-pwa.config.ts` through the
preset's `plugins` option) to `dist/client/sw.js`, served from the origin root with scope `/`. It is registered
by `UpdatePrompt` on the client only and never on the dev server. A new version waits: it takes over only after the
viewer picks "Reload to update", and the reload waits while a video or audio element is playing. `webManifest()`
colours the manifest from the `bg` role of the registry's default theme; `ThemeColorMeta` renders the `theme-color`
tags (React hoists them, because the router's `head()` keeps one tag per `name`). `shouldPrefetch()` is the one
save-data check: `getRouter` reads it for `defaultPreload` and `FeedSentinel` for its margin. The worker's UI is
`Toast` and `Callout` from `@kit/ui` and nothing of its own. The studio is another origin and has no worker.

`src/sw.ts` only composes; each piece is a module of `src/sw/` with a spec beside it. The runtime routes
(`runtime-caching.ts`, first match wins after the precache): scripts, styles and fonts of this origin the manifest
does not list are stale-while-revalidate; a video's `thumbs/poster.jpg`, `sprite.jpg` and `sprite.vtt` (matched by
path on any origin, because the CDN base is configuration) are stale-while-revalidate, 100 entries or 30 days;
`.m3u8` playlists are network-first with a 3 s timeout; `/api/v1/feed` and `/api/v1/categories` (exact paths, so
`/me` and `/feed/subscriptions` never match) are network-first and stored only when the API marked the response
`Cache-Control: public` (`publicResponsesOnly`), because a personalised feed is `private`. Segments (`.ts`, `.m4s`)
match nothing, so no default cache holds them. Page HTML is never cached: it is rendered per viewer. A page load
that fails is answered with the precached `/offline/`, a prerender of the `/offline` route
(`prerender` in `vite.config.ts`, TanStack Start's own, written into `dist/client/offline/index.html` after the
manifest is built, so `vite-pwa.config.ts` adds it as an extra precache entry whose revision is the build). Its
CSS, scripts and fonts are in the manifest, so it renders with no request. It is rendered for a guest: a signed-in
viewer offline sees the guest shell around the same content. Caches are named `taitube-<kind>-v<N>`
(`cache-names.ts`); `activate` deletes the ones of another version, and the workbox precache cleans its own.

Reactions (`PUT /api/v1/videos/:id/reactions`) and comments (`POST .../comments`, replies included) go through
`NetworkOnly` routes with a `workbox-background-sync` `Queue` (`sw/background-sync.ts`, queue `taitube-sync-v1`,
kept 24 h, IndexedDB). A call that fails on the network is queued and the page still gets the network error: the
hooks (`useSetReaction`, `usePostComment`) ask `isQueuedByWorker(error)` (a `TypeError` while a worker controls the
page) and then keep the optimistic reaction and skip the refetch instead of rolling back. `replayQueue` sends the
calls in order when the browser's `sync` fires (on the next worker start where there is no Background Sync API);
a network error or a 5xx puts the call back, any other answer, 401 and 4xx included, drops it. A replay is
same-origin, so it carries the session cookie and the Origin the CSRF middleware reads; there is no CSRF token
to refresh. The worker tells pages about its queue on the `taitube-sync` BroadcastChannel (`sw/sync-messages.ts`,
parsed in `features/offline/sync-channel.ts`): `useQueuedChanges` counts what waits for `OfflineBanner` and
`OfflineRoute`, and `QueuedChangesSync` (mounted in `RootShell`) invalidates the replayed videos' reaction, counts
and comments. There is no periodic sync: nothing the worker could refresh in the background is public to every viewer.

`features/offline/` holds the smart wrappers over `OfflineState`: `OfflineRoute` (the `/offline` page),
`OfflineBanner` (mounted in `RootShell` above the page: a status bar while offline, "Back online" on return, a toast
when the connection drops), `useOnlineStatus` and `useOfflineCache` (the feed count and the saved videos, read from CacheStorage by
`readOfflineCache`; `OfflineRoute` links each saved video to `/watch/$videoId`).

Saved for offline (`features/offline/saved/`, the `SaveOfflineToggle` in the watch engagement bar) lives in its own
cache, `taitube-saved-v1` (`CACHE_NAMES.saved`): no runtime route writes to it, no expiration plugin touches it, and
`deleteStaleCaches` keeps it while the name is current. The page, not the worker, fills it, through `saveVideoOffline`:
the video's detail response under `/api/v1/videos/:id`, the poster, a master playlist that `singleVariantMaster` writes
naming only the lowest finished rendition (the ladder's smallest height), that rendition's media playlist cut to the
segments that fit and closed with `#EXT-X-ENDLIST`, and its first 6 MPEG-TS segments, at most 10 MB a video and 10 videos
(`SAVED_LIMITS`). Segment URIs are read as RFC 8216 defines them (every line that is not blank and does not start with
`#`, `media-playlist.ts`); the pipeline writes no `#EXT-X-MAP`, so nothing else in a playlist is parsed. All entries are
written or none (`putAll`); `QuotaExceededError` is the `quota` failure and the toggle's toast says so. The list of
saved videos is one JSON entry in the same cache (`saved-index.ts`), read by `listSavedVideos`, so no worker is needed
to show it. The worker serves the cache when a request fails: the detail call and segments have `NetworkOnly` routes
(`registerSavedVideoRoutes`) and `savedVideoFallback` sits in front of the offline-page catch handler, so online
playback is unchanged and an offline one reads what was saved. Offline, the viewer opens a saved video from the offline
page by client-side navigation; a full page load of `/watch/...` is a server render and gets the offline page.

### Seams for the tickets that follow

| Ticket | Where it plugs in |
|---|---|
| 55 design system | `@kit/ui`; global styles are linked once, in `__root.tsx` |
| 69 URL state | the `validateSearch` every leaf route declares, and `features/url-modal/registry.ts` for a modal |
| 57 player | `<TaitubePlayer />` and its prop, payload and event types from `#app/components/player/taitube-player`; `features/watch/components/watch-stage.tsx` mounts it on the watch page, and `PlayerChannelProvider` hands the page's other parts its seek, its playhead and its theater mode |
| 73 library, queue | `features/library/` (above); `lib/playback-session` holds the queue and the one player's state for the whole session (`PlaybackSessionProvider`), and the now playing bar is the mini player |
| 68 PWA | `src/sw.ts` (caching and sync land there), `features/pwa/` for the prompts and `shouldPrefetch()`, `vite-pwa.config.ts` for the build, `src/sw/` for the caching rules, `features/offline/` for the offline UI |
| 114 creator stats | `features/creator-stats/`: `CreatorStatsPanel`, mounted by `WatchPage` above the description. `useCan(canReadVideoStats)` gates it, so another viewer's page asks for nothing; the numbers are one `getCreatorStats` query (`creatorStatsQueryOptions`) that `video.stats.updated` invalidates, the curve is the studio's `getVideoRetention`, and each quick action is its own component over the studio's `updateCreatorVideo` (with the page's `version`) or the comment pin endpoints, shown by the viewer's ability on it. `StatCard` is `@kit/components`; `RetentionStrip` is the web kit's |
| 76 live | `features/live/` (above), `components/live/`, `TaitubePlayer`'s `live` and `overlay` |
| 116 video tools | `TaitubePlayer`'s `cards` prop draws `PlayerCardLayer` (`components/player/player-card-layer/`: one card at a time over `usePlayerTime`, above the control bar, dismissed by its button or Escape, `motion-safe` entrance); `WatchPlayer` and the embed feed it from `correctionsQueryOptions`, which the watch and embed loaders prefetch with the share token, and `WatchCorrections` repeats the list under the description with a seek per row. `WatchLinerNotes` lists `video.chapters` first and falls back to `chaptersOf(description)` when none are stored. The same `video.chapters` go to `TaitubePlayer`'s `chapters` prop (`WatchPlayer` reads them from `videoQueryOptions`, the embed from its video): `SeekBar` (`control-bar/components/seek-bar/`) marks each chapter after the first with an `aria-hidden` tick placed by `chapterMarkers` (a clip's range keeps only its own) and speaks the chapter the playhead is in with the time (`player.seekInChapter`); the ticks never take focus and nothing animates. Access: the watch and embed loaders read through `loadVideoAccess` (`lib/video-access/`), which sends the share token in `?s=` (kept in the URL, out of the query key) and answers the video, `password` (403 `VIDEO_PASSWORD_REQUIRED`) or `expired` (410 `SHARE_LINK_EXPIRED`); the watch route renders `WatchPasswordGate` or `ShareLinkExpired` over the `AccessGate` kit (`components/watch/access-gate/`), and an unlock refreshes the route through `router.invalidate()`. Every read of the video and its corrections on the page sends the token: the page's own, the comments' and `WatchPlayer`'s, which read it from `ShareTokenContext` (`lib/video-access/`), provided by `WatchPage` and, from the playback session's `current.shareToken`, by `PlaybackHost`; so a refetch of the shared entry never loses the link. A server render reads without the viewer key, so after hydration `WatchPage` reads the video once more from the browser (`useViewerReread`, when the loader says `readOnServer`): the viewer's variant replaces the control in place and the link's open is counted. The embed plays a public video, or one a share link or its unlock lets through (`isEmbeddable`), and links a locked one out to `/watch/$id` in a new tab, because a third-party frame never sends the `SameSite=Lax` unlock cookie. Tests: `viewerSessionKey` (`integrations/viewer-session/`) is the tab's key in `sessionStorage`, sent by the browser's API client as `x-viewer-session`; a card in a test counts one impression per page view through `useImpression` and `ImpressionsProvider` (`integrations/impressions/`, mounted in `AppLayout`); `TaitubePlayer`'s `attribution` puts the read's `shareLinkId` and `experiment` on the playback beacon |
| every page ticket | its browser flows, in `e2e/` (Rule 10) |

---

## 3. Rules

### Rule 1: Declarative authorization only
No component hand-checks a user id, a role or ownership. Permission decisions go through `useCan` or `<Can>`
from `@vp/permissions-react`, both evaluating the memoized CASL ability from the `PermissionsProvider` that
`SessionProvider` (`@vp/queries`, mounted in `__root.tsx` over `auth` from router context) fills with the
signed-in account's user and its role:

```tsx
<Can type="ability" do="create" on="Video">…</Can>
<Can type="rule" I={canUpdateVideo} this={{ video: { id, ownerId } }}>…</Can>
```

A check `@vp/permissions` cannot express gets a rule there, not a branch in JSX. See
[docs/standards/authorization.md](../../../docs/standards/authorization.md).

### Rule 2: Every HTTP call goes through the API client in router context
`getRouter` builds it through `createAppRouter` from `@vp/queries` (`createAppApiClient` over `API_BASE_URL`). On
the server it calls the API at `API_BASE_URL` with the tab's slot's token; in the browser it calls this
origin's `/api` with `X-Account-Slot`, which `sessionMiddleware` (mounted in `src/start.ts` after the CSRF check and
the security headers) forwards there with that slot's token, so the browser never makes a cross-origin call and never holds the
token (SDD §11, Transport). Nothing else makes an HTTP call (the upload's PUT of file bytes to storage lives in
the studio), except the beacons: `useWebTelemetry` (`@kit/web-telemetry`, mounted in `__root.tsx`) with its vitals
to `POST /v1/telemetry/vitals` and its spans to `OTEL_TRACES_URL`, the player's playback events and
`ImpressionsProvider`'s test impressions (`POST /v1/telemetry/impressions`), all through `sendJsonBeacon`. A component consumes a hook or a query and
renders; it never calls the client itself.

### Rule 3: New code goes to `features/`, `integrations/` and `routes/`
A feature's code lives in `features/<feature>/`, a third-party wiring in `integrations/`, and a route file only
loads data and names its page; `src/` has no other top-level home for page code.

### Rule 4: Rules come from a package, and the component holds none
`@vp/validation` is where a form check comes from and `@vp/domain-rules` an entity-dependent decision, the
same functions the API runs. The code that calls a rule unwraps its `Result` with `isOk` / `isErr` (a form
field through `validateWith`); loading and error state come from TanStack Query, so there is no view-state
adapter between them. A component renders what its hooks return, with no API call, `try/catch` or
validation literal.
`present(failure)` is a total `switch` ending in `assertNever` (70 builds it). The authority is
[docs/standards/error-handling.md](../../../docs/standards/error-handling.md).

### Rule 5: Components never format
Every number, date, duration and count goes through `@kit/intl-react`: `<Format value={...} />`,
`useT().tOr(...)` (`useT` from `#app/lib/messages`, typed by the web catalogue) or `useFormat()`. The root route negotiates the locale (`requestLocale`) and the router
passes it with `timeZone="UTC"`, so the server and the hydration print the same text; a route's `head`
words itself through `headWords(match.context.locales.snapshot())`. `no-adhoc-formatting.test.ts` fails
on `toLocaleString()`, a displayed `toFixed` or an `Intl` constructor. See
[docs/standards/formatting-and-i18n.md](../../../docs/standards/formatting-and-i18n.md).

### Rule 6: Nothing phones home
No absolute third-party host in `src/`, the document `__root.tsx` renders included, and no third-party
analytics: the vitals beacon goes to this API and the spans to the local collector by default.
Fonts, icons and `hls.js` are bundled from `node_modules`. `local-first.test.ts` holds it. See
[docs/LOCAL_FIRST.md](../../../docs/LOCAL_FIRST.md).

### Rule 7: Specs beside their source, where behaviour matters
No spec per source file is required (`docs/standards/testing.md` section 8). Specs live in `__tests__/` beside their source and use the Vitest globals without importing them. A page
renders through `renderPage(page, AppProviders)` (`@vp/web-testing/server`), which mounts it in a one-route
TanStack router over memory history inside this app's providers (`src/__tests__/providers.tsx`: `AppProviders` for a
guest, `signedIn(account)`, `asViewer(viewer)` for a permissions override; for a route, `SESSION`, the
cookie a signed-in request carries, `signInBrowser(account)` for jsdom and `devTokenServe()`); a route renders through
`serverRender(getRouter, path)`, which answers a request with the real route tree the way the server does.

A spec that clicks, types or waits for the browser to update is a `*.dom.test.{ts,tsx}` and runs under jsdom;
`<stem>.dom.test.tsx` is the usual name for the spec of `<stem>.tsx`. A route in the browser renders through
`renderRoute(getRouter, url, { handlers? })` (`@vp/web-testing/dom`): this app's router over memory history,
its `QueryClient` set never to retry. Drive the app through URLs and clicks, not by mounting a page with
hand-made providers:

```tsx
it('renders the video the loader fetched', async () => {
  await renderRoute(getRouter, `/watch/${VIDEO_ID}`, {
    handlers: [mockEndpoint(getVideo, () => HttpResponse.json(video({ title: 'Launch day' })))],
  });

  expect(await screen.findByRole('heading', { name: 'Launch day' })).toBeInTheDocument();
});
```

It returns Testing Library's render result plus `router`, `queryClient` and a `user` from `userEvent.setup()`.
`@kit/web-testing/jsdom.setup` fills in the browser APIs jsdom lacks (`matchMedia`, `scrollTo`,
`IntersectionObserver`). jsdom specs run isolated (`isolate: true` in `vitest.jsdom.config.ts`), so
Testing Library's `screen`, `userEvent` and its automatic cleanup belong to the file that runs them. A spec that expects an error page
silences the error React logs with `vi.spyOn(console, 'error').mockImplementation(() => undefined)`.

### Rule 8: `#app/` for anything outside the feature folder
`#app/*` is a Node subpath import declared once in `package.json` `"imports"` and pointing at `src/`, so
TypeScript, Vite, Vitest and the SSR build resolve it without a tsconfig `paths` entry or a Vite alias.

```ts
import { API_BASE_URL } from '#app/config';          // outside the feature folder
import { channelQueryOptions } from './channel-queries';    // a sibling
import { WatchStage } from '../components/watch-stage';   // one level up, still the same feature
```

- `./` and at most one `../` for a close sibling; `#app/...` for everything else, specs and `vi.mock`
  paths included. No `src/...` import and no `../../`: two zero-matches rows hold both at 0.
- No extension on any import, `.js` included.
- The target is an array (`./src/*` first, then `*.ts`, `*.tsx`, `*/index.ts`, `*/index.tsx`) because Vite
  reads only the first entry and probes extensions itself, while TypeScript probes nothing and walks the list.
  Keep the order when you touch it.
- Not `#/`: TypeScript 5.9 refused a specifier starting with `#/` when ticket 91 picked `#app/`. TypeScript 6
  accepts it; renaming the alias is a change of its own.

### Rule 9: The API in a spec is MSW, typed by the contracts
Every web spec runs with the MSW server from `@vp/web-testing` (installed by its `api-server.setup`). A
handler is built from the `@vp/api-contracts` endpoint the app calls, at the local API base URL this app
defaults to (`mockEndpoint` and `api` from `@vp/web-testing`), so a body the contract does not return, or a
param it does not declare, fails the typecheck:

```ts
import { getVideo } from '@vp/api-contracts';
import { ErrorCodes } from '@vp/errors';
import { problemReply } from '@vp/web-testing';
import { serverRender } from '@vp/web-testing/server';
import { HttpResponse } from 'msw';

const answered = mockEndpoint(getVideo, ({ params }) => HttpResponse.json(video({ id: params.id })));
const failed = mockEndpoint(getVideo, () => problemReply(ErrorCodes.INTERNAL));

await serverRender(getRouter, `/watch/${VIDEO_ID}`, { handlers: [answered] });
await renderPage(<Page />, AppProviders, { handlers: [failed] });
```

- `handlers` on `renderRoute`, `serverRender` and `renderPage` (or `apiServer.use(...)`) lasts one test;
  handlers reset after each.
- A request no handler answers never leaves the process: MSW answers it with a 500 and the test that made it
  fails after it ends, naming the request and the test. One that lands after the file's last test fails the
  file.
- `problemReply(code)` is the RFC 9457 body at the status the API reports that code as; pass a status to
  override it.

### Rule 10: A page ticket adds its browser flows to `e2e/`
`e2e/` is the Playwright suite (Chromium, headless). `playwright.config.ts` is `clientAppPlaywrightConfig`
from `tests/playwright/config.ts`, which starts two servers: the stack (`tests/e2e/web-stack.ts`, the
in-process API, workers and mock S3 that `make e2e` also runs) and this app, built into `e2e/dist`. Ports
count up from `E2E_PORT_BASE` (default 5390 here, 5400 for the studio: the app +1, stack +2, API +3, S3 +4);
give each checkout running a suite at once its own base. The stack seeds before it answers: a
READY public video (`stack.videos.watchable`), a READY video titled and described with every XSS payload
(`canvas`), a READY video of fifteen seconds that can take a clip (`clippable`: the others last two), and a private draft (`draft`), every title suffixed per run. `E2E_API_URL=http://localhost:3000`
points the same specs at `make up api worker` and serves the app on 5173, the origin the compose API allows
(leave the `web` container down: it holds 5173).

- A page ticket adds `e2e/<page>.test.ts` for the flows it builds, and replaces any flow spec it makes obsolete.
- Import `test` and `expect` from `tests/playwright/fixtures.ts`: it hands a spec the seeded `stack`,
  `signIn(persona)` (the persona's token in the httpOnly session cookie), `api(persona)` for direct API calls, and fails any test
  whose page asked a host other than this machine. The headers and XSS suites are written once there
  (`tests/playwright/security/`) and each app's `e2e/security/` points them at its own pages.
- `playwright.config.ts` serves the studio `alongside` (port base +5, `alongsideUrl` in a spec), so
  `e2e/session.test.ts` proves one session across both origins: signed in on web is signed in on the studio, and
  signing out of either signs out of both.
- Seed what a flow reads in `web-stack.ts`, before the stack answers. A spec that mutates a seeded video
  races the specs that read it, and the feed is cached for 30 s.
- Find a seeded video by its id (`videoCard(page, id)` in `e2e/video-card.ts`), never by its title: a compose
  database keeps the rows of every earlier run. The upload flow is the studio's; browse and watch are here.
- A page that renders user text (a comment, a channel name) adds a case to `e2e/security/xss.test.ts` over
  a seeded row carrying `HOSTILE_TEXT`; a new creator or admin endpoint adds a row to
  `privilege-escalation.test.ts`.

The server's security headers come from `securityHeadersMiddleware` (`@kit/security-headers`), which
`src/start.ts` mounts: it makes a nonce per request, sets the CSP (`script-src 'nonce-…' 'strict-dynamic'`, `worker-src 'self'`),
and `getRouter` reads it through `requestNonce()` so every script Start renders carries it. An inline script
of your own takes `nonce={requestNonce()}`, or the browser refuses it.

---

## 4. Local commands

```bash
pnpm --filter @vp/web dev         # Vite dev server with HMR on http://localhost:5173; root `pnpm dev` starts it too
pnpm --filter @vp/web build       # dist/client and dist/server; regenerates src/routeTree.gen.ts
pnpm --filter @vp/web start       # serves the build on http://localhost:5173
pnpm --filter @vp/web test
pnpm --filter @vp/web typecheck   # tsconfig.json (the app), tsconfig.spec.json (specs and vite.config.ts), tsconfig.e2e.json
pnpm --filter @vp/web test:e2e    # the Playwright suite; `make e2e-web` is the same
```

The dev server and `start` use port 5173. `VITE_API_BASE_URL` (or `SSR_API_BASE_URL` at runtime) moves the
API the app's server calls from `http://localhost:3000`; the browser only ever calls this origin. After adding, renaming or deleting a route file, run the dev
server or `build` and commit the regenerated `src/routeTree.gen.ts`; CI fails when it is stale.

---

## 5. Also read

- [packages/AGENTS.md](../../../packages/AGENTS.md) — tiers, layers and what `apps/client/web` may depend on
- [ARCHITECTURE.md](../../../ARCHITECTURE.md) — Invariant 5, the tier boundary
- [docs/standards/testing.md](../../../docs/standards/testing.md)
- The TanStack skills shipped in `node_modules/@tanstack/*/skills/` match the installed versions; read them
  before reaching for an API from memory.
- [docs/state-machines.md](../../../docs/state-machines.md) - a status, phase or mode with legal moves is a `*.machine.ts` table; small client flags are exempt
