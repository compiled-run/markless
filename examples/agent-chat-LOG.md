# agent-chat: log of the T3 Code port

The app is in `apps/agent-chat`: an unofficial Markless client that talks to a T3 Code server with T3 Code's own client packages, vendored.
T3's names, logos and icons stay out of it (`apps/agent-chat/vendor/t3code/TRADEMARK.md`).

## State, 22 December 2026

| | |
|---|---|
| Vendored T3 Code | v0.1.17 (`7d83e0cad`, 19 December) |
| Markless | `origin/integration/ready` at `9ed31dbe8`, from source |
| Works | pairing, projects and threads, starting a thread, a streaming answer, follow-ups, approvals, questions, Stop, permissions, the model picker with effort levels |
| Missing | diffs, git, terminals, files, settings, search beyond titles, notifications, most shortcuts |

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

### A list inside a component that is itself a row loses the component's props in its handlers (open)

`<Card id={each.id} />` in a `@for`, and in the card `@for (const c of choices) { <button onClick={() => decide(c.key)}>`, with rows added in
the browser: `id` is `undefined` in the handler and a write to the card's own state does not show. In the app the same shape threw
`Unknown async symbol bound:...`. Wrong on ready and no-silent. With the card in an `@if` instead of a list, ready is right and no-silent is not.
Worked around in `lib/requests.ts`: each choice carries its request's id.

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

### A warning to settle

`components/Composer.tsrx`: `MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED`, because `@if (!inThread)` holds a `@for` over a constant list.
`inThread` never changes on a page, so nothing breaks today.

## Seen once, not explained

On 22 December, one press of Pair showed "Pairing: paired" and stayed on the page for 20 s. It came before the fix above and has not been seen since.
