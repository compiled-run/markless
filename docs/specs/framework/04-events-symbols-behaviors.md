# Events, Symbols, And Behaviors

DOM handles, node-owned behaviors, visibility events, event semantics, sync policy, and lazy symbol resolution.

### DOM element handles

DOM elements are not graph state. They are host objects that may exist in the
browser, may be absent during initial render, and may disappear when a
conditional or keyed item is removed.

Use `element<T>()` when lazy event code needs a typed, resumable handle to a host
element. Bind it with the framework-owned `el` prop:

```tsrx
export function SearchBox() @{
  let input = element<HTMLInputElement>();

  <>
    <input el={input} />
    <button onClick={() => input.focus()}>Focus</button>
  </>
}
```

`element()` creates an element handle, not reactive data. `el={handle}` binds that
handle to exactly one host element in the current graph scope. When a lazy event
or visibility handler runs in the browser, the resumer resolves the handle's
serialized DOM locator to the current element.

#### Required and optional handles

The declaration says whether the element can be missing, and the compiler holds
it to that:

- `element<T>()` is typed `T`. It must be bound exactly once, in the component
  that declares it, on an element that renders whenever that component does:
  not inside an `@if`/`@switch` arm, an `@try`/`@pending`/`@catch` arm, or
  children passed to a component that does not always render its `{children}`.
  A handle created in a `shared()` factory, bound by another component, or never
  bound cannot keep that promise. Each of these is the build error
  `MARKLESS_ELEMENT_HANDLE_MAYBE_ABSENT`, which names the variable, the line and
  the exact declaration to write.
- `element<T | undefined>()` is typed `T | undefined` and may be bound anywhere
  a singular handle may. Reads use `?.`.
- `element<T[]>()` is an ordered set, never `undefined`; `element<T[] | undefined>()`
  is refused (`MARKLESS_ELEMENT_HANDLE_ARRAY_OPTIONAL`).

`| undefined` is read from the written type argument, like the array form, so an
alias of `T | undefined` reads as required and the diagnostic names the literal
spelling.

Whether a component always renders its `{children}` is a fact on its module
interface (`childrenAlwaysRendered`): its `{children}` hole sits in its root
markup, or in children it passes to a component that always renders them. A
component the build has no interface for counts as not always.

A handler can still run after the whole component is gone (a late click, a
timer, code after an `await`). A required handle then reads `undefined` as
before, and a method call or property read through it does nothing. In a
development build the read also warns on the console, naming the handle.

This covers the common design-system cases: focus registries, item navigation,
measurement, pointer capture, popover/dialog/file-picker APIs, and cross-event
DOM access. It also keeps two jobs separate:

- `element()` names an element for later imperative use.
- element behavior setup and cleanup belongs on the host node through `attach`,
  not inside `element()` handles or serialized state.

`state()` cannot hold DOM nodes, and `element()` handles are not serialized as
data. Passing element handles through component context, arrays, and helpers is
valid when the values remain inside `.tsui` compiler-owned code.

#### Element handles in IDREF positions

An `element()` handle is also valid where the platform expects an id string
naming another element: `aria-labelledby`, `aria-controls`, `aria-describedby`,
`popovertarget`, and `for`. There is no `useId`. The author names the
relationship - `el={trigger}` on the element, `for={trigger}` on the label - and
the compiler mints the id, writing it onto the bound element and onto every
position that named the handle. Both sides render from one record, so they can
never be spelled differently, and no id string appears in authored source.

The minted id is emitted per module that has such a record; a module with none
carries no minting code at all. What the id is derived from depends on where the
handle is declared. A handle declared in a component is one element per rendered
component, so the id carries that render's own instance prefix. A handle
declared in a `shared()` factory with `{ scope: 'subtree' }` is one element per
rendered widget, so the id carries the token the widget root registers - from
static edge data, before any HTML is written - into the seed map it hands the
parts placed inside it. Two widgets on one page therefore mint different ids for
their triggers, and each label resolves to its own.

These shapes are refused rather than resolved, because each would need identity
this lowering cannot recover:

- A handle named by an IDREF inside a keyed list. One authored handle would name
  one element per row.
- An IDREF read from inside the widget root itself, or from a `shared()` factory
  that is not `{ scope: 'subtree' }`. The widget token does not exist yet in the
  first case and names nothing per-widget in the second.
- An authored `id` on the element an IDREF names. Two id attributes would leave
  the relationship pointing at whichever one the parser kept.
- A handle that no `el=` ever bound, a composite expression, or a multi-value
  IDREF.

### Element behaviors

DOM-backed libraries are not durable state. Chart.js, Monaco, Mapbox, tooltips,
observers, gesture libraries, and drag/resize helpers all need a real browser
element and often need cleanup. They should not be stored in `state()` and they
should not become serializer problems.

Use the framework-owned `attach` prop on host elements for node-owned DOM behavior:

```tsrx
import { Chart } from "chart.js";

function chart(config: ChartConfig) {
  return (canvas: HTMLCanvasElement) => {
    const instance = new Chart(canvas, config);
    return () => instance.destroy();
  };
}

export function SalesChart({ points }: { points: Point[] }) @{
  const config = computed(() => makeChartConfig(points));

  <canvas attach={chart(config)} />
}
```

`attach` is the declarative bridge from imperative DOM/library code to the node
that owns it. It is similar in spirit to events and element handles:

```txt
onClick={}  runs event behavior owned by this node
el={}       gives lazy access to this node later
attach={}      installs longer-lived DOM behavior owned by this node
```

The behavior result is never serialized. Initial render records the host element
locator, the behavior code reference, and the serializable behavior inputs.
Browser resume startup records that metadata but does not run app behavior code.
On a server-rendered host the behavior symbol is imported only when one of these
triggers activates it, and it runs once, at the first:

- an event record on the host or on any element inside it dispatches (the
  behavior starts before that record's handlers run; an event handled elsewhere
  on the page does not start it, and neither does an event on an ancestor);
- `onVisible` on the same host fires;
- `onIdle` on the same host fires;
- the page is idle, when the host has neither `onVisible` nor `onIdle`.

Starting is not component replay. A host the browser creates, either in a
client-rendered mount or in a branch arm or keyed row the runtime inserts after
a state change, runs its behaviors once the element is in the DOM.

A phone build renders every element itself, so each instance of a host runs its
behavior once it is on screen, with no trigger to wait for, and runs the
cleanup the behavior returned in the event that removes that instance. A phone
runs a behavior written inline as a function. It is lowered as data where it
can be, like an event handler. Otherwise it runs as the page's script, called
with its element as on the web, and a function that run returns is kept and
called once when the element leaves. A named or factory behavior is a build
refusal naming it, and so is a behavior inside a `@for` row that needs the
script.

