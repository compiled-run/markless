# select — implementation notes

Research: `goals/headless-components/notes/research-select.md`.
QDS source read as structural truth: `~/dev/open-source/qwik-design-system/libs/components/src/select/`.

## Shape

Eight parts, the QDS folder listing exactly: `select.root`, `.label`, `.trigger`,
`.content`, `.item`, `.itemlabel`, `.itemindicator`, `.field`. QDS's own
lowercase compound spelling, forced because a JSX member tag cannot carry a
hyphen.

One widget family, `selectState`, rooted by `select.root`: `value`, `open`,
`disabled`, `required`, `name`, the two typeahead cells, the `labelEl` and
`contentEl` handles, the consumer's `onChange` and `onOpenChange`, and
`choose()` / `setOpen()`. It is exported as `state` beside the parts, per the
owner's namespace ruling.

`selectItemState` is a second subtree-scoped family rooted by each `select.item`,
holding that option's `value` and `disabled`. It is exported as `itemstate` for
a consumer whose own part sits inside an option, matching radio group.

**The typeahead buffer is two graph cells and a `Date.now()` comparison.** QDS
holds two class instances here — `SelectNavigation` (five memo fields over four
parallel arrays) and `SelectTypeahead` (a search string plus a live `setTimeout`
handle). Neither is needed and neither would be allowed: the landed
`MARKLESS_SHARED_FACTORY_CLASS_INSTANCE` diagnostic refuses a class instance on
a `shared()` factory. `search` plus `searchAt` replaces the timer, and every
navigation question is answered from the options themselves, so there is
no item registry in this family at all.

**This family makes no DOM query.** Nothing in it calls `querySelector`,
`querySelectorAll`, or `closest`. Every element a handler touches arrives as an
`element()` handle read off the handler's own widget instance: `contentEl` and
`triggerEl` for the listbox and the combobox, and `optionEls` — one array-typed
handle bound on every option — for the walk. `element-reach.ts` existed only to
hold the queries and is gone; what is left is `option-focus.ts`, plain functions
handed the options and asked to move the focus among them. The section "What a
handler cannot reach" records both walls and the dates they closed.

## Deviations from QDS, and the constraint that forced each

1. **`aria-labelledby` on the trigger names the label part only.** QDS writes a
   two-id list, `"{label} {trigger}"`, including a label id that may not exist.
   A handle list in an IDREF position is `MARKLESS_ELEMENT_HANDLE_IDREF_COMPOSITE`,
   so the trigger names one handle — the one `select.label` binds. That is also
   the APG select-only example's own shape, and it removes the dangling
   reference a select written without a label part would carry.
2. **`value` is required on `select.item`.** QDS falls back to `value ?? String(index)`
   from a construction-order counter. Markless seeds are order-independent and
   the owner ruled out a runtime creation-order counter, so an option is named
   by its value and nothing counts positions. Same ruling as tabs, radio group
   and otp.
3. **No `multiple`.** Research §9 question 3, recommended "later": it is the one
   prop that turns `value` into a union and doubles the keyboard table. Six of
   seven surveyed libraries carry it, so this is a scope decision, not a
   capability one.
4. **No `displayValue`, and no `value` part to replace it.** See below.
5. **`select.field` carries the chosen value, not the whole option list.** QDS
   rebuilds a `<select>` with an `<option>` per registered item. There is no item
   registry here, and none is needed: a single-option `<select>` submits the same
   name/value pair, which is what `only the chosen option appears in what the form
   submits` proves. The empty value submits as `{"plan":""}`, which is what a
   native `<select>` with no choice does.
6. **No `ui-highlighted`.** QDS tracks a `highlightedIndex` cell and reflects it.
   This family roves real DOM focus, so `:focus` is the highlight and a consumer
   styles it with the platform's own selector. The pointer moves the same focus
   (see "Pointer" below), so `:focus` is the one highlight for the mouse too, and a
   `:hover` rule on the options draws a second one.
7. **`{...rest}` is spread first**, so a consumer cannot silently overwrite the
   ARIA state. QDS spreads it last on several parts. Same call tabs made.

