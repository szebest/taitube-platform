# SectionEditorCard

The frame one section is edited in, inside the page builder's `Drawer` ([121](../../../tickets/121-channel-page-builder.md)): a header, a live preview, and the fields in named groups. It lives in `apps/client/studio/src/components/page-builder/section-editor-card/` ([README](README.md)).

## Anatomy

| Part | Notes |
|---|---|
| `SectionEditorCard.Root` | a `Card` |
| `SectionEditorCard.Header` | the section's name and a `Badge` with its kind (`kind` prop) |
| `SectionEditorCard.Preview` | a bordered region for `SectionPreview` |
| `SectionEditorCard.Group` | a `fieldset` with a legend (`title`): Source, Filters, Sort and layout, Presentation, Visibility; a text, links or featured channels section has Content instead of the first three |

## Props

```ts
interface SectionEditorCardHeaderProps extends ComponentPropsWithRef<'div'> { kind: string }
interface SectionEditorCardGroupProps extends ComponentPropsWithRef<'fieldset'> { title: string }
```

## Smart wrapper

| Wrapper | Feature folder | Props | Hooks |
|---|---|---|---|
| `SectionDrawer` | `features/page-builder/components/` | `section`, `tabs`, `onChange`, `onClose` | `useQuery` for the channel's public playlists in `SourceFields` |

Every field group is a pure edit of the section: `onChange` gets the whole next section, and the page builder replaces it in the draft.

## Accessibility

Each group is a `group` named by its legend, so a screen reader announces "Source" before its fields; the drawer traps focus and Escape closes it.
