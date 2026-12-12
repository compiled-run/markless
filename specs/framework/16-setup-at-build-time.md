# Setup at Build Time

Some code an app runs in the browser could have run during the build: a call to a function whose arguments are all
written in the source, which reads nothing of the page and fetches only the app's own files. When the
build can show that, it runs the call itself, keeps the result, and the browser receives that result at the moment the
call would have run, with the same value and types, instead of running the code. The author writes nothing, and there
is no setting: when the build cannot show a call is safe, or anything goes wrong while it checks, the call stays in the
browser as written. This follows the rule the records rebuilt on first interaction follow (`06-runtime-resumer.md`):
the work runs where it cannot observe or touch the page, parity is checked, and the page resumes plain data.

Every reason the build gives is labelled **proven** (the analysis showed it) or **checked** (running the call at
build time showed it, for this build's inputs). A checked reason is never reported as proven.

### Candidates (proven)

A candidate is a call, in an app module (under the app root, not a dependency), to an imported function or to a
function declared at the top level of the same module, whose arguments are all build-time constants: literals, and
top-level `const` values of the same module that hold plain data no statement writes through. Each candidate is
decided on its own: a large setup split into smaller calls gets each part stored or declined by its own cost.

- The framework's own calls (`state`, `computed`, ...) are compiled, never candidates.
- In a `.tsrx` module a call is a candidate where the compiler places what component code becomes: a component's body,
  its handlers, its `attach` behaviors and its `computed` derives. A call outside every component is refused: the
  browser runs the module code it copies as written.
- A call whose argument is state or a prop is refused, and the reason names the argument and which it is; any other
  argument the build does not know is named too.
- Emitted code finds a call by its text, so a call whose text names a different function elsewhere in the module is
  refused.
- A same-module function goes to the runs the way handler code goes to its own module: the function and the imports
  and top-level constants (`const`, functions, classes) it names, transitively, and nothing else of its module. One
  that names a top-level `let` or `var` is refused: another statement can change it before the call runs.
- A `const` holds a value other code can still change, and the run leaves that code out, so the call is also refused
  when code that does not go with the function can run before the call and:
  - assigns, writes through, calls a method on, or hands to other code (an argument, an alias that does) the function
    or a constant or import it names. Handing on a primitive constant, a primitive read off a plain-data constant, or
    a function the run only calls changes nothing; or
  - when the function reads an import or a global: is a side-effect import, or is top-level code (with the callbacks
    it passes) that calls an import, waits, writes an import or a global, or calls a module function whose code does.

  Code inside a function can run before the call. Top-level code runs in order, so top-level code after a top-level
  call does not count. An exported object counts as changeable, since importers can change it (see the reach rules below).

The call's reach (`02-compiler-pipeline.md`, "Call reach") must hold:

- nothing unfollowable: no code from text, `with`, `Proxy`, `Reflect`, code-running property descriptors, computed
  dynamic imports, CommonJS exports, `import.meta`, unparsed modules, unresolved imports or missing exports;
- no read of the page, GPU, workers, locale, weak references or code from text;
- no read that runs only where a page global exists (`typeof document !== 'undefined' ? ... : ...`): the page could
  compute something different from the build;
- no change to a value a module keeps: no assignment to a module variable, write through one, or method called on
  one, whether its module exports it or not. Once the result is stored the page never makes that change, and code
  that reads the value later would see it unchanged;
- no read of a module value that can change after its module loads: a variable a function or class of its module
  assigns, an object one writes through or calls a method on, an object any code hands on (an argument, an alias, a
  return, an export: importers can change what they import), a class or function whose properties one writes, or a
  value a function keeps between its calls in a function around it (`(() => { let n = 0; return () => ++n; })()`).
  A value declared inside the called function is made anew by each call and does not count.
  The page could call at a moment the value differs from the build's. A `const` holding a literal or arithmetic on
  literals never changes, and a read of
  an object's members that only feeds a comparison, arithmetic or a template keeps nothing of it, nor does calling a
  function held in a `const`, and iterating or spreading a `const` array of literals hands out only primitives, so
  none of these counts.
  An imported value counts when the module it comes from, through any re-export, can change it;
- no timer (`setTimeout`, `setInterval`, `requestAnimationFrame`, `requestIdleCallback`): the page would wait, and a
  stored result would skip the wait;
- no `.tsrx` module: what one exports is compiled for the page, and a run executes plain modules only. (The compiler
  already refuses a component module's helpers called from a component, and its values imported into a script.)

Clock and randomness reads, and fetches, are left to the runs.

### Runs (checked)

A run that throws, exceeds its limits, or is refused by the process's permissions declines its call; nothing that goes wrong while deciding fails the build.


The trusted build process, which already runs Vite, bundles the code the call reaches into one self-contained
JavaScript file, resolving each import as the app's build does and filling in `import.meta.env` as the build does. The
build runs the call from that file in a child process with no page and no GPU, within 60 s and 4096 MB
(`SETUP_RUN_LIMITS`). The child reads files but can write only its results' folder, and cannot start processes or
workers or load native add-ons. `fetch` answers only with the app's own public files and logs each one read.

- One module's calls share one bundle and one process per run. A call whose reach writes module state imports a fresh
  instance of the bundle, so no call sees module state another left; the others share one instance.
- When a shared process fails as a whole (a crash, a timeout, running out of memory), each of its calls runs again in a
  process of its own, so a failing call declines only itself.
- A build runs at most four such processes at once.
- A second run seeds `Math.random` differently and moves the clock by 2.5 hours. It is made only for a call whose first
  run the cost model would store (see Cost): a call the first run already declines needs no check.

The call is declined unless:

- both runs finish within the limits;
- the result is plain data by the value rule (`05-resumability-payload.md`, tiers 1 and 2). Live library objects are
  refused: the library makes its own objects on the page from the data;
- every fetch was one of the app's files;
- the two stored results are byte-identical. When they are not, the report counts the values that differ and names
  the first;
- the second run makes the call twice in the same module instance and both give the same bytes. This catches a result
  that depends on what earlier calls left behind in ways the analysis missed. It is a check, not a proof: the proof is
  the module-state rule above.

A file the call fetched is a build input: other build stages can read which files each call read.

### Cost (checked)

`storingSetupPays` stores a result when its gzip size is smaller than the gzip size of the app files the call reads:
the files it fetches from the app's public folder, and the data modules (`.json`) its import graph reaches. Those are
what the page then no longer downloads. Script code the call reaches earns no credit: whether the page still loads it
once the call is stored is known only when the whole client graph is, after the call is decided.

The choice reads bytes only, never a measured time, so two builds of one tree choose alike on any machine.
`packages/bundler/test/perf-guards/bench-determinism.guard.ts` builds the benchmark app twice, cold under CPU load and
then warm, and compares every output byte.

A call whose reach fetches nothing and imports no data module can never be stored, so the analysis declines it
(proven) and it is not run at all. However long such a pure computation takes, it stays in the browser: its saving
can be priced only by the work it does, and a count of that work that is the same on every machine does not exist yet.

An async call's result is a file fetched when the call runs. A sync call's result travels inside its module,
only up to `INLINE_SETUP_MAX_BYTES` (64 KB); a larger sync result is declined.

Measured on 11 December 2026 through this rule: a chart's counts (1,068 B gzip from 5.6 MB gzip of trips) and a
search index (120 KB gzip from 1.5 MB gzip of notes) are stored by the build. A 3D app's whole prepared land and its
dressing step are declined by the analysis as written (imports it cannot follow, reads of `self`). Run by hand, the
land is 43.7 MB gzip against 6.1 MB gzip of the height maps it reads, so this rule declines it too; the dressing step
can only be a call that reads those same maps, and at 1.95 MB gzip this rule would store it once the analysis lets
it through.

### Key

A stored result is reused while no module in the call's import graph and no file it read has changed. There is no
hand-written list of sources.

### On the page

The chosen call is replaced by a read of its stored result in every browser module the call's code lands in, and only
those modules import the reader of that result. An app with no chosen call builds byte for byte as it would without
this feature.

- A sync call's result travels inside its reader; each read decodes a fresh copy, as each call returned a fresh value.
- An async call's result is a file its reader imports, so the file is fetched with the code that imports it
  (`15-static-assets.md`): with the page's startup code for a call in it, with a handler's code, at intent or idle,
  for a call in that handler. A read checks the bytes against their hash.
- In a `.tsrx` page the compiler writes the read into each module the call lands in: a handler's or behavior's own
  module, a computed's derive, and the browser's reader of the component body, which renders an arm in the browser.
- The server render runs a component body's call as written, in Node, the engine the build ran it in twice. The page's
  first HTML and what the browser reads later are the same value: the build checked that the result depends on no
  clock and no randomness, and its answer is the definition (see Engines).
- The dev server stores nothing and runs every call as written, so an edit is never answered with a result from before
  it. Storing would put two confined runs and a bundle in front of every edit.

### Report

The report is a build output, so it holds bytes, reasons and outcomes, never measured times. `build/build-time-setup.json` holds one entry per candidate, chosen or declined: the call and its place, every reason
with its basis, the cost figures, the key, and the modules and files the key covers.

### Engines

The build's result is the definition: engines may differ in the last bits of `Math` functions ECMAScript leaves to
them. Normal builds never launch a browser; a separate command and a CI lane run the chosen calls in a browser and
record the largest difference against the build.

### Not covered yet

- Calls at the top level of a `.tsrx` module, outside every component.
- Arguments read from another module's constants.
- `import.meta` reads stay unfollowable for the analysis, though the run file fills in `import.meta.env`.
- The browser comparison command and its CI lane.
- Results travel in a side file of their own until the value format carries binary buffers; then they use it.
- A JSON data module's object, changed by an importer, is not tracked.
