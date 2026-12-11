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
  call does not count. Importers of an exported constant are trusted not to change it, as for every imported call.

The call's reach (`02-compiler-pipeline.md`, "Call reach") must hold:

- nothing unfollowable: no code from text, `with`, `Proxy`, `Reflect`, code-running property descriptors, computed
  dynamic imports, CommonJS exports, `import.meta`, unparsed modules, unresolved imports or missing exports;
- no read of the page, GPU, workers, locale, weak references or code from text;
- no read that runs only where a page global exists (`typeof document !== 'undefined' ? ... : ...`): the page could
  compute something different from the build;
- no write to a value its module exports. A write to a module value that is not exported is allowed.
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
  the first.

A file the call fetched is a build input: other build stages can read which files each call read.

### Cost (checked)

`storingSetupPays` stores a result when, for the reference visitor (`SETUP_REFERENCE_VISITOR`: 5 Mbit/s and a CPU 4
times slower than the build machine), downloading the result beats downloading the call's input files and running
the call by at least 50 ms (`SETUP_MIN_SAVING_MS`), so that the choice never rests on timing noise and two builds of one tree choose alike. A file adds one round trip (the pack cost model's `roundMs`).
An async call's result is a file fetched when the call runs. A sync call's result travels inside its module,
only up to `INLINE_SETUP_MAX_BYTES` (64 KB); a larger sync result is declined.

Measured on 10 December 2026: a chart's counts (3 KB from a 15.9 MB table) and a search index (1.06 MB from 6.8 MB of
notes) are stored at every speed; a 3D app's whole prepared land (43.8 MB gzip from 6.1 MB) is declined, winning only
above 13.4 Mbit/s for the reference visitor; its dressing step alone (2 MB, 3.4 s) would be stored.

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
- A non-exported module value handed out of its module and changed there is not tracked.
