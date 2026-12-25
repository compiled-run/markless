# Markless TSRX Framework — Design

This file has been split into implementation-facing specs under
[docs/specs/framework](./framework/00-overview.md).

After opening this index, read [00-overview.md](./framework/00-overview.md),
then load only the ownership file relevant to the work in front of you.

## How To Use This File

This file is the navigation index for the current framework contract. It is not
the full spec and it should not accumulate implementation details. When work
touches a concrete behavior, update the narrow split spec that owns that
behavior and keep this file limited to cross-cutting orientation.

Source order:

1. Use this file to find the owning split spec.
2. Read [00-overview.md](./framework/00-overview.md) for the product contract.
3. Read the narrow split spec for the behavior being changed.

## Compiler Boundary

TSRX owns the authoring syntax and structural control-flow semantics. The
framework compiler consumes TSRX parser/codegen-plugin artifacts and adds the
`@markless/core` host semantics: graph references, state lowering, capture
diagnostics, symbol extraction, payload planning, and render/resume protocol
wiring.

The compiler is the primary implementation vehicle for marker-free resumability.
Runtime packages execute the graph, serializer, and resume protocol artifacts,
but they do not recover semantics by re-running component trees in the browser
or reconciling a VDOM.

## Split Spec Index

- [00-overview.md](./framework/00-overview.md) — product contract, package
  map, build model, and portability rules.
- [01-tsrx-host-contract.md](./framework/01-tsrx-host-contract.md) — TSRX host
  semantics and projection model.
- [02-compiler-pipeline.md](./framework/02-compiler-pipeline.md) — pass
  pipeline, artifact contracts, extraction boundaries, and capture diagnostics.
- [03-state-graph.md](./framework/03-state-graph.md) — state/computed/shared
  semantics and graph behavior.
- [04-events-symbols-behaviors.md](./framework/04-events-symbols-behaviors.md)
  — event extraction, sync policy, element handles, behaviors, and symbols.
- [05-resumability-payload.md](./framework/05-resumability-payload.md) —
  serializer tiers, payload scripts, and protocol contents.
- [06-runtime-resumer.md](./framework/06-runtime-resumer.md) — runtime graph,
  initial render, browser resume, scheduler, and DOM mutation behavior.
- [07-diagnostics.md](./framework/07-diagnostics.md) — diagnostic shape,
  phases, and required user-facing errors.
- [08-deferred-decisions.md](./framework/08-deferred-decisions.md) — accepted
  deferred topics.
- [10-render-architecture.md](./framework/10-render-architecture.md) — public
  render shape, CSR/SSR architecture, browser resume, preload planning, and
  build integration.
- [11-platform-organization.md](./framework/11-platform-organization.md) —
  web, mobile, desktop package boundaries, platform-owned adapters, and deferred
  `@markless/core/ui`.
- [15-editor-type-checking.md](./framework/15-editor-type-checking.md) — editor
  support and type checking through TypeScript's content mapper, no TypeScript
  plugins, and the deprecation of `@markless/typescript-plugin`.
- [15-static-assets.md](./framework/15-static-assets.md): images, fonts,
  sounds and data files as build facts, with hashed names, immutable caching
  and fetching ahead of need on web, one shared fact for iOS and Android, and
  the encoder hook. Draft for owner review.