A host with `attach` and neither `onVisible` nor `onIdle` on it starts its
behavior once the page is idle, exactly as an empty `onIdle` on it would: the
build records an idle start for that host and no handler code. Event handlers on
or inside the host do not change that; a press before idle starts it earlier.
`onVisible` on the host is how an author waits until the element is on screen,
and an authored `onIdle` keeps its meaning, so a page that still has an empty
`onIdle` beside `attach` builds exactly as before and starts once. A host with
a spread (which may carry `onVisible` or `onIdle`) keeps the start its spread
gives it. Pages with no `attach` get no idle start from this rule and change by
no byte. The idle start does not depend on where the element is or whether it
is shown: a host below the fold, hidden by state, or drawn with a literal
`hidden` starts at idle like any other.

Idle, not on screen, is the default because the common `attach` work (a timer,
a listener, a subscription) should run from the moment the page is usable,
wherever its element sits, and because an element that is never on screen
would otherwise never start. Work that should wait for the element to be seen,
such as a heavy chart below the fold, asks for that with `onVisible`.

The behavior runtime itself (starting, updating and cleaning up behaviors, and
the `onVisible` observer) is reached only through a loader a compiled module
installs when its analysis found `attach` or `onVisible`
(`globalThis.__marklessBehaviors`). No module every page loads names it, so a
page with neither downloads none of it, and a change to it moves no byte of such
a page.

For a host with `onVisible`, "on screen" is the browser's intersection with the
viewport. A host below the fold starts when it is scrolled into view. A host
hidden by state (`hidden={!open}`, a style that reads state, a closed
`<dialog>`) starts the first time it is shown. A zero-size host inside the
viewport counts as on screen (Chromium reports it intersecting). Validated by
`packages/compiler/test/semantic-diagnostics.test.ts`,
`packages/vitest-browser/browser/attach-start/attach-start.test.ts` and
`packages/router/test/vite/attach-idle-start.test.ts` (a production build: a
direct load, an in-place navigation that runs the cleanup of the page it leaves
and starts the page it reaches, and an arm opened later).

A host inside a keyed `@for` row follows the same rule on every web renderer.
Each row runs its own behaviors, with arguments read from its current item, its
constants and the graph. A row the browser draws, whether in a client-rendered
mount or inserted after a write, runs them once it is in the DOM. A row the
server drew starts each behavior on its host's own trigger. A row that leaves
runs its cleanups once, in reverse order. A write that changes a row's
arguments updates that row's behavior in place when it returned `update`, and
otherwise cleans it up and runs it again. Validated by
`packages/vitest-browser/browser/row-attach-resume.test.ts` (client-rendered,
and server-rendered then resumed).

`attach` is compiler-special on host elements. In `attach={chart(config)}`, the
factory call is not normal eager initial-render execution. The compiler treats
it as:

```txt
behavior: chart
input: config
owner: current host element
```

The v1 supported forms are:

```tsrx
<input attach={autofocus} />
<canvas attach={chart(config)} />
<div attach={[tooltip(options), clickOutside(close)]} />
```

Behavior functions receive the element and may return nothing, a cleanup
function, or an object with an `update` function, a `cleanup` function, or both:

```ts
type ElementBehavior<T extends Element> = (
  element: T,
) => void | (() => void) | { update?: (...inputs: never[]) => unknown; cleanup?: () => void };
```

The behavior's inputs are the arguments of the outer call (`config` in
`attach={chart(config)}`); they reach the behavior the first time through that
call. An argument may be state, a prop, a computed, or an expression or array
or object literal over them (`label ?? ''`, `[points, max]`); the compiler
derives such an expression as a computed, and the page carries each input's
value, so a behavior that starts after resume receives what the server
rendered. Validated by `packages/compiler/test/behavior-factory-inputs.test.ts`
and `packages/router/test/vite/found-defects/behaviour-inputs.ts`. What happens when an input changes depends on what the behavior returned:

- **An object with `update`:** the behavior is not torn down. Markless calls
  `update(...inputs)` with the new values in the same order as the outer call's
  arguments, once per change batch however many inputs that batch changed and
  however many handlers wrote them, after the page's own DOM update for that
  batch has landed and before the browser paints it: the promise of the pass
  that applies the batch (`pendingFlush`), which the planned element update
  moments (`onAfterUpdate`) share rather than adding a second one. `update` is not
  called after setup.
- **Nothing, a cleanup function, or an object without `update`:** the existing
  behavior is cleaned up and run again with the new inputs.

```ts
export const chart = (points: number[]) => (canvas: HTMLCanvasElement) => {
  const instance = new Chart(canvas, { type: "bar", data: { labels: [], datasets: [{ data: points }] } });
  return {
    update(points: number[]) {
      instance.data.datasets[0].data = points;
      instance.update();
    },
    cleanup: () => instance.destroy(),
  };
};
```

`cleanup`, whichever way it was returned, runs once when the element is removed.
`update` hands values to the library and must not write state: a write there
would be a reaction to state that writes state, which is the effect this model
leaves out (`03-state-graph.md`, "No effects, no tasks"). Where the build can see
a state write reachable from a returned `update` (an inline behavior), it refuses
it with the diagnostic planned with the element update moments; where it cannot
(a library calling a callback passed in as an input), the rule is documented and
the development guard planned with those moments reports it. Until they land,
neither check exists and the rule is documentation only. Multiple behaviors
install in array order and clean up in reverse order; each behavior on a host
updates or runs again on its own inputs.

The same holds on every web renderer: a server-rendered host once its behavior
has started, a client-rendered mount, a branch arm the runtime inserts, and each
row of a keyed `@for`. A behavior input that reads state marks the behavior as
following state (`usesGraph` in its view record) at build time, so a
client-rendered mount runs it through the graph and follows that state rather
than running it once. Validated by
`packages/vitest-browser/browser/attach-update/attach-update.test.ts`
(server-rendered and client-rendered).

An inline behavior may call a callback its component was handed, or hand it to a
listener (`attach={(el) => el.addEventListener('ping', onPing)}`). It runs the
callback the consumer of that instance passed, in that consumer's scope: a callback
written in a keyed row reads that row's item as it is when the call happens. The
behavior does not wait for the callback, since what a behavior returns is its
cleanup, and a callback that throws is reported through `reportError`. An
`onVisible` handler calls callbacks the same way. Only a page whose analysis finds
such a call (`behaviorCallbacks` in the module graph interface) loads the behavior
runtime that can run one. Validated by
`packages/compiler/test/attach-callback.test.ts`,
`packages/web/test/behavior-callbacks.test.ts` and
`packages/router/test/vite/migration-defects.test.ts` (production build).

`attach` is host-element-only. Components can expose higher-level wrappers, but
`attach` passed directly to a component is a diagnostic unless that component's
compiler output explicitly forwards it to a host element. Behavior inputs use
the same capture and serialization rules as event handlers: no request objects,
secrets, host-only modules, DOM nodes, or runtime handles may cross into a
browser behavior input.

