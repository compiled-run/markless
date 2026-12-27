# TSUI Host Contract

Framework-specific TSUI host semantics. TSUI owns structural syntax; this host profile adds graph/resume integration.

TSUI is TypeScript with user interface elements.

TSUI will grow as an extension of TypeScript. A change has to be easy for people to read and for coding agents to write, and it has to look like the TypeScript you already know.

TSUI is derived from TSRX, as it was in December 2026, and keeps its TypeScript-based syntax.

## TSUI Baseline

This framework should let TSUI answer syntax and template-shape questions
whenever core TSUI already has an answer.

TSUI owns the baseline semantics for:

- components as ordinary TypeScript functions returning TSUI
- statement containers (`@{...}`)
- comments inside template children
- nested component content through TSUI's `children` convention
- lexical scope inside statement containers and control-flow blocks
- `@if`, `@for`, `@switch`, and `@try`
- `@for` `index`, `key`, and `@empty`
- dynamic tags/components (`<{expr}>`)
- scoped `<style>` blocks and style composition

This framework is a TSUI host profile. It consumes the TSUI AST and defines only
the host-specific semantics needed for marker-free graph state, async dataflow,
closure extraction, resumability, serialization, and runtime DOM wiring. When a
question is already answered by TSUI, this design should reference that answer
rather than invent a parallel rule.

The main exception is reactive state semantics. TSUI's core lazy destructuring
syntax remains valid TSUI, but this framework's host profile preserves live
reads for known-reactive sources without requiring authors to use lazy
destructuring markers.

### One rendered node per template

The rules, as the parser applies them:

- A code block (`@{ }`) and every control-flow body (`@if`, `@else`, `@for`,
  `@empty`, an `@switch` case, `@try`, `@pending`, `@catch`) runs its
  setup statements first and then renders exactly one node: an element, a
  fragment, or a control-flow construct. Several nodes go in a fragment
  `<>…</>`, which adds no element to the page. A second node is TSUI2011 and a
  statement after the node is TSUI2012. Markless reports the first as
  `MARKLESS_BLOCK_SIBLING_NODES` and the second as `MARKLESS_PARSE_ERROR`
  titled "Code must come before the rendered output", each with the fix as the
  suggestion.
- A plain `} else {` after an `@if` body is a parse error (TSUI1009), which
  Markless reports as `MARKLESS_BRANCH_ELSE_SPELLING`.
- Markup stands only as the child of an element or a fragment, or as the one
  node a code block or a control-flow body renders. Markup in a component's
  JavaScript is refused: under a condition, a loop or `.map()`, inside braces or
  as a statement, as `MARKLESS_CONTROL_FLOW_SPELLING`, which names the `@if`,
  `@for` or `@switch` to write; anywhere else as `MARKLESS_TEMPLATE_AS_VALUE`.
- `@if (a) { … } @else if (b) { … } @else { … }` is one conditional with one arm
  per test plus the final `@else`; the parser nests each `@else if` in the
  previous arm's `alternate`, and Markless flattens that nesting into a single
  branch site (see `12-arm-rendering.md`, "Arms picked by index"). An `@if`
  written inside another `@if`'s arm, with or without an element around it, is
  its own nested branch site.
- `@switch (value) { @case test: … @default: … }` compares `value` with each
  case test in order using `===`, as JavaScript's `switch` does. Case tests may
  be literals or any expression, so `@switch (true) { @case charge > 50: … }`
  is a valid way to pick the first condition that holds.
- An `@try`'s arms go in the order `@try`, `@pending`, `@catch`. An `@pending`
  written after `@catch` is not part of the `@try`: TSUI ends the `@try` at its
  `@catch` and reads `@pending` as text. Markless reports it as
  `MARKLESS_ASYNC_ARM_ORDER`. An `@catch` written after an element rather than
  after an `@try` block is text followed by an ordinary expression; Markless
  reports it as `MARKLESS_ASYNC_CATCH_WITHOUT_TRY`.
- Among template children, `//` starts a line comment after whitespace, at the
  start of a line, or right after a tag, container or block, and `/*` starts a
  comment anywhere. `http://example.com` stays text. Comments are not children.
- Character references in text decode: `&nbsp;` is U+00A0 in the text value,
  and the raw text keeps what was written.
- `<style>` and `<script>` bodies are raw text, kept as written.

### Loop identity

TSUI already gives `@for` optional `index` and `key` clauses:

```tsrx
@for (const product of products; index i; key product.id) {
  <ProductCard product={product} />
}
```