## Roving DOM focus, not aria-activedescendant

Research §9 question 1 recommended roving, matching QDS, Radix, Kobalte and
Bits. The compiler settles it outright:
`packages/compiler/src/passes/semantic-graph/idref-attributes.ts` leaves
`aria-activedescendant` out of `IDREF_ATTRIBUTES` deliberately, because it names
one row of a live collection. So the activedescendant model is not expressible
today and roving is the only model this family could ship.

Inside a `toolbar.root` the trigger registers as one of the bar's stops and hands
its tabindex to the bar, while keeping its own keyboard: ArrowDown still opens the
listbox, so a vertical bar must put the select last (`toolbar/note.md`).

## The `displayValue` claim, measured — and disproved

Research §7 predicted that because the popup is never unmounted, the option list
is in the DOM at first paint, so the trigger could show a preselected value's
**label text** without QDS's `displayValue` prop.

It cannot, and the reason is not about mounting. QDS's folder listing has no
`value` part, so the trigger's words are consumer-authored in QDS too; QDS
reaches the label through its item registry (`itemLabelText`, read by
`getSelectedLabels`). This family has no registry by design, and a consumer
`computed()` cannot query the DOM, so nothing maps a value back to its option's
label. `prefilled.tsui` therefore authors the trigger's text directly, which is
the honest shape. Restoring the QDS behaviour needs either a value-to-label
registry or a `select.value` part that reads the chosen option — neither is in
the QDS part list, so both are owner decisions rather than an implementation
gap.

## What the compiler forced — measured on this tip

Everything below was measured by running the suite, not assumed.

1. **A module-scope helper returning an array is refused.** Research §6d
   sanctioned one pure module-scope helper (`matchOption`) on the strength of the
   f18b6c23 declaration-carry commit. Written that way, the module fails with
   `MARKLESS_STATE_HELPER_RETURN_UNSUPPORTED`: *"Cannot connect helper
   'enabledOptions' return value to graph state. This slice supports returning
   one state() or computed() binding directly."* A same-module function called
   from a component body is read as a state helper regardless of what it
   returns. Both DOM walks are therefore written out in each handler that needs
   them, which is what the twelve shipped families already do.
2. **A two-parameter shared method aborts the handler.** `select.typed(search, now)`
   compiled with no diagnostic and then silently killed the rest of the handler:
   the popup never opened and the roving focus never moved (7 red rows). The
   otp note records a **one**-parameter method working, so the boundary is
   arity, not parameters as such. Rewritten as two cell assignments in the
   handler (`select.search = search; select.searchAt = now;`), the same rows are
   green. This is the sharpest finding in the unit and it narrows the
   parameterised-method capability the research leaned on.

   **Re-anchored 2026-08-23 — counter-measured, and the arity rule does not
   hold.** The combobox family ships `choose(next: string, label: string)`, a
   shared method of arity two called from two handlers, and the handler runs to
   completion: `packages/headless/components/src/combobox/combobox.tsui:76`
   declares it, `combobox.tsui:223` and `:438` call it, and
   `packages/headless/components/src/combobox/note.md:165-167` records the
   measurement as that unit's own counter-measurement of this line (board unit
   `U275-combobox-family` receipt). The measurement above is kept as history: it
   was real on the older tip it was taken on, and what changed underneath it was
   not re-measured here. What is now unsupported is the *rule* it was read as —
   "arity two aborts the handler" — not the red rows it recorded.

   **Available, not done:** `select.tsui:164-165` carries the comment *"Two cell
   assignments rather than one method taking both: a shared method of arity two
   aborts the handler. See note.md."* On the counter-measurement above, that
   workaround could collapse into one `select.typed(search, now)` method and the
   comment could go. **The code is deliberately untouched by this re-anchor** —
   changing it is a behaviour change owed a suite run, not a note edit. Recorded
   here so whoever picks it up knows the constraint that forced the shape is the
   thing in doubt.
