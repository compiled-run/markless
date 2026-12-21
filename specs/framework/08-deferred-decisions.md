# Deferred Decisions

Known out-of-scope or later decisions. This file is not an implementation target list.

## Deferred Decisions

Deliberately out of scope for the first implementation plan, to be designed when
their prerequisites exist:

- A possible `onHidden` variant of `onVisible`. Keeping imperative third-party
  state in sync (the `chart.update` problem) is no longer deferred: a behavior
  returns `{ update, cleanup }`, specified in "Element behaviors" in
  [04-events-symbols-behaviors.md](./04-events-symbols-behaviors.md). The idle
  trigger is no longer deferred either: it is `onIdle`, specified there too.
- Refusing a state write inside a behavior's `update`. The rule is specified in
  "Element behaviors"; the build diagnostic and development guard are shared
  with the element update moments (`onBeforeUpdate`/`onAfterUpdate`) and land
  with them.
- Async caching policy beyond "current dependency key". Router prefetch policy
  is no longer deferred: see "Fetching ahead of a click" in
  [../router/routing.md](../router/routing.md).
  Stale-while-revalidate on refresh is specified in
  [13-resume-cache.md](./13-resume-cache.md), parked 2026-11-07; manual
  refresh/invalidation stays deferred there as `revalidate(computed)`
  (void-returning, no status reads), with the bump-a-state alias idiom as the
  documented interim.
- Writable `computed()` (optimistic state).
- Handing the update itself to `onBeforeUpdate` (an `applyUpdate` second
  argument, for wrapping APIs and view transitions). Built as research and
  removed before landing; the work is on the local branch
  `research/anim-apply-update`. Also deferred: a fixed order between attach's
  `update()` and `onAfterUpdate` when both are due in one pass (proposed: attach
  first), and watching text inside a keyed row under a moment element.
- Explicit sibling reveal ordering beyond independent async boundary streaming.
  The deferred coordination direction is documented below; default streaming
  boundary behavior is specified in [12-arm-rendering.md](./12-arm-rendering.md).
- Server functions / RPC story. See "TSRX Submodule Host Boundary (Decision
  Draft)" below for the submodule-shaped slice of this decision.
- Scoped `<style>` blocks: ACCEPTED 2026-07-02, see `01-tsrx-host-contract.md`.
- Ingress sources (external world → readonly graph cell): `media()` for
  `matchMedia`-backed cells and a constrained generic bridge primitive. Until
  then, the documented recipe is an `attach` behavior writing a `state()`
  cell.
- Function-exact runtime emission (accepted direction, researched 2026-07-05):
  runtime authored as fine-grained functions; compiler emits per-route imports
  of exactly the functions each route's records/constructs require; bundler
  packs per-route chunks over a shared core; emitted-equals-required assertions
  replace runtime capability gating; size walls tighten accordingly. Includes
  migrating compiler-inlined helper strings in emitted modules to runtime
  imports. See 06-runtime-resumer.md "Progressive runtime execution".