A behavior named by a function declared in the component body
(`attach={focusIt}`, `attach={tint('teal')}`), or an inline behavior that calls
one, carries that function's definition into its symbol, as a handler does
(`02-compiler-pipeline.md`, "The Capture Rule"). The `state()` and prop reads
and writes of an inline behavior, and of the body functions it calls, lower to
graph reads and writes. A body function attached by name or a body factory is
carried only when the analyzer finds none of those names in it; otherwise it is
refused with `MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED`: pass the value as an
argument (`attach={setup(value)}`) or call the function from an inline behavior
(`attach={(element) => setup(element)}`). Every carried binding is declared
once and never reassigned. Any factory call, `attach={setup()}` with no
arguments included, runs the factory to get the
behavior. Validated by `packages/compiler/test/attach-body-function.test.ts`,
`packages/compiler/test/attach-calls-state-function.test.ts` and
`packages/vitest-browser/browser/attach-body-function.test.ts` (CSR and SSR
resume).

A behavior or a factory named by a module-scope value of the same file
(`const draw = listOf(render)` then `attach={draw(items)}` or `attach={draw}`),
declared once and never reassigned, carries that declaration and what it names
into its symbol, so the browser builds its own copy of the value. Validated by
`packages/compiler/test/attach-module-scope-factory.test.ts`,
`packages/vitest-browser/browser/attach-module-const-factory.test.ts` and
`packages/router/test/vite/found-defects/behaviour-in-module-const.ts`.

### `onVisible` — visibility as an event, not a lifecycle

Visibility is modeled as an element event, parallel to `onClick`:

```tsrx
<img
  src={src}
  onVisible={() => analytics.recordImageSeen(src)}
/>
```

Semantics:

- An `on*` event handler where the event is "element entered the viewport."
  The resumer registers one shared, container-scoped IntersectionObserver for
  wired elements;
  the handler is extracted as a lazy symbol (capture rule applies) and loads
  only when its element first becomes visible.
- Fires once per element instance, receives the element, may return a cleanup
  that runs on element removal.
- **Not a reactive computation.** State reads inside are current-value reads —
  no subscriptions, no re-runs. DOM-backed libraries that need setup, updates,
  and cleanup belong in `attach`, not `onVisible`.
- The zero-JS guarantee gets a _scoped_, greppable asterisk: pages without
  `onVisible` or `onIdle` (below) ship zero eager behavior; pages with
  `onVisible` run exactly the symbols whose elements are on screen. There is no
  free-floating equivalent (`onMount()`, `client()`) and there never will be —
  anything without an element doesn't belong in a component.

### `onIdle` — "after the page is idle" as an event

Code that no gesture asks for, such as an analytics tag, a chat widget or any
other third-party script, is ordinary code loaded by an element-owned event.
There is no script API. `onIdle` is the one trigger for "when the page has
nothing better to do":

```tsrx
<footer
  onIdle={async () => {
    const analytics = await import('./analytics.ts');
    analytics.start();
  }}
/>
```

Semantics:

- An `on*` event handler where the event is "the page has loaded and gone
  idle." It waits for the document's `load` event and for streamed arms to
  land, then for `scheduler.postTask` at background priority, else
  `requestIdleCallback` with a 2000 ms timeout, else a 200 ms timer (WebKit has
  neither scheduler, so it never runs sooner than 200 ms after `load`). The
  handler is a lazy symbol like any other: nothing it names, its own code
  included, is fetched before it runs.
- Fires once per element instance. An element mounted later (an `@if` arm, an
  `@for` row) fires at the next idle period after it appears; an element
  removed before then never fires. Unlike `onVisible`, the return value is
  ignored, as for ordinary events.
- Nothing scans the DOM for hosts. Each host is named by its own event record:
  on a served page the inline trigger resolves top-level hosts through their
  DOM-order locator indexes, and hands records inside arms and rows to the
  runtime by raising the event on the container; the runtime, and a
  client-rendered mount, queue each host when they bind its record to the
  element they hold. Once due, a host's event runs through the page's ordinary
  dispatch queue, behind any gesture already in flight.
- Visible and idle share one inline startup helper (`packages/web/src/inline/defer.ts`),
  served minified and only on a page that ships a deferred trigger, with one
  per-root fired set and one idle wait; the self-wake and storage wake use the
  same idle wait.
- Cost at load is the trigger registration only. Server-rendered pages without
  a deferred trigger are byte-identical; a client-rendered mount reads one
  global that only an app module with an `onIdle` record sets.
- **Not a lifecycle.** Like `onVisible`, it is not a reactive computation and
  not a mount hook: it needs an element, runs once, and reads current values.

### `onBeforeUpdate`, `onAfterUpdate` and `onBeforeRemove` — the element around an update

An update is Markless changing an element on screen to match new state. Three
element props hand the element to a function around an update, so animation
code can measure before and move after:

```tsrx
<ul onBeforeUpdate={measure} onAfterUpdate={move}>
  @for (const card of cards; key card) {
    <li onBeforeRemove={leave}>{card}</li>
  }
</ul>
```

Semantics:

- `onBeforeUpdate(element)` runs once per graph pass in which Markless changes
  what is rendered in the element or inside it (text, attributes, keyed rows,
  which `@if` arm shows), before that pass lands anything. The state is already
  new; the element still shows the old state. Its return value is the pass's
  snapshot.
- A pass that only changes the inputs of an `attach` behavior on or inside the
  element calls neither `onBeforeUpdate` nor `onAfterUpdate`: Markless renders
  nothing there, the behavior does.
- `onAfterUpdate(element, snapshot)` runs once that pass has landed, in the
  same task, before paint. `snapshot` is what `onBeforeUpdate` returned for the
  same pass, or `undefined`.
- `onBeforeRemove(element)` runs when a row of a keyed `@for` is about to be
  removed, with the row still in its place. A returned promise keeps the row,
  inert and in its own place on the page, until it settles; the rows that stay are
  not moved for it. Anything else removes the row at once.
- A handler is called with positional arguments, not a browser event object.
  A function that declares more parameters than these is a type error.
- A handler that throws does not stop the update; the error is reported as an
  uncaught one would be.
- **No state writes.** The three functions must not write state. A write the
  analysis can see (in the inline function or a component-body function it
  calls) is the build error `MARKLESS_UPDATE_MOMENT_WRITES_STATE`. A write it
  cannot see (an imported function) is detected at runtime when the call
  starts a pass no other write had started: the write lands once, an error is
  reported, and no moment is called for that pass, so it cannot loop. The check
  lives in `packages/web/src/fns/moment-writes.ts`, written so any other caller
  at the same moment can share it.