3. **A `computed()` read from a handler body does not guard.** `select.item`'s
   click rule was written `if (locked !== true)` over a
   `computed(() => item.disabled || select.disabled)`. The guard let a disabled
   option be chosen in both CSR and SSR. Reading the two state cells instead
   (`item.disabled !== true && select.disabled !== true`) fixes it. The same
   computed is correct in every *render* position on the same element —
   `aria-disabled` and `ui-disabled` are right — so this is specifically the
   handler-body read path.
4. **`preventDefault()` from a deferred handler cannot suppress the native
   click.** Enter and Space on the trigger were in the prevented key set and
   still produced a click, so the key rule opened the popup and the click
   toggled it straight back shut. They are now absent from both the prevented
   set and the opening set: the button's own activation opens the popup, and the
   key rule only lands the roving focus. What a person experiences is unchanged.
5. **Focus into a freshly opened listbox used to need more than one frame.** The
   listbox is `hidden` until the open cell reaches the DOM, and nothing inside a
   hidden subtree can take focus, so the landing was retried per frame. That
   retry is gone: the runtime now holds a focus the browser refused inside a
   dispatch and replays it once that dispatch's write has committed, and
   `focusOpeningOption` just calls `focus()`. One row does not survive the
   change — see the pin on `CSR: Enter and Space open the popup and land on the
   first option`, where the opening write lands in the button's own click, a
   dispatch later than the keydown that asks for the landing.

## What a handler cannot reach — measured on this tip

The owner's order is that no part of the library selects DOM nodes: references
and id lifetimes go through markless primitives. Select nearly meets it now: one
wall is left, and it is the walk over the options. Everything below was measured
here by writing the primitive-based shape and running the suite.

**1. A handle read in a handler answers for one widget on the page, not for the
handler's own widget. — CLOSED 2026-08-23.**

*Both halves are fixed and the four-site conversion is landed: `select.contentEl`
and `select.triggerEl` are read straight from the handler that needs them, the
family's suite is 54/54 with two selects on one page, and
`packages/vitest-browser/browser/shared/handle-instance.test.ts` stays 9/9. The history
below is kept because the last cause was not where two rounds of measurement
expected it.*

The original wall was that an `element()` handle resolved in `el=` and in an
IDREF attribute but read as `undefined` from a handler body, silently, with no
diagnostic. Measured then: the trigger's key rule was written
`const list = select.contentEl;` and gated on `list !== undefined`. Eighteen rows
went red, including `Alt+ArrowDown`, which only calls `setOpen(true)` and never
touches the list. Dropping that one guard turned `Alt+ArrowDown` green again, so
the guard — not the handler — was what failed: the handle read `undefined`.

That half is closed. `element() handles resolve as values in handlers` landed on
this branch, witnessed by `packages/compiler/test/element-handle-values.test.ts`,
and shared-instance members are included: `focusOpeningOption(select.contentEl,
search, isFromEnd)` and `select.triggerEl?.focus()` both compile with no
diagnostic and emit `context.getElementHandle("shared:…/element:contentEl")`.

What the read did not do, before the per-instance keying landed, is answer per
widget instance.
`ProtocolViewPayload['elementHandles']` records `{hostNodeId, handleId, name}`,
and the `handleId` of a subtree-scoped handle is one module-level string shared by
every instance of that widget. `materializeElementHandles`
(`packages/web/src/resume-locators.ts`) files those records in a flat
`byHandleId` map, which `resume-events.ts` hands to event symbols as
`getElementHandle`. Last registration wins, so every handler on the page — in
whichever widget — is given that one element. An IDREF position is unaffected,
because the id is minted on the element itself: that is why
`aria-controls={select.contentEl}` has always named the right listbox.

Measured 2026-08-23, writing the whole four-site conversion this family wants
(the listbox read off `select.contentEl`, the trigger focused off a new
`select.triggerEl` bound with `el=`): 54 browser rows, 53 green, with `CSR: the
arrow walk skips an option nobody may choose` red. Its scenario,
`unavailable-options.tsui`, is the only keyboard scenario carrying two selects,
and the walking one is first of the two. Focus never left the trigger, because
`focusOpeningOption` was handed the *second* select's `hidden` listbox and
nothing in a hidden subtree can take focus. Moving the locked select ahead of the
walking one — the same handler code, only the registration order changed —
returned all 54. That is the flat map, not the walk.