A loop renders one row for each value a `for...of` over the collection would
visit: each element of an array, each member of a `Set`, each `[key, value]`
entry of a `Map`. The first render shows those rows, on the server and in the
browser alike.

The loop name may be destructured: `@for (const [dish, votes] of tally; key dish)`
or `@for (const { id, name: { first } } of people; key id)`. Each name reads the
row item at its array position or field, in markup, keys, child props, handlers,
`@if` tests and nested loops alike. A default value, a rest element or a computed
key has no fixed place on the item and is the build error
`MARKLESS_REPEAT_ITEM_PATTERN_UNSUPPORTED`; writing to a destructured name is a
build error too, since it would not change the item.

This framework uses the `key` clause as the stable identity root for repeated
local graph scopes. A keyed loop item keeps its component instances, local
`state()`, `computed()` nodes, async nodes, DOM updates, and event wiring
attached to the same logical item across reorder, insert, and delete operations.

A key is read from the row item alone: the item (`key tag`), a path on it
(`key product.id`, or a destructured name), or a template literal or string `+`
join of such paths (``key `${line.id}:${line.size}` ``), which keys the row by
the joined string. The browser computes a row's key without loading page code,
so a key that calls a function, does arithmetic, or reads anything besides the
row item is the build error `MARKLESS_REPEAT_KEY_UNSTABLE`.

Today a row gets its own `state()` through a component: `state()`,
`computed()` or `storage()` written directly in a `@for` body is the build error
`MARKLESS_STATE_CREATION_SITE_UNSTABLE` ("inside a @for row"), because one
declaration there would be one cell shared by every row. The fix is a row
component in its own file (`<BookRow book={book} />`) that declares the state;
each instance keeps it with the row's key.

Unkeyed `@for` is positional. That is acceptable for static/stateless output,
but any loop body that creates resumable graph identity must either provide a
stable domain key or explicitly key by position (`index i; key i`) when state
should follow the slot rather than the item. The compiler should diagnose
interactive or stateful unkeyed loops and point at the `@for` header:

```tsrx
@for (const product of products; key product.id) {
  <ProductCard product={product} />
}
```

The loop key applies to generated child identity for that iteration. If a child
component or element supplies its own key, that authored key becomes the child
identity within the keyed loop item.

A key the browser has not seen before, whether the item was just added or its
key changed, gets a new child instance. The browser renders it once from its
compiled template, as a first render of that instance (the same kind of render
as an arm commit in `12-arm-rendering.md`), never as a re-run of an existing
one. A child with its own `@try` starts at its `@pending` content and loads on
its own, so keying a child by a subject (`@for (const topic of [subject]; key
topic)`) is how a new subject starts from its first load. When a child's async
`computed()` runs again later, it reads the props the row passed it from that
instance's own prop values, which the payload carries for every prop an async
`computed()` reads. A collection expression that reads state, such as
`[subject]`, is tracked like any other value built from state, so its rows
follow it.

A loop nested in another loop's row follows its collection the same way when
that collection reads the enclosing row's item, whether as a path on it
(`@for (const card of lane.cards; ...)`) or as an expression over it and page
state (`@for (const card of cards.filter((c) => c.lane === lane.key); ...)`).
The browser works out each enclosing row's list again when the enclosing item
or any state the expression reads changes, so rows added after the page loads
appear in the right enclosing rows. A nested loop over such an expression whose
rows hold handlers is still the build error `MARKLESS_REPEAT_ROW_HANDLERS_UNWIRED`.

### Conditional identity

`@if` branches create branch-local graph scopes. When a branch is removed from
the DOM, graph state created exclusively inside that branch is disposed with it:
local `state()`, `computed()` nodes, async nodes, DOM updates, event wiring,
and pending async work.

When the branch becomes active again, it creates fresh branch-local graph state
from the current parent values. This matches the no-VDOM model: conditional
rendering inserts and removes real DOM and graph subtrees directly rather than
retaining hidden virtual subtrees.

```tsrx
export function Panel() @{
  const open = state(false);

  <section>
    <button onClick={() => open = !open}>Toggle</button>

    @if (open) {
      const draft = state("");

      <input value={draft} onInput={event => draft = event.currentTarget.value} />
    }
  </section>
}
```

In this example, `draft` resets every time `open` changes from `false` to `true`.
If state should survive while the branch is hidden, declare it in the nearest
stable parent scope:

```tsrx
export function Panel() @{
  const open = state(false);
  const draft = state("");

  <section>
    <button onClick={() => open = !open}>Toggle</button>

    @if (open) {
      <input value={draft} onInput={event => draft = event.currentTarget.value} />
    }
  </section>
}
```