- **Pay per use.** The analyzer publishes `updateMoments` on the module graph
  interface when a component has one of the props itself or renders a
  component that does, through imports. Only a page whose analysis carries that
  fact installs the moments after resume (the `web/fns/update-moments`
  module) and wraps its row mint with the leaving part; such a page takes the
  full resume path. A page without it gains no code and runs nothing. Its
  files are byte-identical to a build without the props when no page of the
  app uses them; when another page does, the bundler's automatic chunking can
  still regroup modules both pages share (an open chunking defect, not part of
  this feature).
- Limits: `onBeforeRemove` covers only the top element of a keyed `@for` row,
  not `@if`/`@else` arms or `@empty`; a text change inside a row's own content
  does not call the list's moments; a promise that never settles keeps the row;
  a page started with `render()` does not install the moments.

### `onDocument*` and `onWindow*` — page-wide events an element owns

A listener on the document or the window is written on an ordinary element, as
a prop like any other event:

```tsrx
@if (open) {
	<dialog
		open
		onDocumentKeyDown={(event) => {
			if (event.key === 'Escape') open = false;
		}}
		onWindowResize={() => (width = window.innerWidth)}
	>
		…
	</dialog>
}
```

`onDocument<Event>` listens on the document and `onWindow<Event>` on the window,
for every event that reaches that target: `onDocumentKeyDown`,
`onDocumentPointerDown`, `onDocumentVisibilityChange`, `onWindowResize`,
`onWindowScroll`, `onWindowOnline`, `onWindowOffline`, `onWindowPopState`, and
so on. The name after the prefix follows the element casing rule (the compiler
lowercases it, so `onDocumentKeyDown` and `onDocumentKeydown` are one listener).
There is no other spelling: no `document:` prefix, no special tag.

Semantics:

- **The element owns the listener.** It listens while that element is on the
  page and stops when the element leaves it: an `@if` arm closing, a keyed row
  leaving, a route change replacing the page. The author writes no cleanup. An
  element that leaves the page stops listening for good; the element the browser
  creates when the arm opens again, or the row comes back, is a new owner and
  listens from the moment it is inserted, in a served page, a client-rendered
  mount, and an arm or row the runtime inserts after a state change.
- **The handler receives the browser's real event, as a listener on that
  target would.** `event.target` is wherever the event happened.
  `event.currentTarget` is `document` for `onDocument*` and `window` for
  `onWindow*`, as for a listener added there with `addEventListener`, and the
  types say so (`KeyboardEvent & { currentTarget: Document }`, from
  `DocumentEventMap` and `WindowEventMap`). That holds when the handler's code
  runs after the browser's dispatch, too. The owning element is reached the way
  any element is in Markless, through an `element()` handle:

  ```tsrx
  let menu = element<HTMLDivElement | undefined>();

  @if (open) {
  	<div
  		el={menu}
  		onDocumentPointerDown={(event) => {
  			if (!menu?.contains(event.target as Node)) open = false;
  		}}
  	>
  		…
  	</div>
  }
  ```
- **Resumable like any other event, at the same cost.** The compiler records it
  exactly as it records `onClick`: an event record on the owning element whose
  name is `document.<type>` or `window.<type>` (`PROTOCOL_GLOBAL_EVENT_SEPARATOR`
  in `@markless/serializer/protocol-global-events`), with the handler extracted
  as a lazy symbol and its sync policy extracted the same way. A served page runs
  no framework code at load for it, and the first matching event loads exactly
  what the same handler written as `onKeyDown` on that element would: the same
  lean dispatch tier, and in the browser the same direct client renderer. A
  page never takes the full runtime because it owns a document or window
  listener.
- **Every owner is a listener on that one target, and the DOM's rules hold.**
  Two elements that both own `onDocumentKeyDown` both run for one key press, in
  document order of the owners. `event.stopPropagation()` in one of them does
  not stop the other document owners (listeners on one target all run), and
  keeps the event from every `onWindow*` owner, as it keeps a document listener's
  event from the window. `event.stopImmediatePropagation()` also skips the
  document owners after that one. These rules hold whether the handlers' code
  is already loaded or loads after the browser's dispatch. A component used
  many times, or an element inside an `@for` row, registers once per instance.
  Inside an `@for` row that is rarely intended, so the build warns with
  `MARKLESS_GLOBAL_EVENT_IN_ROW` and still builds; there is no way to silence
  it, as for every Markless diagnostic, so the fix is to move the prop outside
  the `@for`.
- **Not "only while visible".** The owner listens while it is on the page, seen
  or not. A handler that should act only while its element is in view checks
  that itself, or composes with `onVisible`.

#### Which events, and the build error for the rest

The names are generated from TypeScript's `DocumentEventMap` and
`WindowEventMap` (`packages/compiler/scripts/generate-global-event-types.ts`
writes both the compiler's list and the prop types), less the events that never
reach that target in the bubble phase:

- events fired at an element without bubbling (`focus`, `blur`, `mouseenter`,
  `mouseleave`, `pointerenter`, `pointerleave`, `toggle`, `invalid`, `cancel`,
  `close`, media events such as `play` and `timeupdate`, `load` and `error` of
  an element) are refused on both targets;
- window-own events (`focus`, `blur`, `load`, `error`, `resize`) are refused on
  the document and accepted on the window;
- `selectionchange` fires at the document without bubbling, so it is refused on
  the window;
- mixed-case names (`DOMContentLoaded`) cannot be spelled through the
  lowercasing rule, and the `webkit*` aliases fire as their standard names.

Any other name is the build error `MARKLESS_GLOBAL_EVENT_UNKNOWN`. When there
is a prop that works, its title names it: the bubbling form on the same target
(`"focus" does not reach the document; use onDocumentFocusIn`), or the same
event on the other target (`"resize" does not reach the document; use
onWindowResize`). A name that is no event the browser sends there, such as an
app's own `onDocumentSheetClosed`, has no prop to name; its suggestion says to
write the fact to a `shared()` state the two components read. The prop types reject the same names, so the editor and
`pnpm run typecheck` report them before the build does, and give the handler the
event type the map names (`KeyboardEvent` for `keydown`). In completions,
`onDocument*` and `onWindow*` rank below the element's own events, and first
once `onD` or `onW` is typed.

Element event props have no capture-phase spelling (a trailing `Capture` is
dropped, and the listener is the ordinary one), so neither do these: there is no
`onDocument*Capture`.

#### Ordering with element events

The listeners sit on the document and the window in the bubble phase. For one
browser event, element handlers run first, then document handlers, then window
handlers, as listeners at those places do natively. The served page's capture
listener on the container forwards the element's event before the document
listener forwards its own, and both go through the page's one dispatch queue, so
the lazy handlers run in that order too. An element handler that stops
propagation through its sync policy stops the event before it reaches the
document; one that stops it later, in its lazy body, still keeps the queued
document and window handlers from running. A document owner cannot stop an
element handler, which has already run. The relay records which phase each
stop call came from on the browser's event (element, document or window, and
which owner made an immediate stop), and the compiled handler of a document or
window record first asks the relay whether its owner still hears the event, so
the rules above hold for handlers whose code loads after the browser's dispatch
returned.

