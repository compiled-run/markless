# State Graph

Author-facing graph state semantics, async derivation, shared state, identity, and graph serialization requirements.

## State System

### Surface API

The author-facing graph data model is three intent-named APIs imported from
`@markless/core`:

- `state()` creates graph state.
- `computed()` creates sync or async derived graph state.
- `shared()` creates a named graph root that can be shared across request,
  container, page, or component-library UI graph instances.

Signals, stores, subscriptions, and object-state representation are
implementation details of graph management. `onVisible` is an element event
prop, not a state primitive.
The two local-state APIs, available in any `.tsui` file (components and shared
logic alike), must be imported by the file that uses them:

```tsrx
import { state, computed } from '@markless/core';

export function Counter() @{
  let count = state(0);
  let double = computed(() => count * 2);

  <button onClick={() => count++}>{count} / {double}</button>
}
```

- `state(initial)` — reactive value. Read it as a plain variable; write with
  plain assignment/mutation. Scalars compile to one reactive cell; objects and
  collections compile to field/path-granular reactive data. There is no separate
  `store()` primitive.
- `computed(fn)` — lazy derived value. Read as a plain variable. Sync computeds
  re-derive from their dependencies when read; re-derivation reconciles into the
  same node so only changed paths invalidate. Async computeds are compiler-known
  async graph nodes with pending/error/value state, cancellation, and dependency
  keys. Computeds are not writable (no optimistic-write semantics in v1; revisit
  if real apps demand it).
  A read after a write sees the write, in the same handler and in whatever that
  handler calls: `count++; send(doubled)` sends the new value, through objects,
  arrays, `shared()`, a computed over a computed, a prop, a loop, or after an
  `await`. The compiler names, per handler, the sync computeds its writes reach
  that something may read afterwards; only those handlers carry the derives.
  Values paired with a refreshing async value keep the pairing rule below.

```tsrx
import { state } from '@markless/core';

let count = state(0);
let session = state({ user: null, status: "anonymous" });

count++;                  // invalidates the scalar cell
session.user = user;      // invalidates only the `user` path
session.status = "ready"; // invalidates only the `status` path
```

### Scoping model

A tree is a constrained graph: one root, parent/child ancestry, no arbitrary
cross-edges. UI structure is usefully tree-shaped, but state dependencies are
not. One state path may feed unrelated DOM updates; one derived value may depend
on local state, shared request state, and another derived value; one event may
write several paths. That is a general directed graph, not a component tree.

State is therefore graph-scoped, not render-boundary-scoped. A component may
create a local graph scope during initial render, but updates do not belong to
the component and never re-enter the component body during browser resume.
Components are just ways to create local graph scopes, attach reads/writes, and
project graph values into DOM.

`shared()` lifts that same graph model into a named dataflow. Some named graphs
are app or container state; others are UI graph instances used by
headless UI libraries and design systems whose pieces are authored as separate
components. This is different from hooks and context, which scope state through
render order, provider ancestry, component subscriptions, and rerender
boundaries. In this framework, the boundary is the dataflow:

```txt
where the graph instance lives
which DOM updates read it
which handlers write it
where it must serialize
where it must sync across runtimes
```

That distinction is core to marker-free resumability. Because the compiler owns
the dataflow graph directly, authors do not mark lazy boundaries or manually
construct state boundaries with providers; the graph itself is the resumable
unit. Resuming means loading the symbol touched by an event, materializing its
graph references, applying writes to graph nodes, and running the DOM updates
that actually depend on those paths.

### No effects, no tasks — by design, not omission