**Re-measured 2026-08-23 against the landed per-instance fix, and it is still one
row red — for a new reason.** `subtree-scoped element() handle reads resolve per
instance` (`packages/web/src/fns/instance-scope.ts` qualifying a subtree-scoped
handle id with the rendered widget's root path, `resume-locators.ts` filing per
key and refusing an ambiguous one) is on this tip, and its own suite,
`packages/vitest-browser/browser/shared/handle-instance.test.ts`, is 9/9 here. The
family's suite is 54/54 before the conversion. With the conversion re-applied
exactly as written above: 53 green, the same row red, and the wrong element is
gone — the read now throws
`MARKLESS_ELEMENT_HANDLE_INSTANCE_AMBIGUOUS`, *"Element handle
`shared:…/select.tsui#selectState/element:contentEl` is registered by 2 rendered
widgets on this page, and the reading handler named no instance."* The throw is
the fix working as designed: the fallback to the module-level id is refused
rather than answered with whichever widget registered last.

What was ruled out, each by its own run:

- **Not the member-tag spelling.** The same two-select page written with direct
  component tags (`<SelectRoot>`, `<SelectTrigger>`, `<SelectContent>`) instead
  of `select.root` and friends throws identically.
- **Not the nested widget.** Replacing every `select.item` — each of which roots
  a `selectItemState` instance of its own — with a plain
  `<div role="option" tabindex={-1}>` throws identically.
- **Not a sibling-part read.** The narrower conversion, where only
  `select.content`'s own key handler reads `select.contentEl` — the handle that
  same part binds with `el=` — and the trigger keeps its DOM hop, throws from
  `symbol:2`, the content's handler. A handler on the very element that binds the
  handle names no instance either.

**The cause, found 2026-08-23 by logging both halves of the key on the same
run.** Neither half was losing the path. The registration was already right:
instrumenting `materializeElementHandles` on the two-select page shows six
records filed under exactly the keys the design wants —
`c0:shared:…/element:contentEl` for the first select and
`c13:shared:…/element:contentEl` for the second, each beside the module-level id
and the handle's name. The reading half never ran at all: not one call reached
`marklessInstanceScopedElementHandle`.

The reason is the kind of symbol select's handlers compile to. The passing
fixture's trigger handler is loaded as `c0:p2:symbol:0` — its id carries the
instance path, so `marklessInstanceScopedLoadSymbol` scopes its handle reads
before the body runs. Select's trigger handler is loaded as
`bound:symbol%3A1:component-edge%3A2`: a BOUND symbol, minted per component edge
because the part forwards a consumer callback (`onKeydown?.(event)`), and a bound
symbol's id names only that edge — it carries no instance path for anything to
read. `resume-events.ts` already knew this for the graph and answered it with
`marklessRecordRowScope` plus `marklessRowScopedGraph`; the element handles were
simply not given the same treatment, so the read fell through to the flat
module-level key that both selects had filed, and the registry refused it.

That is why the three eliminations above all threw identically: none of them
changed whether the handler's symbol was bound. The barrel was never the
divergence either — the passing fixture imports its parts cross-module too.

**What landed** (`packages/web/src/resume-locators.ts`,
`packages/web/src/resume-events.ts`, `packages/web/src/resume-types.ts`): the
handle registry now also answers "which rendered widget does this host sit in",
by reading the widget-root path off the qualified handles that host itself
registered, and the bound-symbol dispatch path scopes `getElementHandle` with
that answer the same way it already scopes the graph. One host cannot sit in two
instances of the same widget, so the answer is exact rather than a guess; a host
two roots somehow claimed answers nothing, and a handler on a part that binds no
handle of its own still falls through to the loud refusal. Fail-closed is intact:
`MARKLESS_ELEMENT_HANDLE_INSTANCE_AMBIGUOUS` still throws for a read no instance
can name.

