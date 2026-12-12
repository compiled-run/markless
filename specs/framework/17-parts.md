# 17. Parts: What a Module Loaded on Demand Brings, and What It Waits On

Status: sections 1 to 6 are built (12 December 2026). Section 8 lists what is not.

Read first: [15-static-assets.md](./15-static-assets.md) (the file record, sections 2.3 and 4) and
[02-compiler-pipeline.md](./02-compiler-pipeline.md) ("Call reach").

## Summary

A **part** is a module the app loads with `import()`. Everything that module's static imports reach comes with it:
its code and the files it imports. The build already knows which code and files each step of a page needs (a
control's handler, an `attach`, an async step). It now also knows which parts each step loads, fetches a part's files
with the step that loads it, and reports every place where one part waits on another. The author writes nothing:
splitting an app into modules reached by `import()` from the step that needs them is the whole authoring surface, so
a new area, panel or tab written that way is handled with nothing else written.

## 1. What a part is

- The target of an `import()` whose name is a string written in the source, in app code (under the app root, not a
  dependency) or in a compiled step.
- Not a part: an `import()` inside a dependency (that library's own splitting), a target the compiler owns (a `.tsrx`
  module, a virtual module), and a request with a query.
- An `import()` whose name is built at run time is listed as **unnamed** in the report (section 5): the build cannot
  say what it loads.
- A part's contents are the modules its static imports reach and the file modules among them (spec 15, 2.2). A part
  loaded from inside another part is a part of its own.

## 2. Which steps load a part

The analysis answers it; nothing is matched by name or spelling.

- **The fact.** Call reach (`02-compiler-pipeline.md`) lists every literal `import()` the reached code runs, with the
  module it loads. In **boundary** mode it records each one without following into the module it loads, so a step's
  answer holds only the parts its own code loads.
- **Per step.** The build links each compiled step module from all its exports, following app code only. A handler
  that writes `import()` itself and one that calls a helper module which does are the same to it.
- **Per part.** The build links the part's module the same way, which gives the parts it loads in turn.
- **Crediting steps on a route** (the interaction closures of spec 15, 2.3):
  - a step module the route's boot holds is credited to boot alone;
  - the client render, which loads every symbol of a page on demand without running it, loads no part;
  - a compiled group of handlers loads as one module, so every control that loads the group loads the group's parts;
  - a part loaded by another part is credited to the same step, with the parts between named (`through`).
- **Unattributed.** An `import()` of a part in code no step is known to run (for example, the top level of a module
  only a route's own module imports) is listed under `unattributed`. Its files load when that code runs, as before.
  The build never guesses a step for it.

## 3. When a part's files are fetched

The rules of spec 15, section 4, applied to the step that loads the part:

| Who loads the part | Files that code reads (`as="fetch"`) | Images, fonts |
| --- | --- | --- |
| A control's handler, or a group of handlers, by its own code | at the visitor's intent, with the handler's code; and at idle | by the browser, when shown |
| An `attach`, `onVisible`, behavior or other startup step | at idle only | by the browser |
| Another part (any depth) | at idle only, after the files of nearer parts | by the browser |

- **Intent.** The handler's compiled module imports the part's file modules, so the files are fetched when the
  handler's code is evaluated, exactly as a file the handler imports statically (spec 15, 4.3). Only the parts the
  handler's own code loads count, never parts those parts load: a step's intent never fetches a whole chain.
- **Why not at startup.** Call reach says what code may run, not when. A startup step that registers a callback which
  loads a part later (the second area of a scene, reached when the player walks there) looks the same as one that
  loads it at once. Preloading in the head would fetch every such part with the page, so a startup step's parts are
  fetched at idle, within the guess budget and the connection rules of 4.5.
- **Idle order.** By the step's place in the route, then by how many parts lie between the step and the file.
- **Always.** A file module still starts its own fetch when the code importing it is evaluated (spec 15, 4.3), so a
  part's files are never fetched later than before.

The file record (`build/assets.json`) lists a file reached through a part under `usedBy` with the step, and the part
(`part`) and its distance (`depth`).

## 4. Waits across parts

- **The fact.** For each literal `import()`, the analysis records how the code uses what it loads:
  - `awaited`: the code waits for it: `await import()`, `.then` on it, or an awaited `Promise.all` over it;
  - `reads`: the exports it reads off the module (absent when the module object is handed on, so any may be read);
  - `awaitedReads`: exports whose own value the code waits for (a promise the module exports): `await settled`,
    `.then` on it, an awaited `Promise.all` over it, or returning it from a `.then` callback.
- **A wait.** A part's code awaiting an `import()` of another part. The report lists it on the waiting part, with the
  exports awaited and the place (`module:line`). Awaits are followed across modules, because call reach follows calls:
  a part calling a helper that does the awaiting waits all the same.
- **Severity.**
  - **Report line** by default: the entry in `build/parts.json`.
  - **Warning** (`MARKLESS_PART_HIDDEN_WAIT`) when a part that a route's boot loads waits on a part that no boot step
    of that route loads itself. The page's start then waits for a part nothing asked for up front, and the build says
    so in one sentence naming both places, for example: "The part loaded by `./camp.ts` waits on `settled` from
    `./washline.ts`, which no step before it needs (camp/camp.ts:3)."
  - Not an error: the page works; it starts later than it could.
- **Not seen yet** (each needs a fact the analysis does not have; section 8): a value one part reads from another's
  computed result, a module-level list several parts add to, and a promise held in a module variable another part
  assigns. A wait the build misses makes a part start later, never wrong: its own code still awaits what it needs.

## 5. The report

`build/parts.json`, beside `assets.json` in the build metadata folder, never served:

- `parts`: per part (root-relative module): `loadedBy` (route, step key, step kind, `through`), `modules`, `files`
  (with bytes), and `waitsOn` (part, `values`, `at`, and `diagnostic` when it is a warning);
- `unattributed`: per `import()` of a part no step is known to run: the part and the module the `import()` is in;
- `unnamed`: per `import()` whose name is built at run time: where it is.

It holds no timings and is sorted by name, so two builds of one tree write identical reports. An app with no part
writes none.

## 6. Pay nothing otherwise

- An app with no `import()` of a part builds byte-identical to main: no module changes, no report.
- A part with no file changes no module; only the report is new.
- The always-loaded runtime and router do not change. Intent reuses the handler's own module; idle reuses spec 15's
  per-page list, which a page gets only when a step on it reaches a file.

## 7. Tests and proof

- **Analyzer** (`packages/compiler/test/call-reach.test.ts`): boundary mode, several entry exports, and how the loaded
  module is used, for each form in section 4.
- **Bundler** (`packages/bundler/test/parts.test.ts`): crediting steps, idle order, unattributed imports, report order,
  and the warning rule on two alternate-shaped fixtures.
- **Router build and browser** (`packages/router/test/vite/parts.test.ts`): a dashboard with two lazily loaded panels
  (one loaded by the handler, one through a helper module), tabs whose handlers the compiler groups, a scene with two
  areas started by `attach`, and a camp whose start waits on a washing line's promise.

## 8. Not built (follow-ups)

- Module-level lists several modules add to (control waiting for every model any module registered): needs an
  analyzer fact for additions to module-level collections.
- A value one part reads from another's computed result (a cabin's placement reading the computed land): needs value
  flow between calls.
- Controls present but unable to act yet (spec 15, 4.6): their parts would be fetched on every connection, not as
  guesses.
- Preparing ahead: decoding a part's images or compiling its WebAssembly before the step.
- Need order learned from a recorded run, checked against these facts on every build.
- A part's code fetched ahead of its step (modulepreload at intent and idle), not only its files.
