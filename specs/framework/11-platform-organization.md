# Platform Organization

Platform and adapter package boundaries for web, mobile, and desktop targets.
This file owns platform-specific monorepo shape, not the future `@markless/core/ui`
component surface.

## Terms

- **Core runtime** means host-agnostic graph state, scheduler semantics,
  serializer integration, symbol resolution contracts, and protocol validation.
- **Platform** means a family of host rendering semantics: web DOM, mobile
  native controls, or desktop native controls. A platform owns host primitive
  meaning, event normalization, locator materialization, lifecycle hooks, style
  capability records, and journal-to-host operations.
- **Adapter** means a concrete host/tooling integration inside a platform
  package. An adapter owns environment capabilities such as Vite dev-server
  integration, native bridge setup, JavaScript engine choice, asset URLs,
  packaging, HMR, test harnesses, and OS/runtime quirks.
- **UI package** means the later cross-platform authored component layer that may
  eventually be exposed as `@markless/core/ui`. It is deferred until platform contracts
  are proven.

Do not use `native` as a primary package or import name. It conflates mobile,
desktop, React Native, and native bindings. Use explicit platform names:
`web`, `mobile`, and `desktop`, with OS or host adapter names below them.

## Package Direction

The existing package map stays valid while web is the only production target. As
platform-specific code grows, split by ownership rather than public API ambition:

- `packages/runtime` remains the shared graph/runtime contract package. Move
  browser-DOM-specific render, resume, locator, and journal application code out
  of this package as platform packages are introduced. Keep graph state,
  scheduler behavior, shared state patches, symbol invocation contracts, and
  payload validation here.
- `packages/serializer` continues to own protocol and payload contract types
  until implementation tests prove a separate public protocol package is needed.
- `packages/compiler` stays platform-aware only through typed artifacts and
  capability records. It must not emit browser-only behavior as the default
  meaning of host elements.
- `packages/bundler` stays the Rolldown-first build base. Platform adapters may
  consume it, but bundler internals should not become the web platform package.
- `packages/core` remains the curated public package. It may re-export stable
  platform entry points after they are proven, but internal platform packages are
  not public API by default.
- `packages/analyzer` owns host-agnostic browser QA contracts and evaluation,
  with Playwright-specific collection and crawl helpers isolated behind its
  `playwright` export path. App-owned matrices, policies, budgets, baselines, and
  gate wiring remain outside the package.

The preferred future production platform packages are:

- `packages/web` for DOM, HTML, CSS, browser events, browser resume, module
  preload sinks, web-specific render targets, and web adapter modules such as
  Vite integration.
- `packages/mobile` for shared mobile native projection semantics and mobile
  adapters. Shared code owns host primitive mapping,
  activation/input/gesture event normalization, graph-to-native journal
  operations, lifecycle hooks, and capability records that apply across iOS and
  Android. Adapter folders such as `src/adapters/ios` and
  `src/adapters/android` own OS bridges, host factories, JavaScript engine
  integration, asset packaging, and OS tests.
- `packages/desktop` for shared desktop native projection semantics and desktop
  adapters. Shared code owns keyboard/pointer/menu/window lifecycle
  normalization, desktop control capabilities, and graph-to-native journal
  operations. Adapter folders such as `src/adapters/macos`,
  `src/adapters/windows`, and `src/adapters/linux` own OS bridges, host
  factories, packaging, and OS tests.

Keep the top-level package list small. Do not create `packages/adapter-*`,
`packages/platform-*`, or nested workspace packages by default. A separate
adapter package is allowed only after tests prove the adapter cannot live inside
its platform package because of publish boundaries, incompatible dependencies, or
host toolchain isolation.

## Platform Contracts

Every platform package should consume the same compiler artifacts and runtime
graph contracts. The difference is the host projection:

- web maps host nodes to DOM elements/comment anchors, events to browser event
  names, style records to CSS, preload records to browser modulepreload hints,
  and journal entries to concrete DOM operations.
- mobile maps host nodes to native control/view descriptors, events to semantic
  activation/input/gesture records plus OS-specific adapter records, style
  records to constrained native style capabilities, and journal entries to
  native view mutations.
- desktop maps host nodes to native window/control descriptors, events to
  semantic activation/input/keyboard/pointer records plus OS-specific adapter
  records, style records to desktop control capabilities, and journal entries to
  native view mutations.

The shared compiler artifact should name semantic intent first and platform
details second. For example, a button activation is a semantic `activate`
event. The web platform can map it to `click`, iOS can map it to
`touchUpInside`, and macOS can map it to `action`. The platform mapping is data
owned by platform/adapters; it is not a component rerender path and not a VDOM.