The other half of the older wall still stands beside it: `attach={(host) => ...}`
is the only primitive handed a live element, and it cannot pass one on. Writing
it to a plain instance field is `MARKLESS_SHARED_SEED_UNKNOWN_FIELD` ("declares
no graph field named 'triggerNode'"). Declaring that field with `state()` instead
clears that diagnostic and hits
`MARKLESS_SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE`: the emitted behavior module
still names the shared binding, because a behavior is compiled into a module of
its own and no graph write is lowered into it. So a behavior can touch its own
host element and nothing else. Nothing in this family needs it now.

The conversion this bought, all four sites: the trigger's key rule hands
`select.contentEl` to `focusOpeningOption`, the listbox's key rule hands the same
handle to `focusMatchingOption` and `focusNeighbourOption`, and `Escape`, `Enter`
and `Space` hand focus back with `select.triggerEl?.focus()` instead of finding
the combobox by its `aria-controls` id. `select.triggerEl` is a new handle on the
shared factory, bound with `el=` on the trigger — the anchor-positioning work
wants it anyway. The same four sites are waiting in radio group, tree and navbar.
The two that walk the options were wall 2, and are now converted too: they take
`select.optionEls`, the array-typed handle bound on every option.

**2. Nothing yields the rows of a repeated part in order. — CLOSED 2026-08-23
(behaviour; one type-surface gap named below).**

*Closed by array-typed `element()` handles, the capability the goal card calls
C-prime, witnessed by `packages/vitest-browser/browser/elements/array-element-handles.test.ts`
and `packages/compiler/test/array-element-handles.test.ts`. The conversion is
landed: `optionEls` is declared `element<HTMLDivElement[]>()` on the shared
factory, bound `el={select.optionEls}` on `select.item`, and read by all four
walk sites. The history below is kept because the shape that closed it is not
the shape this note asked for.*

The wall was that the arrow walk and the typeahead need the options under one
listbox, in the order a person walks them, with the disabled ones left out, and
no primitive produced that collection. A registry the items fill from their own
bodies was never an answer: seeds are order-independent, a resumed page never
re-runs those bodies, and a keyed `@for` can reorder rows after they registered.

What closed it is not the `collection()` primitive this note asked for. It is
`element()` itself, widened: an array TYPE ARGUMENT declares the handle plural,
the same `el=` binding is then allowed on many elements, and a handler reading it
is answered with the live elements as a plain array in document order. Nothing
new to learn, and the ordering problem this note raised is answered at the
source — the read walks the document rather than a filed list, so a reorder or a
removal is already accounted for by the next read rather than needing to be
tracked.

Measured here on 2026-08-23, the whole conversion applied: the family's browser
suite runs 53 of 54, and the one red is `CSR: options from a keyed loop each get
their own instance`, which is red at this tip **before** the conversion and red
at `7942701e` before the capability merged — it is a keyed-repeat widget-instance
defect, not a walk defect, and no row it owns is one this unit touched. Every
walking row is green, including the two-select page and the looped listbox. The
screen-reader lane is unchanged at 106 passed / 7 expected fail / 4 skipped.

**The gap that stops it shipping: the capability has no type surface.** The
runtime and the compiler both take the array type argument, but the workspace
typecheck refuses the source that writes it, in two places, neither of them in
this family:

- `packages/core/src/framework-api.ts` — `element<T extends Element = Element>()`
  and `ElementHandle<T extends Element>`. `HTMLDivElement[]` does not satisfy
  `Element`, so the declaration is `TS2344`.
- `packages/compiler/src/markless-tsrx.d.ts` — `el?: E | undefined` on
  `Markless.Attributes`. Binding a plural handle on a `<div>` is `TS2322`.

The capability's own witnesses do not catch this because they live under
`packages/vitest-browser/browser/`, and the root `tsconfig.json` includes only
`packages/*/src/**`. This family is inside the typechecked set, so it is the
first consumer to meet the gap.

The prerequisite this wall also carried is now within reach:
`idref-attributes.ts` names an ordered collection as what
`aria-activedescendant` needs before it can join `IDREF_ATTRIBUTES`, which says
in as many words that the attribute "names one row of a live collection".

**3. A widget-root element honours only its first handler. — CLOSED 2026-08-23
(defect 57, non-reproducing).**

*Re-measured 2026-08-23 by the headless-pilot board, unit
`U211-widget-root-handler-wake`: a widget-root element runs both its handlers, in
CSR and after resume, at two nesting depths. It was fixed collaterally by
`handler callbacks route shared-instance writes` (commit `7d009f8f`, defect 66),
which is on this tip and postdates the measurement below. The shipped code here
is unchanged: the key rule is still on `select.content`, because moving it was
never re-tried after that landing. Whoever tries the move next should know what
U211 did reproduce, and what still constrains it — defect 67: only the innermost
element on a bubble path is resumed, so a `keydown` on `select.item` would drop
`select.content`'s same-event handler for the same key. Its fix is in flight as
board unit `U232-bubble-path-dispatch`. That constraint follows from U211's
reproduction, not from a measurement in this family. The history below is kept
because it is what the family was designed around.*

The measurement that opened it: `select.item` is a widget root and already
carries `onClick`. Moving the listbox
key rule onto it — which would have let each option answer for itself instead of
being found by a walk — compiled clean and did nothing: twelve rows red, with
`symbol:3` recorded as *running* in the debug log while even its pure-state
branches (`Tab` committing through `select.choose`) had no effect. Reordering the
branches and moving every DOM call out of the handler changed nothing. The key
rule therefore stays on `select.content`, which is where it works. Worth a
separate charter: the failure is silent, and a consumer adding a second handler
to any widget-root part would hit it the same way.

## Keyboard model

Collapsed, on the trigger: `ArrowDown`/`Home` open on the first enabled option,
`ArrowUp`/`End` open on the last, `Enter`/`Space` open through the native click
and land on the first, `Alt+ArrowDown` opens and leaves focus on the combobox,
and a printable character opens on the first option whose text starts with the
buffer. A chosen option always wins over the first/last default, which is QDS's
`getInitialHighlightIndex` rule.

Open, on the listbox: `ArrowDown`/`ArrowUp` move the roving focus one enabled
option and stop at the ends (a select's list has a top and a bottom; unlike a
radio group it does not wrap). `Home`/`End` are absolute moves in the same walk.
A printable character moves the focus. `Enter`/`Space` commit and close and hand
focus back to the trigger. `Escape` closes, leaves the value untouched, and hands
focus back. `Tab` closes without choosing and keeps its native move — the Radix
and React Aria rule, an owner ruling against the APG's commit-on-Tab. A press
outside the open list closes it and moves no focus: the listbox carries the
`overlay` mark and reads the stack's `dismiss` report, with the same grace window
combobox uses so the trigger's own press does not close and re-open.

**Moving the highlight is never choosing.** That is the rule separating this
family from radio group, where the APG says an arrow always chooses, and it is
the row most likely to be got backwards by whoever writes both families in the
same week. `select.browser.ts` and `select.sr.ts` each carry it, the second as a
negative proof that the word "selected" is *absent* from the announcement.

Commit-by-key goes through the option's own click rule (`option.click()`) rather
than duplicating the value read. That keeps one place in the family where a
value is taken, and it is also why no option carries its value in a DOM
attribute — the owner's ruling forbids `data-*`, and nothing needs it.

Typeahead matches the option's own words with any `aria-hidden` subtree left
out, so an indicator reading "Chosen" is never typeable. QDS's all-same-character
cycling rule (type "a" repeatedly to walk the options starting with "a") is not
carried; research §9 question 4 kept v1 on plain prefix matching.

## Pointer

Added 2026-12-15; the library survey is in `research.md` "Pointer highlight".
`select.content` listens to `pointermove` and `pointerout`, which bubble from the
options: on each option instead, the two handlers cost a resolver loader entry per
option, since each forwards the consumer's own callback (measured on the docs
playgrounds, which render about fifteen options per control panel). A move with real
movement, not from touch, onto an option a person may choose focuses that option.
Leaving the focused option for anything but another choosable option focuses the
listbox, which carries `tabindex="-1"` so it can, and no option is highlighted.
Before this, nothing listened to the pointer, so `:hover` and `:focus` were two
highlights.

