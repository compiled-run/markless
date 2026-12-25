# agent-chat: log of the T3 Code port

The app is in `apps/agent-chat`: an unofficial Markless client that talks to a T3 Code server with T3 Code's own client packages, vendored.
T3's names, logos and icons stay out of it (`apps/agent-chat/vendor/t3code/TRADEMARK.md`).

## State, 24 December 2026

| | |
|---|---|
| Vendored T3 Code | v0.1.17 (`7d83e0cad`, 19 December) |
| Markless | 0.26.0 from source, plus #1864, #1869, #1876, #1883, #1890, #1891, #1894 and three more from the terminals |
| Works | pairing, projects and threads, starting a thread, a streaming answer, follow-ups, approvals, questions, Stop, permissions, the model picker, the Changes panel, git actions, terminals |
| Missing | adding projects, worktrees, files, settings, search beyond titles, notifications, most shortcuts |

## How to run

```sh
AGENT_CHAT_SERVER=http://127.0.0.1:3773 pnpm --dir apps/agent-chat dev
node apps/agent-chat/journey/web.ts      # starts its own T3 server with the free replay agent; needs ~/src/t3code-v0.1.17 at the vendored commit
node apps/agent-chat/journey/requests.ts # approvals, questions, Stop, Escape and permissions, on its own server too
# The step journeys need a running T3 server on port 3773 with replay threads named "Showcase" and "Command output":
node apps/agent-chat/journey/steps-web.ts --t3 ~/src/t3code-v0.1.17 --base <its base dir> --home <its home>
node apps/agent-chat/journey/steps-web.ts --journey journey/desktop.json --size 1100x760 --t3 ~/src/t3code-v0.1.17 --base <base> --home <home>
```

## Iterations

1. Merged `origin/integration/ready` (308 commits). Only `pnpm-lock.yaml` conflicted. The router now writes its route types under
   `.output`, so `tsconfig.json` names them there. No component had to change; it type-checked and built at once.
2. The journeys still looked for raw markdown (`` `clamp` ``, `## Done`), from before messages rendered it. They now check the rendered text.
3. The first press of Pair was lost on a dev server without a cache; see below.

4. Moved to T3 Code v0.1.17. Its client now needs `gt-i18n` set up (`initializeGT`); without it the connection waits for ever and prints nothing.
   One vendored line is changed, listed in `SOURCE.json` as a source edit.
5. Approvals, questions, Stop and the permissions menu, with `journey/requests.ts`. T3 hides the permissions chip while the mode is the default
   and offers it in its model picker; here it always shows until that picker exists. No replay used so far asks an open question, so a typed
   answer has not been seen working end to end.
6. The web journey asked for "at least three steps" of a growing reply, which depended on how the server groups its text. It now counts the
   pieces the server sends and expects each one on the page.

7. The model picker: agents, search, favourites, effort levels. With the free replay agent no effort level is offered, so that column has only
   been tried with a model that was given levels for the test.

## What it taught about Markless

"Ready" is `origin/integration/ready` at `9ed31dbe8`, "no-silent" is `fix/no-silent-failures` at `3fa6828fb`.

### A handler that checks `event.defaultPrevented` and later calls `event.preventDefault()` never does its work (open)

```tsx
onKeyDown={(event) => {
	if (event.defaultPrevented) return;
	if (event.key !== 'b') return;
	event.preventDefault();
	pick(event.key); // never runs, no error
}}
```

Wrong on ready and no-silent, for `onKeyDown` and `onDocumentKeyDown`. Markless cancels the event early, before the handler's code has
loaded (`packages/web/src/inline/sync-policy-core.ts`), and the handler then reads its own cancel as somebody else's.
Worked around in `components/Composer.tsrx` and `components/QuestionPanel.tsrx`, marked there.

### A list inside a component that is itself a row loses the component's props in its handlers (fixed)

`<Card id={each.id} />` in a `@for`, and in the card `@for (const c of choices) { <button onClick={() => decide(c.key)}>`, with rows added in
the browser: `id` is `undefined` in the handler and a write to the card's own state does not show. In the app the same shape threw
`Unknown async symbol bound:...`. Wrong on ready and no-silent. With the card in an `@if` instead of a list, ready is right and no-silent is not.
Worked around in `lib/requests.ts`: each choice carries its request's id.

Fixed after 0.26.0; see "Lists inside rows" below. The workaround in the approval card is gone.

### `checked={[mode]}` keeps the first `mode` for ever when `mode` is a prop (open)

With state in the array the build refuses it; the check does not count a prop, so nothing is said. A `computed` that returns the array works.
Worked around in `components/AccessPicker.tsrx`.

### Saving a plain `.ts` file breaks the dev page until another file is saved (open)

After saving `lib/requests.ts`, which the store imports, `/` answers 500: `<QuestionPanel>` "has to run" in the composer's `@if (question)`.
Saving the panel, or a restart, brings it back. The build accepts the same code.

### Text and lists in an `@if` inside content the browser draws did not follow their values (fixed on this branch)

