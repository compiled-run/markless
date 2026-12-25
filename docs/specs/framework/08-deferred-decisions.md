# Deferred Decisions

Known out-of-scope or later decisions. This file is not an implementation target list.

## Deferred Decisions

Deliberately out of scope for the first implementation plan, to be designed when
their prerequisites exist:

- A possible `onHidden` variant of `onVisible`.
- Refusing a state write inside a behavior's `update`. The rule is specified in
  "Element behaviors"; the build diagnostic and development guard are shared
  with the element update moments (`onBeforeUpdate`/`onAfterUpdate`) and land
  with them.
- Async caching policy beyond "current dependency key", including
  stale-while-revalidate on refresh and a manual `revalidate(computed)`
  (void-returning, no status reads). Until then the documented interim is the
  bump-a-state alias idiom.
- Resume cache (settled async values kept in the browser across reloads): tried and dropped by the owner on 2026-11-08, because it only won on reloads of slow-data or client-rendered pages and some Back navigations, and cost lasting complexity in five packages.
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
- Server functions / RPC story. See "TSRX Submodule Host Boundary" below for the submodule-shaped slice of this decision.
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
- A development overlay with the execution log's totals. The console log itself is
  built (`packages/bundler/src/execution-log.ts`).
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

## TSRX Submodule Host Boundary

Today `module server { ... }` blocks and identifier-source imports
(`import { loadData } from server;`) are refused with
`MARKLESS_SUBMODULE_UNSUPPORTED` (accepted 2026-07-02; see
`01-tsrx-host-contract.md` "Submodules"). The recorded target semantics, not
built:

`module server { }` contents never reach client chunks. Client-side references
to server exports compile to async server-function calls through generated
endpoints, with arguments and results crossing the serializer tiers, capture
analysis extended to forbid non-serializable values at the boundary, and
symbol-resolver-style codegen owning the endpoint wiring. This is the full
"server functions / RPC story" and needs its own design pass (request identity,
auth context, error routing, dev-server integration) before any code.