A move to where the last move over an option was (`pointerX`, `pointerY`) is
ignored, because WebKit sends one when the list scrolls under a still pointer;
without that check a keyboard walk past the pointer snaps back to the option
under it. It compares positions rather than reading `movementX`/`movementY`
because a phone's native host carries no movement fields and the native lowering
refuses a handler that reads them (measured: the select phone rung and the
yardstick settings page). The menu and combobox families use the same check.

## Rows this family does not carry

- **A widget-root part inside a flipping `@if` arm is refused** with
  `MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED`, so "this option appears when a
  checkbox is on" — an everyday form — is a framework wall.
  `optional-option.tsui` decides its arm from a module constant, the same shape
  otp's `armed-length.tsui` and tabs' `arm-tabs.tsui` settled on, and this note
  carries the verdict instead of a red row.
- **`@if` and `@for` cannot be direct children of a component tag**
  (`MARKLESS_PARSE_ERROR`), so both `options-from-data.tsui` and
  `optional-option.tsui` wrap their arm in a `<div role="presentation">` inside
  `select.content`. Presentational children are re-parented in the accessibility
  tree, so the listbox still owns its options; the reader rows prove it.

## What the loop proved

Research §9 question 5 called a `select.item` inside a keyed `@for` the
highest-value spike of the tranche, unproven for any family: otp proved a *part*
survives a repeat, but a `select.item` roots its own widget instance, which is
the untested combination. **It works.** `options-from-data.tsui` renders three
options from data, each gets its own instance, choosing lands in exactly one
row, and the arrow walk moves between them — green in the browser suite with no
pin. That closes the open question the research left for this family.