There is no `effect()`/`task()` primitive and never will be. A computed and an
effect are the same node (a reactive computation); the only difference is that a
computed is **pull-based** (runs when read) while an effect is **push-based**
(runs because deps changed, with no consumer). That push property is exactly
what breaks resumability (eager self-waking code) and exactly what enables
spaghetti (reacting to state you don't own). Removing it yields the framework's
core invariant:

> **The entire graph is demand-driven from the DOM.** State → computed →
> DOM updates, where compiler-generated DOM update symbols are the only effects in the
> system. Nothing computes unless the screen needs it.

The classic uses of effects each have a better home:

- _Derive state from state_ → `computed()`.
- _Fetch data from state_ → `computed(async ...)` plus a TSUI async boundary.
- _Streams, sockets, async iterators_ → event sources that write into state at
  the site that owns the source (a handler or an `attach` behavior); derived
  values never mutate. A token append is a state write, and a derived transcript
  reconciles so only the changed message re-checks.
- _"When X changes, update Y"_ → an antipattern in every fine-grained system;
  with no render loop, every mutation originates at an identifiable site (an
  event handler), so co-locate the side work there as a plain function.
- _Sync external targets_ (`document.title`, imperative DOM) → these are DOM
  updates to targets the template can't express; solved at the template level,
  not with lifecycle APIs.
- _React to state you don't own_ → deliberately unsupported.
- _Eager browser setup_ (third-party widgets, canvas init, observers) →
  host element behavior through `attach`.

### Derived reconciliation

A computed keeps one persistent graph node. Each re-derivation produces a new
value; the runtime structurally reconciles that value against the node's
previous value and invalidates only the paths that changed.

- Objects reconcile by field. A field that did not change invalidates nothing.
- Arrays reconcile by key when a key is declared for that array through the
  runtime option `reconcile.keyed[{ path, keyPath }]` on the computed node,
  where `path` names an array inside the derived value and `keyPath` is read on
  each element. Without a declared key, arrays reconcile by element identity.
  Index is never identity on its own: two different elements at the same
  position are never reported as the same element. Keyed matching applies to the
  element at the same slot, so a reorder reports the array's own path instead of
  following elements to their new positions: graph paths address elements by
  index, every index past a move names a different element, and the subscribers
  reading those indexes must re-check — moving rows by key is the DOM layer's
  job.
- Keys must be well formed for keyed matching to apply. In a declared-keyed
  array, every element on both the previous and the next side must have a key
  (reading `keyPath` must not produce `undefined`), and keys must be unique
  within each side. If either side breaks that rule, the array falls back to
  structural reconciliation and the array's own path is reported: the runtime
  never matches the well-formed part by key and the rest by index, and never
  matches by index. Falling back is silent in production because the result is
  still correct, only coarser; a debug-enabled build reports a diagnostic naming
  the array path and the offending key. A key that changes for the element at
  the same slot is not a malformed array — it is an ordinary keyed mismatch,
  which is structural and likewise reports the array's own path.
- Reconciliation never mutates a value. It compares, replaces the node's value,
  and reports the changed paths. `computed()` stays read-only; there is no
  draft, patch, or other mutation API.
- Object identity produced by the derive function is preserved. An element the
  derive function returned unchanged is still the same object after
  reconciliation, which is what keyed rows and element handles rely on.
- Invalidation fan-out is proportional to the changed paths: the work that
  follows reconciliation — dirty paths, woken subscriptions, DOM updates — is
  sized by what changed, not by the size of the value. Comparison itself is not.
  Reconciliation still visits the containers it compares, so each array or
  object level costs O(length) to compare, and the saving is that a subtree
  whose reference is `Object.is`-identical to the previous one short-circuits
  without being walked. Reconciliation makes no sublinear-comparison claim: that
  would need change metadata from the derive function, which the compiler does
  not supply today.
- A derived value may share objects with the state it derives from, so in-place
  writes into those objects are detected within the same flush: the write
  records the touched object together with the path written beneath it, and
  reconciliation reports that path (the write-touched rule). The rule applies
  both where the new derived value still holds the same object reference and
  where only the previous value held it — an in-place write leaves that previous
  value already carrying the new field, so comparing a rebuilt copy against it
  would otherwise see two equal objects and report nothing.
- Async computeds reconcile the fulfilled value the same way and expose
  `status`, `version`, `key`, and `error` as separate paths, so a pending
  re-run carrying the prior value invalidates only those paths. A fulfilled
  value is compared structurally: an async result can land long after the flush
  that wrote the state it embeds, so identical nested references are not
  evidence that nothing changed there and each is reported at its own path,
  while a fulfilled value identical to the previous one at the root reports the
  whole node.

### Async derivation and TSUI boundaries

Async is v1 core, not a deferred resource layer. Without a first-class async
path, users will rebuild effects by hand with `loading`, `error`, and `data`
state. The framework instead treats async as derived graph state:

```tsrx
import { computed } from '@markless/core';

function UserRoute() @{
  const user = computed(async ({ signal }) => {
    const id = route.params.userId;

    const res = await fetch(`/api/users/${id}`, { signal });
    if (!res.ok) throw new Error("Failed to load user");

    return await res.json();
  });

  @try {
    <Profile user={user} />
  } @pending {
    <Spinner />
  } @catch (err) {
    <ErrorView error={err} />
  }
}
```

Semantics:

- `computed(async ({ signal }) => ...)` creates a lazy async graph node. It does
  not run at creation; it runs only when demanded by a DOM update or TSUI async
  boundary.
- Reactive reads in the body form the dependency key for the async node. When
  that key changes, the runtime creates a new request version. A key part that
  holds an object or array (a whole `filters` object handed to a helper)
  changes whenever a write lands inside it: the object keeps its identity when
  a field is written, so identity never decides that it stayed the same.
- A read after an `await` whose path is known before the await starts (a state
  path such as `filters.q`, a prop path such as `route.params.id`, or such a read
  inside a component-body helper the body calls) joins the key exactly as if it
  had been copied into a `const` before the first `await`. Its value is taken
  when the run starts; if it changes while the run waits, the run is aborted and
  a new run starts with the new value, so the committed result is the one a read
  after the await would give.
- A read whose path depends on the awaited value is a compile-time diagnostic
  (`MARKLESS_ASYNC_POST_AWAIT_READ`): a computed member key that holds an
  `await`, or a body local assigned from awaited work, such as `items[res.id]`.
  The key is fixed before the await, so it could only hold the whole
  collection. Such a lookup inside a called helper is not detected; it stays
  correct because the whole collection is then a key part. Return the awaited
  value and do the lookup in a sync computed:

```tsrx
import { computed } from '@markless/core';

const picked = computed(async ({ signal }) => fetchPick(signal));
const item = computed(() => items[picked.id]);
```

- Async computeds compose through their key phases. If an async computed's
  dependency closure contains an unsettled async computed, the dependent
  becomes pending without its function running. Settlement of that closure
  retries the dependent key phase. All unsettled async dependencies discovered
  by the key phase are demanded in parallel; they are not serialized by source
  or document order. If any required dependency rejects, the dependent rejects
  without running its function.
- Values shown together never mix old and new data (2026-11-04,
  async-error-states). While an async value refreshes, anything that reads it
  together with an input of its key reads that input as it was when the shown
  value was fetched: a sync computed, a composite template expression, a list
  row, a child prop expression, an event handler, and the key of an async
  value that reads it. The key closes through async inputs, so a value read
  by a key also carries the inputs that value was fetched with. When the new
  value lands, every such reader moves to the new inputs in the same commit,
  even if the new value equals the old one. Inputs outside the key stay live,
  and a value that reads no async value is never held, so a write shows at
  once wherever only that state is read. The pairs come from the static
  dependency records (each reader's dependencies and each async value's key
  reads); the runtime only remembers, per async value, the inputs its shown
  value was fetched with (`valueInputs`) and the key that produced it.
  - A value whose async inputs were fetched for different versions of one
    input (one landed, the other is still on its way) keeps its last result
    until they agree. So does a value that reads a held input through a sync
    computed with no async input of its own, or that reads a whole object
    whose field is held: neither can be recomputed with the held version.
  - An async value whose own key moved while an async input refreshes (an
    input that the refreshing value's key does not read) runs at once on the
    held inputs, publishes its answer while still pending, and runs again for
    the new inputs when its async input lands, in whichever order the two
    land. If its key did not move, it waits as before; a served value's key
    is compared over the page's own objects, not the copy in the payload.
    When the async input's refresh fails instead, the value settles on its
    last answer and runs again once that input answers.
  - An event handler reads the inputs it pairs with an async-backed value the
    same way, except an input the handler writes: that stays live, so two
    clicks count as two. This pairing is separate from a save's hold, below.
  - While a save's hold still shows a state at its earlier value, an event
    handler's own run (before its first `await`) reads that state, and any
    sync computed over it, as shown, so a second press acts on what is on
    screen. Three things read the new value instead: what that same run has
    already written (and computeds over it), the inputs an async value works
    out its key from, and all code after the first `await`.
  - The clicked control's own text (2026-11-10, owner, UC23): text inside a
    control element (`button`, `select`, `option`, `textarea`, `label`, the
    nearest one enclosing the text) reads the state that control's own
    handlers write as written, while the async parts of the same text stay
    as shown. See 12-arm-rendering D8.
  - A block that shows a chain (one async value fetched from another it
    also shows) keeps it matched after a failed link: the links above it show
    the answers the block last showed with every link settled, until the
    failed link is asked again (12-arm-rendering D8, Failed refresh). While
    the chain loads, each link shows its own answer as it lands.
  - A keyed list whose rows hand a component an async value reads its own
    collection beside that value (2026-11-29, async-dx UC13): a list keyed
    by the picked id (`@for (const id of [docId]; key id)` with
    `<Editor doc={doc} />`) keeps the shown row while `doc` refreshes, and
    the new row mounts with the new document, so a child keyed by the
    picked id starts from that subject's data, not from nothing.
  - Mixing on purpose: read an input the fetch does not read. A search box
    that writes both `query` and `searched`, with the fetch reading
    `searched`, can compare `results.q !== query` to dim stale results.
- A sync context — a template read, sync computed, or dependency record — reads
  an async computed as the boundary-guarded snapshot value. A bare read is that
  value, never status or snapshot metadata. Sync computeds may depend on async
  computeds; readers of the sync computed gate on its complete async ancestor
  closure and must still be dominated by an async boundary when an ancestor can
  be pending or rejected.
  The server renders before an async value settles, so the page carries no
  value for a sync computed over one that no markup shows. When something
  reads that computed in its own turn (a handler, a behavior, a child's prop),
  it derives as the page resumes, before the first handler runs, once its
  async ancestors have settled. One that throws there is reported and the page
  keeps working.
- Async chains have the same graph semantics during blocking SSR, streaming
  SSR, browser resume, and CSR. Demand and settlement are independent of
  boundary document order. Each async computed runs at most once during a
  server render, even when multiple boundaries demand it.
- Async dependency cycles are compile-time errors, including cycles whose path
  crosses one or more sync computeds.
- The runtime passes an `AbortSignal` to async computeds. On dependency-key
  change or disposal, stale work is aborted when possible; stale promise
  resolutions are ignored even if the underlying operation cannot abort.
- `@try` / `@pending` / `@catch` is the only v1 UI mechanism for observing async
  pending/error state. There is no public `resource()`, `.loading`, `.error`, or
  `track()` API.
- A template read of an async computed must be dominated by an async boundary.
  Missing boundaries are compile-time diagnostics in v1. A future router may
  provide route-level implicit boundaries, but the v1 compiler should keep the
  rule explicit.
- A `state()` whose initial value reads an async computed (`state(rows)`,
  `state([...rows])`, `state(rows.length)`), directly or through a sync
  computed over one, fails the compile with
  `MARKLESS_STATE_INITIAL_ASYNC_VALUE`, naming the state and the async value.
  The initial value runs once when the component is created, outside any
  `@try`, and v1 does not define what the state holds before the value
  arrives (open: start pending, or take the value when it lands). Derive with
  `computed()` and read it inside the `@try`, or keep only the user's edits in
  state and show `computed(() => edited ?? rows)`.
- A `const` in a component body that names a part of an async computed
  (`const entry = loaded.entry`, `const { entry } = loaded`) is another name
  for that part, so it may be written above the `@try` that shows it. A
  constant worked out from one (`loaded.entry.title.trim()`) fails the compile
  with `MARKLESS_ASYNC_BOUNDARY_REQUIRED`, because the body runs before the
  value arrives; write it as a `computed()`.
- An async computed that no `@try` in its file shows, directly or through
  another computed, never runs. Handing it to a child component outside
  `@try`, or reading it in an event handler, is therefore the same
  compile-time error (`MARKLESS_ASYNC_BOUNDARY_REQUIRED`). A `@try` inside
  the child does not wait for a value it is handed. Values from `shared()`
  are left out, because another file may show them.
- Initial render streams boundaries with authored `@pending` arms by default;
  blocking render is an explicit opt-out. Boundary flushing and deadline rules
  are owned by [12-arm-rendering.md](./12-arm-rendering.md); they do not change
  async dependency composition.
- On browser revalidation, a dependency-key change makes the boundary pending
  for the new key. The deadline-gated arm rules determine whether the prior
  settled content remains visible or the authored `@pending` arm commits.

Deferred: development-time diagnostics for avoidable async waterfalls. They are
an observability feature, not part of the composition semantics above.

Internally, the compiler can lower the single author-facing function into a
resource-shaped pair:

```ts
_asyncComputed({
	key: () => ({ id: route.params.userId }),
	run: async ({ key, signal }) => fetchUser(key.id, signal),
});
```

That split is an implementation model, not public API. It keeps the authoring
surface aligned with JavaScript `async`/`await`, while giving the runtime the
explicit dependency key, cancellation hook, version counter, and serialization
record required for resumability.

Rationale: runtime-only tracking systems lose dependencies after `await` unless
users manually read them before suspension; Qwik solves that with `track()`, and
Vue/Angular document the same synchronous-tracking constraint. Svelte's compiler
restores tracking after `await` in compiler-visible expressions, but reads in
called helpers lose it. This framework takes the TSUI-only route: no marker; the
compiler captures every statically known read into the key before the run
starts, and refuses only reads whose path comes from the awaited value.

The state, async, element, event, and element-behavior APIs are
**compiler-rewritten framework APIs**, not runtime reactive values. Authors must
import APIs such as `state`, `computed`, `shared`, and `element` from
`@markless/core`; bare calls are diagnostics. The compiler recognizes these
APIs through their imported bindings, rewrites supported `.tsui` usage, and the
runtime stubs fail loudly if called directly without compilation. There is no
`Signal`/`Tracked` type in the public API. Event handler props are camelCase
(`onClick`, `onInput`), matching TSUI event-prop convention — no directive
namespace. Element handles use the host prop `el`, which only accepts imported
`element()` handles. Element behaviors use the host prop `attach`, which only
accepts compiler-known element behavior expressions.

`state()`/`computed()` may be created anywhere in a call tree rooted in a
component or shared instance — including helper functions in non-component
`.tsui` files. Creation at **module scope** is a compile-time
diagnostic in v1: module-scope state would be shared across requests on the
host runtime and has no home in the per-document serialization payload.
Request, container, and page state is declared with `shared()` definitions
instead.

A plain function, constant or class a `.tsui` file exports is a real export of
its compiled modules on the server and in the browser, carried with the
module-scope declarations and imports it reaches, so other code imports it
statically or through `import()` as from a `.ts` file. Because it ships to the
browser with its file, the browser build refuses one that reaches server-only
code (a Node built-in, or a server env value or env file), naming the export.

### Implementation: compiler-owned graph state

**Imported framework APIs (compiler-rewritten).** The compiler knows every
`state()`/`computed()` creation site whose callee resolves to an import from
`@markless/core`, so every read of that binding compiles to a graph read
(`_get(count)`) and every supported write compiles to a graph write — including
reads inside closures, template expressions, destructured aliases, and
non-component helper functions in `.tsui` files. Reactivity crosses `.tsui`
function boundaries with zero ceremony; "transporting reactivity" is not a
concept users need.

This rewrite is driven by TSUI semantic analysis, not by the lowered output or
string matching. The state compiler consumes the TSUI structural graph plus
normal JavaScript/TypeScript AST and scope information:

- Imported `state()` / `computed()` calls in variable declarators become graph
  bindings owned by the nearest stable TSUI graph scope. Bare calls with the
  same names are rejected with a diagnostic that asks the author to import the
  API from `@markless/core`.
- Reads in TSUI expression children, element attributes, event handlers,
  behavior inputs, computed bodies, and nested helper functions resolve through
  the lexical binding map and lower to graph reads when they target a known
  graph binding or alias.
- `AssignmentExpression` and `UpdateExpression` nodes lower to graph writes
  when their left-hand side resolves to a graph binding or graph path.
- Object and array literals passed to `state()` are analyzed as syntax, so
  static keys, literal values, and initial nested paths are known before the
  serializer runs.
- Dynamic values are still validated at runtime serialization. Semantic
  analysis can classify the origin and path; it does not pretend to know the
  concrete value returned by an opaque function, network request, or
  third-party library.

#### Graph node identity

Every graph node has one compiler-minted id. The id families are `state:<name>`,
`computed:<name>`, `element:<name>`, `prop:props`, and
`<sharedDefinitionId>/state:<name>` for nodes owned by a `shared()` definition.
Ids are per module, so two modules may mint the same string for unrelated nodes.

Composition is what makes those ids page-unique. When a page composes a
component from another module, the composing layer qualifies each of that
child's node ids with an **instance path**: one `c<componentEdgeIndex>:` segment
per component edge it was composed through, outermost segment first. A child two
edges deep reads `c0:c3:state:steps` in the page graph. The segment indexes the
compiler's component edge, not render order, so inserting a sibling above a
component does not renumber the edges after it and does not reset its state on
reload. The grammar is protocol, owned by one serializer constant, and the same
path qualifies the child's symbol ids and host node ids — that shared string is
how resume recovers the instance a symbol belongs to from the id it loaded.

Normative rules:

- A node that belongs to the composed component instance (`state:`, `computed:`,
  `element:`, `prop:`) takes the instance path. A `shared()` definition node
  never does: its id is already cross-module and one instance of a definition is
  one graph node by design.
- Every field that names a graph node must be qualified with the same path in
  the same change set: cells, computed nodes and their dependencies, DOM
  updates, keyed-repeat collections, branch test reads, behavior input reads,
  event sync-policy reads, async boundary reads and runner nodes. A partly
  qualified graph reads the wrong value with no diagnostic, so a child node id
  that composition cannot classify is a compose-time refusal, not a node merged
  unqualified.
- A component declared in the same module as its parent has no instance path:
  its symbols are the same symbols for every instance, so no id can tell the
  instances apart. Composing two same-module components that declare the same
  `state()`/`computed()` name is refused with an author-facing diagnostic.

#### State lvalue meta-contract

The spec does not try to pre-enumerate every valid JavaScript lvalue shape.
Implementation owns that table through semantic-analysis fixtures. The normative
rule is:

```txt
If semantic analysis can resolve a read/write target to a graph binding or graph
path, and the compiler/runtime can preserve normal JavaScript semantics, the
form is supported.

If the target is unresolved, ambiguous, read-only, or would require surprising
semantics, compilation fails with a diagnostic.
```

Normal JavaScript binding semantics are preserved. Reassigning a `const` graph
binding is still illegal, while mutating a property of a `const` object-state
binding is allowed when the property path resolves:

```tsrx
let count = state(0);
count++; // supported when semantic analysis resolves `count`

const frozenCount = state(0);
frozenCount++; // diagnostic: const reassignment

const menu = state({ open: false });
menu.open = true; // supported: property mutation, not binding reassignment
```

`computed()` and props are read-only in v1. Writes to them, including writes
through aliases, are diagnostics unless a future explicit writable-computed
contract is added.

The exact supported surface for update expressions, compound assignments,
member writes, destructured aliases, rest/spread aliases, and collection methods
is locked by compiler fixture tests rather than prose. New forms are added only
when the fixture proves that the compiler can resolve the target and the runtime
can preserve JavaScript-visible behavior.

For example:

```tsrx
function Counter() @{
  let count = state(0);

  <button onClick={() => count++}>Count {count}</button>
}
```

The semantic graph records one graph binding (`count`), one event attribute
(`onClick`), one update expression (`count++`), and one text DOM update read
(`{count}`). The event symbol write lowers to `graph.update({ graphNodeId:
countId, ... })`; the text DOM update lowers to `graph.read(countId)`.

#### Writes through locals in handlers

Markless has no runtime proxies: a change reaches the page only when the
compiler can name the state path it writes. A write whose target starts at a
local declared inside a handler, an array callback or an `attach` body is
therefore decided by the binding that name resolves to (scope analysis, never
the name alone), and by what that local holds:

| The local holds                             | Example                                                                                                                                                                                                                   | Result                                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| its own value                               | `const draft = { name: '' }; draft.name = x`                                                                                                                                                                              | plain JavaScript, no graph write                                                                      |
| a local that shadows a state name           | `const user = {...}; user.first = x`                                                                                                                                                                                      | plain JavaScript, the state is untouched                                                              |
| the object at a static state path           | `const p = user.profile; p.name = x`                                                                                                                                                                                      | graph write at `user.profile.name`                                                                    |
| one element of a state array                | `for (const r of rows) r.n++`, `rows.find(...)`, `rows.at(i)`, the first parameter of `rows.forEach/map/filter/find/some/every/flatMap`                                                                                   | graph write at that element, found at dispatch by identity                                            |
| one element of an array inside such an element | `for (const r of rows) for (const s of r.seats) s.on = x`, `for (const r of grid) for (const c of r) c.on = x`, `r.seats.find(...)` with `r` such a local | graph write at that element, each enclosing element found at dispatch by identity through its own name; accepted only when the state's starting value or its type says the inner value is an array (a `Map`, a `Set` or an unknown value is a build error), and a value that is not a list at dispatch throws `MARKLESS_WRITE_THROUGH_NOT_A_LIST` |
| a new array or object holding state objects | `const list = rows.filter(...)`, `{ ...user }`, `{ owner: user.owner }`                                                                                                                                                   | writing the container's own members is plain; writing through to a held state object is a build error |
| state no graph path names                   | a value read out of a state `Map`/`Set` (`m.get(k)`), an element of an element whose enclosing element has no name of its own at the write, an element of a `flat()` copy, a value picked by a condition, a `let` assigned again later, a name destructured inside a loop or callback, a row item under another name | build error `MARKLESS_STATE_LOCAL_WRITE_UNTRACKED`, naming what to write instead                      |

A local that no longer holds the value at its path when the write runs (the
handler replaced `user.profile` first) is a plain object: the write changes only
it, as JavaScript would. `Object.assign(target, ...sources)` onto a state path or
onto one of these locals is one graph write per member the sources carry. A
write through such a local inside `computed()` is the same
`MARKLESS_STATE_WRITE_IN_COMPUTED` refusal as a direct write.

For object state:

```tsrx
function Menu() @{
  const menu = state({ open: false });

  <button onClick={() => menu.open = !menu.open}>
    Toggle
  </button>
}
```

The compiler resolves both sides of `menu.open = !menu.open` to the same graph
path. The read subscribes to `menu.open`; the assignment invalidates that path
without treating the whole object as an opaque value.

**Objects and collections.** `state(obj)` supports objects, arrays, `Map`, `Set`,
and `Date` without a separate `store()` primitive or reactive collection
subclasses. `user.profile.name = x` and `items.push(x)` are graph writes with
path-level invalidation semantics, so a deep mutation updates only the DOM updates
that read that path.

Object identity is part of the state graph contract. If two state paths point to
the same object before initial-render serialization, they point to the same
object after resume:

```ts
const user = { id: 1 };
let task = state({ author: user, assignee: user });

// After resume:
task.author === task.assignee; // true
```

Cycles are supported when every reachable value is otherwise serializable:

```ts
const user = { id: 1, manager: null as null | typeof user };
user.manager = user;
let session = state({ user });

// After resume:
session.user.manager === session.user; // true
```

The serializer fails because a reachable value is unsupported, not because the
graph is circular. Diagnostics must point at the unsupported state path:

```txt
Cannot serialize state.session.user.socket because WebSocket is a live runtime
object. Move it to a host element behavior or recreate it from serializable
state.
```

The concrete object-state representation is private and may vary by target or
optimization level. The public contract is plain JavaScript read/write syntax,
path-granular dependency tracking, identity-preserving serialization, and no
author-facing marker type.

A pure-compiler approach (Svelte-4-style static dependency tracking) is rejected
outright: resumability requires a reified runtime graph, because the graph is
exactly what gets serialized.

### Destructuring

Destructuring from a known-reactive source (props, a `state()` object) compiles
to alias bindings: `const { x } = props` means every later read of `x` emits
`props.x`. No `&` marker, no lost reactivity. This is the Svelte 5 `$props()`
behavior generalized to all compiler-known reactive sources. Rest/spread of a
reactive source produces live forwarding fields rather than a value snapshot.
That rule is what makes returning a state object plus methods from `shared()`
ergonomic: `return { ...s, login() { ... } }` preserves `s.user` as a graph
reference.

Writes through destructured aliases follow the state lvalue meta-contract. If
the alias can be resolved to a writable graph path while preserving normal
JavaScript semantics, it may lower to a graph write; otherwise it is a
diagnostic. Props and `computed()` aliases remain read-only in v1.

### Props

Component props are getter-backed; reads inside the child re-read the parent's
graph. Destructuring in the parameter list is auto-aliased as above.

### Saved state — `storage()`

`storage(key, fallback)` (or `storage(fallback)`, whose key is derived as
`markless:<identifier>`) is writable string state whose value outlives the
page. Key and fallback are string literals. It may be declared at module scope,
in a component body or in a `shared()` factory; all follow the same contract.

- **One key is one value on the page.** Every `storage()` with the same key,
  in any module, reads and writes one graph node: a write in a page shows in a
  layout component from another module that reads the key, and in everything
  derived from it.
- **A `storage()` in a `shared()` factory is a member of the shared value.**
  Returned from an app-wide factory, it is read and written through the
  instance from any file (`prefs().theme`, `prefs().theme = 'dark'`, a method
  or a `computed()` in the factory), and it is the same graph node as every
  other `storage()` with its key. A key is one value for the whole browser, so
  a factory with `scope: 'subtree'` or `scope: 'container'` that declares one
  fails the compile with `MARKLESS_SHARED_STORAGE_SCOPE`, and a component body
  that assigns the member (a per-render seed that would replace the saved
  value) fails with `MARKLESS_SHARED_STORAGE_SEED`.

- **Cookie is the default backing.** A server render that has a request reads
  the value from the request's `Cookie` header and renders with it, so text,
  attributes and everything derived from the value (for example a tabs root's
  `aria-selected`, `ui-selected` and hidden panels) are right in the first
  byte with no runtime start. Hosts pass the header as the `cookie` render
  option of `renderToString`/`renderToStream`; the router forwards the
  request's header, including to MDX children. The cookie name for a key is
  owned by `@markless/serializer` (`storageCookieName`).
- **Cookie values are untrusted input.** A value that does not URI-decode, or
  that is longer than a cookie can carry, reads as absent and the fallback
  renders. Accepted values are escaped like any rendered string in HTML and
  attributes, and are embedded in startup scripts only as script-safe JSON.
- **Writes persist to `localStorage`, and to the cookie while it fits.** When
  the value changes in the browser the runtime writes `localStorage` under the
  key, the cookie (`path=/`, a 400-day `max-age`, `SameSite=Lax`, `Secure` on
  https), and the `<html>` data attribute the head script sets.
- **All storage cookies together stay within 4,000 bytes**
  (`STORAGE_COOKIES_LIMIT`), names, separators and URI encoding counted. The
  shortest `Cookie` line a supported host accepts is 8,192 bytes (nginx's
  default `large_client_header_buffers`, Heroku's router); the limit leaves
  room there for one app cookie of the 4,096 bytes a browser allows. A write
  that would pass the limit removes the largest storage cookies whose value
  `localStorage` also holds, the written one included, so small values keep
  theirs. A cookie that is the only copy of its value is never removed. The
  head script does the same when a page opens with cookies past the limit.
- **`localStorage` is read first, the cookie only when it has no value.** An
  older cookie therefore never replaces a value too big for one. When
  `localStorage` refuses a write that the cookie can hold, the older item is
  removed from it so the cookie is read; when neither can hold it, the value
  stays on screen and the last saved one stays saved. Development warns in the
  console for both.
- **A response rendered from storage is private to the visitor.** When a routed
  page renders any storage cell, the router answers with
  `Cache-Control: private` and adds `cookie` to `Vary`: `private` keeps shared
  caches (CDNs, proxies, many of which ignore `Vary: Cookie`) from handing one
  visitor's copy to another, and `Vary: Cookie` keeps the browser's own cache
  from reusing a copy rendered for an older cookie. This applies whether or not
  the request carried a cookie, because a fallback render is equally wrong for
  a visitor who has one.
- **Every spot that depends on a saved value shows the saved value in the
  first frame the user sees, on every target, with nothing extra written by the
  author.** A spot is any place markup reads the value: text, a class, an
  attribute (boolean and ARIA ones included), an inline style property, an
  `@if`/`@else if`/`@switch` arm, a `computed()` over it, a child prop, the same
  key read in another module, and a component an `@if` shows. Native screens
  read the saved value before their first view exists; the web meets the rule
  as follows.
- **A page built ahead of time fills in its spots before they are painted.**
  Prerendered output renders the fallback. For each spot the compiler works out
  from the author's code what the spot shows for every value: the value itself
  (optionally inside fixed text, as an inline style writes it), or a table
  "this fixed string gives this output, anything else gives that one" when the
  code only compares the value with fixed strings (`===`, `!==`, `==`, `!=`,
  combined with `&&`, `||`, `!` and `? :`), keys a fixed object by it, or
  converts the result with `String`, `Boolean` or `Number`. The table is data
  in the compiler's facts; the build never runs author code in the browser to
  get it. For an arm the build renders the page once per fixed string the
  tests name, plus once for any other value when the fallback is one of them,
  and keeps the arm and the page's resume records for each. The page's head
  carries one small script and that data, after the script that reads the
  saved values (`localStorage` first, then the cookie). While the HTML is parsed it
  writes each attribute as its element arrives, writes text once its element
  has closed (hiding just that element until then), swaps in the arm the saved
  value shows, and replaces the page's state and view records with the ones a
  render for that value serves, the saved value standing as each cell's value.
  It needs no `eval`, no `document.write` and no runtime: no bundled module
  runs on load, whether the saved value matches the fallback or not. It carries
  the page's nonce, and with JavaScript disabled the page shows the fallback,
  unchanged. A page with no spot carries none of it.
- **Resuming such a page changes nothing on screen.** When the visitor first
  interacts, the runtime resumes from those records: each storage cell starts
  at the saved value, the arm on screen is the one its branch record names, and
  every element is adopted where it stands. No spot is written again, no arm is
  torn down and rebuilt, and the first handler reads the saved value.
- **What the build cannot prepare keeps the correction, with a warning.** A
  spot that works the value into something new (`mode.toUpperCase()`, a
  template string, arithmetic), passes it to a function, combines it with
  another changing value, builds an `@for` from it, reads it in a `@try`, or
  decides arms from more than one saved value, cannot be filled in ahead of
  time. The build warns with `MARKLESS_STORAGE_FIRST_PAINT_UNPREPARED`, naming
  the page, the spot and what to write instead, and that page keeps the head
  script that compares the saved values with the rendered ones and, when one
  differs, starts the runtime at idle on the same self-wake path unsettled
  async pages use, bringing every binding to the saved value. A page that reads
  a saved value in an effect keeps that wake too. A page that reads the value
  in no spot needs neither.
- **A page rendered per visit is unchanged.** The request's cookie already
  rendered the saved value, so it carries no fill-in script; a visitor whose
  value is only in `localStorage`, as one too big for the cookies is, sees the
  fallback until the idle correction above.
- **A client-side navigation into a page built ahead of time** commits the
  fetched page as served (the fallback) and corrects it after the runtime
  wakes; filling in its spots before the swap is not built yet.
- **A client render reads the saved value as it renders.** `render(App, {
  target })` in the browser reads each storage cell's saved value the way the
  head script does (`localStorage` first, then the cookie), renders with it, and
  sets the `<html>` data attribute, so the first paint and everything derived
  from the value are right with no runtime start. A component with storage
  cells always renders through the full runtime, which saves its writes.
- **Only a page that reaches a storage cell downloads the storage code.** The
  code that saves and restores values loads through a loader that only a
  compiled module whose tree declares or reads a storage cell installs, so a
  page without one neither preloads nor fetches it.

#### Open tabs follow each other

A write to a storage cell in one tab shows in every other open tab of the
same origin and browser profile, in every spot that depends on the cell
(text, attributes, classes, styles, computeds, `@if`/`@switch`/`@for`, child
props, spots in other modules), with nothing written by the author.

- **The saved value is what `localStorage` holds.** When writes from two tabs
  cross, the one the browser applies to `localStorage` last wins, in every tab.
  A tab that hears of a change (the platform `storage` event, which fires only
  in other tabs) reads the key back from `localStorage` instead of trusting
  the event's value, adopts it, and rewrites the cookie from it. Adopting never
  changes `localStorage` (it writes back the value already there, which the
  platform ignores), so tabs cannot echo or ping-pong, and the tab that wrote
  never reacts to its own write. Once the writes stop, every tab, the cookie
  (when it has one) and `localStorage` hold the same value. Removing a key from `localStorage`
  by hand (or clearing it) is not a change: open tabs keep their value and
  the next write saves it again.
- **A tab not yet running its runtime** (a prerendered page nobody has
  touched) listens from its startup script. On a change to a key it follows,
  it stores the value read back in the storage slot and, when visible, starts
  its runtime at once (not at idle), which renders from the slot. Until a
  per-spot update plan exists for a page, this start is how a visible dormant
  tab shows the value.
- **Hidden tabs run nothing.** A change that reaches a hidden tab only notes
  that it is stale; it reads the saved value once, and updates, when it
  becomes visible. A page restored from the back/forward cache reads it once
  too.
- **Typing is never overwritten.** While this tab's document has focus and a
  text field (`<input>` that takes text, `<textarea>`, or a contenteditable
  element) is focused, a change from another tab waits; when focus leaves the
  field the tab reads the saved value once. Whatever the user typed meanwhile
  was saved by their own writes, so it is that value unless another tab wrote
  later.
- **There is no opt-out.** Every `storage()` value follows other tabs.
  `storage()` takes a key and a fallback or only a fallback; a third argument
  is a build error (`MARKLESS_STORAGE_EXTRA_ARGUMENT`). The typing rule above is
  what makes following safe for a value the reader is editing.
- **Where tabs cannot share, nothing changes.** Without `localStorage`
  (blocked, private modes that give each tab its own storage, partitioned
  third-party frames) no tab is told of a change and none throws; a value
  saved only in the cookie reaches another tab when that tab reloads.
- **Native has no tabs.** Nothing about following tabs is emitted for iOS and
  Android.
- **Cost.** Only pages that render a storage cell carry the listener in their
  startup script, and only those pages download the storage code that holds
  the runtime listener.

### Shared state — `shared()`

There is no `context()` and no `store()`. React-style context makes authors
create tree boundaries (`Provider`, context IDs, wrapper hooks) for data that is
usually just named dataflow: auth, i18n, cart, feature flags, current org, route
cache, websocket state, or component-library state shared by root/trigger/item/
content pieces. `shared()` names that dataflow directly.

```tsrx
// session.tsui - definition only; module scope holds no instance
export const session = shared(() => {
  const s = state({
    user: null,
    status: "anonymous",
  });

  const signedIn = computed(() => s.user !== null);

  return {
    ...s,
    signedIn,

    async login(creds) {
      s.status = "loading";
      s.user = await loginUser(creds);
      s.status = "ready";
    },

    logout() {
      s.user = null;
      s.status = "anonymous";
    },
  };
});

function Header() @{
  const s = session();

  @if (s.signedIn) {
    <Avatar user={s.user} />
  }
}
```

`session()` does not mean "run a hook." It means: resolve this named dataflow
instance for the current graph context. A definition declares which context that
is: `app` (the default), `container`, or `subtree`. For app data the context is
`app` or `container`: one instance per request on the server and per document
in the browser, or one per container. `subtree` scope is the component-library
case: one instance per rendered subtree,
resolved by the outermost component instance that calls the definition,
so a second `<SelectRoot>` on the page resolves a second instance. The instance is created during initial render,
serialized into the graph payload, resumed lazily in the browser, and
shared with other containers on the document through one plain-data record.

```txt
shared definition
  -> request-scoped initial-render instance
  -> serialized graph snapshot
  -> lazy browser graph instance
  -> one document-wide instance record, kept across in-place navigation
```

Semantics:

- **Identity:** compiler-emitted stable ID per definition (package + export
  name). No `createContextId`, and IDs survive serialization and
  separately-built bundles.
- **Resolution:** a bare call resolves the active instance of that shared
  definition for the current graph context. There is no `provide()` or
  `create()` in v1. For app and container data, the active instance is the
  app or container instance. For headless UI and design-system components,
  the active instance is the compiler-owned UI graph instance serialized for
  that widget. Multiple widgets get distinct graph instances through normal
  component, key, and projection identity: the widget instance is the instance
  path (see "Graph node identity") of the outermost component that resolves the
  definition, and event/resume symbols carry that same path in their symbol ids.
  A `subtree`-scoped definition's instance id is its definition id qualified by
  that path, so two rendered widgets of one family never share a node while the
  root/trigger/item pieces of one widget always do.
- **Boundaries are dataflow, not components.** The framework tracks who reads,
  who writes, which runtime owns the instance, and where the state must
  serialize or sync. Authors do not place provider components to define those
  boundaries.
- **Local writes are graph writes.** Inside one container, `s.user = user`
  mutates the local reactive graph directly. Custom events are not the state
  engine.
- **Cross-runtime writes are published as data.** When a shared instance spans
  nested containers, sibling micro-frontends, or a page shell boundary, the write
  is also published to the document's versioned instance record as plain cloned
  data. Other runtimes fold it into their own local graph.
- **State crosses bundles; code does not.** Separately-built containers may each
  bundle their own `session.login()` implementation. They synchronize through
  shared definition IDs and data patches, not shared JS object identity.

#### Where an instance lives

`shared()` behaves like a request-scoped store (nanostores, per request): it
replaces context, and it is how containers built separately, even on different
Markless versions, share state.

- **Server: one instance per request.** Every render, including the render of
  an in-place navigation's next page, starts from the factory's initial values
  (plus component seeds). A value written in one request, or in a browser, is
  never seen by another request.
- **Browser: one instance per document.** Until a value moves, the served values
  are the instance, so a running container loads no binding code. The first
  container whose value changes, or that receives another container's write,
  creates the instance; a container that starts after that binds as it starts. From then on the instance
  holds the live value through every in-place (router) navigation, Back and
  Forward included, until the document is reloaded. A full reload starts again
  from the served values.
- **An in-place navigation shows the live value from its first frame.** The
  next page is server-rendered with the defaults, as any request is. Before the
  router swaps it in, it binds that page's reads of the instance to the live
  value: every text, attribute and class the page writes from the instance,
  directly or through a sync `computed()`, is updated in the page that is about
  to be shown, so no frame shows the default. Markup the value would change
  (an `@if`, `@for` or `@try` arm), properties such as an input's `value`, and
  async `computed()` values are brought up to date by starting the page's
  runtime as soon as the swap lands, the way a write would: an async value
  re-runs with the live key and shows its pending state meanwhile.
- **A page left behind still saves to the instance.** A handler that writes after
  an `await` may finish once the visitor is on another page. Its write to a state
  cell still reaches the instance, and through it the page now shown. The page
  left behind hears no more writes, so its late code reads the live value first,
  the next time it reads or writes a shared state cell, and never writes back an
  old one. Values derived from the state are not published by a page left behind:
  the page shown derives its own.
- **A field a component body seeds keeps its seed.** A cell the next page seeds
  (`s.disabled = props.disabled`) takes that page's seed, not the live value;
  the next write publishes it to the instance as usual.
- **Containers share one instance by definition id.** Two containers on one
  page (two apps, or two mounts of one app) that resolve the same definition id
  read and write one instance: a write in either updates both. The instance is
  plain data on the document, so containers built with different Markless
  versions share it when their definition id and the shape of their served
  state match. The shape is each state cell's id and the structure of its
  served value (field names and value types, recursively; array items are not
  compared). A container whose shape does not match does not bind: it keeps an
  instance of its own and reports `MARKLESS_SHARED_SHAPE_MISMATCH` once, naming
  the definition, so no container ever reads a value of another shape.
- **Separately built apps on one document.** A host page composes them
  mechanically: one import map holding the plain union of every app's
  entries (each build's `import-map.json`), each app's head without its own
  import map, and each app's `<body>` attributes and content moved onto an
  element of its own. A build names the chunks in its import map from its
  package name and, when it is not `/`, its base, so two apps never claim one
  name; built file names are content hashes, so their files can be served
  side by side. Two apps on one page need distinct package names or bases.
  An app with no package name served at `/` names its chunks as before.
- **Scopes.** `app` (the default) is one instance per request on the server
  and one per document in the browser. `container` is one instance per
  container element: it is not shared with other containers, and because an
  in-place navigation keeps the container element, it lives across navigation
  too. `subtree` is one instance per rendered subtree root; subtrees are not
  kept across a navigation, so each page's subtrees start from their served
  values.
- **Renamed scopes are refused.** `'page'` and `'request'` (now `'app'`) and
  `'widget'` (now `'subtree'`) fail the compile with
  `MARKLESS_SHARED_SCOPE_RENAMED`, which names the new spelling. They are not
  accepted as aliases.


Rationale receipts (GitHub code search, June 2026): ~75% of React `useContext`
call sites are hidden behind hand-rolled bare-call wrappers (`useAuth()`-style,
~24k files) - when most users wrap an API before using it, the wrapper is the
correct primitive. ~12k files hand-write orphan-provider errors, which this
model deletes for root/request state instead of pushing into userland. Zustand's
define-then-bare-call shape appears in ~60k files, with its ~21k selector call
sites being pure re-render tax that a fine-grained graph deletes.

#### What the compiler lowers today

The model above is implemented for a `shared()` definition and its readers
inside one `.tsui` module:

- **The definition never reaches emitted code.** `shared(() => ...)` is graph
  data, not module code. The factory's `state()` and `computed()` declarations
  become payload nodes under `shared:<file>#<exportName>/state:<name>` and
  `shared:<file>#<exportName>/computed:<name>`; neither the `shared(...)` call
  nor the `session()` instance call survives into the browser or SSR module.
- **Every reader resolves to the same node.** `const s = session()` leaves no
  local behind. `s.status` in any component of that module lowers to a read of
  the definition's own graph node, so two components reading one definition
  repaint from one write. Server rendering seeds that node's value into every
  component that reads it, and a `computed()` declared in the factory is derived
  from those seeded nodes instead of from a render-body local.
- **A definition is read by its own name, with no call.** `session.status` in a
  component body, where `session` is the definition this module declares or a
  named import of it (renamed or through a re-export), resolves exactly as
  `const s = session(); s.status` does: the component resolves the instance, and
  every read, write, method call and seed lowers to the same graph nodes. The
  call form is still accepted. Three uses fail the compile: a component that
  also declares its own binding of that name
  (`MARKLESS_SHARED_REFERENCE_SHADOWED`), a read through a namespace import
  (`MARKLESS_SHARED_NAMESPACE_REFERENCE`, which says to import the definition by
  name), and a read outside every component body, at module scope, in a plain
  function or in another definition's callback
  (`MARKLESS_SHARED_REFERENCE_OUTSIDE_COMPONENT`). A plain `.ts` module that
  reads a definition is not refused yet: its runtime export only throws
  `MARKLESS_SHARED_CALL_UNCOMPILED` when called.
- **A returned `computed()` is named by its property.** The factory may declare
  the computed as a const and return it by name, or write `computed(...)` inline
  in the returned object literal. Both spell the same node,
  `shared:<file>#<exportName>/computed:<propertyName>`.
- **A component body may seed a shared field once.** `s.disabled = props.disabled`
  in a component body is not a runtime write — the shared graph does not exist
  yet — but the initial value for that component's instance of the node: the
  assigned property replaces the factory's initial and the rest of it survives.
  The value must come from that component's own props or from constants, or the
  compile fails closed with `MARKLESS_SHARED_SEED_UNSUPPORTED`. A widget's parts
  are projected into its root, and projected content renders AFTER the component
  it is projected into has run its body, so a part reads the seeded value rather
  than the factory initial.
- **A seed of an undeclared field fails closed.** `s.onChange = onChange` where
  the definition declares no `onChange` graph field has nothing to seed, and the
  authored line cannot run on the server because the emitted body keeps no local
  for the instance. The compile fails with `MARKLESS_SHARED_SEED_UNKNOWN_FIELD`
  naming the field, and the line never reaches emitted source. Instance callback
  fields are not supported yet; pass the callback as a component prop instead.
- **A read of an undeclared member fails closed.** `s.onChange?.(next)` inside a
  factory method resolves onto the definition's own state node with a path that
  node never declared, so it would read undefined on every render and after
  resume. The compile fails with `MARKLESS_SHARED_MEMBER_UNKNOWN` naming the
  member and the definition. Dynamic property names (`s[key]`) keep their own
  `MARKLESS_STATE_DYNAMIC_PATH_READ`/`_WRITE` diagnostics.
- **An assignment always assigns; defaults live at the part signature.** A seed
  writes whatever its expression evaluated to, `undefined` included, exactly as
  the same statement would in plain JavaScript. What an omitted prop means is
  stated once, as a destructuring default on the part's own signature:
  `function Root({ checked = false }) @{ ... s.checked = checked }` seeds `false`
  for a consumer who omits `checked` and for one who passes `checked={undefined}`,
  because that is what a destructuring default does. The factory's initial value
  is a placeholder for a field no body seeds, not the family's default. All three
  seed paths agree — the server render body, the seed pass a projecting component
  answers for its parts, and the browser seed symbol — and each applies the
  signature default before the seed expression runs. A defaulted top-level prop
  local read anywhere else (markup text and attributes, `computed()`, event
  handlers, `@if`/`@for` expressions, a prop passed on to a child) reads a
  derived node owned by the component, whose value is the prop when it is not
  `undefined` and the default otherwise. It is a sync computed over the
  prop cell and whatever the default expression reads, so it stays live when
  the parent's value changes, including a change to `undefined`. A local only
  ever read by component-body assignments and `state()` initializers gets no
  derived node, because the body already holds the default there. Two shapes
  still read the raw prop outside the body and so fail closed with
  `MARKLESS_STATE_DESTRUCTURE_DEFAULT_UNSUPPORTED`: a default inside a nested
  prop pattern (`{ options: { size = 3 } }`), and an object, array or function
  default (`{ items = [] }`, `{ onPick = () => {} }`). A prop cell carries only
  a top-level scalar live, so a derived node over an object or callback prop
  would go stale. A default
  on destructured state (`const { title = 'Untitled' } = menu`) is refused with
  the same code when the graph is built.
- **A type assertion in the factory is transparent.** `state({ checked: false as
  boolean | 'mixed' })` declares the same known initial value as
  `state({ checked: false })`. `as`, `satisfies`, and `!` are unwrapped before
  the initial value is read, so the union spelling a widget family needs does
  not degrade the node into an unknown initializer.
- **A composite template expression over a shared instance resolves its reads,
  and follows a write.** `ui-checked={checkbox.checked === true}` on a part is
  not a plain path read, so it stands behind one synthetic computed whose
  dependencies are the graph nodes it reads — a shared instance read resolves
  through the definition's returned graph properties, exactly as a plain path
  read does. That computed carries the position's DOM-update record, in an
  attribute position as much as a text one, so a write to the cell repaints
  every derived position that reads it, in the browser and after an SSR resume.
  Presence semantics are unchanged: a falsy value renders no attribute. An
  expression that reads only props plans no record, because no write can move a
  prop after the render that read it. A `computed()` declared in a component
  body resolves a shared instance read the same way; the server render body
  rebuilds the instance from the factory's graph nodes before the derive runs,
  so nothing closes over the factory's own local.
- **Methods lower to graph writes.** A returned method is inlined at its call
  site, so `onClick={() => s.login()}` becomes the graph writes the method body
  performs. A method that takes parameters is inlined as an arrow carrying the
  method's own parameter list, called with the call-site arguments in order, so
  `s.typed(text, now)` binds both. Any parameter shape works: several
  parameters, defaults, destructuring, and function-typed parameters. A method
  whose name is also a collection method (`add`, `delete`, `set`, `push`,
  `clear`) is still a call to that method, because the factory's returned
  methods decide it, not the name.
- **An `async` method is inlined as an async function.** `async login(creds) {
  ... await ... }` is copied in as `(async (creds) => { ... })(creds)`, so the
  call means what it means in plain JavaScript: it returns a promise, the writes
  before its first `await` belong to the handler's own run, the writes after it
  land when the awaited work does, and a handler that writes
  `await s.login(creds)` waits for it before its own next statement. Writes
  after an `await` follow the event-handler rules in 12-arm-rendering D8. This
  holds for a call from the defining file and from another file.
- **A method called from another file brings its file's scope.** The imports
  and module-scope declarations of the definition's file that the copied body
  names are emitted beside it in the calling handler's module, an import's
  specifier rebased to the calling file, so `signIn() { authClient.signIn() }`
  with `authClient` imported beside the definition works from any page. When
  the calling file binds that name to something else, one module cannot hold
  both, and the compile fails with `MARKLESS_SHARED_METHOD_CROSS_MODULE`; it
  also fails for a module-scope value that can change, because a copy in each
  handler module would give every handler its own. A `let` can change. A `const`
  list, object, `Set` or `Map` travels when it is written out from fixed values
  and no code of its file changes it, or hands it to code that may. Putting the
  list, or an object in it, in state counts as handing it on: state keeps the
  value itself, so a later write to that state would change the constant. Store
  a copy (`[...names]`, `{ ...entry }`); a start value in `state({ ... })` is
  copied for each page already. A value the file makes while it loads
  (`names.map(...)`, `[Math.random()]`) does not travel
  (`packages/compiler/test/cross-module-shared-method.test.ts`).
- **A factory is written like any other function.** Its functions and its
  constant data (written-out values, arrays and objects, and expressions over
  those and over the file's own constants) travel inside each method or computed
  that uses them. A local whose copy would be another value (the result of a call,
  an expression over state, a list or object some code changes) stops the build when
  a method or computed the page runs uses it. A start value of `state()` inside the
  factory stops the build for any plain local of it
  (`packages/compiler/test/shared-factory-local.test.ts`). It may be any other expression over
  the file's own constants, imports and globals, with functions that have parameters and
  locals of their own (`[1, 2].map((spot) => ({ spot }))`); each page gets its own copy
  (`packages/compiler/test/seed-module-const/seed-module-const.test.ts`). It may return one of them by name, a function of the
  file by name, or a local object holding them. A getter, or an expression over
  state in the returned object, is a computed; an expression over nothing that
  changes is a constant. These forms have no meaning a page could follow and stop
  the build: a setter (`MARKLESS_SHARED_SETTER_UNSUPPORTED`), `this` in a method
  or getter (`MARKLESS_SHARED_THIS_UNSUPPORTED`), a returned import the build knows
  no function for (`MARKLESS_SHARED_IMPORT_UNKNOWN`), a method called
  while the component renders (`MARKLESS_SHARED_METHOD_IN_MARKUP`) and a second
  `return` (`MARKLESS_SHARED_RETURNS_TWICE`). A `shared()` call used in place,
  without a name of its own, is `MARKLESS_SHARED_CALL_UNBOUND`
  (`packages/compiler/test/shared-factory-forms.test.ts`).
- **One handler may call methods of several definitions.** Their bodies share the
  handler's scope, so a name two of them use for their own state, computed or
  handle is respelled in the later one, its callback calls included, and each keeps reading
  its own node (`packages/compiler/test/two-stores-one-handler.test.ts`).
- **A method body may hold locals and several statements.** Every read in the
  body is rewritten to its graph node, not only the read on the right of an
  assignment, so `toggle() { const next = s.checked !== true; s.checked = next; }`
  and any longer body lower with no factory local surviving into the browser.
- **A factory may resolve another definition.** `const account = accountState()`
  inside `cartState`'s factory is an instance local of that factory only: a
  `computed()` or method in the factory that reads `account.signedIn` reads
  `accountState`'s own node, the one every other reader of `accountState` reads,
  so a write to the account re-derives the cart's computed. The definition
  publishes that instance and the definition behind it, so a page that imports
  only `cartState` still resolves the reads, in the same file or another. A
  component's own local of the same name never resolves to the factory's
  instance. Only `app`-scoped composition is exercised so far.
- **An async `computed()` in the factory is read like any async value.** A
  `@try` that reads `account.name`, directly or inside an expression such as
  `account.name || 'Sign in'`, settles on that computed's runner. A page in
  another file runs it from a copy of its authored function that brings the
  imports and module-scope declarations of the definition's file it names,
  before the page is shown and in the browser. A name the copy cannot bring,
  such as a component's own local, fails the compile
  with `MARKLESS_SHARED_COMPUTED_CROSS_MODULE`.
- **A returned `element()` handle is a handle through the instance.** A factory
  may declare `const triggerEl = element()` and return it; `el={s.triggerEl}` on
  a part binds that element node. The IDREF positions (`for`,
  `aria-labelledby`, `aria-describedby`, `aria-controls`, `popovertarget`) still
  refuse a handle reached through an instance, because nothing mints or emits the
  id yet; the refusal is deliberate, since a recorded relationship that renders
  no attribute would be invisible.
- **App scope is the default.** Omitting `scope` resolves the definition to one
  instance for the app, which in the browser lives for the document (see
  "Where an instance lives"). `'app'`, `'container'`, and `'subtree'` are
  accepted and recorded on the definition. `'page'`, `'request'`, and `'widget'`
  fail the compile closed with `MARKLESS_SHARED_SCOPE_RENAMED`; any other value
  fails it with `MARKLESS_SHARED_SCOPE_INVALID`.
- **A family shape with no declared scope warns.** When two or more components of
  the module that declares a definition resolve it, that is the shape of a widget
  family. Left without a scope it is app-scoped, so two of those widgets on one
  page share one graph and move together. The compiler emits the warning
  `MARKLESS_SHARED_FAMILY_SCOPE_IMPLICIT`, naming the components and, in the one
  suggestion the terminal prints, both fixes and when each is right: write
  `{ scope: 'app' }` to keep the sharing on purpose, or `{ scope: 'subtree' }`
  for a graph per rendered widget. It is a warning, not an
  error, so existing app-scoped families keep compiling; either explicit
  spelling silences it.
- **Subtree scope is per rendered widget.** A `subtree`-scoped definition's graph
  nodes belong to the first component of the module that resolves it, not to the
  module root. Composition reads that ownership back: the widget root is the
  outermost composed instance that carries the definition's cells, and every
  other piece of the widget — trigger, content, item — finds that root as the
  longest registered widget-root prefix of its own instance path. The instance id
  is the definition id qualified by the widget-root path
  (`c0:shared:select.tsui#select/state:s`), so a subtree-scoped `shared:` id is
  the one page-space family composition does qualify. A definition declared in a file
  none of whose components uses it is rooted by each file that uses it, by the
  same rule, so a widget written in one file around a definition kept in another
  gets a graph per rendered widget. A part rendered from another such file would
  start a second copy inside the widget, so the compile fails with
  `MARKLESS_SHARED_SUBTREE_SPLIT`, which says to move the part into the file of
  the component that renders it. When two or more components use a subtree
  definition, none of them sets its starting value, renders the others or
  takes them as `children`, and a component of the file wraps parts without
  mentioning the value, nothing can be the widget root, and the compile fails
  with `MARKLESS_SHARED_SUBTREE_ROOT_MISSING`, naming them and that wrapper. A widget nested inside
  another widget's content owns its own root path; two widgets of one family
  nested inside one another resolve to the outermost of the two, which is what
  "the outermost component that resolves the definition" means above.
- **No compile diagnostic is owed for subtree scope.** Spec 03's normative refusal
  is compose-time — "a child node id that composition cannot classify is a
  compose-time refusal" — and a subtree-scoped id is always classifiable: it is
  either qualified by a registered widget root or, when the resolving component
  is the page itself and has no instance path, page-wide, which is the same
  answer app scope gives.

How the browser keeps one instance per document:

- **The instance is a versioned record on the document.** It lives under
  `PROTOCOL_SHARED_INSTANCES_PROPERTY` (`packages/serializer/src/protocol/shared-instances.ts`)
  on the document, or on the container element for `container` scope, keyed by
  definition id. Each entry holds the shape, the live value of each state cell
  (structured clones, so no container holds another's objects) and the woken
  containers listening to it. Every write a container's runtime makes to a
  bound cell is published there and delivered to every other listener.
- **A container binds when its runtime starts.** A cell whose served value
  differs from the live one starts at the served value and takes the live one
  on its first read, which the runtime makes at start; that write brings every
  binding, derived value and arm to the live value, exactly as a write would. A
  container that has not woken yet is woken by the first write it has to show:
  a server-rendered page that declares an `app` definition adds
  its container to the record's dormant list from its startup script (one
  push; no listener runs), and a write wakes each listed container whose state
  resolves that definition. A client-rendered mount listens on the instance
  until its runtime starts.
- **The router binds before the swap.** When a runtime has bound an instance
  on the document (or on the container), the router hands the next page to
  `bindSharedSwap` from `@markless/web/shared-swap`, which loads that page's
  route module through its resume module, updates its direct and sync-derived
  positions while it is still off screen, and starts the page's runtime as soon
  as the swap lands when anything else reads a changed cell. A document whose
  instances hold no values yet swaps in the same task, as before.
- **Only apps that declare one pay for it.** The binding module's `import()`
  is written only by a compiled module whose state declares a non-widget
  `shared()` definition (it installs `__marklessSharedInstances`, the way
  elevation installs its loader), and the compiler demands it only for such a
  module, so other apps neither emit, download nor run it. The swap binder is
  never preloaded: the router starts loading it with the next page's fetch,
  and only once a runtime has bound an instance.

Named here rather than implied by the lowering:

- **Event patches are not the transport.** "Cross-runtime writes are event
  patches" above described a `CustomEvent` per write; containers share instead
  through the document record, which needs no listener on a container that has
  not woken. The `writeShared`/`applySharedPatch` graph API remains for nested
  runtimes and is not wired to it.
- **An imported definition resolves to the defining module's nodes.** A page
  that imports `choice` from `lib/choice.tsui` reads
  `shared:lib/choice.tsui#choice/...`, the same nodes every other importer
  reads, so one id names the instance on every page of the app.

#### Shared examples

**Request session**

```tsrx
export const session = shared(() => {
  const s = state({ user: null, status: "anonymous" });

  return {
    ...s,
    async login(creds) {
      s.status = "loading";
      s.user = await loginUser(creds);
      s.status = "ready";
    },
  };
});

function AccountButton() @{
  const s = session();

  <button onClick={() => s.login(creds)}>
    {s.user ? s.user.name : "Sign in"}
  </button>
}
```

**Composition between shared definitions**

Factories may call other shared definitions. The call resolves from the creation
context of the instance, so composed state keeps request/container isolation.

```tsrx
export const cart = shared(() => {
  const s = session();
  const c = state({ id: "current", items: [] });

  const total = computed(() => {
    const subtotal = c.items.reduce((sum, item) => sum + item.price, 0);
    return applyCustomerPricing(subtotal, s.user);
  });

  return {
    ...c,
    total,
    add(item) {
      c.items.push(item);
    },
  };
});
```

The compiler can see shared-definition dependencies and should reject circular
definition graphs with a diagnostic that prints the cycle.

**Page-shell and micro-frontend state**

```tsrx
export const shell = shared(() => {
  const s = state({
    sidebarOpen: false,
    activeCartId: null,
  });

  return {
    ...s,
    toggleSidebar() {
      s.sidebarOpen = !s.sidebarOpen;
    },
  };
});

// Header bundle
function HeaderCartButton() @{
  const s = shell();
  const c = cart();

  <button onClick={() => {
    s.activeCartId = c.id;
    s.sidebarOpen = true;
  }}>
    Cart
  </button>
}

// Sidebar bundle, built separately
function CartSidebar() @{
  const s = shell();

  @if (s.sidebarOpen) {
    <aside>{s.activeCartId}</aside>
  }
}
```

The two bundles share live state without sharing code. The header write updates
its local graph and publishes the new value to the document's `shell` instance;
the sidebar runtime folds that value into its own graph.

**Headless UI / design-system graph**

Compound components often split one widget across separately authored pieces:
root, trigger, content, item, label, indicator. Qwik Design System solves this
with Qwik context because Qwik needs a provider mechanism. In this framework,
the same pattern is a named graph.

```tsrx
// select.tsui - definition only; module scope holds no instance
export const select = shared(() => {
  const s = state({
    open: false,
    value: null,
    highlightedIndex: null,
    itemValues: [] as string[],
  });

  return {
    ...s,
    choose(value: string) {
      s.value = value;
      s.open = false;
    },
  };
});

export function SelectRoot({ children }) @{
  const s = select();

  <div data-open={s.open}>{children}</div>
}

export function SelectTrigger() @{
  const s = select();

  <button onClick={() => s.open = !s.open}>
    {s.value ?? "Select"}
  </button>
}

export function SelectItem({ value, children }) @{
  const s = select();

  <div onClick={() => s.choose(value)}>{children}</div>
}
```

All three components read and write the same select graph instance for that
rendered widget. A second `<SelectRoot>` gets a different graph instance: with
`subtree` scope, the instance id is the definition id qualified by the instance
path of the outermost resolving component, and the trigger and item pieces
resolve through the same path. No provider component, context ID, wrapper hook,
or tree-shaped public API is introduced; the compiler/runtime records graph
instance identity in the same render/resume metadata used for events,
projection, keyed loops, and DOM updates — the instance path defined in "Graph
node identity".

**Self-contained local widget state**

Self-contained component instances usually do not need `shared()`. Their
boundary is local ownership, so ordinary `state()` is enough.

```tsrx
export function Select({ options }) @{
  const s = state({ open: false, value: null });

  <>
    <button onClick={() => s.open = !s.open}>{s.value ?? "Select"}</button>

    @if (s.open) {
      <ul>
        @for (const option of options; key option.value) {
          <li onClick={() => {
            s.value = option.value;
            s.open = false;
          }}>
            {option.label}
          </li>
        }
      </ul>
    }
  </>
}
```

This keeps `shared()` from replacing local state. Use `state()` for
self-contained component state. Use `shared()` when a named graph must be
resolved by multiple independently-authored pieces, across a request/page or
inside a design-system widget.
