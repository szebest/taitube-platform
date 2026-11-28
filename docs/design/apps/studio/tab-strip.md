# TabStrip

The tabs of a channel page in the page builder ([121](../../../tickets/121-channel-page-builder.md)): one is selected, each moves by drag or by keyboard, and a custom one is added. It lives in the studio's kit, `apps/client/studio/src/components/page-builder/tab-strip/` ([README](README.md)).

## Anatomy

```
 [grip] Home   [grip] Videos [Hidden] (eye)   [grip] Episodes (eye)   [grip] About   [ + Add tab ]
```

| Part | Notes |
|---|---|
| `TabStrip.Root` | a horizontal `SortableList`; `ids` is the order, `value` the selected tab, `onValueChange` selects, `onReorder` gets the final order once, on drop |
| `TabStrip.Tab` | the grip (`SortableList.Handle`), a button that selects the tab (`aria-current="page"` when selected), a `Hidden` badge when `hidden`, and the tab's own actions as children |
| `TabStrip.Add` | an outline `Button` with a plus, in its own list item |

## Props

```ts
interface TabStripRootProps extends Omit<ComponentPropsWithRef<'ul'>, 'onReorder'> {
  ids: readonly string[];
  value: string;
  onValueChange: (id: string) => void;
  onReorder: (order: readonly string[]) => void;
}
interface TabStripTabProps { id: string; label: string; hidden?: boolean; children?: ReactNode }
```

## Smart wrapper

| Wrapper | Feature folder | Hooks |
|---|---|---|
| `PageBuilder` | `features/page-builder/components/` | `useDraftEditor`: every change is an edit of the layout document, saved by the publish bar |

The built-in tabs Home and About carry no hide action; a custom tab adds and removes itself in `TabEditor`.

## States

| State | What changes |
|---|---|
| Selected | `bg-accent-soft` and `aria-current="page"` |
| Hidden | the `Hidden` badge; the tab stays in the list and in the document |
| Picked up | the `SortableList` pick-up styling; the live region announces the move |

## Accessibility

A list with a name (`aria-label`). The grip names its tab ("Reorder Videos") and the arrows move it once picked up with Space. Selection is a real button, so nothing relies on drag.