## The screen-reader lane, and one thing it needs from outside this folder

`select.sr.ts` carries Sequences A–E from research §4c as captured expectations,
plus three rows aria-at's plan has no test for: a disabled option, a whole
disabled select, and the hidden native control staying silent. Every word in it
was read off this reader's own transcript rather than invented — the collapsed
state, for instance, is announced as "not expanded", not "collapsed".

Two honest limits are recorded in the file itself. A reader cannot walk into a
`hidden` listbox, so every row that reads an option needs a scenario handed over
open (`open-list.tsui`, `long-open-list.tsui`, and the first select in
`unavailable-options.tsui`). And aria-at's "13 options" set-size assertion has no
equivalent announcement in a virtual reader, so it is carried as reaching all
thirteen names in authored order.

The five words this family needs — `combobox`, `listbox`, `option`, `selected`,
`notSelected` — are not in `test-support/driver.ts`'s shared `Vocabulary`, which
is outside this unit's file contract. They live in a local table in
`select.sr.ts` with the same verified/unverified marking `vocabularies.ts` uses.
Promoting them into the shared table, so `Conveys` can name them like every
other role, is a follow-up.

**The lane needs `fileParallelism: false`.** Measured three ways on this tip:

| Run | Result |
| --- | --- |
| `select.sr.ts` alone | 10 passed |
| whole lane, parallel, without `src/select/**` | 79 passed, 0 failed |
| whole lane, parallel, with select | 3 failed (pagination, tabs, collapsible) |
| whole lane, `--no-file-parallelism` | 89 passed, 0 failed |

The three reds are in families this unit never touched, they are poll timeouts
at 1.7–2.0s, and they disappear when the lane runs serially. This is the same
effect `packages/headless/components/vitest.config.ts` already pins for the
browser project, in a comment quoting its own measurement (p99 gesture latency
1230ms parallel vs 363ms serial, and serial being *faster* overall). The
screen-reader config never got that line, and the eleventh file is what pushed
the lane over. The fix is one line in
`packages/headless/components/test-support/vitest.config.ts`, which is outside
this unit's contract.

## Not wired into the barrel

`src/index.ts` does not carry `select` yet, and neither does the package's
`exports` map, so the scenarios import `../index.ts` directly. Both are the PM's
to wire at fan-in.