#### `preventDefault` before code has loaded

As with element events, the browser decides the default action when its
listener returns, and the handler's code is still loading then. The compiler
extracts the same sync policy it extracts for an element event
(`if (open && event.key === 'Escape') event.preventDefault()`), and it runs in
the listener: the relay raises its event at the owner synchronously, inside the
browser's own dispatch, so the container's listener runs the owner's policy
exactly as it would for a click on that element; the raised event reads its
fields from the browser's event and forwards `preventDefault()`,
`stopPropagation()` and `stopImmediatePropagation()` to it. So the first Escape
on a page that has run no code is cancelled. What cannot be cancelled on that
first event is anything the policy cannot express: a condition that reads the
DOM or calls a function fails the build with the existing sync-policy
diagnostic, exactly as for an element event.

#### Passive events

`scroll`, `wheel`, `touchstart` and `touchmove` are listened for passively
(`PROTOCOL_PASSIVE_GLOBAL_EVENT_TYPES`): browsers already treat touch and wheel
listeners on the document and window as passive so scrolling never waits for
code, and `scroll` cannot be cancelled at all. A handler on one of them whose
sync policy calls `preventDefault()` would do nothing, so it fails the build
with `MARKLESS_GLOBAL_EVENT_PASSIVE_PREVENT`; the fix is an ordinary `on*` prop
on the element that scrolls, or CSS `touch-action` / `overscroll-behavior`.
`stopPropagation()` in them is allowed.

#### How a listener reaches the browser

A page that owns no `document.*` or `window.*` record pays nothing for this
feature: its HTML and every chunk it downloads and runs are byte-identical to a
build without it.

Everything the feature costs lives in code that only a page owning such a record
loads:

- **The owner attribute.** The compiler writes `m:g="document.keydown ..."`
  (`PROTOCOL_GLOBAL_EVENT_OWNER_ATTRIBUTE`) on every element that owns one, in
  served markup and in the templates the browser builds arms, rows and pages
  from.
- **One relay per record name per document**
  (`packages/web/src/inline/global-relay.ts`). It listens on the document or
  window, and on each event raises a non-bubbling `CustomEvent` named after the
  record at every element that carries the owner attribute, in document order,
  with the browser's event as `detail`. Owners are found when the event fires,
  so an element that left the page (an `@if` closing, a row leaving, a route
  change) is simply not found, and one the browser inserts later is. A served
  page whose records name such an event gets the relay inline after its boot,
  served minified; an app module whose elements own one starts it with
  `import('@markless/web/fns/global-relay')`, so a page rendered or navigated
  to in the browser gets it from the module that needs it. A composed MDX page
  gets it the same two ways: inline when its composed records name one, and
  from the child's own module.
- **Routing, unchanged.** The raised event is an ordinary event on the owning
  element, so the boot, every dispatch tier, the runtime, a client mount and the
  direct client renderer route it with no change: the record named
  `document.keydown` matches it. The compiled handler of such a record starts by
  calling the carrier's `PROTOCOL_GLOBAL_EVENT_ENTER` function, which returns
  false when a stop call keeps this owner from the event and otherwise points
  the browser's event's `currentTarget` at the document or window; the handler
  then runs on the browser's event from `detail`.
- **Early events.** An event that lands while the shell is still parsing is
  held by an early capture script, served only on such a page, for the relay to
  replay.

A page whose records name one of these events takes the same dispatch tier and
client renderer it would take with the same handlers on element events
(`packages/compiler/test/global-events.test.ts` compares the two).

Native targets do not take these props in this version.

Validated by `packages/compiler/test/global-events.test.ts` (records, the
`@for` warning, the unknown-event and passive errors, and the same first-use
demand as an element event),
`packages/web/test/global-events.test.ts` (owners, order, removal, passive
registration, the policy inside the listener, each stop rule, `currentTarget`),
`packages/vitest-browser/browser/global-events/global-events.test.ts` (CSR and
SSR: Escape closes a served dialog with no framework module run before the key;
an `@if` removal stops it and a re-inserted dialog listens; two owners;
`onWindowResize`; element, document, window order; `currentTarget` and the
stop rules across owners; the first Escape cancelled before code loads; a route
change), `packages/bundler/test/global-event-relay.test.ts`
(a page without such a record has no relay, owner attribute or relay import; one
with it has all three), and the prop types in
`packages/compiler/test/typecheck-typescript7.test.ts`.

A pure pull graph also deletes a class of resumability hazards: resume is
always re-derivation, with no effect-ordering or "did it already run during
initial render" semantics to replay.