A list in a nested `@if` kept its first rows; a component there read another component's values, or threw `Markless DOM update expected graph
node`. Two causes. The first is no-silent's `21ca8fa38`, taken over as it is. The second is new: the lists an inner `@if` wires for itself were
left out of what the outer one brings (`packages/web/src/prerender/evaluator.ts`). Test: `packages/vitest-browser/browser/nested-arm-lists.test.ts`.

### A store shared between pages split in two on navigation (fixed on this branch)

One page was served a store's `computed`, the next was not, and the shapes no longer matched (`MARKLESS_SHARED_SHAPE_MISMATCH`).
Only the state itself is compared now (`packages/web/src/fns/shared-instances.ts`).

### A store's `computed` that only a child's handler reads lost the functions it imports (fixed on this branch)

The server answered `questionStep is not defined`. Test: `packages/vitest-browser/browser/shared-method-other-file.test.ts`.

### `@if (a?.b)` could stay closed (fixed on no-silent, taken over)

`46ffa82f2` of that branch.

### Ordinary store code that the build refuses

`drafts[key]` with a changing key, `let` at the top of a store's file or inside `shared()`, a helper function two methods share, and a method
handed on without calling it. no-silent already allows more of these. Text written as `accessMode(a || b).label` is refused as well; a
`computed` works. An `@if` on a row's value is refused when it holds a component. Each says so clearly at build time.

### The first press can be lost on a dev server without a cache

A package first imported by a handler is unknown to Vite until that handler runs. Vite then prepares it and reloads the page, and
what the visitor typed and pressed is gone. Nothing on the page says so. With `vp dev --force`, pressing Pair lost the press 5 times
of 5. Naming the entries (`optimizeDeps.entries`) and, while Markless is served from source, the router's own three packages fixed
it: 3 of 3 worked. An installed Markless already prepares its own packages (`packages/bundler/src/optimized-deps.ts`); an app's own
packages are not covered. Markless knows every handler's imports at start, so it could name them to Vite itself.

The place that works around it: `optimizeDeps` in `apps/agent-chat/vite.config.ts`.

Neutral example: a page with `<button onClick={async () => { const { format } = await import('./uses-a-package.ts'); label = format(); }}>`
in a new app, first press after `vp dev --force`. Not built yet.

### A list inside a new row stayed empty until the visitor pressed something (fixed on this branch)

When `onIdle` or `attach` starts a page, Markless leaves the code that builds rows until the visitor acts. A write wakes the list it
changes, but a list inside the row that write adds is wired afterwards, and nothing woke it: the row showed, its inner list did not, in
dev and in production builds, with no error. A press fills it. Any page whose data arrives by itself is exposed; here it left replies
without their text when a thread was opened by its address.

Neutral example and test: `packages/vitest-browser/browser/on-idle/idle-nested-list.tsrx`. Fix: `packages/web/src/resume-keyed-repeats.ts`,
where a list in a row the browser just built no longer waits. Released 0.25.0 was not tried.

### A new list row put a whole shared store back to its starting values (fixed on this branch)

Opening a thread that already waited for an approval left an empty page: no sidebar, no title, no approval, and nothing in the console.

```tsx
export const orders = shared(() => {
	let box = state({ status: 'idle', list: NO_ORDERS }); // NO_ORDERS is imported
	...
@for (const order of o.box.list; key order.id) {
	<li><OrderCard id={order.id} /></li> // OrderCard calls orders() too
}
```

The browser drew the row, ran the store's starting value again for it, and wrote the result over the live store. With only plain values in
`state({...})` it wrote the live value back, so nothing showed; one imported constant was enough to lose everything. A row no longer writes a
cell the whole page shares (`packages/web/src/fns/row-component-mint.ts`), and it is drawn from the live value (`prerender/evaluator.ts`).
Tests: `packages/router/test/vite/shared-navigation.test.ts` (page `/orders`) and `packages/web/test/prerender-shared-page-cell.test.ts`.

### A widget's callback in an `@if` ran another component's handler (fixed on this branch)

```tsx
@if (access !== DEFAULT) {
	<AccessPicker mode={access} /> // inside: <menu.root onOpenChange={() => ...}>
}
```

With this `@if` in a component the page composes, opening the menu ran handler number 1 of the composer instead of number 1 of the picker:
its Escape handler, which threw `context.event.__mGo is not a function`. The picker never heard that its menu opened or closed. An arm the
browser draws spelled the callback from its own component and left out where that component stands on the page. Directly in a page that
place is empty, so it worked there. Fix: `packages/web/src/fns/instance-scope.ts`, `prerender/evaluator.ts`.
Test: `packages/vitest-browser/browser/arm-widget-callback-slot`. The journey's last check, "no error was thrown on the page", found it.

### After a link, every `@if` below a list belonged to its neighbour (fixed on this branch)

Going from one thread to another threw hundreds of errors and drew the sidebar again and again, up to 26 copies in two seconds.
A list over a shared store draws its live rows while the next page starts. Each row with an `@if` adds markers to the page, and the
`@if`s below were then found by counting markers on the changed page, so each one got another's. Elements were already counted once, as
served; markers now are too (`packages/web/src/resume-runtime-start.ts`). Test: `packages/router/test/vite/shared-navigation.test.ts`, page `/tasks`.

### A list in a shared sidebar is empty for a moment on every link (open)

The server draws the next page with a shared store's starting values, so the sidebar's list is empty in it. The swap removes the rows on
screen, and the page's own code draws them again when it starts. Texts and attributes do not have this fault: they are painted with the
live value before the swap. Kept parts would cure it, but a part whose state drives a list is not kept yet (`specs/router/routing.md`,
"Kept parts", "Not yet"). The rows are new elements too, so the list also loses its scroll position and focus. In the dev server it lasts 80 to
700 ms on a busy machine. The small two-page example looked right from the first frame, so it does not show this one yet.

### `picked[key]` from a shared store is refused inside a handler

`chat.send(text, chat.pickedModels[key] ?? null)` in `onSubmit` stops the build with MARKLESS_STATE_DYNAMIC_PATH_READ. A handler tracks
nothing, so it could read the object and index it. The way round is a helper, `pickedModel(chat.pickedModels, key)` (`lib/models.ts`, marked).
A second error then blames `chat` for being named in the handler, with advice about passing methods as values, which this code does not do.

### `@markless/ui`: a popover stays inside a positioned parent, a menu does not

`menu.content` is `position: fixed`, `popover.content` is `position: absolute`. In a composer with `position: relative` the popover's room is
the composer's own box, so `position-area: block-start` found no space and it opened over its own button. `position: fixed` on the content
cures it (`styles/app.css`, `.model-picker`). The two families should agree, or the popover page should say so.

### A callback prop may take only one argument (open)

`<Picker pick={(agent, model) => chat.pick(agent, model)} />` is refused with MARKLESS_CALLBACK_PROP_ARITY_UNSUPPORTED. One object with two
fields works. Ordinary component code passes two arguments all the time.

### A const worked out in the component is missing inside attach

`const gap = Number(url.searchParams.get('gap'))` in the component body, read inside `attach={() => ...}`: it builds without a word and
throws `ReferenceError: gap is not defined` in the browser. It should work or be refused. Seen on a small page, not yet reduced further,
and not compared with `fix/attach-reads-props`.

### A store method read the component's value instead of its own argument (fixed)

`chat.writeDraft(key, '')` after sending should empty the message box, and put the sent text back instead. The component has a computed
called `text`, and `writeDraft(key, text)` has a parameter called `text`. A store's method is copied into the handler that calls it, and
reads there were matched by name alone, so the copy read the component's `text`. It happened only when the handler also read that value
itself. Nothing was said at build time or in the browser. The same mix-up hit a plain callback, `[2].reduce((sum, n) => sum + n, 0)` beside
a state called `n`; that was a known fault and works now too. Tests: `packages/compiler/test/shared-method-parameter-name.test.ts`.

### A store's method may not call a function declared next to it (open)

In `shared(() => { function keep(...) {...} return { add() { keep(...); } }; })`, `add` works in the store's own file. Called from a
component in another file it is refused with MARKLESS_SHARED_METHOD_CROSS_MODULE, which asks to move `keep` to module scope. It cannot
move: it writes the store's state. Each method has to spell the work out (`lib/diff-panel.tsrx`, marked).

### A store's method may not assign its own parameter (open)

`keep(count: string) { count = count.trim(); ... }` is refused with MARKLESS_STATE_UNRESOLVED_WRITE, "declare the local before writing it".
It is a parameter, so it is declared. A new `const` works.

### `list[at]` with a changing `at` is refused in a handler, `list.at(at)` is not

The same rule as `picked[key]` above. The two mean the same, so only one of them being refused looks like an accident.

### `open={showing}` stopped working once the menu sat inside an `@if` (fixed)

`<menu.root open={showing} onChange={() => { showing = false; }}>` closed the menu on a pick when it was on the page from the start. Inside an
`@if` that the browser draws, the pick wrote `showing` and the menu stayed open, with no message. The page's first drawing records which
prop feeds which part of a component's shared state; a part drawn later left that record out. Any component with a controlled prop had it.
Tests: `packages/vitest-browser/browser/controlled-widget-in-arm`.

### `@markless/ui`: a submenu opened beside the button instead of its own row (fixed)

The rule that ties a submenu to its row stood in the root's `<style>` block. Since #685 a block styles only its own component, so the rule
no longer reached the row, and `menu.itemcontent` had lost its placement too. The menu's tests never looked at positions; one does now.
The context menu's `-webkit-touch-callout: none` was lost the same way.

### `@markless/ui`: `tokenbox` lost `white-space: pre-wrap` the same way (open)

Its root's `<style>` block names `[ui-editor]` and `[ui-token]`, which other parts draw. In the browser both compute to `normal`: spaces typed
in a row show as one, and a token may break over two lines. Not used by this app, so not fixed here. A comment there says why the rules are
on the root: a `<style>` inside editable content would be editable. The other families' blocks were read by eye and look right.

### `@markless/ui`: a quick pick in a submenu made the next press do nothing (fixed)

Pointing at a row with a submenu starts a 700 ms wait before it opens. Clicking the row opened it at once but left the wait running. After a
pick within that time the menu closed, the wait ended, and the submenu opened by itself inside the closed menu. The next press on the button
was then taken as a press outside that submenu, so the menu did not open. Found because the journey failed about every second run.

### The first press of a link takes 15 to 55 ms in the dev server (open)

It loads code that is already in the browser's cache before it answers. Not measured in a production build yet.

### Two navbar tests in `@markless/ui` fail on and off (open)

Not caused by this branch: repeated alone eight times each on mini-1, with this branch's last web change and without it. "With the default switch
delay, heading down across the next trigger keeps the open panel" failed 5 times without and 3 with; "a real press and click inside the
grace window" 2 and 1. Both compare short waits with the clock.

### `@markless/ui` tests: a scenario refused on purpose left Vite's error overlay on the page (fixed)

It lay over every later test in the run and caught real clicks, so 15 s timeouts appeared in files that had nothing wrong, depending on their order.

### A warning to settle

`components/Composer.tsrx`: `MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED`, because `@if (!inThread)` holds a `@for` over a constant list.
`inThread` never changes on a page, so nothing breaks today.

## Seen once, not explained

On the dev server, after three files were saved in quick succession (two components, one plain `.ts`), the thread page answered 500 with
`MARKLESS_STATE_HELPER_RETURN_UNSUPPORTED` for a store nobody had touched: "graph analysis is not available for that module". A restart cured it. Saving one component at a
time did not bring it back.

On 22 December, one press of Pair showed "Pairing: paired" and stayed on the page for 20 s. It came before the fix above and has not been seen since.

### A component that draws itself loses its callbacks from the second level on (open)

`<Level rows={row.rows} onPick={onPick} />` written inside `Level` itself, the ordinary way to draw a tree. The first level's button calls
`onPick`. From the second level on a press throws "context.graph.read(...) is not a function" when the browser drew the rows, and
"Unknown async symbol symbol:1" when the server did. The rows themselves are drawn, and nothing is said at build time. The changed files'
tree met it; it draws one flat list now, for the reason below, so it no longer needs this to work.

### `@markless/ui`: `tree` draws every row, which is slow for a few hundred (open)

A tree of 404 files in 25 folders kept the browser busy for about 2 seconds on opening (dev server, busy machine). Every row is a widget with its own state,
and the rows of a closed folder are drawn too. T3 draws only the rows in view, and so does this app's own `DiffFileTree`: 0.1 seconds.
The part has no way to draw only some rows.

### `@markless/ui`: `resizable` knows shares of a row, not pixels (open)

Its sizes and limits are percentages. A side panel that keeps its width when the window grows, and leaves the chat at least 360 pixels, cannot
be said with it. The app has its own edge (`components/ResizeEdge.tsrx`).

### Lazily imported modules are packed so that needing one loads them all (open)

Opening the Changes panel for the first time loads 1,432 kB of compressed code; T3's own build loads 435 kB for the same press. The extra is
colouring rules for every language. Shiki, which `@pierre/diffs` uses, imports each language with its own `import()`, and none is needed here.
Markless's production build puts part of the library's core into the same chunks as the languages (15 names in one of them), and those chunks
import each other, so the first name loads 21 of them. With 100 ms added to each request the file list came at 515 ms against T3's 409
(medians of five, busy machine). A slower line would show more. Every other press in the panel was level with T3's or quicker.

### A row was thrown away and drawn again because one attribute changed (fixed)

A finished reply went blank for about 100 ms and filled in again. The row has an `@if` inside one case of its `@switch`; such a row cannot be patched
from a template, so it was drawn whole whenever its item changed, and went on the page before its inner lists were filled. Here only
`data-streaming` had changed. Attributes and plain text are now written onto the row that is there. The web journey had not seen it: it waited
for the reply of a model that new threads no longer start with, and failed for that reason first. It now picks the model it needs.

### On the dev server a new row is painted empty and its inner list comes a moment later (open, dev only)

A list in a list is enough, with ordinary code: the new row goes on the page, and its inner list is filled 2 turns of the browser later (5 for a row
that is drawn whole as above), also when all the code is loaded. A frame that falls into the gap paints the row empty; on a busy machine that
stood for 11 to 144 ms. A production build of the same pages fills both in one go: 0 turns in 40 presses, no empty row in 40 more, half of them with
the processor slowed six times. Nor did a streamed reply of this app show an empty paragraph in production. Visitors do not see it; whoever develops does.

### Two components that each call a handle `trigger` break each other (open)

`DiffScopeMenu` and `BaseRefPicker` each had `const trigger = element<HTMLButtonElement | undefined>()` and gave it to their menu's or popover's
trigger. With both on the page, reading it in the picker's click handler threw "Element handle trigger is registered by 2 rendered widgets on this
page". Each component was drawn once; only the name was the same. Another name for one of them ended it.

### A handle on a library part reads as undefined in a callback of the same component (open)

`<menu.root onChange={() => button?.focus()}><menu.trigger el={button}>`: the callback runs and `button` is undefined, with no error or warning, so
nothing is focused. In the same callback a handle on an ordinary `<span el={name}>` inside the trigger is there. `DiffScopeMenu` uses that and marks the place.

### `@markless/ui`: a radio menu closed by its `open` prop gives focus to nothing (open)

A radio menu stays open after a pick. An app that closes it by `open={false}` leaves the keyboard on the page's body; only commands and Escape
hand focus back to the trigger.

### Every message was parsed again for each piece of a streamed reply (fixed, in the app)

Not Markless: `timelineFrom` read the markdown of the whole thread on every message from the server. Each piece cost 4 ms at 2,000 characters and
18 at 30,000 on a quiet moment (37 on a busy one), so a long reply missed frames. `markdownReader` keeps what is finished and parses from the last
open block on: about 2.5 ms at any length. It cuts where the parser's own tree says a block has ended, and its test compares every prefix with a parse
of the whole text. A text with raw HTML, footnotes or link definitions is still read whole, as in T3's app.

Measured afterwards on production builds of both apps, taking turns on one long streaming reply, three windows of 10 s each (two for this app
without the panel). CPU time per piece of work, because frames cannot be counted there: without a screen, a browser on that machine
gives an empty page 10 to 23 frames a second, whatever the load and the settings.

| | longest piece, T3 | longest piece, this app | all work, T3 | all work, this app |
| --- | --- | --- | --- | --- |
| chat only | 15 ms | 6 ms | 758 to 908 ms | 302 to 316 ms |
| Changes panel open | 18 ms | 15 ms | 437 to 613 ms | 322 to 363 ms |

At a quieter moment, chat only, three windows each: longest piece 8 ms in T3's app and 5 in this one, all work 199 to 228 ms and 77 to 110 ms.

A frame lasts 16.7 ms, so no piece of this app's work was longer than one. Before the change up to 23 ms.

### Each row of an inner list is found by searching its list from the start (open)

With the parser out of the way, the largest entry in the profile of a streaming reply is `findRepeatItemByKey` in
`packages/web/src/resume-keyed-repeats.ts`: every inner list and binding looks its row's item up by walking the outer list, on every write. The work grows
with the square of the number of rows. 191 ms of 10 s with 85 rows on a dev server.

### What the feel check found in the Changes panel (fixed, in the app)

Every control, both apps at the same moment, 1280 and 390 wide, 0, 100 and 300 ms added, three rounds. Below 32rem of width the header's buttons lay over the
comparison picker, which could not be pressed; T3's own app has the same fault at 390. The header now wraps. On a phone-sized screen the panel is a dialog, as T3's:
it slides in, Escape closes it, and the page behind cannot be reached. "Loading 12 more files..." flashed while files were read; it is rows without words
now, as T3's. The loading text no longer changes halfway. Files that were open are still open when the panel is closed and opened again, as in T3's app.

Not faults, checked by hand: the tool sees no change on the whitespace and refresh buttons, which answer in 6 to 11 ms with a spinner and a pressed look, and it
called "Uncommitted" late, where both apps send the same requests and ours had the files first (535 and 577 ms against 593 and 757).
Left as it is: an opened file shows its lines uncoloured for about 100 ms, then coloured; T3's shows them later, coloured at once.

### In production a keydown's `target` changes while the event is under way (open)

`dispatchArrived` in `packages/web/src/resume-events.ts` points `event.target` at the element that has focus by then, so that a queued key reaches the right
handler. Every other listener on the page sees it too. A picker closed on Escape and gave focus to its button; a listener of the app then read
the button as the key's target and closed the panel as well. Dev server: the input, as in a plain page. `composedPath()[0]` is right in both.

### A press on a file was lost while the diff was being read (fixed)

Not Markless: `@pierre/diffs` draws the header of every folded file again on each change and takes the elements the app put there out and back in. 4 of
12 presses on a file did nothing while the diff refreshed, none in T3's app, whose React wrapper owns those elements. The app now keeps one element per file and
one line more in the package's patch leaves an element alone that is already in place.

### What the Git actions taught

A first press lost two components deep (fixed, in Markless). A page, a component, an `@if`, and in it a component that hands its own state to a widget as
`open={showing}`: the first press on the branch picker did nothing, the second worked, no error. The update for the passed prop looked its value up without
the component's place in the page (`packages/web/src/fns/instance-scope.ts`).

An `@if` closed while one inside it was being redrawn (fixed, in Markless). An action that ends one state and starts another writes twice; the inner `@if`
then drew into a place the outer one had just replaced, and the page got `MARKLESS_PRERENDER_BRANCH_MISSING` or a locator error. The inner one now gives
way (`prerender/evaluator.ts` and `resume-commit-arm.ts` in `packages/web/src`), in code only pages with that case load.

A store method written as an arrow property is refused, and the advice says to do what the code already does (open). `commit: () => { ... }` in the object a
`shared()` returns gives `MARKLESS_SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE`; `commit() { ... }` compiles.

`disabled={!view.mayWrite || item.reason !== ''}` on a component is refused (open), though it only reads and compares:
`MARKLESS_COMPONENT_PROP_EXPRESSION_UNSUPPORTED`. The app puts the reason on each row instead.

`attach` runs before the same write has shown the element around it (open). In `<dialog hidden={!isOpen}>@if (isOpen) { <textarea attach={focus} /> }` the
text box is still inside a hidden element when `attach` runs, so the browser refuses the focus and says nothing. The app waits for `hidden` to go.
`modal` of `@markless/ui` opened by its `open` prop puts focus nowhere.

A text box whose value is in a store that loads late loses the first letters (open): typed before the store's code has arrived, they are overwritten by its
first value. The dialog keeps its text in its own state.

A `@for` row that reads the component's own state cannot be drawn in the browser (open): the message is clear, but it comes in the console when the row
appears, not from the build.

An update stayed invisible until an async `attach` had finished (fixed, in Markless). `attach={async () => { phase = 'looking'; phase = await ask(); }}`, with
`phase` read by another `@if` or a list: the page showed nothing for the whole wait, so the publish dialog opened 200 to 300 ms after the press and later
the slower the network. In a small page a wait of 1,500 ms held the update for 1,546; now 21 (`packages/web/src/resume-behaviors.ts`). An `attach` that
returns a promise without `await`, and those on rows of a list, still wait.

On the dev server, Escape pressed straight after the very first opening of a menu does nothing (open): the key arrives before the menu is shown, and nobody
is listening yet. In a production build 8 of 8 first openings closed.

`phase = await answer` in a handler held every later event of the page until the answer came (fixed, in Markless). The compiler marks an author's `await`
so that the next press need not wait, but not when the awaited value goes straight to a state and is a plain promise; `await ask()` with a function of the
module was marked. Found by the test for the `attach` fault above (`packages/compiler/src/passes/symbol-modules.ts`).

The details card is sometimes empty after its first opening on the dev server (open); in a production build 6 of 6 openings were right.

### The Git actions beside T3's own app

Both production builds, one server, throwaway repositories, 1280 and 390 wide, 0, 100 and 300 ms added, two rounds each: 23 presses at each width, 72 runs,
no difference that is a fault. The machine was busy, so single numbers are off by tens of ms either way. In ms, T3's / this app's, at 1280 with 300 ms added:

| Press | first change | finished |
|---|---|---|
| Open the commit dialog | 77 / 126 | 393 / 344 |
| Open the branch picker | 54 / 16 | 728 / 406 |
| Search in the picker | 136 / 64 | 868 / 398 |
| Commit & push | 101 / 96 | 461 / 230 |
| Open the publish dialog | 84 / 56 | 299 / 200 |

Two presses at 390 wide came later than T3's at all three delays and were measured again, eight rounds. Escape in the branch picker: 53 / 34, so that was noise.
Cancel in the commit dialog: still 58 / 156 to the first change and 202 / 238 to the end. The dialog is told to close 2 ms after the press and the page's own
thread is idle after that; the frames in between are missing, with and without the blur behind the dialog. This machine draws without a graphics
card, so that press is worth another look on one that has a screen.
Not compared: making a pull request and publishing to a host, for want of an account.

### What the owner saw first

The feel check timed every press and passed; nobody had compared the pictures. Four things were wrong at a glance.

No sign that the agent works. T3's feed rules draw the timer, "Thinking" and the steps only when they are told since when the agent works, and this app told them
nothing and dropped the rows it did not know. Commands and files were shown in full while they ran and folded away afterwards, which is why the text got shorter in the
middle of a run. Now the message, "Working for 0s" and the agent that starts stand there from the press on, before the server has answered; each step is one line that
opens on a press; the thread in the sidebar says "Working" with its time. The task list ("Tasks 1/3") is put between the steps here, because T3's shared rules leave it
out and only its web app shows it.

Escape in the branch picker, the git menu or the details card also stopped the agent (fixed). `event.defaultPrevented` cannot be used to tell that a menu took the key,
so each had to say so itself, and these three did not. Now one listener looks what lies over the page when Escape goes down (`lib/escape.ts`).

A press handler inside an `@if` inside an `@switch` arm of a `@for` row stops the browser from drawing any new row (open): the list stays empty when its rows come after
the page loads. The build prints `MARKLESS_KEYED_REPEAT_ROW_MINT_UNSUPPORTED` as a warning and goes on. The same button directly in the arm works, so rows with and
without something to open are two arms here.

    @for (const row of rows; key row.id) {
      <li>
        @switch (row.kind) {
          @case 'step': {
            <div>
              @if (row.opens) { <button onClick={() => open(row.id)}>{row.text}</button> }
            </div>
          }
          @default: { <p>{row.text}</p> }
        }
      </li>
    }

After a link, nothing the first page had set up reached the shared store any more (fixed on this branch). The connection to the server is opened by the first page and
writes the store from its callback for as long as the tab is open. After one link those writes were dropped without a word: the sidebar kept its old times, order and
marks, and so did a thread that was left and opened again. The same holds for a timer, or the line after an `await` that a link overtakes. A store lives as long as the tab
(`specs/router/routing.md`), so such a write now counts. The page left behind no longer hears what others write, so only the fields it changed itself are laid over the
live value. Open: what such a callback reads is the value from when its page was left. Fix: `packages/web/src/fns/shared-instances.ts`. Tests:
`packages/web/test/shared-instances.test.ts`, `packages/router/test/vite/shared-navigation.test.ts`.

`@markless/ui`: a press in a menu that has just opened was undone (fixed on this branch). The trigger's handler opens the menu and then puts the focus on its first item, but
only after the opening has been worked off, 45 ms later here when the opening also starts reading a list. A press on an item with a submenu in between opened the submenu, and
the late focus on the first item closed it again. The first focus now stays away when the focus is in the menu already (`packages/headless/components/src/menu/menu-walk.ts`,
test with an `onOpenChange` that takes 100 ms).

A list inside a list stays empty after a link when its row holds a component inside an `@if` (open). The groups are drawn, their rows never, and nothing is said in the
browser or at build time. In the production build it was so on 6 of 6 tries after a link to the new thread page, while the page before it had its 124 rows; in the dev
server also on some plain loads. The same rows as plain markup were there every time. Not reduced to a small app yet; the shape is this, with `groups` in a shared store:

    @for (const group of groups; key group.id) {
      <ul>
        @for (const row of group.rows; key row.id) {
          <li>{row.title} @if (row.busy) { <Clock since={row.since} /> }</li>
        }
      </ul>
    }

The way round (`components/Sidebar.tsrx`, marked): the row's icon is a path and its time a text, both kept by the store. The journey now looks for the list after a link.

A row's content cannot be a component of its own when it has an `@if` on the row (open): `MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED`, a build error, for
`<Step entry={row} />` with `@if (entry.thought)` inside. The message is clear; the way out is to write everything into the list, whose file grows with each kind of row.

### The conversation as ordinary components

The conversation used to be one long list of flat rows, because of the refusals above. Written as an author would (messages, their blocks, a code block and a table with their
own buttons), it found three faults. They come from the same place: a row the browser adds, which the served page did not have.

A component inside a list in a list read its own prop as `undefined` when pressed (fixed on this branch). The text on the page was right; only the handler was wrong, and
nothing was said. The smallest page:

    @for (const row of rows; key row.id) {
      <ul>
        @for (const kid of row.kids; key kid.id) { <li><Plain text={kid.text} /></li> }
      </ul>
    }

`rows` starts empty and gets two entries on a press; each has a kid with the id `k1`. Pressing the button in `Plain` gave `undefined` instead of `kid.text`. The added row named only
the inner key where the served page names both. `integration/ready-4` has that part too, and the same lines are used here.

The same rows shared their state (fixed the same way): pressing the button of the second row changed the fourth, because both were called `k1`. In a chat this means that "wrap
lines" on one answer's code wraps another answer's.

A prop passed on through a second component stayed `undefined` in that place, on `ready-4` as well (fixed here): `<Wrap text={kid.text} />`, whose template is
`<div><Inner value={text} /></div>`, with the press in `Inner`. The build recorded how many lists stand around `Wrap` and forgot the step from `Wrap` to `Inner`.

A menu in a list row could not be added at all (fixed here, open on `ready-4`): `MARKLESS_REPEAT_ROW_COMPONENT_WIDGET_UNRESOLVED`, thrown in the browser, and the list stayed empty. A
menu's trigger asks whether it stands in a toolbar. When the page has no toolbar, that is a plain no for a served row, but it was an error for an added one. A page that
already showed one menu outside a list did not have the fault, so it depended on what else was on the page.

Tests: `packages/vitest-browser/browser/nested-row-components.test.ts` (added rows), `packages/web/test/row-widget-place.test.ts`.

A list row that *is* an `@switch` may hold almost nothing (open): `MARKLESS_KEYED_REPEAT_ROW_MINT_UNSUPPORTED` or `MARKLESS_ROW_BRANCH_FLIP_UNSUPPORTED` for a component, or an `@if`, in one of
its arms. With one element around the `@switch` all nine shapes tried here build and work. The message does not say so, and it should: it is the whole way out.

A long thread opened 2,500 pixels above its end in production (fixed, in the app). The page scrolled down once, before the inner lists had their rows. It now follows the size of
the conversation until the reader scrolls away.

## On Markless 0.26.0

The app moved from its own branch onto main. Nearly all fixes above were there already in some form. Each fault that was left is a small pull request of its own. The frozen
sidebar (writes after a page was left) needed none: main also lets late code read the live values, which the fix here did not.

Correction: the lines above that say `integration/ready-4` was free of the kept `disabled` came from a wrong measurement. An old server of mine still held the port and answered.
The fault was in 0.26.0.

A component in a list inside an `@if` kept its old state when the `@if` opened again, once the row had changed (#1864). The git menu showed it: a row enabled in the meantime
was drawn with its new title and its old `disabled`. The smallest page:

    @if (open) {
      @for (const row of rows; key row.id) { <Tile name={row.name} /> }
    }

Press a tile, rename the rows, close, open: the tile starts with the count it had. The render says "everything in here is new" and lost that word at a list's rows, at `@empty`
and at a list written into a component. The key that worked around it in the git menu is gone.

A widget in a row added later also put a wrong entry in the page's list of widgets. A row added to another widget's list afterwards could find that entry before its own widget,
and its `computed` read `undefined` ("Cannot read properties of undefined"). It depended on what else had been drawn before, so it looked random.

Not carried over: a store that lives in one container (`{ scope: 'container' }`) and is written by a page that was left. Here the write reached the next page, on main it does
not. Main's way is the intended one.

### Lists inside rows

The approval card is a component in a list with a list of buttons of its own. Written the ordinary way it did nothing or threw. Behind that stood four faults, all silent at
build time:

- A handler in the inner list read the card's props as `undefined`, and wrote the card's own state to no row.
- A callback of the page that reads the page's row (`onDecide={(word) => decide(ask.id, word)}`) threw when it was called from the inner list.
- An `@if` in an added row that holds a list and another `@if` answered a press in that list with "Unknown async symbol".
- A fixed list handed on through a second component gave its own row handlers `undefined` for the item. This needs no outer list:

      const words = ['yes', 'no'];
      <Frame words={words} onPick={pick} />      // Frame hands words to the component that draws them

The first two are one change (the handler finds the row around its component by key), the other two one change each: #1883, #1890, #1891.
A widget that calls a callback from such a list (`<toggle.root onChange={...}>`) finds the row another way, since it calls on the page's behalf. An existing test saw that.

### Loading and empty

What T3 shows while it waits is its logo until everything is there, then "Loading messages..." for a thread. Ours draws the page at once, so each place must be right without its
value. Wrong until now, all in the app: the open thread carried the name of the first project until its own arrived; its title said "Thread"; the model button said "Choose model"
before any model was known; a thread that cannot be loaded waited for ever without a word; a failed connection was never shown. A place without a value is now empty, a thread says
"Loading messages..." after half a second, and both failures are told.

Those lines waited for the app's own code, so with 1 s added to every request the page stood empty for nine seconds without a word. They are in the served page now, for the thread
and for the thread list, and a CSS delay keeps them away from a page that is quick. The Changes panel showed its grey lines until the list of files had come and then nothing
until the viewer's code was there; it keeps them until there is something to see.

Two `@if`s around a `@for` in one parent are refused (`MARKLESS_KEYED_REPEAT_ROWS_UNPLACED`). The message says exactly why; the notes stand outside the list now.

### Film beside film

A run filmed every 250 ms in both apps at 1280 and 390 wide: the same lines come at the same moments, from "Working for 0s" to "Worked for 5.2s". Four differences in how they
come, all in the app and fixed: T3 fades in each new block of an answer over 600 ms, but never one that stood there already (`arrivals` in `lib/timeline.ts`, `@starting-style`);
its conversation fades out under the top bar instead of being cut; its thread list scrolls to the open thread; the last line stood 4 px too high.
The card with the thread's details also stands on T3's new thread page. It belongs with the choice of a checkout and comes with it.

### Every menu, opened

Every menu opened at 390 and 1280 wide and compared with T3's. Four were wrong, all in the app's own styles: the list of projects opened behind the message box and ran past the
bottom of a phone; the model picker opened off the screen on a phone, because a `backdrop-filter` on the box around it makes that box the measure for `position: fixed`; the
permissions menu ran along the window's edge instead of the button's; and it had "Full access" chosen while it described "Supervised". That last one: a menu gives focus to its
first item when it opens, and the words followed the focus. They now follow the pointer, the arrow keys, and otherwise the mode in use.

A phone also found a dead end: "New thread" pressed before the projects had arrived led to `/new/` without a project, a page that does not exist. `/new` is a page of its own now
and takes the first project when it comes.

### The picture pass

| Place | Result |
|---|---|
| Sidebar rows | fixed: project, title, machine, agent, state, scroll to the open thread. Left out: T3's agent logos (neutral initials), "Done" and unread, filter, snooze, settle |
| Thread header | fixed: project and title. Left out: the switches for terminal and right panel, until there is one |
| Code block | fixed: colours, sign of the language, wrap, copy |
| Copy buttons | fixed: message, and table as text. Left out: table as a picture |
| Lists, space between messages | fixed |
| Composer | fixed: model on the right, permissions in the picker. Left out: attach and microphone, which cannot work yet. The placeholder is shorter than T3's |
| New thread | fixed: heading with the project, the line under it, permissions below. Comes with worktrees: checkout, branch, details card, search in the project list |
| Details card | fixed: machine, checkout, branch, git, changes. Left out: open in Finder, scripts |
| Working line | same, from "Working for 0s" on. Left out: the folded shelf, the marks beside the scrollbar |

### The terminals beside T3's own app

Both production builds, one server, throwaway folders, 20 presses at 1280 and 390 wide with 0, 100 and 300 ms added. No press is slower than T3's as a
rule, and most that open or close finish sooner. Found by it and fixed: the close question lost the terminal's name while it faded out, slid in where
T3's grows, and left the keyboard nowhere after the last terminal; Copy, Paste, Select all and Jump to latest now give the keyboard back to the shell.

Typed at full speed after Cmd+N, both apps lost letters: `echo abcdefgh` arrived as `cho abcdefgh`, in a split pane of T3's as `cdefgh`. The shell was not
running yet. This app now keeps those letters and sends them.

Left out: terminals in the right panel, file paths that open on a press, project scripts, a mark in the sidebar for running programs, terminal settings.

### An early return behind a helper makes preventDefault stop every key (open)

`if (!isFind(event)) return; event.preventDefault();` is the usual way to write a shortcut. Markless runs the cancel before the handler has loaded, from the part of
the condition it can read; a return it cannot read is taken as never leaving. So the browser's default is stopped for every key: nothing can be typed in a
field inside that element, and nothing says why. The other way round, `if (isFind(event)) event.preventDefault()`, is refused with a message.
The port had it four times: on the thread page every Command key was dead (copy and reload too), while a question showed no answer could be typed, and Tab could
not leave the panel edge or the changed-files list. All four now spell the keys out. Limits met on the way: `event.key.toLowerCase()`, `event.code` and a
`const` holding event fields cannot be read either, and the message does not say so for the `const`. Example: guard-behind-a-helper.

### A handler that stops propagation is lost when the field inside has its own (open)

Escape in the terminal's find bar did nothing: the bar's `onKeyDown` calls `stopPropagation()`, and the field in it has an `onKeyDown` for Enter. The bar's
handler never ran. Without `stopPropagation()` it does; the app needs none there. Example: outer-key-handler-lost.

### `@markless/ui`: `toasts.toast()` is refused in a handler of the app (open)

`const toasts = toaster.state();` and `onClick={() => toasts.toast('Hello')}` in one component: MARKLESS_SHARED_METHOD_CROSS_MODULE, because the method's body
uses a local called `toaster` and the file imports `toaster` from the library. The app writes `toasts.queue = toaster.say(...)` in a store instead.

### An `attach` on rows added later never ran, when a child component holds the list (fixed)

The sidebar's list is a component of its own and is empty until the threads arrive. Each row's `attach` scrolls the open thread into view; on a fresh load
none of them ran, and nothing said so. The page resumes from its own module, and only the module holding the rows switched on what an `attach` in a row
needs. A browser test that loads every module first does not see it; a built app does. Example: rows-in-a-child-never-attach.

### The report of build-time calls made the production build fail (fixed)

With terminals in, the build stopped with `RangeError: Invalid string length`. The report lists why each call is not made at build time, and for a store that
reaches a large library that was 1.6 million reasons, 350 MB of text. It now lists the first 20 and says how many more there are: 3.5 MB.

### `@markless/ui`: a right-click menu near the window's edge ran past it (fixed)

`menu.contextarea` opens the menu at the pointer, and nothing turned it round at the bottom or the right. The terminal sits at the bottom, so half its menu
could not be reached. The menu now opens to the other side of the pointer when there is no room.

### Two faults of this app's own terminal, found by its journeys

Cmd+J pressed twice at once left the keyboard in the message box, because the size of a drawer hidden and shown within a frame never changes for its
observer. The first fix brought the second: the keyboard went to the terminal's frame and not its input, as the view was not shown yet. Both are steps of
the terminal journey now.

### Projects and worktrees

Adding a project (a clone, a folder on the machine, a new project), the banner while a clone runs, choosing between this checkout and a new worktree, the base
branch, the approval of a project's setup commands, the setup card with its output, and the details of a thread that is not sent yet. The draft in the message
box goes along when the project changes. The journey is journey/worktrees.ts.

Different from T3 on purpose or for now: the Changes panel and the terminals cannot be opened before the first message; no "Open in Finder" and no "Add project
script" in the details; no "Work locally" in the setup card; "New project" has no option to publish; Escape at the list of sources closes the dialog;
"Setup Required" is a label until there are settings; the hosts have neutral icons; a clone reports on the page it belongs to only.

### A new row kept an old drawing for good when its item changed while it was drawn (fixed)

The working row said "Setting up worktree..." for as long as the agent ran, though the data said otherwise, and a reload put it right. A row that is built around a
component takes a moment to draw. When its item changed in that moment, the row was placed with the old drawing and noted down as drawn from the new item, so
every later comparison found nothing to do. It hits the first row of a kind most, while its code still loads. Example: row-moves-while-drawn.

### The server read a field of a store's computed object as nothing (fixed)

`@if (chat.problem.text !== '')`, with `problem` a computed object of a store, sent an empty red error bar with every page. In an expression the server handed
over `problem` already read down to `.text`, and the expression then asked that for `.text` again. The browser's own code was right, and so is a plain
`{chat.problem.text}`. Nothing said so. Example: store-computed-field-on-the-server.

### A button two @if or @switch deep in a list row stops new rows from being drawn (open)

A Retry button in an `@if` inside a `@switch` of the timeline row left the conversation empty after the next message, and nothing said so. One `@if` is fine, two are
not. An inner list at that depth does the same. Both are components of their own now (RetrySetup, GivenAnswers). Example: button-two-ifs-deep-in-a-row.

### An @if could not close around a component whose @switch matched nothing (fixed)

A dialog with such a component could not go back. Example: switch-without-a-match.

### The dev server took minutes to start a page with many imports (fixed)

It walked the same imports again for each file that reached them. The note is in the examples' README.

### On the dev server every page load asks for all of `@markless/ui` (open, dev only)

`import { menu } from '@markless/ui'` loads the library's index, and in dev each component file there loads all its handlers: 2,093 requests for a page that uses a
dozen components, 14 s on a busy machine before the thread list stands. The production build of the same page asks for 51.

### This app's own fault: a new browser waited for ever on "Loading threads..."

Every check paired first, so none met a browser without a session. The page now asks the server at once whether it knows the browser: if not, the pairing page
opens; a pairing link (`/pair#token=...`) pairs by itself; and a server that does not answer is named above the list, also when it goes away later.

### Resting on a link fetched the page but not its code (fixed in the router)

With 100 ms added, the first press on a thread took 0.7 s where T3 takes 0.15 s, though the page itself was there: it had come when the pointer rested on the link.
The code files that page names in its own head started at the press, and the swap waited for them, up to its limit. They now come along when the pointer
rests on a link or it is focused; a page the router only guesses at still leaves them.

### This app's own part of the same delay: a thread's content was asked for at the press

T3 subscribes to a thread once the pointer has rested on its row for 150 ms (or at the press), and lets go a second after it left. The sidebar does the same now
(lib/thread-intent.ts).

### The press itself: the content was drawn a frame too late

The new page asked for the thread's content only after its first frame, so a press showed an empty thread under the old title first and the messages after it. The link
now opens the thread in the store at the press; the content is mostly there already (the pointer rested on the row), so the new page's first frame has the title, the
list and the reply. In turns on one machine with 100 ms added: 179 ms from press to reply, 480 ms before. Against T3's app in turns: 132 ms, T3 78 ms. A short thread
opens as fast as T3's; the rest is the work of drawing a long one.

### Two dialogs side by side: the second one shows but cannot be used (open)

Settings asks before it puts everything back. With that question written beside the settings dialog, it shows above it and nothing in it can be pressed or focused: the
first dialog makes the rest of the page inert, the second dialog's root is part of that rest, and opening it does not lift the mark. No message.

```tsrx
<>
	<modal.root open={first} onChange={(open) => (first = open)}><modal.backdrop><modal.content>
		<button onClick={() => (second = true)}>Ask</button>
	</modal.content></modal.backdrop></modal.root>
	<modal.root open={second} onChange={(open) => (second = open)}><modal.backdrop><modal.content>
		<modal.close>Cannot be pressed</modal.close>
	</modal.content></modal.backdrop></modal.root>
</>
```

Written inside the first dialog's content it works, so that is what the app does.

### `select` leaves the place of its list to the app

`menu.content` comes with CSS that anchors it to its button and turns it over at the edge of the window; `select.content` has none. Bare, the list opens where it
stands in the page, so the app adds the anchor, the right edge and the turn itself (`.setting-choices` in styles/app.css).

### Two refusals that said what to do

`attach` may not call a function declared in the component, and a document key handler that cancels a key may depend only on state and the event. Both were refused at
once with the line and the reason; the settings search was rewritten in minutes.
