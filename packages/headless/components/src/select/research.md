# select — research

The family's first research note (`goals/headless-components/notes/research-select.md`, cited by
`note.md`) is not in this repository. This file holds the research added since.

## Pointer highlight

Researched 2026-12-15 by reading each library's source on its main branch that day: Radix
`packages/react/select/src/select.tsx` and `menu/src/menu.tsx`, Base UI
`packages/react/src/utils/popups/interactions/useListNavigation.ts` and
`select/item/SelectItem.tsx`, Zag (Ark) `packages/machines/select/src/select.connect.ts` and
`select.machine.ts`, React Aria `packages/react-aria/src/listbox/useOption.ts` and
`interactions/useHover.ts`, Headless UI `components/listbox/listbox.tsx` and
`hooks/use-tracked-pointer.ts`.

| | Pointer moves onto an option | Pointer leaves | Disabled option | List scrolls under a still pointer | Touch |
| --- | --- | --- | --- | --- | --- |
| Radix select | `pointermove` focuses it, mouse only | leaving an option focuses the listbox, so no option is highlighted | moving over it clears the highlight | no guard | ignored |
| Base UI select | `mousemove` highlights | leaving for anything but an option clears it and focuses the popup | not excluded | ignores WebKit moves with `movementX` and `movementY` both 0 (Base UI issue 4002: WebKit fires moves as content scrolls under a still pointer) | ignored on leave |
| Ark (Zag) select | `pointermove` highlights, mouse only | clears it (unless `persistFocus`) | ignored | ignores moves while the last input was the keyboard ("keyboard-driven scroll fires pointermove on the item that slid under the cursor") | ignored |
| Headless UI listbox | `pointermove` highlights | clears it, when the pointer set it | ignored | ignores a move whose screen position equals the last one | not filtered |
| React Aria select | hover focuses it, unless focus is keyboard-visible | keeps it | ignored | the keyboard wins until a pointer press | ignored |

Agreement: a move onto an option highlights it, and the previous one loses it (one highlight,
because it is one focus or one cell). Moving never chooses. Touch never highlights. Only real
movement counts. Four of five clear the highlight when the pointer leaves the options; React
Aria keeps it.

What this family does, taken from that:

- `pointermove` (heard on `select.content`, from whichever option it came from) focuses the
  option unless it already holds focus, skipping touch, a
  disabled option, and a move to the place the last move over an option was (Headless UI's
  guard). That covers the WebKit scroll case. Base UI's stateless `movementX`/`movementY` check
  would do too on the web, but a phone's native host carries `clientX`/`clientY` and no
  movement fields, so the native lowering refuses a handler reading them, and the select would
  leave the phone.
- `pointerout` from the focused option to anything that is not an option a person may
  choose focuses the listbox (which carries `tabindex="-1"` for that). No option is highlighted,
  the listbox's key rule still hears the keyboard, and the next arrow starts at the first option.
- When the keyboard and the pointer disagree, the last real input wins: an arrow moves on from
  the option the pointer highlighted, and a resting pointer never takes the highlight back.

The native select is not in the table: its popup is drawn by the operating system, so what it
does differs by platform and is not something a page can read.

Screen readers do not move the pointer, so none of this changes a transcript.