Today the starting value of a `state()` declared in an arm must be one the
compiler can read (a literal, or an object or array of literals): the arm's flip
writes it back when the arm opens, without running the component. A starting
value only the component could compute (`state(count * 2)`) is the build error
`MARKLESS_STATE_CREATION_SITE_UNSTABLE`, whose fix names the two ways out:
a literal starting value, or declaring the state above the `@if`. `computed()`
and `storage()` are not arm-local yet and keep the same refusal.

The compiler should be able to explain this rule when local state appears inside
a conditional branch:

```txt
State declared inside @if is disposed when the branch is removed.
Move it above the @if if it should persist.
```

### Scoped style blocks (accepted 2026-07-02)

Markless scopes `<style>` blocks with a compile-time scope class. Each component module with a `<style>` block gets
a stable build-hashed scope class (`mk-<hash>` from the module filename).
Every selector's subject compound gains the scope class, at-rule blocks are
descended, and `@keyframes` contents are left untransformed. Host elements
the component renders gain the scope class in emitted HTML across static,
dynamic, spread, and dynamic-tag attribute paths, except document metadata
that is never rendered (`head`, `title`, `meta`, `link`, `base`, `script`,
`style`), which no scoped selector can style and so never carries the class. A `class` prop written on a
component call-site gains the calling module's scope class too, static and
dynamic alike, so a scoped selector matches the element the child spreads
that class onto; a call-site that writes no `class` prop gets none
synthesized. The CSS is parsed with `yuku-css` into css-tree's tree and the
scope class is spliced in by offset: before the subject compound's first pseudo,
or after the compound when it has none. Rules nested in rules and in conditional
at-rules are scoped too. The compiled CSS ships as a bundler-owned virtual `.css` module
imported by the transformed module, so Vite/Rolldown's CSS pipeline owns
bundling and delivery; no JavaScript runs to apply styles. Style blocks that
cannot be scope-compiled (a selector that does not parse, a sheet with parse
errors, or a block the end of the sheet closes) keep a fail-loud
`MARKLESS_PUBLIC_RENDER_UNSUPPORTED_CONSTRUCT` diagnostic. Style composition
metadata and `:global(...)`-style escapes remain unspecified.

### Submodules (accepted 2026-07-02)

TSUI submodule blocks (`module name { ... }`) and identifier-source imports
(`import { x } from name;`) have no server/client boundary semantics in this
host yet. The compiler emits `MARKLESS_SUBMODULE_UNSUPPORTED` for both shapes
so server-intended code never silently ships to the client. The full
server-boundary contract remains a deferred decision recorded in
`08-deferred-decisions.md` under the server-functions entry.

### Children and projection

TSUI's current documented convention is that composite components accept nested
TSUI child content as `children`; computed values and render-prop-style values
are passed explicitly as `children={...}`. This framework adopts that TSUI
authoring convention. The compiler and runtime model is projection.

```tsrx
export function Panel({ children }) @{
  <section>{children}</section>
}
```

`children` is not a React-style VNode array. It is an opaque compiler-owned
template projection that may be placed into the output at `{children}`. The
parent component can render it, wrap it, or pass it through to another component,
but it cannot inspect, map, clone, diff, count, or mutate the child structure.

This keeps the familiar TSUI authoring model without reintroducing VDOM costs.
Initial rendering is still O(n), because emitting HTML is O(n). Browser resume
must not be O(n) over the component tree: initial render emits the DOM plus
graph, event, element, async, and projection metadata, and the resumer wakes only
from serialized locators when an event, visibility trigger, async continuation,
or state write demands it.

Projected content renders AFTER the component it is projected into has run its
body. A widget root that seeds its shared instance from its own props has already
written that seed when the parts projected into it render, so a part reads the
seeded configuration rather than the factory's initial value.

Projection does not make the graph a tree. The DOM placement is tree-shaped, but
state and async graph nodes keep the scopes where they were created. A parent
that renders `{children}` owns only the projection site, not the child graph. If
that projection site is removed by an `@if` branch or keyed item disposal, the
projected DOM and any scopes created exclusively for that projected instance are
disposed with it.

The compiler should diagnose React-style child manipulation in v1:

```txt
children is an opaque template projection in markless.
Render it with {children}, pass it through, or wrap it; do not inspect or map it.
```

There is no separate `<Slot />` primitive in v1. Qwik needed slots to keep VDOM
projection sparse; this framework has no VDOM, so the slot-shaped concern is the
projection metadata, not an author-facing component. Named slots are deferred
unless TSUI standardizes a syntax that this host profile can adopt.
