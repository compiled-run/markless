# Setup at Build Time

Some code an app runs in the browser could have run during the build: a call to an imported function whose
arguments are all written in the source, which reads nothing of the page and fetches only the app's own files. When the
build can show that, it runs the call itself, keeps the result, and the browser receives that result at the moment the
call would have run, with the same value and types, instead of running the code. The author writes nothing, and there
is no setting: when the build cannot show a call is safe, or anything goes wrong while it checks, the call stays in the
browser as written. This follows the rule the records rebuilt on first interaction follow (`06-runtime-resumer.md`):
the work runs where it cannot observe or touch the page, parity is checked, and the page resumes plain data.

Every reason the build gives is labelled **proven** (the analysis showed it) or **checked** (running the call at
build time showed it, for this build's inputs). A checked reason is never reported as proven.

### Candidates (proven)

A candidate is a call, in an app script module (under the app root, not a dependency), to an imported function, whose
arguments are all build-time constants. Each candidate is decided on its own: a large setup split into smaller calls
gets each part stored or declined by its own cost.

The call's reach (`02-compiler-pipeline.md`, "Call reach") must hold:

- nothing unfollowable: no code from text, `with`, `Proxy`, `Reflect`, code-running property descriptors, computed
  dynamic imports, CommonJS exports, `import.meta`, unparsed modules, unresolved imports or missing exports;
- no read of the page, GPU, workers, locale, weak references or code from text;
- no read that runs only where a page global exists (`typeof document !== 'undefined' ? ... : ...`): the page could
  compute something different from the build;
- no write to a value its module exports. A write to a module value that is not exported is allowed.

Clock and randomness reads, and fetches, are left to the runs.

### Runs (checked)

A run that throws, exceeds its limits, or is refused by the process's permissions declines its call; nothing that goes wrong while deciding fails the build.


The build runs the call twice in a child process with no page and no GPU, each within 60 s and 4096 MB
(`SETUP_RUN_LIMITS`). `fetch` answers only with the app's own public files and logs each one read. The second run
seeds `Math.random` differently and moves the clock by 2.5 hours. The call is declined unless:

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

The chosen call is replaced by a read of its stored result, and only modules with a chosen call import the small
reader. An app with no chosen call builds byte for byte as it would without this feature.

### Report

The report is a build output, so it holds bytes, reasons and outcomes, never measured times. `build/build-time-setup.json` holds one entry per candidate, chosen or declined: the call and its place, every reason
with its basis, the cost figures, the key, and the modules and files the key covers.

### Engines

The build's result is the definition: engines may differ in the last bits of `Math` functions ECMAScript leaves to
them. Normal builds never launch a browser; a separate command and a CI lane run the chosen calls in a browser and
record the largest difference against the build.

### Not covered yet

- Calls inside `.tsrx` modules, and calls to functions declared in the same module.
- The browser comparison command and its CI lane.
- Results travel in a side file of their own until the value format carries binary buffers; then they use it.
- A non-exported module value handed out of its module and changed there is not tracked.
