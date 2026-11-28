# SectionPreview

One section of a channel page as the page draws it: its title and subtitle, its layout and its density, with placeholders where the items go ([121](../../../tickets/121-channel-page-builder.md)). It sits in `SectionEditorCard` so a change to a source, a sort or a layout shows before anyone else sees it. It lives in `apps/client/studio/src/components/page-builder/section-preview/` ([README](README.md)).

## Anatomy

| Part | Notes |
|---|---|
| Header | `ContentSection.Title` and `Subtitle` from the section's presentation; an untitled section reads "Untitled section" |
| Content section | `ContentSection` in the section's layout (shelf, grid with its columns, list, hero, masonry), a `Skeleton` tile per item up to six |
| Text, links, featured channels | the body text, the link labels, or the number of featured channels |

## Props

```ts
interface SectionPreviewProps extends ComponentPropsWithRef<'div'> {
  section: LayoutSection;
}
```

The preview draws no real items: the full page is the preview pane's iframe over web's own page.

## States

| State | What changes |
|---|---|
| Content | one tile per item, at most six, in the chosen layout and density |
| Rich text, links, featured channels | their own body, in a list layout |

## Accessibility

The title is an `h2` named by the section; the tiles are `aria-hidden` placeholders.