Host locators remain platform-owned: web can use DOM-order element/comment
locators from `markless/view`, while mobile and desktop can derive native host IDs
or adapter bridge handles from the same view artifact. Shared graph state and
symbol IDs must not depend on DOM nodes, UIKit objects, AppKit objects, or
adapter bridge handles being serializable.

## Adapter Boundaries

Adapters are allowed to be host-specific, but they live inside their platform
package by default. They may use host APIs, toolchain APIs, native build files,
and test harnesses that shared packages cannot use. Adapters should inject these
capabilities into platform shared code instead of making core packages import
them directly:

- file access, module resolution, hashing, environment variables, timers beyond
  standard globals, and dev-server integration
- native bridge creation, JS engine creation, asset URL resolution, and
  platform package loading
- Vite/Rolldown dev, build, preview, HMR, and HTML integration
- OS lifecycle hooks, thread constraints, cleanup, and diagnostics transport

The current Vite integration remains a web adapter surface until a platform
package owns it. Do not move web Vite behavior into mobile or desktop just
because all adapters share build concepts.

### No Node code in the browser

What a browser loads never contains Node code. This covers the client build,
every web worker it bundles, and the dev server's browser requests, including
the dependencies it pre-bundles. The Vite adapter fails with
`MARKLESS_NODE_IN_BROWSER` when a module the browser loads:

- imports a Node built-in (`node:*`, `bun:*`, or a bare name such as `fs`,
  `os` or `child_process`), directly or through re-exports, `export *` or
  `import()`, and no other plugin answers that import with a browser module;
- imports a module Vite would replace with an empty browser stand-in, such as
  one a package's `browser` field maps to `false`;
- uses `process`, `Buffer`, `global`, `__dirname`, `__filename` or `require`
  outside a `typeof` check. The check may be saved in a variable that is
  never reassigned (`var hasBuffer = typeof Buffer !== 'undefined';` then
  `if (hasBuffer) ...`). `process.env` reads are left to the server-env rule
  below: in an app's browser build Vite replaces `process.env` with `{}`,
  Vitest's browser runner provides it, and a library leaves it to the app
  that bundles it. A `require("x")` with a literal name is judged by the
  module it reaches.

A production build or worker bundle judges what its output keeps after
tree-shaking: an import of a built-in that nothing the page keeps uses, or a
global used only inside an export the page drops, does not fail. The dev
server and its pre-bundling do not tree-shake, so they fail on any such
import or use in a module the browser loads.

The error lists every module from the page entry to the Node import and tells
the author to move what the browser needs (often one constant or type) into a
module that imports nothing from Node. There is no allow list and no warning
mode. Server, SSR and Nitro environments are not checked. CI scans the built
browser files a second time, independently (`scripts/ci/browser-output-scan.mjs`).

### No server env values in the browser

A production browser build also fails, with `MARKLESS_SERVER_IN_BROWSER` and
the import chain, when:

- the browser output keeps an env file Vite loads (`.env` or
  `.env.<anything>` in `envDir`), for example through `?raw` or `?url`;
- the app's own code keeps a `process.env.NAME` read (any name but
  `NODE_ENV`, not under a `typeof process` guard) after tree-shaking. The
  browser would read `undefined`. Reads in packages are left alone.

No folder or file name makes a module server-only. The build judges what a
module does: needing Node is `MARKLESS_NODE_IN_BROWSER` above; reading a server
env value or importing an env file is this error. A module that does neither
builds into the browser wherever it sits. Web worker bundles get the same
checks.

In the browser build, an env file is loaded as a stand-in value that no
constant folding inlines, so whether the output renders it tells whether the
page keeps the file's text; the text is never bundled.

These checks run on the module graph after Rolldown has dropped the
`import.meta.env.SSR` half of a loader, so the documented split
(`if (import.meta.env.SSR) { await import('../server/x.ts') }`) builds. The
server build reads `process.env` when it runs; no value is written into the
server or browser output at build time. The built server does not load
`.env` (dev does).

The dev server does not tree-shake, so it reports at the point of use: a
request for an env file, whatever its query, fails with
`MARKLESS_SERVER_IN_BROWSER` and the import chain a browser module took to it
(Vite logs it and shows its error overlay), and no text is sent. Other app
source is served the way Vite serves it. A
`process.env` read in the app's browser code throws that error when the
browser performs it; a read in an `import.meta.env.SSR` half never runs
there.

### Server reads before the page is shown