This matters double in the AI age: with one way to express any data flow
(derive it), generated code is reviewable by construction — stale-closure
effects, dependency-array bugs, and effect-ordering races are not lintable
mistakes here, they are unrepresentable. (Prior art: Ryan Carniato's
derived-first direction for Solid 2.0 — "you don't need effects; computed is
your effect.")

### What a handler sees of its form field

A handler's code can arrive after the visitor has typed again. Until its first
`await`, a handler still finds the field as it was at its own event: three
`onInput` handlers for `x`, `y`, `z` read `x`, `xy`, `xyz`. After an `await` it
finds the field as it stands, as any DOM handler does.

What such a handler writes to its field, itself or by setting the state the
field shows, lands under what was typed since: Escape that clears the field,
followed by typing before its code arrived, clears the old text and keeps the
new. That holds for later typing added at the end of a field with a caret. After
any other later edit (in the middle of the text, in an `email` or `number`
field, a checkbox, a select, a picked date) the visitor's version stays as it is
and the write is dropped. A caret the handler places with `setSelectionRange` or
`select` stays where later typing put it.

Every write to a field lands unless it answers text changed since. Two do: one
made by a handler of that field for an event before the later edit, and a loaded
value painted again after a save the edit came after (spec 12). A write from
anywhere else lands, whatever still runs: a Clear button, Escape, a timer. A
handler that hands its event on, or that is not compiled to run with the note,
cannot be told from another writer; the typed text stays while it runs.

Whose write a paint answers is a build fact where it can be. When a handler
always writes the state its field shows in its own synchronous run, a plain
assignment that no `if`, `return` or `await` comes before, the paint answers the
handler that ran last, and nothing is noted. Any other handler of a field that
shows state notes its event on what it writes (`@markless/web/fns/field-writes`),
and so does one whose field shows a prop, a shared or stored value or takes a
spread, one an `async` handler of the same edit runs beside, and every callback
prop. Only a page with such a handler loads that module.

A number has more than one spelling, and the visitor passes through several of
them: `12.` on the way to 12.7, `1.0` to 1.05, `-` to -3, an emptied field to
any. A write to the focused field is left out while its text already says the
number (a decimal comma counts as a point), or is a number half typed. The
state holds the number at once, and the field shows the state's own spelling
when the visitor leaves it. In `type="number"` that also holds for a state that
is text, such as `n.toFixed(2)`. A write that changes the number, such as a
limit or a button, lands as it is. The build marks the inputs this can happen
to (`numberField` on the template read): `type="number"` or a type it cannot
tell, and a text field whose value is not known to be text: state that starts as
text, a template literal, `String(…)`, a string method, or text joined with `+`.
State whose first value is unknown counts as text when all that is stored in it is
text, such as the field's own. State in a `shared()` instance follows the same
rule. An input written `readonly` is never marked. Only the update of a marked
input loads `@markless/web/fns/number-field`. Validated by
`packages/router/test/vite/typing-into-fields.test.ts`.

A handler can refuse an edit: it writes the state its field shows, and the state
stays as it was, so no update paints the field. The field is then put back to
what the state says: a limited or filtered text, a checkbox kept off, a select
kept on its choice. Text an input method is composing is put right when the
composition ends. A handler that writes nothing leaves what was typed. The build
marks such handlers (`fieldFollows`), and only they load
`@markless/web/fns/field-follows`; one that stores the edit as it is, or a radio
button's own value, cannot refuse and is not marked. Validated by
`packages/vitest-browser/browser/field-follows`.

A component may keep a copy of a value it is handed and change that copy before it
calls back, as the field and box parts of `@markless/ui` do. When the callback
writes the state its component is handed and leaves it as it was, the write still
counts as a change to that state, so the component takes the page's value again.
The build marks such callbacks (`handsBack`), and only they load
`@markless/web/fns/hands-back`; one that stores its argument as it is cannot
refuse and is not marked. Neither is a write made after the callback returned, in an
async function or one it only hands on (to `setTimeout`, say), which may answer older
text; in a marked callback such a write changes the state and announces nothing more. A computed the component is handed is told again only when the write left the
part it is handed as it was. A callback that writes nothing leaves the component's copy. Validated by `packages/web/test/hands-back.test.ts` and
`packages/router/test/vite/typing-into-fields.test.ts`.

In a `@for` row the component is handed values of the row's item, and a refused edit leaves the item as it was, so the row
would not be looked at. A marked callback there names the handed props it may write and the `shared()` fields they fill, each
with the component that fills it (`handsBack.row`; a component's interface lists its fields as `propCopies`). When it writes the
list, the row's next pass writes those fields again and tells the component those props changed, so a form field that shows one
is painted from what it reads now. In a component without state, only the edited field is painted. Everything else the component
keeps stays; a component handed the whole item takes every field it copies from it. Only such a callback loads
`@markless/web/fns/row-hands-back`. One that puts its argument into the item as it is does not, unless the row shows the item
another way or the callback stores it at times only. Validated by `packages/web/test/row-hands-back.test.ts`,
`packages/vitest-browser/browser/row-refuses-change/` and `packages/router/test/vite/typing-into-fields.test.ts`.

Choosing a radio button unchecks the one before it without an event, and that
one's handler still finds it checked.

The semantic graph pass records on each event record which properties its
handlers read or write (`fieldReads`: `value`, `checked`, `selectedIndex`,
`selectionStart`, `selectionEnd`, `valueAsDate`, `valueAsNumber`), through
`event.target`, `event.currentTarget`, a local that holds one, an `element()`
handle in a keyboard, paste or edit event, or state the field's `value` or
`checked` shows. An `input` or `change` handler that passes the event on counts
as reading `value` and `checked`. A page with such a record carries a small
inline listener that notes those properties as each event fires, and only those
handlers are compiled to run with the note; every other page is served
unchanged. The packer keeps that runtime out of any file a page without such a
handler loads, and a file holding only it is named by its path, so no other
page's import map lists it.

Not covered: the text of a `contenteditable` element, `selectedOptions`,
another control's field read from a click, a keyboard handler or a component's
callback that passes the event to a function, a handler passed through a
component to an element that has its own handler for the same event, unless that
one reads the field too, and `onDocument*` and `onWindow*` handlers. These read
the field as it stands. Validated by `packages/compiler/test/event-field-reads.test.ts`,
`packages/bundler/test/field-capture.test.ts`,
`packages/web/test/field-writes.test.ts` and
`packages/router/test/vite/palette-port.test.ts`.

### A form the browser fills in again

After a reload or a step back to a page that loads again, a browser puts back
what the visitor had typed and chosen, and raises no event for it. The server
knows nothing of those edits, so the fields and the state would disagree.

Once the page is shown, each field that differs from what was served is handled
by what it is:

- Typed text stays, and the field's `input` and `change` handlers run once for
  it, as for text just typed. What they write wins, so a limit still limits.
- A menu, tick box or radio button stays, and its handlers run once, only when
  each handler that hears it does nothing but change values of the page.
- Any other menu, tick box or radio button goes back to what was served. Loading
  a page never opens another page or saves something because of a choice.

The compiler decides which handlers only change the page. Such a handler is not
`async`, writes only state that `storage()` does not save and its own locals,
and calls only the event's own methods, functions of its file that hold to the
same, and the methods of plain data. What it stores in a state, puts in a list or
hands to a callback has to be plain data too: a field's value, an option's text,
a literal or something worked out from those. A call to a prop, an import or a browser
global makes it one that does more, and so does anything the build cannot
follow. A tick box that listens to `click` goes back too: running that handler
again would not be a press.

A field the visitor edits before the page is shown is left alone. A field no
handler hears stays as the browser left it. The server marks the elements whose
handlers do more with `m:back`, and a page whose handlers hear no edit carries
neither the mark nor the script. A block streamed in later is marked the same
way. In a prerendered page with a block the browser fills in, no menu, tick box
or radio button is chosen again, because that block carries no marks.

### A received callback as the handler

A component may hand a callback prop it received straight to an event prop, on
a native element or on a part it renders:

```tsrx
function Key({ onPress }: { readonly onPress?: (event: MouseEvent) => void }) @{
  <button onClick={onPress}>Go</button>
}
```

The semantic graph pass reads `onClick={onPress}`, where `onPress` resolves to
one of the component's own props, as the handler
`(event) => onPress?.(event)` (the parameter is renamed when the prop itself is
called `event`). Everything downstream sees an ordinary handler that invokes a
callback prop, so:

- each instance runs the callback its own parent passed, with the DOM event as
  the callback's first argument, and its writes land on the graph nodes of the
  parent that passed it, including subtree-scoped `shared()` state;
- an instance whose parent passed no callback runs nothing;
- a parent that passes something other than a callback, such as a function
  call's result or a `let`, still stops the build with
  `MARKLESS_CAPTURE_OPAQUE_PROP`, as it does for any handler reading that prop.

Only a bare identifier naming a prop is rewritten. A `@for` row binding of the
same name, a component-local function, or any other expression keeps its own
meaning. Validated by `packages/vitest-browser/browser/direct-callback.test.ts`
(CSR and SSR resume) and `packages/compiler/test/direct-callback-prop.test.ts`.

### What a callback prop is handed

A call of a callback prop is an ordinary call, whichever files the caller and the
callback are written in. It runs where it is called: a statement after the call
reads the state it wrote. Its return value, or a promise of it from an `async`
callback, is the value of the call, and an error it throws is thrown there. The
code of the callbacks a handler may call loads before the handler starts.
Validated by `packages/router/test/vite/found-defects/ordinary-code/callback-props.ts`
and `packages/web/test/read-after-write.test.ts`.

A handler may ask whether an optional callback was passed (`if (onSave) onSave()`,
`onSave && onSave()`, `if (!onSave) return`). No payload holds a function, so the
question goes to the same capture slot the call goes through: it answers the function
for a caller that passed one and `undefined` for a caller that did not.

### Callbacks a component hands on through its props

A component's props reach a child through a spread in either signature form:
`function Pad({ children, ...rest })` spreading `rest`, or `function Pad(props)`
spreading `props`. Both carry every prop the consumer passed (the rest form less
what the signature took out), so a consumer's `onClick` on `<Pad>` becomes an
event record on the element `Pad` spreads onto, and a child component's handler
that calls a prop it got through the spread runs the consumer's callback.
A child component follows a value that came through the spread as it follows one
written out on its tag, its `@if` blocks and lists included. Validated by
`packages/vitest-browser/browser/spread-props-follow` (CSR and SSR resume).

A widget root files the callback it is handed into a callback slot. When a
component hands a root a callback it only received, by name
(`<toggle.root onChange={onChange}>`) or inside its props spread
(`<toggle.root {...rest}>`), the semantic graph pass reads that prop as the
component's own `(value) => onChange?.(value)`, the same lowering as a received
handler above. The family's module graph interface lists the props each root
files into a slot (`callbackSlotProps`), which is how a consumer in another
module knows to lower them. Each instance then runs the callback its own parent
passed, and an instance whose parent passed none runs nothing. Validated by
`packages/vitest-browser/browser/callback-spread.test.ts` (CSR and SSR resume) and
`packages/compiler/test/callback-spread.test.ts`.

A component that hands a received callback to a child (`<Choice onPick={onPick} />`)
does so wherever it places that child, an `@if` arm the browser renders included.
Each call runs the callback the consumer of that instance passed. Validated by
`packages/router/test/vite/migration-defects.test.ts` (production build) and
`packages/web/test/forwarded-rebound-symbol.test.ts`.

### Components in nested keyed rows

A component placed inside keyed `@for` loops is one instance per row of every
loop around it: its instance path carries a `r:<key>:` segment for each
enclosing row, outermost first (`r:b:r:y:c0:`). When one of those rows is
unkeyed it has no identity to carry, and an interactive child refuses as it
does in a single unkeyed row.

A handler in such a component that reads a row value it was passed (`group`,
`item`) finds it by key, not by position: the inner rows of every outer row can
sit side by side in one parent. The compiler records the chain of rows that
holds the value: the outermost row's collection on the graph, each inner row's
collection read off the item around it, and the key path every row is named by.
At dispatch, the keys come from the record's own path. A callback such a
component writes runs on its own row's instance even when a component further
down calls it: the caller names the callback's bound row, cut to the rows that
row was placed by. A chain the compiler
cannot describe (an inner collection that is not a static path off the enclosing
item) stays the build error it is today. Validated by
`packages/vitest-browser/browser/nested-row-components.test.ts` (CSR and SSR resume),
`packages/compiler/test/nested-row-locals.test.ts` and
`packages/web/test/row-bound-path.test.ts`.

### Event handler arrays and sync policy

Event and behavior props accept either one expression or an array of expressions:

```tsrx
<button onClick={[saveDraft, closeDialog]} />
<div onVisible={[recordImpression, preloadDetails]} />
<canvas attach={[chart(config), resizeCanvas]} />
```

For `on*` event props, array entries run in authored order. The runtime stops at
the first thrown or rejected entry and routes the error through the normal error
boundary path. Graph writes already committed by earlier entries are not rolled
back. Return values are ignored for ordinary events. For event props with
lifecycle cleanup semantics such as `onVisible`, returned cleanup functions are
stored and later run in reverse order.

Event handlers are lazy-loaded behavior, so the browser cannot wait for handler
chunks before deciding default actions. For v1, only browser-critical
cancellation/propagation is allowed to run synchronously. When the compiler sees
`event.preventDefault()` or `event.stopPropagation()` inside an event handler, it
tries to extract the smallest equivalent sync policy from the surrounding
condition. That policy may read only already-resumed framework graph state,
serializable constants/props, and simple event fields. It may not import code,
call arbitrary user functions, await async work, read DOM resources, or perform
graph writes in v1. State writes remain in the lazy handler chunk.

This extraction uses the TSUI semantic graph: `onKeyDown={...}` is an event
attribute, its value is a normal function AST, the guard is an `IfStatement`,
and graph-state reads/writes are resolved through the same binding map used by
state lowering. No inline DOM closure is required for the authored handler.

A handler that calls a parameterless method returned by a `shared()` factory
carries that method's body instead of the call, because the browser has no
factory instance to call it on. Everything the body reads and writes is rewritten
to its graph node, including reads inside the body's own locals, so a body of
several statements lowers with no factory local surviving into the handler
module.

```tsrx
let menuOpen = state(false);

<input
  onKeyDown={(event) => {
    if (menuOpen && event.key === "Escape") {
      event.preventDefault();
      menuOpen = false;
    }
  }}
/>
```

The compiler records a sync policy equivalent to:

```ts
if (graph.read(menuOpenId) && event.key === 'Escape') {
	event.preventDefault();
}
```

The `menuOpen = false` write still runs in the lazy handler symbol after the
runtime imports it. If the cancellation/propagation condition cannot be proven
from graph state, constants/props, and event fields, compilation fails with a
diagnostic rather than silently emitting a handler whose default action is too
late to matter.

A guard on a prop is answered by what the caller passed, wherever the component is
placed. A prop backed by the caller's state or computed value reads that node. A prop
with no such source (a constant, a `@for` row's item) reads the value stored for that
copy of the component, which its composers carry when the prop is handed down. A
function the caller wrote counts as present. A computed value a guard reads is served
with its value where the inline boot can read it before any decoder loads.

A served element whose event record carries a sync policy names it in its `m:on`
event host attribute (`05-resumability-payload.md`, "Event host attribute"), in
the shell, in a served `@try` arm and in a streamed arm. An unconditional policy
is spelled inline (`p`, `s`, `ps`); a conditional one indexes the container's
sync-policy table. The inline boot and the streamed-arm executor walk from the
event target up to the nearest element whose entry for that event names a
policy and run it before the event returns. The policy is never found by the
element's position, so a script that changed the page before Markless woke
cannot make a form submit natively.

Because that walk stops at one element, the server writes into its entry what
the hosts around it would do as well: a plain `onClick` inside a link whose own
handler calls `preventDefault()` is served with `p`. Two policies join into one,
in which the outer one counts only where the inner one let the event through. An
event host inside a streamed arm gets the policy of a host around the arm in its
own event record, and the rows of its lists get theirs as marks beside a table the
arm brings (`rowPolicies`). A guard that reads state is answered in a streamed arm
only when the page around it serves one too. So a page without such nesting is served unchanged, and no
script on any page knows about it. Not joined: the check of a form sent in
place, a host another system owns, and an event that never reaches the outer
element (`cancel`, `invalid`, `beforetoggle`). Validated by
`packages/web/test/enclosing-policies.test.ts` and the test named below.

The inline boot is the last thing in the document, so a press can come while the
parser is still above it. A capture script in the head keeps such events for the
boot, which dispatches them in order, and applies the same `m:on` policy while
the event is being sent: an unconditional `preventDefault` is called at once. A
conditional policy may read state served at the end of the page, so an early
`submit` or `click` with one is kept from the browser until the boot has run the
policy; if that lets it go, the browser's own action is repeated then, unseen by
handlers. The other event types are left to the browser, since their action
cannot be repeated. The policy half ships only on a page whose records can cancel
an event (`inline/early-events.ts`), and a form sent in place stays the browser's
until the boot is there. Validated by
`packages/router/test/vite/early-press.test.ts`.

#### Data a browser takes only during the event

A drag's data can be written only while the browser is sending `dragstart`, and
what was dropped can be read only while it is sending `drop`. A handler that is
already loaded runs in time: the promises between the listener and the handler
settle before the browser moves on, but one `import()` does not. So on a served
page a pointer over an element with `onDragStart`, or over a list whose rows have
it, wakes the page the way a pointer over a button does. A drop target answers
`dragover` first, and that event wakes the page before the drop. A listener also
reads `event.dataTransfer` once while the event is being sent, since Firefox
answers `null` to a handler that is the first to read it later. Both live in
`inline/drag-data.ts`, which only a page whose records name `dragstart` or `drop`
serves, a streamed arm's records included.

On a slow connection a drag can still start before its handler has arrived; that
drag carries no data, and the next one does. The handler must use the data before
its first `await`. Validated in three browsers by
`packages/router/test/vite/drag-data.test.ts`.

A build packs a page's handlers together and keeps what it loaded, so a repeated
`import()` there costs nothing. A dev server serves every module as its own file
and each `import()` costs a task, so in development the runtime loads the code of
`dragstart` and `drop` handlers, and the callbacks they call, when it registers
them, and keeps it. Builds contain none of this. The first drag right after the
dev server started can still be too early, since the server compiles the handler
only then.

A page drawn only in the browser reads `event.dataTransfer` in its own listener,
for the same Firefox reason. Validated by
`packages/web/test/pointer-primed-csr-preload.test.ts`.

For `attach`, behavior entries install in authored order and clean up in reverse
order. Each behavior has its own serialized input and code reference, so one
behavior can be lazy-loaded or diagnosed independently from the others.

### Symbol loading and event wiring

Extracted symbols are lazy-loaded, but normal framework-owned wiring does not
turn into QRL-like user values or per-node DOM closures. Authored event props
compile to encoded `markless/view` records:

```txt
DOM locator + event name + optional sync policy IR + ordered handler symbol IDs
```

The generated HTML does not need an `onClick={async (...) => import(...)}` shape.
Each event host carries one `m:on` attribute holding, per event, a short index
of its record and its sync policy, read by the one delegated listener at the
container (the JSAction shape); no handler code or symbol id is written on the
element. The view arena locates every other host by DOM-order streams, skip
runs, branch anchors, or other private locator data, then the resume module
builds internal side tables such as `WeakMap<Element, EventRecord>`.

An event record reaches the graph through the instance its symbols were
rendered with. A composed child's symbol IDs carry that instance path (see
`03-state-graph.md`, "Graph node identity"), so resume recovers the instance
from the ID it loaded and answers the symbol's graph reads and writes on that
instance's nodes; no separate instance field is added to the record. A bound
callback symbol names the component edge it was bound through instead of
carrying the path in its own ID, so its instance is recovered from that edge —
and only the child symbol is re-scoped, because the parent's capture routes are
already page-space graph references.

The compiler and bundler own event discovery, locator assignment, symbol IDs,
chunk/export tables, and compact resolver rows. The browser resumer does not
scan QRL-like attributes ahead of an event, infer event names from markup,
discover chunks, or plan symbols. CSR may use the same event-record model after `render()` creates a
live container, but CSR does not use the inline SSR resumer to avoid component
execution.

Dynamic imports are owned by a generated symbol resolver, not by each event prop.
The resolver is a page/build-scoped module or equivalent compact runtime table
that maps symbol IDs from `markless/view` to chunks and exports:

```ts
const symbolManifest = [
	1,
	'build-ab12',
	null,
	['/build/chunk-ab12.js'],
	['onKeyDown_7', 'textBinding_8'],
	{ 7: [0, 0], 8: [0, 1] },
];

const moduleUrls = symbolManifest[3];
const exportNames = symbolManifest[4];
const symbolRows = symbolManifest[5];

export function loadSymbol(id: number) {
	const row = symbolRows[id];
	if (!row) {
		throw createUnknownSymbolError(id);
	}

	return import(/* @vite-ignore */ moduleUrls[row[0]]).then((mod) => mod[exportNames[row[1]]]);
}
```

The exact resolver tuple layout is private build output. Table data may scale
with symbol count, but the executable loader source must stay constant-size: no
generated `switch (id)`, no generated `case` per symbol, and no per-node import
closures. The build integration finalizes module URL/specifier entries after
chunk emission, then the browser receives only the resolver table needed for the
current build or page, plus enough build/protocol identity to fail closed if
`markless/view` references a symbol the resolver does not know. The default
browser runtime must not fetch or parse build metadata such as the bundle
graph to discover symbol chunks; that output is build/tooling/adapter
metadata, not the runtime symbol-loading primitive.

The same resolver path is used for event handlers, DOM update symbols,
`attach={...}` behavior symbols, async computed run functions, and other lazy
runtime behavior. Captures are materialized by the runtime from graph references,
serializable constants, props/shared references, and element locators; they are
not serialized as arbitrary function closures.

A DOM update symbol has no captures: its record hands it the value to write. Every
place a component is used therefore runs the same update symbol, and the compiler
plans no bound resolver row for it.
