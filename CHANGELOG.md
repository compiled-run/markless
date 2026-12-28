# Changelog

Every published Markless package is released together under one version number; entries start at 0.2.0.

## 0.30.0

No user-facing changes in the released packages.

[All 15 commits since v0.29.0](https://github.com/compiled-run/markless/compare/a65d947bd3948b2696a2e56d87d1ded6b06f1c3e...v0.30.0)

## 0.29.0

### @markless/bundler

- **Fixed:** A failed build ends with the error itself.
- **Fixed:** An error found across two files shows its own code and does not reload the page forever.
- **Fixed:** A file saved again while its last save is still being handled is announced to the open page.

[All 171 commits since v0.28.0](https://github.com/compiled-run/markless/compare/e8c839abc124aa5c554f01daf4dd1704cc54beb5...v0.29.0)

## 0.28.0

### General

- **Fixed:** The release checks know the packages another repository releases.

[All 3 commits since v0.27.0](https://github.com/compiled-run/markless/compare/7c3c1ef7a8184fa8ef66fc6168adc03d1bd17174...v0.28.0)

## 0.27.0

### General

- **Faster:** Load the code of a refresh after the page has painted.

### @markless/bundler

- **Faster:** A page with a list no longer loads the markup its layout wrote inside other components.
- **Fixed:** A long build step is no longer stopped as stalled.
- **Fixed:** An app installed from npm leaves out the runtime parts it does not use.
- **Fixed:** An installed app loads exactly what the same app built from source loads.

### @markless/compiler

- **Fixed:** Keep a script's text as written when it holds a character reference.
- **Fixed:** Advice for writes to document.cookie and other browser objects fits the write.
- **Faster:** A page no longer loads the attributes of markup only the server renders.
- **Faster:** A list built from a row template no longer loads the server's render code.

[All 152 commits since v0.26.0](https://github.com/compiled-run/markless/compare/6aab5b45297890c995315887b6e0124fa92bf445...v0.27.0)

## 0.26.0

### Breaking changes

- **General:** Ordinary components, lists and forms keep up with every change, and silent mistakes stop the build.

[All 2 commits since v0.25.0](https://github.com/compiled-run/markless/compare/70e9130b8db92683f07988b1149f53928a17cde0...v0.26.0)

## 0.25.0

### @markless/web

- **Fixed:** A widget an @if arm renders in the browser no longer throws MARKLESS_CALLBACK_SLOT_UNRESOLVED.

[All 2 commits since v0.24.0](https://github.com/compiled-run/markless/compare/741278dbd0ad84d8079c4a1293ac98c493184910...v0.25.0)

## 0.24.0

No user-facing changes in the released packages.

[All 2 commits since v0.23.0](https://github.com/compiled-run/markless/compare/7b4fb51ebc2fb7c48f56f9b613095a5ebc4df0cf...v0.24.0)

## 0.23.0

No user-facing changes in the released packages.

[All 4 commits since v0.22.0](https://github.com/compiled-run/markless/compare/a82a94beed4928ff38d57213e1d413a249623234...v0.23.0)

## 0.22.0

No user-facing changes in the released packages.

[All 7 commits since v0.21.0](https://github.com/compiled-run/markless/compare/1b322bc57f368438e9052bac47f0cda66bc7699a...v0.22.0)

## 0.21.0

No user-facing changes in the released packages.

[All 7 commits since v0.20.0](https://github.com/compiled-run/markless/compare/652e4e8b84871d3aa983aa3cb525c1e420fc65bb...v0.21.0)

## 0.20.0

No user-facing changes in the released packages.

[All 15 commits since v0.19.0](https://github.com/compiled-run/markless/compare/8ac151b9b40cf1cd703a233ef843a7105831c9b4...v0.20.0)

## 0.19.0

**TLDR:** Markless 0.19.0 is about trusting your dev server and your build. A page in dev no longer dies after one failed load, the dev server and the build agree on what they refuse, builds are faster and quieter, and a long list of things that broke on real pages now just work.

### Dev server and build

- In dev, if a page's code fails to load once (for example on a cold server), the next press asks for it again instead of leaving the page dead until you reload.
- The dev server and the build now give the same verdict on the same code. A value from the request passed to a child component used to be accepted by the build and refused in dev; now both accept it.
- Your build no longer prints the bundler's plugin-timings notice for Markless's own plugins. When the notice does print, it counts only the plugins your app adds.
- Builds are faster: the website's client build dropped about 20 seconds across three changes.
- The dev console prints one load line, then only the steps that ran new code or failed. Pointer moves that cost nothing stay quiet.
- A long-running dev server relinks a page after a component it uses changes, and a `<Link>` to a page you edited since the tab loaded opens it fresh.

### Pages and data

- A value the server already sent is not fetched again when the page wakes up in the browser.
- On a client-rendered page, the first click no longer gets lost if the page was still starting up in the background.
- A handler that awaits `navigate()` sees the new page's elements through a `shared()` handle.
- `useRequest()` keeps the page's request in streamed sections, on Node and on Workers.
- A query-only navigation, like switching a tab or a filter, keeps its CSS transitions.
- Re-asking a value that is still loading starts it over, so a change that lands mid-load is not lost.

### Components and markup

- A plain function, constant or class that a `.tsrx` file exports is a real export on the server and in the browser.
- An `@empty` block can hold components and control flow.
- An `attach` inside an `@if` in a list row runs when that branch opens, including rows a `@try` adds later.
- A list inside an `@if` works in rows built in the browser and in a client-rendered `@try`.
- Text next to a component in `children` follows its value, and a prop written inline inside a `@for` row reaches the child.
- A menu above a `@try` keeps working after the `@try` fails or resets.
- A nested `@try` re-rendered after a refused form send draws the outer `@try` as the page shows it.
- A `<style>` inside `<noscript>` or `<template>` stays where you wrote it.
- `element()` handles passed down through several components bind where the innermost one renders them, and `attach` reads a `shared()` element handle as the element.

### Streaming and widgets

- Selects, tab sets and shared widgets that first arrive in a streamed section work on the first press after load, in dev and in production.
- A section served with the page resumes correctly after a nested section streams into it.

### New apps and your editor

- A fresh pnpm app has `test` and `test:watch` scripts, passes its own check, installs with pnpm 12 without warnings or peer conflicts, and lints its `.tsrx` pages.
- Completions work for a tag or member typed last in a block, and a component hovers with its parameter named `props`.
- Page and api code built for Cloudflare can import `cloudflare:workers`.

`@markless/ui`, `@markless/icons` and `@markless/ui-tools` are not part of this release. They ship once their npm publishing is set up.

If `pnpm create markless@latest` still makes a 0.18.0 app today, that is pnpm 12 holding back versions newer than a day. Run `pnpm create markless@0.19.0`, or `npm create markless@latest`, instead.

[All 56 commits since v0.18.0](https://github.com/compiled-run/markless/compare/0e319f667d83c1358f9359b3f0580b64295d044d...v0.19.0)

## 0.18.0

### General

- **Fixed:** The data docs' split loader builds when two pages call it.
- **Fixed:** A page reading its own props gets no false stale-read warning.

### @markless/bundler

- **Fixed:** Run server modules in source order when a split group's chunks import each other.

[All 63 commits since v0.17.0](https://github.com/compiled-run/markless/compare/ffea850c051aa1c9d96876aa39b538ed86f9c22e...v0.18.0)

## 0.17.0

### Breaking changes

- **@markless/compiler:** Tsconfig names the editor compilers @markless/compiler/editor and @markless/compiler/editor-strict.

### @markless/compiler

- **Fixed:** A storage() declared in a shared() factory is a member read and written through the shared value from any file.

### @markless/typescript-plugin

- **Fixed:** A lone @ in a component body offers the @ snippets with TypeScript 7.

[All 119 commits since v0.16.0](https://github.com/compiled-run/markless/compare/v0.16.0...v0.17.0)

## 0.16.0

### @markless/bundler

- **Fixed:** A typeof check saved in a never-reassigned variable guards a Node global.
- **Fixed:** On the dev server a streamed page reaches the browser before its slow parts settle, so @pending shows.

### @markless/compiler

- **Fixed:** An @for row reading a shared() value follows writes even when its text names the value.
- **Fixed:** A handler reading its own element() handle can call a shared() method from another file.
- **Fixed:** A list in an @if nested in another @if follows its state after the inner @if opens.
- **Fixed:** Bind an optional callback-prop parameter without its `?`.
- **Fixed:** A function declared in the component body can be passed to attach.
- **Fixed:** Refuse a function prop called while a component renders.
- **Fixed:** A shared() state copied from another file imports each name once.

[All 40 commits since v0.15.0](https://github.com/compiled-run/markless/compare/df65e69a5eb3214d3f331b8c3e6934f5dff240a1...v0.16.0)

## 0.15.0

### General

- **New:** Every standard HTML and SVG attribute typechecks, camelCase spellings write the real name, and router declarations stand alone.
- **New:** Async error states: @try, @pending and @catch with refreshes that keep content.
- **Fixed:** Rows added in a docs live block load their own async value.
- **Fixed:** A refresh keeps shown content however long it takes.

### @markless/bundler

- **Fixed:** A.tsrx save restored to its last transformed text still reloads.
- **Faster:** Boot build workers only while compiles or chunk reads wait.
- **Fixed:** .tsrx pages apply stored state from imported components before first paint.
- **New:** Vite dev and vite build print compiler warnings at their file and line.
- **Fixed:** A Windows runtime module id starts at its drive letter.
- **Fixed:** A packed resolver ships no module URL list, so nothing rewrites its table after rendering.
- **Fixed:** A chunk another plugin fails to render fails the build instead of hanging it.
- **Fixed:** Production builds ask Rolldown for no debug region comments, instead of rewriting their paths afterwards.
- **Fixed:** A router page whose overlay lives in a child component installs the overlay behaviour.
- **Fixed:** A job the pool cannot send no longer strands the jobs queued behind it.
- **Faster:** A stylesheet keeps one copy of a rule several of its sources repeat.
- **Fixed:** A page file the watcher reports as changed before added still reloads the dev pages.

### @markless/compiler

- **Fixed:** A page body's shared seed reaches its children.
- **Fixed:** A document.tsrx that writes <html> is served with one root, and head metadata never takes the scope class.
- **Fixed:** Rows over an async value refresh in place on route pages.
- **Fixed:** Reset from @catch works inside attach.
- **Fixed:** A row component imported from a module that also lists it keeps its props.
- **Fixed:** A component's handlers and attach bodies read the props they name after resume.
- **New:** A row may write its own item as list[i] through its index binding.
- **Fixed:** A row handler reads a destructured @for name at its place on the row item.
- **New:** A grid of rows of seats compiles, resumes and writes each seat.
- **Fixed:** A @for inside an @if or @try arm builds for phones.
- **Fixed:** A child component's prop that follows state or a route param builds for phones.
- **Fixed:** A <Link> whose attributes follow state, or whose href is a prop or a built path, builds for phones.
- **Fixed:** Handler reads of a handle through [i] or ?.method(), and state keys deep in a member chain, compile.
- **Faster:** Place handlers with one line index per module and build each state-lowering scope's lookup once.
- **Fixed:** Scope @keyframes names per component style block.
- **Fixed:** Markup a refused @for or arm left out is not refused a second time as "markup outside the root template".
- **Fixed:** Class instances in state, their methods, and parameter properties fail the build instead of failing silently.
- **Fixed:** A state() can start from a storage(), state() or computed() value of its component.
- **Fixed:** A component prop that calls app code runs through the script, as a text or attribute does.
- **Fixed:** Storage() calls with one key share one value across modules.
- **Fixed:** A @markless/ui modal inside an @if arm builds, and works each time the arm shows it.
- **Fixed:** Live text beside an element in a component's children updates.
- **Fixed:** A <select value> selects its option in the server's HTML.
- **Fixed:** An expression an @if or @switch arm shows is only computed while the arm's tests hold.
- **Fixed:** A @for key built from the row's own fields builds and keeps each row with its item.
- **New:** A shared() value is read by its own name, with no call.
- **Fixed:** An async shared() method can await.
- **Fixed:** A subtree shared() value kept in its own file gets a copy per widget.
- **Fixed:** A shared() method called from another file brings its file's imports.
- **New:** A subtree shared() widget with no possible root, or split across files, fails the build by name.
- **Fixed:** A failed link in a chain of async values shows its @catch and the chain as it last settled.
- **Fixed:** A value reads its own component's state when a same-file component has a prop of that name.
- **Fixed:** A shared() definition can read another one.
- **Fixed:** An async computed() in shared() runs on any page that reads it.
- **Fixed:** A child keyed by the picked id starts from the new subject's data.
- **Fixed:** A <select value> that reads a computed over an async value renders on the server.

### @markless/runtime

- **Fixed:** Double flush-hold release and stale error on a retried async input.
- **Fixed:** A throw during a flush pass rejects flush() and leaves the flush idle.
- **Fixed:** Busy marks follow a chain of async values until each answer lands.
- **Fixed:** One handler that writes several inputs of an async value starts one run.
- **Fixed:** A reader held at a value's inputs moves on when the value lands, even when what it reads compares equal.

### @markless/web

- **Fixed:** A resume whose page a navigation swapped while its module loaded leaves the new page alone.
- **Fixed:** A container boot the page outlived leaves the next page's root alone.
- **Fixed:** A runtime disposed mid-start or mid-refresh leaves no listeners and commits nothing.
- **Fixed:** A failed resume import no longer blocks later wakes and clicks.
- **Fixed:** A resume disposed while its runtime loads stays disposed.
- **Fixed:** A failed resume import no longer leaves self-wake, return-wake and click paths dead.
- **Faster:** Wake scripts ship minified like the main resumer.
- **Fixed:** Keep text typed into a row placed before its records register.
- **Fixed:** Event resume keeps text typed while its input handler loads.
- **Fixed:** Served pages keep text typed while its input handler loads.
- **Fixed:** Next no longer stays disabled when its @try code loads after a click.
- **Fixed:** A failed refresh keeps @try content when the @catch is empty.
- **Fixed:** Recovery after a failed refresh keeps focus, caret and typed text.
- **Fixed:** A handler woken by a link click writes onto the next page.
- **Fixed:** A row added in the browser under a nested list owner loads its own async value.
- **Fixed:** An @if arm's text that reads a nested @try's async value shows it.
- **Fixed:** A handler woken by a link click writes onto the next page, again.
- **Fixed:** Attach in served @catch content writes state the page shows.
- **Fixed:** Two browser flakes were framework defects.
- **Fixed:** Composed @try blocks mark busy only the elements that read the refreshing value.
- **Fixed:** An event a page receives before its runtime starts is handled when a navigation follows.
- **Fixed:** @if blocks open in component rows added or rebuilt in an async list.
- **Fixed:** Components in an @try arm keep their handlers and @if blocks.
- **Fixed:** A computed over an async prop follows reloads in a click-opened child @if arm.
- **Fixed:** A child's own @try inside a streamed arm streams its value with the arm, and each arm waits only for its own.
- **Faster:** A first click in a resumed list finds its row by climbing from the target once.
- **Fixed:** An @empty arm with live text appears when its list empties and follows its values while shown.
- **Fixed:** Values derived from storage() follow the saved value a page wakes with.
- **Fixed:** A @for keyed by its index renders when its items repeat.
- **Fixed:** A value that lands while an arm's rows wire shows instead of the painted rows (orders poll flake).
- **Fixed:** A press on an arm still wiring up keeps its place ahead of later presses on that arm.
- **Faster:** A kept part's carry reads only what the carried state changes (WebKit click to first frame 83 -> 66 ms).
- **Fixed:** A client render shows a saved storage() value with no interaction.
- **Fixed:** A component an @if shows later shares the page's one storage() cell for its key.
- **Fixed:** A page without storage() downloads none of the storage plane.
- **New:** A storage() value stays in step across open tabs.
- **Fixed:** A component an @if shows later reads the live shared() value.
- **Fixed:** A handler in an @if a served @try arm painted runs on its first press.

### Other changes

- **Fixed:** Regression on main from #1063 — a tap on a <label> around a <select> crashed the iOS notes app.

[All 557 commits since v0.14.0](https://github.com/compiled-run/markless/compare/b0649f0cd8eb47345f9fcd59a6a776e93f65eb6e...v0.15.0)

## 0.14.0

### Breaking changes

- **@markless/core:** Rename shared() scopes to app, container and subtree.
  To upgrade, rename the `scope` option of each `shared()` call: `'page'` and `'request'` become `'app'` (the default, so you can also drop the option), and `'widget'` becomes `'subtree'`. `'container'` keeps its name. Behaviour does not change. An old name now fails the compile with `MARKLESS_SHARED_SCOPE_RENAMED`, which names the new spelling.

[All 3 commits since v0.13.0](https://github.com/compiled-run/markless/compare/7dd60eb3df318577f58415eadecb40bd8fb02f31...v0.14.0)

## 0.13.0

No user-facing changes in the released packages.

[All 2 commits since v0.12.0](https://github.com/compiled-run/markless/compare/44e2ecf53b88a7aad24541c3432fbe73e033c372...v0.13.0)

## 0.12.0

### General

- **Fixed:** Imported stateful components render inside @if/@switch, and computeds only a hidden branch reads stay unrun.
- **Fixed:** An @if holding a @try block renders it fresh each time it shows.
- **Fixed:** An @if holding a @try block renders fresh inside nested and layer components.
- **Fixed:** An @if around rows with an attribute binding, a nested @if, or held by a non-root component renders fresh.
- **Fixed:** A keyed @for over a computed resumes with the served value instead of deriving it at startup.
- **Fixed:** @for rows repaint when a computed or shared() value their attribute reads changes.
- **Fixed:** @for rows repaint when an attribute reads widget-scoped shared() state.
- **Fixed:** List rows holding sibling lists or server-only lists repaint, and row slots after a nested list patch their own element.
- **Fixed:** StopPropagation in a nested handler keeps its ancestors' handlers from running.
- **Fixed:** Draggable, contenteditable and spellcheck write "true" and "false", not an empty value.
- **Fixed:** Every resume entry passes a nested handler's stopPropagation on to the walk.
- **Fixed:** Page-scoped shared() binds on first change, and constant @for rows keep first use bounded.
- **Fixed:** @for row values follow state read through body helpers.
- **Faster:** Docs / and /ui/accordion load anchors back to their measurement.

### @markless/bundler

- **Fixed:** A page's payload ships its final compile whatever order its sibling requests finish in.
- **Fixed:** An @if decided by props no longer moves a page's lazy code into its landing packs.
- **Fixed:** A build settles its compile store writes before it resolves or rejects.
- **Fixed:** A page loads no code for an arm its literal props rule out.

### @markless/compiler

- **Fixed:** A handler that passes state to a helper which changes it updates the page.
- **Fixed:** The shadcn client build fits its 6656 MB heap again after #401.
- **Fixed:** A branch-arm handler binds to the instance it renders in.
- **Fixed:** A @for binding resolves only inside the loop that declares it.
- **Fixed:** A synthetic computed belongs to the component that minted it.
- **Fixed:** Each nested component instance binds its own handlers and computeds.
- **Fixed:** A constant prop forwarded through imported components reaches the inner computed after resume.
- **Fixed:** A spread-forwarded handler belongs to the edge that passed it.
- **Fixed:** A row item forwarded into a computed, and a structured prop only a computed reads, reach it after resume.
- **Fixed:** A module-constant @for goes on the graph when a row's child reads the row item in a handler.
- **Fixed:** An @pending written after @catch fails with MARKLESS_ASYNC_ARM_ORDER.
- **Fixed:** A parenthesized constant write takes the scalar path.
- **Fixed:** A shared() method named add, delete, set, push or clear is a method call.
- **Fixed:** An element() handle on rows of an @for over a constant array reads every row.
- **Fixed:** A callback handed to an imported part runs for its own instance, at any depth and through a spread.
- **Fixed:** A received callback handed straight to a native element runs as that instance's handler.
- **Fixed:** A @for row value that can never repaint is a build error.
- **Fixed:** The never-updates warning reads names from scope analysis, so a property named like a state is not a read of it.
- **Fixed:** A callback handed on through props reaches the element or widget it lands on.
- **Fixed:** A callback two components deep runs with its own instance's captures.
- **Fixed:** State() written directly in a @for row is a build error naming the row-component fix.
- **Fixed:** A destructured @for loop name renders its rows.
- **Fixed:** An @else if chain and a condition-case @switch pick their arm by index.
- **New:** State() written in an @if or @switch arm starts fresh each time the arm opens.
- **Fixed:** A handler let copied from state and then reassigned is the handler's own variable.
- **Fixed:** A @switch picked by index never reads its bare discriminant against arm indexes.
- **Fixed:** State() in an arm nested inside another arm starts fresh when the outer arm reopens.

### @markless/typescript-plugin

- **Fixed:** Prefetch is a boolean on <a>, so a link or a part built on one typechecks.

### @markless/web

- **Fixed:** A navbar part outside every root no longer breaks the navbar.
- **Fixed:** A header that differs between routes only in prop-set attributes stays in place across an in-place navigation.
- **Fixed:** A shared() value survives in-place navigation and is shared between containers.
- **Fixed:** A click on rows a @try just painted is never lost.
- **Fixed:** A @try commits each settled value once, so a click on its fresh rows is never lost.
- **Fixed:** An @if in a child imported from another file reads its routed props live.
- **Fixed:** Row code that arrives late no longer puts back a row the browser deleted.
- **Fixed:** Element() handles resolve per component.
- **Fixed:** ARIA states write "false" instead of dropping the attribute.
- **Fixed:** A row value reading state written before the row code arrived repaints.
- **Fixed:** A callback in a component a constant @for renders runs with its row's captures.
- **New:** A kept part with state keeps its state and handlers across in-place navigation.
- **Fixed:** A component in nested keyed @for rows is one instance per row and reads its own rows.
- **Fixed:** @for straight over a Set or Map renders its rows on first render.
- **Fixed:** A @for row added after load appears when its component holds an @try.

[All 113 commits since v0.11.0](https://github.com/compiled-run/markless/compare/aa239188704c8c5187edbc6a906e10c06a11dc7e...v0.12.0)

## 0.11.0

### @markless/bundler

- **Faster:** The closures asset names each module's own code hash, so a route's runnable code compares without its packs.
- **Faster:** A source's symbols the pack planner treats alike ship as one module.
- **Faster:** The client environment builds in its own process.
- **Faster:** An environment drops its transform memos once its module graph is built.
- **Fixed:** Compile error frames clip long lines, pluginCode built on first read.
- **Faster:** A first pass holds the refusals its link can clear instead of throwing and compiling again.
- **Faster:** Compiles run in child processes that exit once the module graph is built.
- **Fixed:** Removing the Vite preload helper keeps calls to a local named like its init.
- **Fixed:** Retiring compile processes waits for them to exit, so their store writes land first.
- **Faster:** A router build stops rendering a facade chunk for every lazily loaded module.

### @markless/compiler

- **Fixed:** An @if whose test reads nothing never flips, so it no longer warns that it cannot rebuild its arms.
- **New:** Reads after an await in an async computed join its key.

[All 36 commits since v0.10.0](https://github.com/compiled-run/markless/compare/v0.10.0...v0.11.0)

## 0.10.0

### @markless/bundler

- **Fixed:** Per-page build memory: drop the transform cache after the module graph, dedupe execution-demand.json, and a guard with per-page symbols.
- **Faster:** Parse a rendered chunk for var merging only when it can hold two bare var statements.
- **Faster:** Keep compile results across builds under Vite's cacheDir.
- **Fixed:** A module reads its children's claims only after every child has settled, however long each compile takes.
- **Fixed:** Fail every browser build that reaches Node code, and name the import chain.
- **Faster:** Stop re-deriving the same facts per route and per symbol while planning packs and checking the symbol table.
- **Faster:** Compile modules on worker threads during a build.
- **Faster:** A barrel walk reads a component's interface from the compile its own transform runs.
- **Fixed:** An app built in another directory, or through a symlinked path, ships the same bytes.
- **Faster:** Walk chunk trees without allocating at every node.
- **Faster:** Preload cleanup reads chunk trees with the compiler's parser.
- **Faster:** Read rendered chunks on worker threads, once per chunk where the code is unchanged.
- **Faster:** A directly rendered app no longer preloads render's other paths or the runtime loaders.
- **Faster:** Unwrap async import wrappers and rewrite preload-helper importers on chunk workers.
- **Faster:** Lighter playground highlighter, and no docs chunk over Vite's size limit.
- **Fixed:** A wake still loading its code when a navigation swaps the page never resumes the next page.
- **Fixed:** A table of import() loaders keeps each target in its own chunk.
- **Fixed:** Under vite dev with installed packages, emitted runtime imports share the optimizer's copy.
- **Fixed:** Files that render each other's components stop the build with the cycle named instead of hanging.
- **Fixed:** A handler's import() with a template path loads the file beside the page.
- **Faster:** A page's pack cut into size-capped parts stays out of the import map.
- **Faster:** Only chunks three or more pages load get an import map entry.
- **Fixed:** A client build loads the same modules and links the same symbols whatever order its files compile in.
- **Fixed:** ?raw.tsrx imports get text in dev, and dev serves the playground prefetch list.
- **Faster:** A routed page's startup pack over the size cap splits into a few pieces in execution order.
- **Fixed:** Closing a compile pool waits for the compiles it handed a worker.
- **Fixed:** A lazy module that re-exports modules as namespaces keeps every namespace it reads.
- **Faster:** Initializer symbols load without a re-export module in front.

### @markless/compiler

- **Fixed:** Constructs from the Reading a.tsrx file guide reach the page.
- **New:** Event handlers call functions declared in the component body.
- **Fixed:** A nested function's own binding is not the handler's event parameter.
- **Fixed:** A handler reading a body Map, Set or Date rebuilds it, and an instance of an unknown class fails the build.
- **Fixed:** A handler that changes a rebuilt body value fails the build.
- **Fixed:** A cancel on a nested binding named like the event is refused, not moved into the event's policy.
- **Faster:** A warm build no longer re-strips emitted code or re-serializes child interfaces.
- **Faster:** Stop redoing the same work in four compiler hot spots.
- **Fixed:** An @if decided by an expression of props rebuilds arms with computed attributes.
- **Fixed:** Route top-level markup that indexes a component const by state.
- **Fixed:** Controls in @if arms and @for rows find their own element after resume.
- **Fixed:** A shared() factory's imports come along wherever its state initializer is copied.
- **Fixed:** An @if decided only by http renders on the server and ships none of http.
- **Fixed:** Keep fixed render data in the served HTML.
- **Fixed:** An @if in a @for row flips on every row.
- **Fixed:** A nested bound symbol id adds its own path once instead of re-encoding the levels below.
- **Fixed:** An @try nested in another @try's settled content loads, refreshes and resumes.
- **Fixed:** An imported component of fixed size counts as its own steps in an element address.
- **Fixed:** Keyed rows holding an @if move and keep their elements when other rows shift.
- **Fixed:** A textarea's value renders as its text on the server.
- **Fixed:** Async values read through shared fields, sync computeds, filtered lists and ?. reads.
- **Fixed:** A nested @for whose rows hold an @if renders rows written after load.
- **Fixed:** An assignment used as a value passes the value it assigned.
- **Fixed:** A @for row named like a component value reads the row, and a stuck stream fails instead of spinning.
- **Fixed:** An @try settles when its arm hands the async value to a child prop of the same name.
- **New:** A preventDefault guard may compare a prop or a state with a literal.
- **Fixed:** Text and attributes reading through ?. inside an expression update.
- **Fixed:** Eval() that reads component names fails the build.
- **Fixed:** An @if arm holding an imported component given constants renders in the browser, and arm rows bind attributes.
- **Fixed:** A branch whose test reads nothing names no flip symbol, so its controls stop taking every symbol of the file.
- **Fixed:** An @if arm attribute or text computed from props rebuilds on a flip, like a table read of the same props.
- **Fixed:** A control that opens no @if around an imported child leaves that child's code out of its first use.
- **Faster:** An @try whose keyed rows bind attributes re-settles through its own update module.
- **Fixed:** A read means the same in text, attributes, computed() and handlers.
- **Fixed:** State a helper in another.tsrx file creates renders and updates.
- **Fixed:** An attribute that renders [object Object] and content the render drops fail the build.
- **Fixed:** A write through a handler local that holds state updates the page, or fails the build.
- **Fixed:** A const at the top of an @try, @pending or @catch body renders and stays live.
- **Fixed:** A child declared beside its parent shows its @catch when its search fails.
- **Fixed:** An attach nothing starts on a server-rendered page fails the build.
- **Fixed:** An @if decided by a prop fails the build when a caller passes it state.
- **Fixed:** A style object value can be a conditional, an arm const, a row item or the @catch error.
- **Fixed:** Markless-allow silences a warning from any compiler pass, and the last site warnings are settled at their source.
- **Fixed:** An expression over a component's props follows the state its parent passes.
- **Fixed:** A reassigned let copy of state stays a copy, and state() refuses functions.
- **Fixed:** A function declared in the component body can be called in markup and in computed().
- **Fixed:** A control's first use keeps the updates it reaches inside an @if that never flips, so its first click fetches nothing.
- **Fixed:** Rows the browser cannot count as one element fail the build, and nested @if rows build in an empty list.

### @markless/core

- **Faster:** In a browser build the @markless/core root reaches server rendering and resume only when called.

### @markless/runtime

- **Faster:** A write reaches only the computeds and subscriptions that read it.
- **Fixed:** One task's writes land together when an update in it still loads its code.

### @markless/serializer

- **Faster:** A recursive component's rows serve each subtree once, not once per level.
- **Faster:** A row's resume records cost the same bytes at any depth.

### @markless/typescript-plugin

- **Fixed:** Compiler warnings reach the editor and pnpm typecheck.

### @markless/web

- **Fixed:** An event whose target a navigation takes out no longer throws MARKLESS_EVENT_DISPATCH_UNMATCHED.
- **Faster:** Server rendering escapes text without four passes, and returns plain text untouched.
- **Fixed:** Every served row of a list cancels a submit its handler prevents.
- **Fixed:** Tab stays in an open dialog and a key pressed during a wake goes where focus moved.
- **Faster:** A keyed client-rendered list moves only the rows outside the longest run already in order.
- **Faster:** Rows appended to a resumed list find their census slot from the nearest sibling.
- **Faster:** A form's submit handler starts loading when the pointer reaches its submit button.
- **Fixed:** A form in an @if arm cancels its submit before any code loads.
- **Faster:** Find the hosts a removed range held without walking the whole page.
- **Fixed:** A resume the leaving page started is dropped when an in-place navigation swaps the page under it.
- **New:** A part both pages render byte for byte stays across an in-place navigation.
- **Fixed:** Every form whose handler calls preventDefault cancels its submit inside the dispatch.
- **Fixed:** A streamed @try whose settled content fails to render shows @catch.
- **Fixed:** An async value in a component the page imports streams from the server.
- **Fixed:** A streamed arm's own comments no longer shift where the page's later boundaries resume.
- **Fixed:** A keyed @for inside an @if arm reconciles the rows the server rendered.
- **Fixed:** A boundary or branch the browser renders again reads the page's served props.
- **Fixed:** An in-place arrival resumes from the server's stream, holds until it settles, and keeps links' handlers.
- **Fixed:** Map and Set state survives a server render.
- **Fixed:** A streamed arm the runtime already adopted is not committed again.
- **Fixed:** A kept row of a component takes every new prop its item gives it, not only a whole-item prop.
- **Fixed:** An attach in an arm a child component opens runs on the served page.
- **Fixed:** A page resumes and updates with frozen built-in prototypes.
- **New:** A refresh keeps the shown content, marked busy, until the new answer lands.
- **Faster:** Rows holding an @if wait for the reader after an idle start, like other rows.
- **Fixed:** An async handler no longer holds its field's next event, and currentTarget is its own element.
- **Fixed:** An async value keyed on a whole state object refetches when a field inside it changes.
- **Fixed:** A row in a child's @try reads the prop its parent passes after the search settles.
- **Fixed:** Markup a script moves within the page keeps its handlers.
- **Fixed:** A newer search started while an answer is drawn keeps the list instead of painting @pending.
- **Fixed:** The first row after a list empties appears when an @if follows the list.
- **Fixed:** Opening a dialog no longer stalls the first click by rescanning every removed element once per host.

### Other changes

- **Fixed:** Clear every docs, demo and starter build warning, and fail CI on new ones.
- **Fixed:** Key the vitest module cache by the vitest install that runs it.

[All 204 commits since v0.9.0](https://github.com/compiled-run/markless/compare/v0.9.0...v0.10.0)

## 0.9.0

### @markless/bundler

- **Faster:** The import map lists only chunks several pages load.
- **Fixed:** Write each module and each distinct closure once in interaction-closures.json.
- **Fixed:** Keep server chunks under 4 MB and the inline boot scripts in one module.
- **Fixed:** Bound the chunk syntax-tree cache so a large site's build memory stops growing with it.
- **Fixed:** Cap only the server modules several entries share, so each entry keeps its own code.
- **Fixed:** Keep <noscript> text after a swap.
- **Faster:** Spell each module id once instead of resolving its links per call.
- **Faster:** Read one source's symbol claims without scanning every owner in the build.
- **Faster:** Resolve the generated init export renames once per bundle, not once per chunk.
- **Faster:** Keep the short-export-names and lazy-facade passes linear in the chunk count.
- **Faster:** Walk each distinct control closure once per route and list single-route handlers once.

### @markless/compiler

- **Fixed:** Return a fragment when a component's markup is one top-level construct.
- **Fixed:** A quoted, hyphenated prop key destructures the prop it names.
- **Fixed:** Bare block roots, fragment roots with components, body consts in @if arms.
- **Fixed:** Keep an @if arm's expressions inside its guard.
- **Faster:** Stop rescanning a module per lookup in three semantic-graph and render passes.
- **Faster:** Keep a build's compiles memoized instead of re-running evicted ones.

### @markless/vitest-browser

- **Fixed:** RenderSSR on a warm Vitest module cache no longer hangs.

### @markless/web

- **Faster:** A runtime an onIdle or onVisible handler starts leaves its rows' code until the reader acts.
- **Fixed:** A childless widget root of an element()-only family mints its own ids on CSR.
- **Fixed:** A roster position one component down finds its own member.
- **Fixed:** A roster position inside an island asks under the island's host scope.

### Other changes

- **Fixed:** The virtual reader drops an announcement it queued before it stopped.
- **Fixed:** Docs:errors:check runs the website's error catalogue check.
- **Fixed:** A page that stops answering fails its assertion instead of hanging the box.

[All 78 commits since v0.8.0](https://github.com/compiled-run/markless/compare/v0.8.0...v0.9.0)

## 0.8.0

### Breaking changes

- **@markless/compiler:** Parse with @tsrx/yuku 0.8.0, where a code block renders one node.
- **create-markless:** Drop the Deno format.

### @markless/bundler

- **Fixed:** A sibling variant's first pass never stands in for published render data.
- **Fixed:** Plan packs from the modules an entry reaches, not every module a link step loaded.
- **Fixed:** A page file with an apostrophe in its name builds.

### @markless/compiler

- **Faster:** Render data lists only the elements a record addresses.
- **Fixed:** Xlink: and xml: attributes render on the server and update in their namespace.
- **Fixed:** A fragment root renders constant text, and a bare {...} body fails at compile time.
- **Fixed:** An attach closure carries the imports it calls.
- **Fixed:** A literal text container is static text, not a binding.
- **Fixed:** Content the parser keeps out of document order gets no hosts.

### @markless/web

- **Faster:** The inline boot finds handlers from m:on host attributes and walks nothing at load.
- **Fixed:** An element a script moves before the page wakes keeps its handlers and bindings.
- **Fixed:** A broad forward of foreign markup a script already removed passes instead of refusing.

### Other changes

- **Fixed:** Finish the Vitest 5 and vite-plus 1.3 migration across CI lanes.

[All 34 commits since v0.7.0](https://github.com/compiled-run/markless/compare/v0.7.0...v0.8.0)

## 0.7.0

### @markless/bundler

- **Fixed:** Dev routes follow added and removed pages, and an edit reloads only the pages it reaches.

### @markless/compiler

- **Fixed:** An IDREF to a handle names the handle of the factory it was read from, when two widget families in one module declare the same name.
- **Fixed:** A dynamic tag spreading a part's rest props leaves out the names the signature took out of them.

### @markless/serializer

- **Faster:** Serve repeated resume records once as templates with per-row values.
- **Faster:** Spell templated record field names as indexes into a generated key table.

[All 8 commits since v0.6.0](https://github.com/compiled-run/markless/compare/v0.6.0...v0.7.0)

## 0.6.0

### General

- **Faster:** Skip row-building code for page lists the browser can never change.

### @markless/bundler

- **Fixed:** A click forwarded by two container listeners runs once even when a wake lands between the copies.
- **Fixed:** Show a child's own compile error instead of the link errors it causes.
- **Fixed:** Tab-key handlers cancel only the keys they handle.
- **Fixed:** Item-only and nested rows of an imported component fill on a resumed page.
- **Fixed:** A render-data load waits for its owner's linked publication.
- **Faster:** Route composed-child symbols through one table-driven loader.
- **Fixed:** Fall back to changeable rows for a page another module imports.
- **Fixed:** Keep build manifests out of the served client output.
- **Fixed:** An importer reading the claims of a component that failed to compile reports that compile error instead of MARKLESS_SOURCE_SYMBOL_CLAIMS_UNSEALED.
- **Faster:** A lean page's first click and the navigation to it no longer download the full resume runtime.
- **Fixed:** A new.tsrx file no loaded module imports reloads no page in dev.
- **Fixed:** A dev page served before an edit reloads even if its client connects late.

### @markless/compiler

- **Fixed:** Let a handler set DOM properties through an element() handle.
- **Fixed:** An async value joined with state in one run of text inside @try updates in place.
- **Fixed:** A computed calling a method on a destructured prop follows the parent.
- **Fixed:** A prop forwarded through a second same-module component follows the page.
- **Fixed:** A prop name a component reuses for its child no longer rewires its own reads.
- **Fixed:** A callback a row passes its child reads that row's item.
- **Fixed:** A same-module child's bound handler writes page-scope shared state in page space.
- **Fixed:** A handler writes a captured prop's value, not page-space props.
- **Fixed:** A child rendered per row reads its row prop in a handler.
- **Faster:** Ship bound symbol rows once per symbol and once per component edge.
- **Fixed:** A keyed list after another list or a branch in its parent follows its collection.
- **Fixed:** An @if arm holding a component with constant props flips.
- **Fixed:** Render-data prelude keeps module constants in source order.
- **Fixed:** Every attach in an @if or @try arm names its own behavior symbol.
- **New:** Warn when nothing on a served page can start an attach.
- **Fixed:** A row binding named child, childProps or output reaches the child on the server.
- **Fixed:** Browser-built component rows may hold their own @for, so recursive trees grow.
- **Fixed:** Names the server render declares no longer collide with component-body locals.
- **Fixed:** A mutating call on a fresh copy is not a state write.
- **Fixed:** Every top-level guarded cancel in a handler joins the synchronous policy.
- **Fixed:** A keyed @for over a module constant whose rows read props or state is lifted onto the graph, so the rows update in place instead of failing with MARKLESS_REPEAT_ROWS_FROZEN.
- **Fixed:** A page whose child module declares storage() resumes with storage.
- **Fixed:** A page's top-level @for renders, resumes and edits its rows.

### @markless/runtime

- **Fixed:** One handler's row and text writes land in the same task.
- **Fixed:** A callback a handler calls lands its writes in the handler's task.

### @markless/web

- **Fixed:** Keep keyed rows that stay in order attached when rows are added or moved.
- **Fixed:** Run an onIdle or onVisible handler once per element when its ancestor has one too.
- **Fixed:** A computed that reads another computed has its value after resume.
- **Faster:** Startup scripts on a root share one resume-module import.
- **Fixed:** Hold a press on a just-minted component row until its events register.
- **Fixed:** A press whose target a capture listener redraws still reaches its host.
- **Fixed:** OnVisible runs in client-rendered pages and in @if arms and @for rows.
- **Fixed:** A click inside a container whose ancestor was redrawn is dropped, before and after the page wakes.
- **Faster:** First interaction no longer walks the page per @if arm or waits for row code of constant-prop lists.
- **Faster:** Read the constant-prop list rule page-wide and drop the root walk fallback.
- **Fixed:** Dispatch each press once after a streamed arm wakes the runtime.

### create-markless

- **Fixed:** An --editor npm create kept as its own setting still picks the editor.
- **Fixed:** Print each starter's dev URL from one port table the starter build test resolves.
- **Fixed:** A Deno starter declares vite-plus, so its tasks have a vp to run.
- **Fixed:** The Deno starter writes a minimal package.json, so vite-plus builds it.

[All 114 commits since v0.5.0](https://github.com/compiled-run/markless/compare/v0.5.0...v0.6.0)

## Unreleased

### Build output

0.5.0 said build manifests had moved out of the folder your host serves, but
only the import map had. `bundle-graph.json`, `byte-attribution.json`,
`execution-demand.json`, `execution-sizes.json` and `interaction-closures.json`
were still published under `build/` (for a router app, in `.output/public/build/`).
They now live in the `.markless/` folder next to your build output, for example
`.output/.markless/public/` or `.markless/dist/`. The one exception is
`execution-sizes.json`: when the in-page execution log can turn on
(`executionLog: 'auto'` or `'always'`), a copy stays in `build/` because the log
fetches it. Production Vite builds default to `executionLog: 'never'`, so they
publish none of these files. If a script of yours read them from `build/`, read
them from `.markless/` instead.

### Several guarded cancels in one handler work again

0.5.0 started refusing a handler with more than one `preventDefault()` or
`stopPropagation()` statement (`MARKLESS_SYNC_POLICY_SECOND_CANCEL`), which
broke key handlers that compiled on 0.4.0, and the 0.5.0 notes did not say so.
A cancel only works if it runs while the event is dispatching, before the
handler's code has loaded, and 0.5.0 could lift only one cancel statement to run
that early. Now every top-level guarded cancel is lifted:

```tsx
onKeyDown={(event) => {
	if (event.key === 'ArrowDown') { event.preventDefault(); active = active + 1; }
	if (event.key === 'ArrowUp') { event.preventDefault(); active = active - 1; }
}}
```

cancels ArrowDown and ArrowUp and nothing else. `if`/`else if`/`else` arms and
mixed `preventDefault()`/`stopPropagation()` statements are lifted too.
`MARKLESS_SYNC_POLICY_SECOND_CANCEL` remains only for a cancel that cannot run
early, and its message now says which case it is and how to rewrite it: a
guard that calls a function or reads the DOM, a guard that reads state an
earlier statement in the same handler may change, or a cancel inside a loop,
`switch`, `try` or nested function.

### `@for` over a module constant updates rows that read props or state

0.5.0 also started refusing a keyed `@for` over a module-level constant (or an
imported array) whose rows read a prop, state or a computed
(`MARKLESS_REPEAT_ROWS_FROZEN`), again without a note. Before that, 0.4.0
built those rows once and never updated them. Now the compiler turns the
constant into a value the browser can read, so the rows update in place:

```tsx
const LINKS = [{ href: '/', label: 'Home' }, { href: '/docs', label: 'Docs' }];

export function Nav({ pathname }) @{
	<ul>
		@for (const link of LINKS; key link.href) {
			<li class={pathname === link.href ? 'active' : ''}>{link.label}</li>
		}
	</ul>
}
```

The list itself never changes; only what each row reads does. The error
remains for rows built from a value the browser cannot rebuild (a `let` in the
component body, or a constant looped over inside another `@for`'s row), and
its message now names which and how to fix it.

### Fixes

- `npm create markless my-app --editor zed` (without `--`) uses the editor you
  named. npm reads `--editor` as its own setting there and passes it on only
  in its environment, so 0.5.0 silently wrote VS Code settings instead. The
  CLI docs now list `--editor` and say to put flags after `--` with npm, and a
  new app's README says to run Vite commands through `vp`, since its `vite`
  alias has no `vite` command.
- When one handler changes both the rows of a component `@for` and some text
  elsewhere on the page, both changes now show up at the same time. Before, on
  the first click the rows could show up one task before the text, because the
  rows were placed while Markless was still loading the code that updates the
  text. Now every DOM change from one handler's writes lands in the same task,
  on client-rendered and server-rendered pages, whether the code was already
  loaded or not.
- When a component's handler changes its own state and then calls a callback
  prop (for example `onOpenChange`), the component's DOM changes and the
  callback's land in the same task. Before, the first time the callback ran,
  Markless committed the component's changes while it was still loading the
  callback's code, so for a task the page showed, say, a closed dialog beside a
  close count that had not moved yet.
- A click (or Enter on a link) whose target a capture-phase `document`
  listener redraws before Markless sees it now runs the handler of the
  Markless element it was inside, instead of being dropped or logging
  `MARKLESS_EVENT_DISPATCH_UNMATCHED`. The 0.5.0 fix covered only a redraw
  from a bubbling listener. A redraw that also removes that Markless element
  (it redraws one of its ancestors) drops the click without an error, on
  server-rendered and client-rendered pages, before and after the page's code
  has loaded.
- A Deno app from `create-markless` builds. Its `deno task build` ran `vp
  build`, which stopped with "Package not found in workspace" because the app
  had no `package.json`. The Deno starter now writes a minimal one (name and
  module type only; dependencies stay in `deno.json`).
- The router's cached link script moved from `/_markless/links.<hash>.js` to
  `/_markless/links/<hash>.js`. On Vercel the long-cache rule for the old
  location also caught every navigation fetch under `/_markless/`, so link
  clicks got a 404 and loaded the whole page instead.
- `attach` on an element inside an `@if` arm or an `@try` arm runs. Before,
  the arm's behavior records named the wrong function or none, so an arm
  element's `attach` never ran, or ran another element's function.
- A new warning, `MARKLESS_ATTACH_NO_START_TRIGGER`, flags an `attach` that
  nothing on a server-rendered page can start: no event handler on the element
  or inside it, and no `onVisible` or `onIdle` on it. Such an `attach` never
  runs there. Add `onVisible` or `onIdle` to the same element to start it when
  it is visible or when the page is idle. The `attach` docs now explain when it
  starts.

- A `@for` row that renders a component with its own `@for` inside now grows in
  the browser. Before, adding an item showed nothing and the build only warned
  that the list could not grow. Recursive trees work too: a `TreeNode` that
  renders `<TreeNode node={child} />` for each child gets new nodes at any
  depth. When an item changes, the nested list updates in place and each
  row's own state is kept, instead of the whole row being rebuilt.
- A component inside a `@for` row now gets the row's item on the server even
  when the loop variable is named `child`, `childProps` or `output`. Before, the
  server render passed an internal object instead, so a recursive tree written
  as `@for (const child of node.children) { <TreeNode node={child} /> }`
  rendered its nested levels empty.

- When a component fails to compile, every file that imports it now reports
  that component's error. Before, each importer failed with
  `MARKLESS_SOURCE_SYMBOL_CLAIMS_UNSEALED`, an internal error that hid the real
  one (in the dev server it was often the only error shown).
- A component-body `const` named like a name the compiler uses in its server
  render (`html`, `props`, `child`, `childProps`, `output`, `residue`, `arm`,
  `value`, `tests`, `match`) builds and renders its own value. Before,
  `const html = 'ltr'` in a router `document.tsrx` failed the build with
  `Identifier 'html' has already been declared`, and the others failed to load
  or rendered the wrong value.
- `computed(() => [...rows].sort(...))` builds. Sorting, reversing or filling
  a fresh copy (`[...rows]`, `Array.from(rows)`, `rows.slice()`, `rows.map(...)`
  and the like) is not a write to `rows`, so it no longer fails with
  `MARKLESS_STATE_UNRESOLVED_WRITE` or warns. `rows.sort()` on the state
  itself is still reported.
- `onVisible` runs in client-rendered pages (`render()` into a container).
  Before, it never ran there. It also runs, on both client-rendered and
  server-rendered pages, on an element inside an `@if` arm or a `@for` row,
  including arms and rows added after the page loads.

## 0.5.0

**TLDR:** links navigate without reloading the page, saved `storage()` state
renders on the server, pages can set their HTTP status and read the request,
`onIdle` loads background code after the page settles, and streamed content is
picked up as it is instead of being rendered twice. Most apps need no changes.

Markless now packs your app by default, navigates without reloading the page,
and responds to clicks faster, with fewer requests and less code running at
load.

### Held back: @markless/ui, @markless/icons, @markless/ui-tools

These three packages are not part of 0.5.0 on npm. `@markless/ui` 0.5.0 needs
`@markless/icons` and `@markless/ui-tools`, and those two names have never been
published, so the release workflow cannot publish them yet (npm only lets a
workflow publish a name that already exists). They ship in a later release once
the names are claimed. `@markless/ui` 0.4.0 stays the latest on npm. Nothing in
the framework packages or the `create-markless` starters depends on them.

### Highlights

- **Client-side navigation works.** Router links and plain `<a>` links to your
  own pages swap in the next page without a reload (details below).
- **`onIdle`.** `onIdle={handler}` runs once after the page has loaded and the
  browser is idle. Use it to start third-party or background code without
  slowing the first paint or the first click.
- **`storage()` renders on the server.** A `storage()` value is now also saved
  in a cookie named `markless-<key>`, so the server renders the saved value in
  the first response. A saved tab or theme no longer flashes its default.
  Pages that read `storage()` are sent `Cache-Control: private` and
  `Vary: Cookie`.
- **Pages can read the request and set the response.** Every page gets an
  `http` prop with `request`, `url`, `locals` and `response`. Set
  `http.response.status` or headers before the page starts streaming, for
  example a 404 page. `http` is server-only: reading it from browser code fails
  the build with `MARKLESS_SERVER_ONLY_PROP_BROWSER_READ`.
- **Streamed content is adopted, not re-rendered.** When an `@try` section
  streams in from the server, the browser takes over the HTML it received
  instead of building it again, and a click made while it streams runs right
  away.
- **Resume survives third-party scripts.** If a script changes the page while
  it loads (a search button filling itself in, a GitHub star button swapping
  its link), the rest of the page still wakes up correctly. Only an element the
  script replaced is affected, and it reports an error instead of breaking the
  page.
- **The link script is a cached file.** The router's link code is served once
  as `/_markless/links.<hash>.js` with a long cache lifetime, instead of inline
  in every page. Each later page view is about 2.7 kB smaller.
- **Many fixes found by moving real apps to Markless:** htmx.org, alpinejs.dev,
  the Next.js dashboard example, Remix notes, Conduit and a Docusaurus site.
  See Compiler and Fixes below.
- **`create-markless` asks which editor you use** (VS Code, Cursor, Windsurf,
  Zed, or other) and writes only that editor's settings. Pass `--editor` to
  skip the question. It also checks your Node.js version before asking
  anything and tells you which version to install, and it works with Bun and
  Deno. The next steps now point at the real dev port, 3000.

### Fixes from migrating real apps

- A `Link` without `href` builds, so links whose children come from data work.
- MDX pages render lowercase JSX tags and `{/* comments */}`.
- `document.tsrx` renders child components and `@for`, `@if` and `@switch`,
  and the attributes written on `<Html>` reach the page.
- `@try` sections render side by side on the server, two sections that read one
  streamed value both fill, rows written straight into an `@try` follow it, and
  forms inside one call `preventDefault` before the browser submits.
- A child component reads page props its parent forwarded, and a callback prop
  from another file receives its argument.
- An inline `attach` function can read and write state.
- An `@if` branch can show module values in attributes, text and child props.
- Markup that calls `String()`, `Number()` and similar on state stays current.
- A `<style>` written beside or inside a component's root elements ships.
- Void elements like `<br>` and `<img>` are written without a closing tag.
- Sibling elements with no separator get an error that names the missing
  separator.
- The first click inside an `@if` or `@switch` that is open when a
  client-rendered page mounts counts.
- A keyed list served empty replaces its `@empty` block with new rows.
- Builds that link packages from outside the project folder name those
  modules by package instead of by folder path.
- A slow `async` click handler no longer holds up every later click on the
  page. The next event starts as soon as the handler reaches its first
  `await`. Typing into a field still runs its handlers strictly in order, so
  late writes never rewind what you typed.
- A callback passed down through two levels of components, and called by the
  innermost one, reaches the function it was given instead of throwing
  `graph.read(...) is not a function`.
- `if (event.key !== 'Enter') return; event.preventDefault();` cancels only
  Enter. Before, the early return was ignored and every key was cancelled,
  Tab included.
- A click whose target a third-party script removes in the same moment still
  runs its handler instead of logging `MARKLESS_EVENT_DISPATCH_UNMATCHED`.
- A `@for` that renders a component per row, in a component imported from
  another file, adds rows in the browser.
- A `@for` row variable named `error` builds.
- A `const` declared in a component body and passed to a child that reads it
  in a handler builds, the same as a module-level `const`.
- Text inside `@try` that joins an async value with state, like
  `{data.title} {count}`, now fails the build with
  `MARKLESS_ASYNC_TEXT_JOIN_UNSUPPORTED` and tells you to put the async value
  in its own element. Before, the async part vanished on the first click.

### Packing is on by default

Production client builds now group code into a few packs instead of shipping one
file per module. The compiler decides what each page needs right away, what only
matters when navigating to it, and what is not needed yet, using what it knows
about every click. Where it cannot be sure, it keeps the code preloaded, so a
click never waits on a download. Set `packing: false` to turn it off.
`experimentalNativePacking` still works but is deprecated, and
`experimentalPackPlanner` is gone because the planner is now the only way
Markless packs.

File names come from their final contents, and router apps resolve files through
an import map, so a deploy re-downloads only what changed. Shared app code and
the framework ship in separate packs, so editing an app helper no longer
re-downloads the runtime.

### Navigation without page reloads

Router links now fetch the next page's server-rendered HTML and resume it in
place. Nothing reloads, persistent layout stays put, and Back and Forward keep
your scroll position. Plain `<a>` links to your own pages work the same way.
Prefetching is automatic: it starts when the user shows intent, and on pages
with few links it also runs when the browser is idle. It only prefetches real
pages, never server endpoints, and sends a `Purpose: prefetch` header.

The only setting is `prefetch={false}`, on the router or on one link. Use it
for links whose request changes something on the server. The `linkPreloading`
router option is removed.

### Faster clicks

Many clicks now run without starting the page runtime or downloading any code.
Handlers apply their changes in the same task as the input, and focus lands only
after the new value is on the page. Clicking a link no longer wakes up the page
you are leaving.

### Deploys

If a deploy removes code an open tab still needs, the first click that hits it
reloads the page once instead of doing nothing. Build manifests are no longer
served publicly; they now live in a `.markless/` folder next to your build
output, so add `.markless/` to your `.gitignore`.

### @markless/ui and icons (held back, see above)

These changes are in the repository and ship when the packages are published.

`@markless/ui` adds 24 component families, including menu, menubar, toolbar,
tooltip, hovercard, drawer, calendar, datebox, timebox, numberbox, colorpicker,
fileupload, table, gridlist, taglist, tokenbox, rating, editable, resizable,
crop, pad, ink and tour.

Popover placement is now plain CSS: the `side` prop and the `ui-side`
attribute are gone from every overlay family, so position overlays in your
stylesheet instead.

The new `@markless/icons` package lets you use any Iconify icon set as
`<pack.icon />` in `.tsrx` and `.mdx`. Icons are inlined as SVG at build time.
The `ui()` Vite plugin from the new `@markless/ui-tools` package sets this up.

### Compiler

- `storage()` works inside a component body, not only at module scope.
- A `class` prop passed to a child component gets the calling file's scoped
  style class, so scoped `<style>` rules reach it.

### Fixes

- Keyed `@for` rows update when their data changes under the same key,
  including rows built from components, rows reading outer state or props, and
  nested lists (inner rows now read the right outer item).
- Async `@try` content keeps working when it streams in, settles in the
  browser, or reloads after its data changes.
- Text next to other elements updates only itself, so sibling elements (like an
  input caret) are no longer wiped.
- MDX content passed into a `.tsrx` layout renders as markup and stays
  interactive.
- `props.children` and `props.x` compile like destructured props.
- Static text follows JSX whitespace rules.
- Built files no longer contain your machine's folder paths.
- The docs starter template builds again.
- A new app from `create-markless` installs with npm and pnpm, passes `vp check`
  before and after a build, and starts `npm run dev` without a server error.
- `@markless/ui` pages render in `pnpm dev` under pnpm's strict layout.
- `npm install @markless/ui` works without `--legacy-peer-deps`. `@markless/ui`
  no longer declares `vite` or `vitest` peers, which made npm stop with
  `ERESOLVE` once it picked `vitest` 5 for Vite's own optional peers.
- `@markless/ui` works in `vp dev` without `ui()` in `vite.config`: `markless()`
  now keeps every dependency that ships Markless source out of Vite's
  dependency pre-bundling, so the optimizer no longer fails on `.tsrx` files
  and blocks the page with an error overlay. Icon tags still need `ui()`.
- When icon tags like `<lucide.chevronright />` reach `vp build` without
  `ui()`, the build stops with the same message dev shows (add `ui()` from
  `@markless/ui/vite` before `markless()`), instead of a CSS parse error
  followed by a "checkout path" error.
- The starter's `doctor` script builds with the app's own `vp`, so
  `npm run doctor` and `bun run doctor` work on machines without pnpm.
- A `Link` with `params` no longer writes your machine's folder path into the
  build.
- Text that joins a `const` from the component body with state, like
  `{label} {count}`, keeps the `const` part when the state changes.
- `attach={factory(args)}` passes its arguments to the factory: props,
  literals like `['a', 'b']`, and module constants, in the page root or a
  component used more than once.
- An `onVisible` handler receives an event whose `target` and `currentTarget`
  are the element, and `onVisible` inside MDX pages no longer throws
  `MARKLESS_EVENT_DISPATCH_UNMATCHED` on load.
- `onVisible` type-checks on any element; its handler gets the element as `event.target`.
- Text passed straight in as a component's children, like
  `<Watch>{count} cups</Watch>`, updates when the state changes, the way it
  already did when wrapped in an element.
- A part that seeds widget state from its own children no longer picks up the
  live text passed to a sibling part.
- A component that mixes its own state with a destructured prop, like
  `title={open ? label : ''}`, follows the parent's changes to that prop when
  both components are in one file, and still renders when the prop is left out.
- Parentheses inside a markup expression, like
  `{(open ? 'Hide' : 'Show') + ' details'}`, no longer fail the build with
  `MARKLESS_TEMPLATE_EXPRESSION_UNSUPPORTED`.
- A `@for` keyed by position (`index i; key i`) updates its rows when the list
  changes. Before, its rows kept their first text and count.
- A keyed row that leaves the list and comes back gets a new element, so it no
  longer brings back old state such as a ticked checkbox.
- A `@for` written straight inside an `@if` or `@else` (with no element of its
  own around it) keeps the right rows when the branch switches, with no
  duplicate rows, and shows its `@empty` block after a switch.
- Calling a method on state set from a function call, like
  `items = items.slice(1)` after `state(makeItems())`, no longer throws in a
  handler.
- A string such as `'" data-size="'` in markup no longer raises a false
  `MARKLESS_TEMPLATE_EXPRESSION_STATIC` warning because it contains a state
  name.
- A click handler on a `@for` row over a component's props, such as
  `onClick={() => onPick(option)}`, receives its own row and keeps working
  after the first click.
- Parts of a library widget rendered inside a component whose own handlers read
  its props, such as `@markless/ui` tab triggers, run their own handlers instead
  of the component's.
- A component imported through another `.tsrx` module that re-exports it, like
  `export { default as Code } from './code.tsrx'`, renders.
- Two components placed on one MDX page, or mounted with two `render()` calls
  on one document, no longer give their `element()` parts the same `id`. A
  `@markless/ui` label in one example now focuses and ticks its own box, not
  the box in the example above it.
- `checkbox.indicator` can hold an element, like an icon or a `<span>`, on a box
  that starts unticked. The page no longer fails with
  `MARKLESS_PROJECTION_NOT_RENDERED`, and the element shows when the box is
  ticked.
- Turning `disabled` on for one `tree.item` after the page is live no longer
  disables the open/close button of the item next to it.
- A keyed `@for` row that picks its markup with an `@if` or `@switch` on the
  row's own item, like `@if (entry.type === 'page')`, now builds the rows
  added after the page loads. Before, the list kept the rows it first rendered
  and ignored new ones, so a `@markless/ui` pagination range never moved.
- A component whose whole template is a `@for` with no element around it now
  fails the build with `MARKLESS_PUBLIC_RENDER_ROOT_UNSUPPORTED` and says to
  wrap the loop in an element. Before, it rendered nothing, threw
  `MARKLESS_MDX_RENDER_DATA_ROOT_MISSING` on an MDX page, or stopped a page
  that imported it from loading.
- `@markless/ui` `otp` boxes show what you type on router pages, both MDX pages
  and plain routes, in dev and in production builds. Before, the code reached
  the field but every box went blank. The same applies to any part that works
  out its position from its widget's list of `element()` parts, when the page
  places that widget through another component.
- An element bound inside an `@if` block to an `element()` handle declared in
  the same component now gets the `id` that `aria-controls`, `for` or another
  id reference outside the block points at, instead of `id=""` when the block
  appears. A reference inside the block to such an element outside it gets the
  right id too.
- `checklist` items follow the group after the page is live: the select-all
  ticks and unticks them, and `disabled` set on `checklist.root` by the page
  locks them. Items built in a `@for` tick on click instead of throwing
  `MARKLESS_CALLBACK_SLOT_UNRESOLVED`.
- A prop passed a value from a `@for` row, like
  `<carousel.item value={row.value}>`, builds instead of failing with
  `MARKLESS_CAPTURE_OPAQUE_PROP` when the component imported from another file
  only shows that value. A click handler that reads it is still refused.
- Router links land a new page at the top, or Back and Forward at the saved
  position, in one step. Before, a page with `scroll-behavior: smooth` showed
  the new page at the old offset and then animated the scroll. A scrolled box
  such as a sidebar also keeps its offset when the next page wraps it in a
  different element, if the box has an `id`; before, it jumped back to the top.

## 0.3.3

A patch release that takes back most of the bytes 0.3.2 added. No behavior
changes for apps that use `computed()`; apps that do not now ship none of the
reconcile machinery.

### Derived reconciliation is installed only where it is used

0.3.2 shipped derived-result reconciliation inside the runtime graph, so every
app paid for it (about 1.4 kB gzip) whether or not it had a `computed()`.
Reconciliation is now an installable plane: `@markless/runtime` exports it as
`@markless/runtime/graph-reconcile`, and the build installs it into an app only
when that app's state payload has computed nodes. Everything else about it is
unchanged: same keyed and identity matching, same object-field reconciliation,
same behavior for async computeds.

For an app with no computed nodes the runtime behaves as it did before 0.3.2:
nothing is recorded on writes, and the reconcile module and its installer are
absent from the built output. The music-player-ssr demo drops from 64,363 to
63,109 gzip bytes of shipped JavaScript.

If you construct a runtime graph yourself (outside a Markless build), pass the
plane to `createRuntimeGraph({ reconcile: createDerivedReconcilePlane })` to keep
path-granular invalidation; without it, a recomputed value invalidates its whole
node.

## 0.3.2

A patch release with one runtime change you will feel on pages that derive lists
or objects, and one compiler fix.

### A recomputed `computed()` only wakes what actually changed

Before this release, when a `computed()` re-ran, the runtime treated its whole
result as new: every expression on the page that read any part of it re-checked.
For a derived list of N rows that meant N re-checks after a change to one field
of one row.

Now the runtime keeps one persistent node per computed and reconciles each new
result against the previous one:

- Objects reconcile field by field. A field that did not change wakes nothing.
- Arrays reconcile by element identity, or by a key you declare on the computed
  node with the runtime option `reconcile.keyed[{ path, keyPath }]`. Position
  alone is never treated as identity, so two different elements at the same
  index are never confused for one another. Malformed keys (missing or
  duplicated on either side) fall back to structural comparison, silently in
  production and with a diagnostic in a debug build.
- Reconciliation never mutates your values and `computed()` stays read-only.
  Objects your derive function returned unchanged keep their identity, which is
  what keyed rows and `element()` handles rely on.

The work that follows a recompute (dirty paths, woken subscriptions, DOM
updates) is now proportional to what changed rather than to the size of the
value. Comparison itself still visits each compared container level. Async
computeds get the same treatment when they publish a fulfilled value.

Runtime bytes grew with this change (about 1.4 kB gzip in the shipped client);
that cost is tracked and a follow-up moves the reconcile machinery out of the
path of apps that never use `computed()`.

### Static `.mdx` pages load again

0.3.1 made MDX pages emit the no-flash `storage()` seed script, but the code
path for a page with no islands referenced the seed list without declaring it,
so every plain markdown route failed at load with
`marklessMdxStorageSeeds is not defined`. Static pages now declare an empty seed
list; pages with islands were unaffected.

### `class` bindings tested by an expression update again

`class={picked === 'x' ? 'a' : 'b'}` produced no DOM update record: the
conditional-class branch of the compiler never created the template-expression
node that text bindings get, so the read could not be resolved and the update
was dropped silently. It now goes through the same composite-expression path as
text bindings. Bare-identifier tests such as `class={active ? 'a' : 'b'}` were
already fine and are unchanged.

## 0.3.1

A patch release with three fixes found while building the Markless docs site as
a Markless app on the published packages.

### MDX islands that derive a value now resume

An MDX page is stitched from several `.tsrx` islands, and each island gets its
own symbol prefix. The view side already applied that prefix; the composed state
payload did not, so an island whose update re-derived a `computed()` looked up a
symbol the loader table did not know and failed with `Unknown Markless MDX
symbol`. `composeMdxState` now prefixes `deriveSymbolId` the same way the view
side prefixes host and event symbol ids.

### `storage()` works in router apps

A module-scope `storage()` used from a page or MDX island served a state payload
stamped as the storage version with no storage records, and the client refused
the whole payload, taking every island on the page down with it. Storage records
now travel through MDX composition, the payload version is computed from what the
payload carries, and MDX pages emit the no-flash storage seed script. A
`storage()` declared in `document.tsrx` used to be dropped silently; it now fails
the build with `MARKLESS_ROUTER_DOCUMENT_STORAGE_UNSUPPORTED`, which tells you to
move it into a component the page renders.

### `@for` over a plain array renders its rows

`@for` over a collection that is not reactive state, such as an inline array, a
module constant, or an imported constant, rendered zero rows on the server with no
diagnostic. The compiler now carries the authored collection expression on the
repeat record and the server-render module evaluates it in the module's own
scope, so those loops render. A repeat with no readable collection is a build
error, `MARKLESS_REPEAT_COLLECTION_UNREADABLE`, instead of an empty list.

## 0.3.0

The headline is what a page runs before you touch it. On 0.2.2, loading a
client-rendered page meant building the whole reactive graph first. On 0.3.0 the
page does not start the framework at all: it ships event triggers and nothing
else, and your first real interaction loads the runtime and replays that exact
event. Server-rendered pages render from data the build already produced instead
of scanning their own markup, and a page whose starting values are known at build
time can ship with no state script at all.

The rest is authoring surface. `style` accepts an object. An `element()` handle
works as identity in id-reference attributes, so there is no `useId` to reach
for. `overlay` lifts an element above the rest of the UI. And a `<` that cannot
open a tag is finally just text.

Nothing was removed. Every export and entry point that existed on 0.2.2 is still
there, so upgrading should not require code changes.

### `style` accepts an object

`style` took a string. It now also takes an object, the same shape React, Solid,
and Qwik use:

```tsx
let x = state(0);

<div style={{ display: 'flex', gap: 8, transform: `translate(${x}%, 0)` }}>
	Panel
</div>
```

The rules for keys and values:

- camelCase keys become their hyphenated CSS names, so `marginTop` writes
  `margin-top`. Hyphenated keys are accepted as written.
- A bare number gets `px`, except for zero and except for properties where a
  bare number is already a complete value (`lineHeight`, `opacity`, `zIndex`,
  `flexGrow`, `order`, and the rest of React's unitless list).
- `--custom-property` keys pass through untouched, name and value both.
- `null`, `undefined`, `true`, `false`, and the empty string mean "write no
  declaration", which is what React does with them too.

An object literal written on the element works, and so does an unmodified
same-file `const`, either referenced by name or flattened with a spread. Later
keys win:

```tsx
const base = { padding: 8, color: 'gray' };

<div style={base} />
<div style={{ ...base, color: 'black' }} />
```

None of this costs anything at runtime. Declarations the compiler can resolve
become literal CSS text inside the template, and the ones reading `state()`,
`computed()`, or props recombine into a single derived value feeding the style
update that already existed. An app that adopts object style ships the same
bytes as one that writes strings.

Shapes that cannot be resolved while compiling are refused rather than guessed
at. `MARKLESS_STYLE_OBJECT_UNSUPPORTED` names the specific reason: an object
imported from another module, an exported or reassigned `const`, a whole object
held in `state()`, an object chosen at runtime, an array of styles, or a
computed key that is not a compile-time string. The diagnostic always offers the
same three ways out: write the declarations on the element, move them into an
unmodified same-file `const`, or pass a CSS string.

In the editor, `style` is typed `string | StyleObject`, with property names from
`csstype`. You get completion for real CSS properties, an error on a misspelled
one, open `--custom` properties, and bare numbers on lengths.

### `element()` handles are identity in IDREF positions

There is no `useId` in Markless, and none is coming. An id has no render
lifecycle to hook into, so instead of handing you a string to place yourself, an
`element()` handle is now valid wherever the platform expects an id reference:

```tsx
const label = element<HTMLSpanElement>();

<span el={label}>Notifications</span>
<div role="group" aria-labelledby={label}>…</div>
```

The compiler resolves the relationship and the emitter writes the id onto both
sides. You never see the string, never invent a naming scheme for it, and can
never collide with someone else's.

The IDREF positions are `aria-labelledby`, `aria-controls`, `aria-describedby`,
`popovertarget`, and `for`. `aria-activedescendant` is deliberately not one of
them: it names one row of a live collection, which needs per-row identity that
this release does not do.

A handle referenced in one of those positions and never bound with `el={handle}`
is a compile error, `MARKLESS_ELEMENT_HANDLE_IDREF_UNBOUND`. It is an error and
not a warning because of how the failure looks: the page renders correctly, and
the relationship is simply absent. Nothing else in your toolchain will catch
that. The existing `MARKLESS_ELEMENT_HANDLE_UNBOUND` warning, for reading a
handle before it is bound, keeps its severity, because that read renders
`undefined` where you can see it, and `// markless-allow` can still say it was
intentional.

One handle per attribute in this release. `aria-labelledby={[first, second]}`,
`` aria-describedby={`${first} legacy-id`} ``, and a choice between two handles
are all refused with `MARKLESS_ELEMENT_HANDLE_IDREF_COMPOSITE` rather than
joined, because joining ids means minting them, ordering them, and picking a
separator, which is id spelling the compiler deliberately does not own. A handle
bound inside a keyed repeat is refused too, with
`MARKLESS_ELEMENT_HANDLE_IDREF_ROW_OWNED`: one authored handle there names one
element per row, and choosing a row silently would point the relationship at
whichever rendered first.

Plain string ids in those attributes are untouched, and so is every attribute
outside the set.

### `overlay` marks an element for elevation

`overlay` is a new element attribute. It renders the element above the rest of
the UI, escaping any clipping or stacking ancestor:

```tsx
<div overlay class="sheet">Menu</div>
<div overlay={true}>The same thing, spelled out</div>
<div overlay={false}>Not elevated</div>
```

That is the whole feature. `overlay` does not dismiss on an outside click, does
not move focus, does not position or animate anything, and adds no ARIA roles.
Those stay yours to write, which is what keeps one attribute from turning into a
dialog framework.

The value has to be a literal. `overlay={isOpen}` is a compile error,
`MARKLESS_OVERLAY_VALUE_UNSUPPORTED`, because elevation is structural rather
than reactive: the record the compiler emits carries no inputs, so it has no
dependencies and can never re-run. Drive existence with `@if` and leave
`overlay` a literal on the element inside the branch:

```tsx
@if (isOpen) {
	<div overlay class="sheet">Menu</div>
}
```

`overlay` also has to sit on a host element. `<Dialog overlay />` is a compile
error, `MARKLESS_OVERLAY_HOST_ELEMENT_REQUIRED`, because a component is not a
DOM locator and may render zero, one, or many host nodes. It cannot be worked
around by forwarding a prop either, since a forwarded value is not a literal.

### A `<` that cannot open a tag is text

Both of these used to fail to parse:

```tsx
<span>I <3 this</span>
<span>x <= 10</span>
```

A `<` in markup text opens a tag only when the next character could start one: a
letter, `{`, `/`, or `>`. Anything else is literal text now, and it escapes to
`&lt;` in the rendered HTML. The rule holds inside `{ … }` expression containers
too, and the editor uses the same rule, so a `<3` in your copy no longer puts a
red line under the whole file.

### Client-rendered pages do not start the runtime at load

On 0.2.2, a client-rendered page constructed its reactive graph while loading:
state cells, computed values, event wiring, symbol loading, all of it before
anything could happen. On 0.3.0 the page ships delegated event triggers derived
from build-time render data, and stops. No graph, no cells, no wiring. The first
genuine interaction demands the runtime and then replays the event that caused
it exactly once, so a click that lands before the page has woken still does what
the user asked instead of being dropped.

Async boundaries follow the same rule. Settling one loads that branch's chunk,
its record registration, and the small patcher that fills the slots. The full
resume runtime still waits for an interaction.

On the server side, rendering works from the same build-time render data instead
of scanning the markup it just produced, and a payload with no persistent state
decodes through an entry that carries no storage validation code at all.

Two demo applications in this repository are measured on every run by a gate
that fails the build if the numbers drift. In their shipped configuration, which
includes the prerendering described below, the music player executes 543 bytes
at load and the live feed 3,693, both down from roughly 70,000 when this work
started; the server-rendered versions of the same pages execute 1,216 and 1,323.
A build without prerendering does not reach figures that small, but it no longer
starts the runtime at load either.

### Pages whose starting state is known at build time ship no state script

A server-rendered page normally carries a script holding the values the browser
needs in order to resume: state cells, computed values, component props. When
the request-time values match what the build already evaluated, there is nothing
to send. Those pages now serve a container with zero state and view scripts and
a small inline bootstrap pointing at the wake chunk instead.

If any value diverges from the build, the page emits exactly the payload it
emitted before, byte for byte. A value that cannot be compared fails loudly
rather than being assumed equal.

### Build-time prerendering, as a preview

The build can render pages to HTML ahead of time and serve them with the resume
path attached, instead of rendering on the client at load. This is what takes
the demo numbers above down to hundreds of bytes.

It is off by default and turned on per build with the `MARKLESS_PRERENDER=1`
environment variable, plus `MARKLESS_PRERENDER_WAKE=1` for router applications.
Treat it as a preview: the behavior is covered by the demos and their browser
tests, but the way you switch it on is not settled and will change before this
becomes the default.

The dev server renders those pages through the same path production uses, so a
prerendered page cannot behave differently while you are developing it than it
does once shipped. A page that fails to evaluate shows the framework error
surface rather than a blank shell or a silent fall back to client rendering.

### A click on nothing no longer breaks the rest of the page

On a prerendered page, a single click on an element with no event handler, such
as a heading, a gap between controls, or album art, could permanently disable
every remaining interaction on that page. Clicking around quickly made it easy
to hit. The fallback path was taking ownership of event dispatch and never
giving it back; it is now consulted only for events nothing else claims.

### A third-party widget can no longer break resume

Elements the framework finds by position are now resolved once per container
into a list pinned by element reference and updated in place, rather than
re-derived from the live DOM. Before this, a third-party widget that replaced
one of your elements, such as a YouTube embed swapping out its own placeholder,
shifted every position after it, which showed up as a resume error or as clicks
that silently did nothing.

### The console tells you what actually executed

In development the console prints one line per turn:

```
markless: 3.0 KB executed at load · this click +12.4 KB · total 15.4 KB
```

The numbers come from a cumulative ledger, readable at
`window.__marklessExecutionLedger`, tied to the build's own map of module sizes.
That map fails the build if a module the instrumentation hooked is missing from
it, charges are counted once per chunk, and "at load" means before the first
real gesture. This replaces three separate log implementations that disagreed
with each other and printed zeros and "bytes unknown". Builds with logging off
gain nothing from it.

### The `app` and `full-stack` starters run in dev

`npm run dev` in a fresh `app` or `full-stack` app failed on `document.tsrx`
with `MARKLESS_CAPTURE_METADATA_MISSING`. The document imports `Html` from
`@markless/router`, and the dev server resolved that package to its built
JavaScript without marking it external, so the linker took it for a prebuilt
component with no capture metadata. The server build already marked it
external. The dev server now does the same for any bare dependency's built
JavaScript in a server environment, unless `resolve.noExternal` claims it.

### Dev server and hot reload fixes

Four ways an edit could leave the dev server serving stale code or crash it
outright:

- Editing a file that another component imports could fail the parent's
  transform with `MARKLESS_CAPTURE_METADATA_MISSING`, because the parent looked
  its children up in a registry its own invalidation had just cleared, and Vite
  could answer a child's re-request from cache without re-entering the plugin,
  so the child never re-recorded itself.
- Generated modules were only registered as a side effect of transforming the
  file that owns them. When one was invalidated on its own, nothing re-created
  it, Vite read a virtual path off disk instead, and the module runner's reload
  died, swallowing the edit entirely.
- The barrier that holds renders during a hot update guessed when the update had
  finished using a zero-delay timer. The guess could fire between passes, so a
  render started on the browser's reload signal could still be handed pre-edit
  modules. Every environment is now invalidated before that signal goes out.
- Nitro dev could pick up stale out-of-process runner state after an edit.

### `@` completions no longer appear inside `<style>`

Typing CSS in a local `<style>` block offered `@if`, `@for`, and the rest of the
construct snippets. The id identifying a style block carried the filename, which
the editor host lowercases in transit, so the guard that detects CSS context
never matched; and half-typed CSS, such as a lone selector dot, threw a fatal
parse for the whole file and dropped the editor into treating everything as
markup. Style ids are now short hashes that survive the round trip, and
unfinished CSS is recovered instead of being fatal.

### `create-markless` works inside an existing monorepo

Scaffolding a project inside an existing workspace produced something that could
not install: the new project inherited the host workspace and resolved its
dependencies against the parent lockfile instead of its own. The scaffold now
detects the host workspace and opts out of it, per package manager, because they
disagree with each other. pnpm needs an explicit opt-out file, and so does bun,
which accepts `--ignore-workspace` and then quietly ignores it. npm, yarn
classic, and yarn berry each signal workspace membership differently. A separate
test job installs a scaffolded project for real under npm, pnpm, yarn, bun, and
deno, because a real install is the only place this shows up.

### Strict TypeScript across every package

All eleven packages typecheck under `strict`, and the declarations in the
published tarballs are what that produces. The 661 errors in the way were fixed
as real repairs in the packages that owned them, with no suppressions and no
`any` casts, so the types your editor shows describe what the code actually
does. Type errors now block commits and continuous integration too.

### New entry points

`@markless/web` and `@markless/core` each gain a `resume-storage-free` entry
point, and `@markless/serializer` gains subpaths for async boundary arms and for
comparing and merging resume records. These are wiring the bundler picks for
you, not API to import by hand, and they are purely additive.

## 0.2.2

Two compiler diagnostics were rejecting correct code. If you hit either on
0.2.1, this release is the fix.

### `computed()` no longer rejects local variables

`MARKLESS_STATE_WRITE_IN_COMPUTED` flagged every assignment written inside a
`computed()` body without checking whether the target was reactive state at
all. Ordinary local work was refused:

```tsx
const total = computed(() => {
	let sum = 0;
	for (const item of items) sum += item; // rejected on 0.2.1
	return sum;
});
```

`sum` is declared inside the derivation and cannot re-trigger it. The rule now
resolves the assignment target against the real dependency graph, so writing to
actual state inside a `computed()` still errors, and a local accumulator does
not.

### Snapshot-before-await stopped depending on variable names

`MARKLESS_ASYNC_POST_AWAIT_READ` asks you to read state *before* awaiting, then
use the snapshot afterwards. It resolved a derivation's own local variable back
to a module-wide name, so the same correct pattern passed in one `computed()`
and failed in the next one that happened to reuse the variable name. Names a
derivation binds itself now shadow outer ones.

Reading state directly after an `await` is still an error. That rule is real and
unchanged.

### Pages without `storage()` no longer load the storage runtime

The resume path loaded the storage plane on every page, including pages that
declare no persistent state. It now loads only when the page actually has
storage cells. Fewer bytes fetched and executed on pages that never asked for
persistence.

Some storage code was also reaching every page through a bundling quirk: a
module needed eagerly by the payload decoder also held client-storage-only
constants, which pinned the whole file into the eager chunk. Splitting it keeps
those bytes on the pages that use them.

### `@markless/vitest-browser` is published

The browser-mode testing package is on npm for the first time, at the same
version as everything else. It gains a `./ssr-plugin` entry point, which its own
error messages already told you to import but which was never actually exported,
and it now ships the TypeScript types for the browser commands it registers.

`vitest` is a required peer dependency (`^4.1.5`) because the package imports it
directly; `vite` is optional.

## 0.2.1

A type-only fix. No runtime behavior changes, and no code that worked on 0.2.0
stops working.

### `storage()` accepts one argument, as documented

0.2.0 shipped a contradiction inside the `@markless/core` tarball. The type
declaration required two arguments:

```ts
declare function storage(key: string, fallback: string): string;
```

while `agent/markless.md`, in that same tarball, documented the one-argument
form:

```tsx
let theme = storage('light'); // persists under markless:theme
```

The compiler has always accepted the one-argument form, so the code compiled and
ran correctly and your editor put a red line under it anyway. That was
especially unhelpful for AI agents, since `agent/markless.md` exists precisely to
tell them how to use the framework, and it was telling them to write something
the types rejected.

`storage()` is now declared as two overloads:

```ts
export function storage(fallback: string): string;
export function storage(key: string, fallback: string): string;
```

Arity is what distinguishes them. With one argument, that argument is the
fallback and the storage key is derived from the binding name. With two, the
first is an explicit key. This mirrors what the compiler already did.

An optional second parameter would have been wrong here: `storage(key,
fallback?)` types a lone argument as a *key*, which is the opposite of what the
compiler does with it.

Nothing else changed. The two-argument form, the derived-key behavior, the
persistence format, and every other package are untouched.

## 0.2.0

The first release since 0.1.1 (published 8 July 2026). Nothing was removed: no
export and no entry point that existed in 0.1.1 is gone, so upgrading from
0.1.1 should not require code changes. The version moves to 0.2.0 rather than
0.1.2 because it adds a substantial amount of new public API, headlined by
persistent state.

These packages are now published from GitHub Actions using npm trusted
publishing, so every tarball carries a provenance attestation that npm displays
on the package page. No stored npm token is involved.

### Persistent state: `storage()`

`@markless/core` gains `storage(key, fallback)`, a new way to declare a piece of
state that survives a page reload.

```tsx
let theme = storage('theme', 'light');
```

It reads and writes like ordinary state: reading the binding gives you the
value, and assigning to it persists the new value. Details worth knowing:

- Values are strings in this version.
- Assigning also sets a `data-<key>` attribute on the `<html>` element, so CSS
  can style the persisted choice without JavaScript.
- The compiler seeds the stored value into the page before the framework wakes
  up, so the first paint is already correct. There is no flash of the fallback
  value and no second read on the client.
- Declaring with `let` gives you a writable cell. Declaring with `const` gives
  you a read-only persisted value, and assigning to it is a build error.
- The key and the fallback must be static values the compiler can see. If they
  are not, you get a `MARKLESS_STORAGE_KEY_STATIC` diagnostic instead of
  surprising runtime behavior.
- The compiler also accepts a one-argument form, `storage('light')`, which
  derives the key from the binding name and namespaces it, so `let theme =
  storage('light')` persists under `markless:theme`. The derived key is a
  compile-time literal, so minification cannot change it, but renaming the
  binding does change it and orphans data already saved by your users. For
  anything you ship, pin an explicit key.

Only bindings a page actually uses are included in the payload sent to the
browser, and pages that use no persistent state are byte-for-byte unchanged.
The development-time protocol validator (about 4.6 KB gzipped) is no longer
included in production builds.

Supporting exports for this feature, for tooling that needs to read or write the
same data:

- `@markless/serializer` adds `STORAGE_PROTOCOL_VERSION`,
  `STORAGE_SLOT_SYMBOL_KEY`, `StorageSeedMetadata`,
  `createStorageSeedMetadata`, `createStorageSeedMetadataFromGraphNodeId`,
  `isValidStorageKey`, `storageAttributeName`, `storageSlotEntryKey`, and
  `storageSlotEntryKeyFromGraphNodeId`.
- The state payload gains a version 2 form that carries persistent-state slots.
  A page with no persistent state still emits the version 1 form, byte for
  byte. Both decoders are strict about the shape they accept.

### New entry points

- `@markless/bundler/dev-error` publishes the development error protocol: the
  event names (`MARKLESS_DEV_ERROR_EVENT`, `MARKLESS_DEV_ERROR_CLEAR_EVENT`,
  `MARKLESS_DEV_ERROR_CLIENT_ID`), the payload and diagnostic types
  (`MarklessDevErrorPayload`, `MarklessDevDiagnostic`, `MarklessErrorLocation`,
  `MarklessCompileError`), and the helpers that build and render them
  (`createCompileErrorPayload`, `formatMarklessSourceFrame`,
  `normalizeMarklessDevError`, `renderMarklessDevErrorDocument`,
  `renderMarklessDevErrorPlainText`, `serializeMarklessDevError`).
- `@markless/web/inline/resumer` publishes the builder for the small inline
  script that resumes a server-rendered page:
  `createInlineResumerSource`, `createInlineResumerSelfWakeSource`,
  `createInlineResumerDebugRegistrationSource`, and the option types
  `InlineResumerBuildOptions` and `InlineResumerSourceVariants`.

### `@markless/compiler`

New exports covering prop binding identity and capture slots, which is how a
parent's props reach a child component that lives in another module:
`BoundSymbolCaptureRoute`, `BoundSymbolResolverArtifact`,
`BoundSymbolResolverInput`, `BoundSymbolResolverRow`, `CaptureSlot`,
`CaptureSlotRoute`, `ExtractedCaptureSymbol`,
`SemanticComponentPropDeclaration`, and `collectTsrxModuleDiagnostics`, a
result-wide aggregator for every diagnostic a module produced.

Behavior changes:

- Diagnostics now carry a per-variant severity, and `severity: 'error'` means
  the build must not ship. Consumers gate on severity alone.
- Props forwarded to imported children, named locals used as callbacks, and
  optional props that are absent on an imported edge are all classified
  correctly now, instead of falling back to a conservative path.
- Async-capable synchronous computed values work in every context, and a cycle
  between computed values is reported as a diagnostic rather than looping.
- An element-valued guard return is now a hard error instead of silently
  producing wrong output.
- The serialized bound-row payload uses a more compact encoding.

### `@markless/bundler`

- A structured development error surface: compile and runtime failures are sent
  over HMR as a typed payload and rendered in a self-contained overlay with
  clickable, correctly positioned editor links. Fixing the file clears the
  overlay, including when the fix restores byte-identical source.
- Builds fail closed when the compiler reports an error diagnostic, and when an
  imported child is missing capture metadata, rather than emitting code that
  would break at runtime.
- Import specifiers are resolved before capture-metadata checks, so aliased and
  bare specifiers behave the same.
- Development byte accounting attributes child-scoped symbols correctly and
  labels estimated figures as estimates.
- `?direct` virtual style modules are invalidated on hot update.

### `@markless/web`

- New exports under `@markless/web/fns/*` for client and server symbol
  remapping used during resume: `marklessBaseSymbolId`,
  `marklessBoundSymbolId`, `marklessDomUpdateSymbolId`,
  `marklessLiveBoundGraphRoute`, `marklessCsrLoadChildSymbol`,
  `marklessCsrRemapChildDomUpdate`, `marklessCsrRemapChildKeyedRepeat`,
  `marklessCsrRemapGraphOutput`, `marklessCsrUnbindLocalView`, and
  `marklessSsrRemapGraphOutput`.
- Asynchronous work has a dedicated runner transport, and a shell that is still
  waiting on an unsettled boundary wakes itself. The self-wake script is emitted
  only for documents that actually need it.
- Authored prop keys and imported sole-root components mount correctly.
- The emitted runtime is smaller by 69 gzipped bytes.

### `@markless/runtime`

- New export `RuntimeGraphComputedDependencyNode`.
- Key-phase gating for chained asynchronous computed values, so a chain settles
  in one pass instead of waking repeatedly.

### `@markless/router`

- A failed navigation in development renders the structured error document,
  with a plain terminal fallback in production.
- Scoped TSRX styles are delivered correctly: route CSS is collected after the
  route is finalized, the scoped-style fallback is deterministic, and style maps
  stay on the server.
- Client assets are persisted for server-side rendering.

### `@markless/typescript-plugin`

- Parse failures in `.tsrx` files now surface as editor diagnostics, with
  canonical failure keys and diagnostic coordinates clamped to the real file.
- New exports: `MARKLESS_TSRX_EXTENSIONS`, `MARKLESS_TSRX_LANGUAGE_ID`,
  `MARKLESS_TSRX_PARSE_ERROR_CODE`, `MarklessTsrxParseFailure`,
  `MarklessTsrxVirtualCode`, `clampMarklessDiagnosticStart`,
  `getMarklessTsrxLanguagePlugin`, `getMarklessTsrxParseFailure`,
  `isMarklessTsrxFile`, `mapMarklessSourcePositionToGenerated`, and
  `transformTsrxForTypeScriptService`. These existed in 0.1.1 but were
  unusable from TypeScript, because that release shipped no type declarations
  at all.

### `create-markless`

- Scaffolded projects opt into agent setup: the scaffold detects installed
  coding agents and, with your consent, writes Markless guidance where the agent
  will find it.
- Scaffolded projects recommend the Markless editor extension and are wired for
  it independently of which extension identity is installed.
- Scaffolded projects now get a `.gitignore`.
- The minimal starter's counter is fixed: reactive state needs `let`, not
  `const`.
- New export `ProgramPromptMultiselectOptions`.

### `@markless/analyzer`

No API changes. Included in the release so every package stays at the same
version.

### Packaging fixes

- `@markless/typescript-plugin` now ships type declarations for its `.` and
  `./language` entry points. 0.1.1 published neither, so the package had no
  usable types.
- `@markless/typescript-plugin` now declares `license: MIT`. 0.1.1 published
  with no license metadata at all.
- `@markless/router`'s `./typescript-plugin` entry point now also ships a
  CommonJS build. TypeScript's language server loads plugins with `require`,
  and 0.1.1 published only an ES module, which it cannot load.
- Every package declares `publishConfig.provenance`, and every published entry
  point is verified to exist inside the tarball before the release goes out.