Code that runs only before the page is shown may read a server module, and
nothing of it reaches the browser. Before the client build writes a page's
browser code, the build looks at each of the page's static imports through its
own resolver and marks the ones whose module is server-only code as the rules
above define it (a Node built-in, a global only Node has, a server env read in
app code, an env file), followed through the app modules it statically imports
(`packages/bundler/src/hooks/server-module-imports.ts`, using the definitions
in `browser-node-guard.ts`). A dynamic `import()`, a package's own imports and
another `.tsrx` module are not followed: those keep the verdicts above. A page
that imports no such module builds exactly as it did without this step.

For a marked import, the compiler pass `server-only-props`, through
`packages/compiler/src/passes/server-module-reach.ts`, sorts the code that
reads it, through module-scope helpers, from the analyzer's bindings and
references:

- Runs only before the page is shown: the component body, a `state()`
  initial value, and a computed with no input whose value is only copied
  into `state()`. These ship in no browser chunk: no symbol module, no route
  module.
- Reloads from the page (decided 2026-12-21): an async
  computed with no input. The browser never runs it, on any page, with or
  without handlers. Its runner ships as a request for its value from the
  page's own address (`emitPageReloadRunnerModule`, calling
  `@markless/web/fns/ask-page`), so neither its code nor the server module
  reaches the browser. When it re-asks (the refresh after a save, a page
  shown again, a `@catch` reset), the page sends one `GET` naming the values
  and its own path and query, at an address of its own under
  `/_markless/values`; the router renders the page as a whole-page load of that address with the same
  request would, and answers with only those values, as the page's payload
  carries them, with `cache-control: no-store`, and no HTML. The answer exposes nothing a load of the
  same address with the same cookies would not, and a render that redirects
  answers only where it points. The page applies only an answer from the
  address it asked; when that address now redirects, the visitor goes there
  instead (`specs/router/routing.md`, "Navigation"). The request code lives
  in its own chunk that only pages with such a value load; a page without one
  builds byte for byte as before.
  - Shown only in a branch the browser opens: refused at build with
    `MARKLESS_SERVER_READ_IN_BROWSER_BRANCH`, naming the read and every
    such branch, in one message (`packages/bundler/src/server-read-branches.ts`). The server runs an
    async value only where a load of the page renders the `@try` that shows
    it, so in an `@if`, `@switch` or `@for` that starts closed and opens in
    the browser there is no answer to give. The gates are followed across
    files: a read in the page, in a child always rendered, in a child only
    the branch renders, and a branch whose test is a prop the browser
    changes. The page builds when the `@try` is around the branch, when the
    branch starts open, or when the server alone decides it: a cookie, the
    request, `storage()`, the page address or a loaded value.
    A value of a `shared()` definition is judged once for each page, over
    every component that shows it: all of them hold the same value, so the
    page builds when any one of them shows it with the load, and is refused
    when none does and a branch only the browser opens is in the way. One
    page showing it does not help another page. A layout that shows it helps
    every page. In development nothing is refused while a component below is
    not compiled yet.
  - The server never looks past a closed branch to answer. Showing that the
    browser alone opens it is not showing that this visitor can: the button
    that opens it may itself be in a branch only some visitors are served. A
    value asked for by hand behind such a branch is left out of the answer
    and its read does not run.
  - Development logs one console error naming a value that an answer left out.
- Follows the page address (decided 2026-12-21): an async
  computed whose every input is the page address, as the router hands it to
  the page: `url` (its query, `search`, `pathname`, any member), `params`, or
  a sync computed over nothing else. It reloads from the page as above, and
  the browser never runs it. When the address changes in place (a link, a
  `GET` form, `navigate()`, Back or Forward that changes only the query of a
  page the router updates in place), the value re-asks the page's new
  address with the same values request; asks started in one task share one
  request, and only the last address's answer shows. A navigation that
  fetches the next page brings the value with that page and asks nothing
  more. The fact comes from the analyzer: a dependency on the page's props
  node whose first path step is a prop the router declares as address-only
  (`declarePageAddressProps`, `url` and `params`), for the module the router
  renders as a page and nothing imports. Renaming the prop, reading it
  through the props object or copying it into a computed first gives the
  same dependency. The request prop (`http`, `http.url`) is never an address
  input: the server-only prop rule still refuses any browser code that reads
  it. A page that has such a value, or renders a component that has one,
  starts every event from full resume, since only full resume installs the
  watch a save refresh needs; pages without one are unchanged.