- Execution visibility for developers (owner-designed 2026-07-05, build next
  after the progressive-execution goal): per-interaction collapsed console
  groups — "click [data-counter] · woke 2 modules (1.4 KB) · 8 untouched" —
  whose expanded lines show record-level causality ("woke web/event-dispatch
  <- click matched event record h1"), plus a one-line resume summary ("resumed:
  0.6 KB executed, 9 modules preloaded (0 executed)"). MUST work on PRODUCTION
  bundles (owner ruling: dev serves unbundled modules; the question is what the
  real chunk graph executes): registration ships dormant as
  `globalThis.__mxLog?.add(id)` (one property read when disabled, ~200-300 B gz
  total), the logger is a lazy chunk loaded only when enabled. Enablement:
  local origins (localhost/127.0.0.1/[::1]) auto-on — so `vite preview` logs
  out of the box — plus `?markless-log` / localStorage flag for deployed
  sites; build options `executionLog: 'never' | 'always'` strip or force.
  v2: dev overlay for aggregates. Until built: Chrome Coverage tab.
- Devtools (graph visualization).
- Editor support on TypeScript 7. Until TypeScript 7.1 is stable, auto-import
  into `.tsrx` works there (microsoft/TypeScript#64119), and Markless decides
  how to deliver `@` block suggestions and part hints without a plugin API,
  the editor stays on the TypeScript 5.9 plugin. CI type-checks on both
  TypeScript 5.9 (`typecheck`) and 7.1 (`typecheck-ts7`); the 5.9 job is
  retired only after 7.1 is stable and both have agreed over time. Also
  deferred: `markless-tsc` running the native TypeScript 7 compiler when that
  is the installed `typescript`, as `tsrx-tsc` does. Known gaps:
  tsrx-org/tsrx#136.
- Strict no-inline CSP mode for the resumer, including external bootstrap
  emission, hash/nonce automation beyond caller-provided `renderToString`
  nonces, and the tradeoff between extra requests and per-container
  specialization.
- OXC/Rust/native compiler backend or parser replacement. The first compiler
  implementation uses JS/TS on `@tsrx/yuku`; native migration comes only after
  the artifact contracts and behavior fixtures are proven.
- Standalone build/minify/transform stacks outside Rolldown or Vite. Do not add
  esbuild, terser, Rollup, SWC, webpack, Babel build pipelines, or similar tools
  as framework build dependencies unless this spec is deliberately reopened.

## Deferred Reveal Coordination

Default out-of-order boundary streaming is specified in
[12-arm-rendering.md](./12-arm-rendering.md). The deferred work here is explicit
sibling reveal coordination, which extends that async boundary model instead of
adding a second authoring model. `@try` / `@pending` / `@catch` remains the
semantic async UI boundary. Streaming controls how pending, resolved, and
rejected boundary ranges are delivered; it does not expose streams to
application source.

The expected author-facing coordination primitive is a compiler-known
`<Reveal>` host intrinsic:

```tsrx
<Reveal order="forwards" tail="pending">
  <ProfileSection />
  <InvoicesSection />
  <RecommendationsSection />
</Reveal>
```

`<Reveal>` is an initial-render runtime context, not a static cross-file
analysis feature. During initial render, compiled `@try` boundaries register
with the nearest active reveal context as their component bodies execute. The
renderer serializes the resulting group membership, order indexes, policy, async
boundary IDs, request versions, state deltas, view/wiring deltas, and DOM range
locators into the private render/resume protocol.

Reveal policy is scoped by nearest owner:

- `order="independent"` reveals each deferred boundary as soon as its current
  request version resolves.
- `order="forwards"` may start async work in parallel but reveals sibling
  boundaries in source/render registration order.
- `order="together"` reveals the group only when every member needed for the
  current pass is ready.
- `tail="pending" | "hidden" | "collapsed"` controls how unresolved later
  members appear while earlier members reveal.

Nested `<Reveal>` scopes own their inner boundaries and prevent those boundaries
from participating as separate members of an outer reveal group. A boundary
without `@pending` is blocking by default because there is no pending shell to
flush.

Native browser out-of-order HTML patching such as `<template for>` may become a
transport backend for emitted boundary segments when broadly available. It must
not become the framework source of truth. The source of truth remains the TSRX
semantic graph, async computed versions, reveal group records, state arena, and
view/wiring arena. Unsupported browsers and hosts can use a framework patch
transport or fall back to non-streaming initial render.

## Scoped Style Blocks (Decision Draft)

Status: ACCEPTED (Option A, 2026-07-02) — the accepted contract lives in
`01-tsrx-host-contract.md` "Scoped style blocks"; this draft is retained for
the rejected alternatives. TSRX parses `<style>` blocks into CSS AST but
explicitly leaves scoping semantics to the host. Today the compiler drops
`<style>` content from rendered HTML and emits
`MARKLESS_PUBLIC_RENDER_UNSUPPORTED_CONSTRUCT`, so authors get a loud signal
instead of silent style loss. Accepting one option below moves the accepted
text into `01-tsrx-host-contract.md` and unlocks the first implementation
slice.

Non-negotiables that bind every option: CSS must ship without executing app
JavaScript (server HTML arrives already wired), shared packages stay runtime-agnostic ESM,
and stylesheet emission goes through the Rolldown/Vite CSS pipeline only.

- **Option A (recommended): compile-time scope class.** Each component with a
  `<style>` block gets a stable scope class derived from the build-hashed
  component identity (for example `mk-a1b2c3`). Every selector in the block is
  compiled to require the scope class (`.card` becomes `.card.mk-a1b2c3`), and
  every host element the component renders gains the scope class in emitted
  HTML (SSR string and CSR/direct paths alike). The compiled CSS is emitted as
  a virtual CSS module owned by the bundler so Vite/Rolldown handle bundling,
  dedupe, and delivery. Selectors that cannot be scope-compiled (for example
  `:global(...)`-style escapes, `@keyframes` name collisions) get focused
  diagnostics until they are specified.
- **Option B: attribute-based scoping.** Same compilation model but scoping
  through `[data-mk-a1b2c3]` attribute selectors instead of a class. Avoids
  colliding with author class semantics, costs slightly larger HTML and
  slightly slower selector matching; class merging logic is not needed but
  attribute stamping is.
- **Option C: runtime constructable stylesheets.** Rejected as primary: it
  requires JavaScript execution before styles apply, which breaks SSR-first
  rendering where server HTML arrives already wired.

First implementation slice once accepted: compiler collects the style block
into a `styleScope` artifact (scope id, compiled CSS text, selector
diagnostics), host elements gain the scope class in emitted HTML, and the
bundler emits the CSS through a virtual module — proven by a fixture test that
renders scoped HTML and emits the compiled stylesheet. Style composition
metadata (`style-composition` records across components) stays deferred.

## TSRX Submodule Host Boundary (Decision Draft)

Status: ACCEPTED (Option A, 2026-07-02) — the fail-loud diagnostic ships; the
accepted host behavior lives in `01-tsrx-host-contract.md` "Submodules".
Option B remains the recorded target semantics. TSRX parses
`module server { ... }` blocks
and identifier-source imports (`import { loadData } from server;`), but this
host defines no boundary semantics. Today the constructs parse as plain
TypeScript namespaces with no splitting, no diagnostics, and no ledger entry —
the only fully untracked construct gap. Whatever is decided, the first slice
should make the current non-support loud.

- **Option A (recommended as the immediate step): fail-loud placeholder.**
  The compiler emits `MARKLESS_SUBMODULE_UNSUPPORTED` when a module contains a
  TSRX submodule block or identifier-source import, stating that server/client
  splitting is not implemented and code will run wherever the importing module
  runs. This is honest, small, and reversible; it does not choose the eventual
  semantics.
- **Option B: server-boundary contract.** `module server { }` contents never
  reach client chunks. Client-side references to server exports compile to
  async server-function calls through generated endpoints, with arguments and
  results crossing the serializer tiers, capture analysis extended to forbid
  non-serializable values at the boundary, and symbol-resolver-style codegen
  owning the endpoint wiring. This is the full "server functions / RPC story"
  and needs its own design pass (request identity, auth context, error
  routing, dev-server integration) before any code.
- **Option C: reject the construct.** Diagnose submodules as unsupported by
  this host permanently. Cheap, but forfeits a TSRX language feature the
  parser already ships.

Recommendation: accept Option A now (one diagnostic slice, TDD-able), record
Option B as the target semantics to be designed under the existing "server
functions / RPC" deferred decision, and revisit C only if B proves unwanted.

## Large Binary Values in State (Parked)

Status: PARKED 2026-12-10. Build-time setup results do not need it: an awaited
result is fetched from a side file by the code that needs it, and a result
needed synchronously goes inline when small and is declined when large. Reopen
when a real app holds large typed arrays in state. The measured draft is
compiled-run/markless#1512 (closed; branch `feat/value-format-binary-record`).

The draft stored a buffer as base64 (about 2.7x smaller than one JSON number
per byte, 10 to 25x faster to decode) and a buffer of 64 KiB or more as its own
content-named file. It failed one rule: a page that serves no buffer must
download exactly what it did before. Resume preloads everything a first
interaction can reach, so a reader reachable from the value decoder is
downloaded at load by every page that serves values (perf guard G16: +456 B
gzip on the bench pages). Reaching the reader only from responses that hold a
buffer, with no core change, meets three gaps:

1. A per-response boot script cannot run work between an event and the graph
   resume builds; storage's wake script runs beside resume, not before it.
2. Served event records do not say which state a handler reads; only the
   compiler's facts do.
3. Nothing outside resume can write a value into the graph once it is built,
   so a buffer that arrives after the first interaction has no way in.

When to fetch a file buffer, the options weighed:

- **A. At wake.** Simple; the first interaction waits for every file, even one
  its handler never reads.
- **B. At idle after load.** Usually ready by the first interaction; costs
  bandwidth for visitors who never interact.
- **C. Pending values.** Any work that reads one waits for it; updates after a
  write stop being synchronous.
- **D. Handlers only.** The build refuses a file-sized buffer that a computed,
  a page update or a sync policy reads; only handlers and `attach` behaviours
  read one, and only a handler that reads one waits.

Chosen for when it is built: D. The owner's principle sets the timing: fetching
ahead follows the best experience on every device. A file buffer travels with
the handlers that read it, fetched when their code is fetched (intent, or
viewport for visible controls), and at idle when the page stays under the
router's guess budget on a connection that is not slow or saving data
(`../router/routing.md`, "Fetching ahead of a click"). The build report lists
each file buffer, its size, its readers and when it is fetched.

## Build Order (high level)

1. Reactive runtime core (graph + object state + async node status/versioning) —
   pure TS, testable standalone.
2. Compiler in JS/TS on `@tsrx/yuku`: pass-boundary artifacts for TSRX semantic
   graph collection, state rewriting, template/view lowering, and diagnostics
   before any end-to-end demo path.
3. Async computed lowering + `@try`/`@pending`/`@catch` boundary lowering.
4. Closure extraction + capture analysis + diagnostics.
5. Unified render/resume runtime + serialization; e2e resumability harness.
