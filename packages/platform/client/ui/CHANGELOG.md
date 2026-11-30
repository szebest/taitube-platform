# Changelog

## 0.6.0

- `DialogContent`, `DrawerContent` and `ResponsiveModal.Content` take `container`, the element their portal mounts in, so a modal opened inside a fullscreen element shows.

## 0.5.0

- `./contract` exports `describeAppearanceRegistryContract`, `AppearanceRegistrySubject` and `MakeAppearanceRegistry`; vitest is a peer.

## 0.4.0

- `DateTimePicker`: the browser's date and time boxes side by side over one local `YYYY-MM-DDTHH:mm` string, each box named by a prop.

## 0.3.0

- Breaking: `UI_COPY_KEYS` (and so `UiCopy`) holds only the 45 words this package and the other kit packages
  render themselves; the 97 words only an app's own components read are gone, and the app renders them from its
  catalogue.

## 0.2.0

- `ICONS`, the icon ids with the glyph that draws each, is exported, so an app can check its design library
  against what the package draws.
- `InvalidTheme` and `ThemeNotInstalled` take `VALIDATION_FAILED` and `INTERNAL` from `CommonErrorCodes` in
  `@kit/errors`; the package no longer imports the app's error codes. The wire values are unchanged.
- `accountAppearance` and `appearanceFromAccount` speak `AccountAppearance`, the account's shape derived from `AppearancePreference`, and the cookie's defaults and options come from `@kit/appearance`.
- `PlatformIcon` takes a `PlatformIconName` (a vendored brand mark or `website`), and `PLATFORM_ICON_NAMES` lists them; the app's own link platforms must fit it.

## 0.1.1

- No API change: the snapshot is now recorded from this package's own program, so other packages no longer reorder or widen its types.

## 0.1.0

- First release: the public API recorded in api/ui.api.txt.