- Follows a child's props (proposed 2026-12-21): an async computed in a
  component, whose inputs are that component's props or sync computeds over
  them, reloads from the page as above when every caller in the build passes
  only a constant, a value of the page address, a value loaded by the page or
  a component above, a field or row of one, or a combination of these. The
  callers are followed through components that hand the prop on. The page
  sends no value of the prop: the server renders the page's address as a
  whole-page load would, which gives the child the same props again. When the
  prop changes (an address change in place, a save that changed the loaded
  value), the child's value re-asks the page.
  - Refused as before, with the caller and the prop named: a caller that
    passes `state()`, `shared()` or `storage()` state, a value an event gave,
    a loaded value that depends on one of these, another page prop, or
    anything the build cannot trace, such as the result of a call with no
    traced input or a browser global. One such caller refuses the read for
    every page.
  - A caller the build cannot see refuses the read: the component used as a
    value outside a markup tag, imported whole or on demand, imported by a
    plain module that does more than export it again, or rendered by nothing.
  - Callers are complete only when the client graph is, after the module that
    holds the read was compiled. The first client build therefore ships the
    request to the page, and its end checks every caller
    (`packages/bundler/src/child-server-reads.ts`, over the facts in
    `packages/compiler/src/passes/server-known-values.ts`). A build where all
    pass is done. Otherwise the client is built once more with the broken
    reads compiled as browser code, whose verdict is the one above; the first
    output never ships. A build with no builder to run it twice keeps the
    refusal for every such read.
  - The dev server knows only the callers it has compiled. It serves the
    request to the page until one of them breaks the read, then the read
    itself, as it does for any other browser-run read.
- Runs in the browser after the page wakes: a handler, an attach behavior, a
  callback prop, a computed with an input, and a computed or body value that
  markup the browser redraws reads (the browser works out a computed's value
  where it reads it). These ship as before, so the build still fails as
  above, and the error names the code and what makes it run in the browser
  (`it runs again in the browser when \`rows\` changes`). An async computed
  whose input is plain `state()` stays refused, also beside an address
  input, and the error names only the inputs that are not the address: the
  page's address does not carry that input, and sending it to the server
  would make an endpoint the author never wrote. The error suggests the two
  ways that work: put the choice in the page address, or find the record in
  data the page already loaded.

A page whose component code reads a marked import is never drawn in the
browser. Its route module does not draw it: a navigation that would draw it
in the browser, including a `#/` route, loads its address from the server as
a document. The dev server builds the same route module. The dev server
still reports a server read from browser-run code only when the browser
performs it, while the build refuses it from what its output keeps.

## Future `@markless/core/ui`

Do not create or export `@markless/core/ui` yet. The future UI layer should sit above
platform contracts, not platform implementations. A later `packages/ui` can own
cross-platform components such as
`base`, `select`, and `collapsible` only after at least the web platform and one
native platform prove the same semantic component contract against their host
capability records.

The eventual public shape should be curated through `packages/core`, for
example:

```ts
import { base, select, collapsible } from '@markless/core/ui';
```

That import must not expose platform package internals. The UI package should
compile to semantic host intent and platform capability requirements. Platform
packages decide how those requirements become DOM nodes, native controls, style
records, event records, behavior records, and journal entries.

## Migration Sequence

1. Keep existing web behavior working while documenting platform ownership.
2. Extract reusable host-agnostic runtime pieces in `packages/runtime` from
   DOM-specific render/resume helpers as the first platform package is created.
3. Create `packages/web` as the home for DOM render/resume, DOM journal
   application, browser locator materialization, modulepreload sinks, web event
   mapping, and web adapter modules.
4. Keep the current Vite adapter in `packages/bundler` until `packages/web`
   exists; then move web-specific Vite wrappers behind a web-owned adapter module
   or curated subpath.
5. Promote the iOS and macOS proof concepts into `packages/mobile` and
   `packages/desktop` platform contract tests before adding production OS
   adapter folders.
6. Add adapter folders one at a time with fixture-backed receipts. Each adapter
   must prove that it consumes compiler artifacts and shared graph contracts
   without requiring VDOM reconciliation or component execution on
   resume.
7. Revisit `@markless/core/ui` only after platform capability records can express the
   needed primitives without importing web DOM or OS bridge code.

## Verification

Platform organization work is complete only when tests prove the claimed
boundary:

- package inventory tests prove expected manifests, exports, workspace
  membership, and that platform adapters did not become unnecessary top-level
  packages
- core runtime tests prove graph/scheduler/payload behavior without DOM or native
  host APIs
- platform tests prove web DOM behavior and mobile/desktop semantic artifact
  mapping before OS adapters assert UIKit, Android, AppKit, or other host
  behavior
- adapter tests prove host/toolchain integration through real or witness-backed
  fixtures inside the owning platform package
- guardrail scans prove shared packages did not gain DOM-only, OS-only,
  Node-only, component re-execution, VDOM, or app-authored client/server-entry assumptions
