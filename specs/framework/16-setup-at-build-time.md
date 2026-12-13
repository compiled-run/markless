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
top-level `const` values of the same module that hold plain data no statement writes through, and such `const` values
another app module exports, named by a named or default import (read from that module's own constants; a namespace
import, a type import, or an export that is not plain data stays unknown, and the reason names the import). Each candidate is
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

**Arguments that are other calls' results (proven, then checked).** An argument may also be the result of another
candidate call of the same plain module: the call itself (`shade(heights(512))`), awaited (`shade(await
heights(512))`), or a `const` declared once that holds either (`const field = await heights(512); shade(field)`).
Each call is still decided on its own, so a costly small result is stored while the big, cheap result it is made from
is computed by the page.

- A `const` holding the result is passed on only when every use of it is an argument of a candidate call: any other
  code could change the value before the call reads it. Refusing one call can refuse another that shares the `const`.
- The build runs the calls in order, each layer after the calls whose results it takes. A result passes on only when
  its call's two runs agree byte for byte; the taking call's runs get that value from the result file.
- After each run of the taking call the build compares the value it was handed with the file, byte for byte. A call
  that changed it is declined: the page's other uses of the value would see the change.
- An async call's result passed on without `await` is a promise the page hands over, not the value: refused.
- The taking call's key is its own key plus the key of each result it takes, so a change anywhere upstream reruns it.
- The stored result is the build's value. When the page computes the result it is made from on an engine that differs
  from the build's in the last bits (see Engines), the stored result still counts, as for every stored result.
- In a `.tsrx` module this is refused for now, with a reason: the compiler writes stored reads by position only.

**Arguments from a fixed set of values (proven).** An argument the page supplies at run time (its address, a flag)
still lets the call be a candidate when the build can list every value it can take: a comparison or `!` (true or
false), a conditional whose two sides it can list, `list.includes(x) ? x : other` where `list` is a constant array and
`x` is the same `const` or never-reassigned parameter read twice, or a `const` holding one of these. Values are
strings, booleans, `null` and finite numbers, the page's own values are matched by their JSON text.

- The call then stands for one candidate per combination of values, each decided on its own, at most
  `FINITE_ARGUMENT_COMBINATIONS_MAX` (16) combinations; more is refused with the count.
- The page wraps the function, not the call: `f(look, detail)` becomes `read(f)(look, detail)`, so the arguments are
  evaluated once, as written. The page's values pick the stored result; a combination the build declined runs the
  call. A combination's reader is made, and its file fetched, only when the page picks it.
- A call may take another call's result where that call stands for one result per value (`const land = await
  makeLand(detail); dress(land, look)`). Each of the other call's listed values must be read from a `const` the taking
  call can also read (`detail`); the taking call then stands for one candidate per combination of its own values and
  those `const`s', each taking the result made with the same values, and the page passes the `const`s' values beside
  its own: `read(dress, detail)(land, look)`. A `const` the taking call also passes itself is one set of values, not
  two. A listed value not kept in such a `const` is refused with a reason.
- Refused in a `.tsrx` module, with a reason.
- A route parameter whose values the router knows (prerendered paths) is the same fact; not covered yet.

**Modules loaded as Web Workers.** Vite bundles a module the page starts with `new Worker(new URL(...,
import.meta.url))` on its own, with one worker plugin list: the Node-built-in guard and this pass, which adds to the
page build's decisions and its one report. A worker's stored result is an emitted file or inline, since a worker bundle
has no file modules. A worker whose calls are all declined is byte-identical to a build without the pass (pinned by a
test).

**Messages a worker receives.** The analysis (`workerMessageFacts`) reads, from bindings and references, which module
each `new Worker(new URL(<literal>, import.meta.url))`, `new SharedWorker(...)` or `<specifier>?worker` import starts,
each `postMessage` argument given to it, the functions run for its replies, and, in a module loaded as a worker, its
message handlers and what it posts back. A worker kept in a `const` (or a name written once, with no value at its
declaration) and used only through `postMessage`, `onmessage`, `addEventListener` and the like has known messages; one
handed to other code, or a `SharedWorker`'s port, does not. Each field of a posted object literal takes the values the
build can list for it (spec "Arguments from a fixed set of values"), and a parameter of a function the module keeps to
itself takes the values its call sites pass (`parameterArguments`). In the worker's bundle, a call in a message handler
whose arguments are fields of `event.data` (read directly or destructured) is one candidate per combination of those
values, read in the worker; a value the build did not list runs the call as written. Vite bundles a worker when it
first transforms a module that starts it, so if two modules start one worker and post different values, what it
stores would depend on that order: the build fails and names both modules. The reply fact is recorded but not used
yet; storing a whole round trip ("start, post, take the reply" as one call) is a follow-up. Parameters' call-site
values are used for posted messages only for now, so no other call changes.

**A worker asks the page for its link.** A worker's Resource Timing sees none of the page's requests, so a result left
computable (below) read in a worker would always compute. When a script module starts a dedicated worker, the pass
decides the worker there first, from its file and the values posted to it (the worker's own bundle then finds that
decision); if the worker will read such a result, the start is wrapped, `linkWorker(new Worker(...))`, imported from a
module only such pages import. The wrap posts the worker a `MessagePort` before any app message. The worker module
with the call imports, before anything else, a listener that keeps that first message from app listeners and holds
the port. At the call, the reader asks over the port and the page answers with its measured link and its route's
first-load bytes: no network probe, one message round trip to the page per call. A worker no page linked (started
from a `.tsrx` module, as a `SharedWorker`, or by a start the build did not see) has no port and decides by its own
requests, as before. A worker that reads no such result gets no wrap and no import, so its pages' bytes are those of a
build without it. If the modules that start one worker post different values, the build fails whatever order it saw
them in.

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
  An imported value counts when the module it comes from, through any re-export, can change it.
  A module value is fixed once its modules have loaded when everything that writes it runs only while they load: its
  module's top-level code and functions only ever called from there, a value it is stored into while loading (it is
  then as fixed as that value), and another module's writes while that module loads, when the build loads that module
  before the call and the two cannot load in another order (one imports the other; likewise any module computing a
  value from it while loading). Code that runs while loading is part of the call's reach, so its reads are judged and
  its clock or random reads are left to the runs, which load the modules afresh. To place writes, the analysis follows
  a value through its module's own functions and what they return, spread copies (a key written after the spread is
  the copy's own), spread arguments and lists, `Math`, `structuredClone` and `Object.fromEntries`;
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
- The run file counts the work each call does in it, the **work count**: one unit each time a function body is
  entered, a loop iteration starts, or an object, array or `new` instance is made. The sites come from the call-reach
  analysis of each module (`workSites`); the bundle adds a counter at each one and nothing else, and only the run file
  carries it: the page's code never does. Work inside the engine's own built-ins (sorting, `JSON.parse`, a typed
  array's `fill`) is not counted, so the count depends only on the app's code and the call's arguments, never on
  the machine or its speed. A built-in's callbacks are app code and count.

The call is declined unless:

- both runs finish within the limits;
- the result is plain data by the value rule (`05-resumability-payload.md`, tiers 1 and 2). Live library objects are
  refused: the library makes its own objects on the page from the data;
- every fetch was one of the app's files;
- the two stored results are byte-identical. When they are not, the report counts the values that differ and names
  the first;
- the data modules (`.json`) the call reads are deep-frozen in both runs, so a call that writes its own input fails
  and is declined. A stored result that reads one says in the report that no other module writing that data after it
  loads is assumed, not proven (see Not covered yet);
- the second run makes the call twice in the same module instance and both give the same bytes. This catches a result
  that depends on what earlier calls left behind in ways the analysis missed. It is a check, not a proof: the proof is
  the module-state rule above;
- for a call stored for its work alone (see Cost), both runs counted the same work. A count that moves with the clock
  or the seed could make two builds of one tree choose differently.

A file the call fetched is a build input: other build stages can read which files each call read.

### Cost (checked)

`storingSetupPays` stores a result when either holds:

- **It is smaller than what the call reads:** its gzip size is smaller than the gzip size of the app files the call
  reads: the files it fetches from the app's public folder, and the data modules (`.json`) its import graph reaches
  that no other code of the reached modules uses (their top level, or a function the call does not reach; the
  analysis's `sharedImports`). Those are what the page then no longer downloads; a data module other code still uses
  stays in the bundle, and two calls that read one data module each leave it there for the other. Script code the call reaches earns no credit: whether the page
  still loads it once the call is stored is known only when the whole client graph is, after the call is decided.
- **It saves more work than its bytes cost:** its work count is at least `SETUP_WORK_MIN` (2,000,000 units) and at
  least `SETUP_WORK_PER_GZIP_BYTE` (300) units for each gzip byte of the result.

The choice reads bytes and counts only, never a measured time, so two builds of one tree choose alike on any machine.
`packages/bundler/test/perf-guards/bench-determinism.guard.ts` builds the benchmark app twice, cold under CPU load and
then warm, and compares every output byte.

Why these two numbers. Counted by the build on 11 December 2026 on macOS arm64 (the test fixtures' counts are pinned
in tests CI runs on Linux x64):

| Call | Work count | Result, gzip | Stored? |
| --- | --- | --- | --- |
| The benchmark app's table of records (`generateRecords()`) | 2,203 | 5,088 B | no: 908 times under the floor |
| A 3D app's washing line settled for 240 frames (`settledLine()`) | 89,824,447 | 21,352 B | its count pays 14 times over; refused by the module-state rule (see Candidates) |
| The same app's land analysis and dressing step | 1,018,583,263 | 1,948,418 B | yes: 1.7 times what its bytes need |

- **The floor** sits near the geometric middle of the two ends, the records and the dressing step (462,000 times
  apart), so each is hundreds of times from it: the records 908 times under, the dressing 509 times over. A call at
  the floor takes about 5 ms on the fastest machine measured, so a stored result replaces work a visitor would notice.
- **The rate** prices the bytes at the slowest link the game is measured on. At 10 Mbit/s a gzip byte takes 0.8 µs to
  arrive. The fastest per-unit times measured are 2.7 to 3.1 ns (the washing line, 240 to 280 ms in Chromium on a quiet
  machine) and 3.3 ns (the dressing step, 3.4 s); 0.8 µs is about 240 to 300 units. At 300 units per byte, a stored
  result arrives over 10 Mbit/s no later than a fast machine would finish the work; on a faster link or a slower
  machine it wins by more.

**The stored file (checked).** A result that travels as a file is sent as the build wrote it. Hosts send a `.bin`
file as it is: Nitro writes compressed copies only for a list of text, font and script types that has no
`application/octet-stream`, and the Cloudflare and Vercel edges compress by similar lists. So the file carries its own compression (`stored-file.ts`). Each typed array's bytes go in the exact
form that compresses best on a few slices of it: as they are, split into byte planes, or each element's difference from
the one before (lane by lane, wrapping, so any bit pattern comes back) split into byte planes. The whole file is then
gzipped, and the page unpacks it with `DecompressionStream`. For a file result the rules above read the file's own
bytes; an inline result travels in a module the host compresses, so for it they read gzip. Unpacking is priced at
`FASTEST_NS_PER_UNPACKED_BYTE` (3 ns per byte of the value) and added to fetching. Measured on 13 December 2026 on the
3D app's land (a 97.0 MB value): sent raw before this rule, 97.0 MB; 46.1 MB gzipped; 35.0 MB as a packed file (34.6 MB
at gzip level 9, which took seven times as long to write); 31.8 MB packed under brotli 9, which a page cannot unpack
itself. Unpacking it took 296 to 329 ms in headless Chromium on a quiet x86 machine (gunzip alone 210 to 270 ms).

**Stored and still computable (checked).** A result that neither rule stores can still beat the call on a fast link.
When the result travels as a file (an async call), its work count is at least `SETUP_WORK_MIN`, and neither rule above
holds, the build stores the result and leaves the call in the page beside it. The page then picks, per visitor:

- The build writes four numbers into the reader: the result file's bytes, the gzip bytes of the app files the call
  reads, the call's work timed at `FASTEST_NS_PER_WORK_UNIT` (2.7 ns, the fastest per-unit time measured above), and
  its unpacking timed at `FASTEST_NS_PER_UNPACKED_BYTE`. These are bytes and counts, so two builds of one tree write the
  same reader.
- The page reads its link from requests it already made (Resource Timing; no extra request): the rate is the bytes of
  its recent bodies of at least 64 KB over the time the link was busy with them, and the round trip is the quickest
  wait for a first byte. Requests sharing the link make each look slower, so the rate errs low.
- Fetching takes a round trip plus the result's bytes at that rate, plus unpacking; computing takes the timed work plus, when the call
  reads app files, a round trip and their bytes. The page fetches only when fetching is quicker, and decides when the
  reader loads, and again at the call when it had not yet timed a large request. With no measurement it computes.
- The page's own first-load bytes share the link. After bundling, the build totals, per route whose code (with its
  handlers' chunks) reads such a result, the bytes the route loads before its first input: its modulepreloaded code
  and styles gzipped, plus its head-preloaded files. The server build reads the number from the client build and, for
  those routes only, emits a loader that adds `<meta name="markless-first-load-bytes">` (`FIRST_LOAD_BYTES_META`) to
  the route page's head. An app with no such route gets the server entry it had without this feature, byte for byte;
  other routes carry nothing. A fetched result then arrives after those bytes,
  `round trip + (page bytes + result bytes) / rate`, while the call can run beside them,
  `max(page bytes / rate, computing time)`, which is also the abort deadline below. A fragment navigation swaps the
  head, so the destination's number (or none) replaces the leaving page's. A client-rendered navigation keeps the
  landing document's head, a worker not started through `linkWorker` has no document, and a client-only build has no
  server: those price with whatever
  number the document carries, or as if the link were free.
- A slower device only makes fetching win by more, so a device slower than the fastest measured never turns a fetch
  into a loss; it can only miss a fetch that would have won, which is no slower than the call as written.
- A wrong link estimate is bounded: a fetch still out when the call would have finished (the computing time above)
  is aborted and the call runs, so the page is never slower than computing by more than that time. A failed or
  tampered fetch also runs the call.
- The result file is not a tracked file (`15-static-assets.md`): nothing preloads or fetches it ahead, since the page
  decides first. A `.tsrx` page does not yet keep the call beside its read, so there such a call runs as written.

Its reason reads `stored and still computable` and gives the link rate, in bytes per ms, above which a page whose
round trips cancel out fetches it.

A call that reads no app file is run so it can be counted, unless the analysis bounds its count first (proven): when
its reach holds no loop, no recursion, no function handed to other code (a built-in that calls back, such as `map`)
and no member the engine runs without a call (an accessor, `next`, `then`, `valueOf`), each run of a function counts
its own sites and makes at most its own number of calls, each into a function it can reach. The bound is a function's
sites plus its calls times the largest bound among what it calls. A call bounded under `SETUP_WORK_MIN` is declined
without running. A wrong bound could only decline a call, never store one: storing still needs a counted run. A sync
result over the inline limit below is still declined, whatever its count.

An async call's result is a file fetched when the call runs. A sync call's result travels inside its module,
only up to `INLINE_SETUP_MAX_BYTES` (64 KB); a larger sync result is declined unless it can be read when ready.

**Read when ready (checked).** A sync call cannot wait for a file, but it can find one already there. When a sync
call's result is over the inline limit and the call awaits exactly one other candidate's async result (spec "Arguments
that are other calls' results"), the build knows the result's file can be asked for before the call runs: from the
moment that earlier call's combination is picked, or, when neither call has listed values, from when their module
loads. The page then starts fetching and unpacking the file, and at the call it uses the unpacked value if it is there
and otherwise drops the fetch and runs the call as written. It never waits, so it can never delay a press.

- The head start is the bytes the earlier call waits on: the app files its run read, or its stored file when that is
  fetched and smaller. A file can only be unpacked while the page is not busy running code, so only waiting counts.
- The file shares the link with those bytes and delays them by its own size, so fetching pays when its bytes and
  unpacking take less than the call's work (`file / rate + unpack < work`), and both streams sharing the link, it is
  unpacked within the wait when `file / rate + unpack <= head start / rate`. The build stores the result only when some
  link satisfies both, and writes the file's bytes, the unpack time, the work time and the head start into the reader;
  the page checks both on its own link (as above: its requests, or the page's link in a linked worker) and fetches
  only then. Without a measurement it computes.
- When several combinations of the call take one combination of the earlier call, or the call has listed values the
  earlier call does not pick, which file to fetch is known only at the call: declined, with the reason.
- Each call gets its own value: after a read, the next value is unpacked from the kept bytes.
- The reason reads `read when ready` and gives both link rates. In a `.tsrx` module it is refused, as for a result left
  computable. A page with no such call imports nothing of it.

With the 3D app's figures from 13 December 2026, its dressing step (146,571,067 units, a 2.1 MB value packed to 1.68 MB),
taking a land that waits on about 6.1 MB of height maps, is read when ready on a link of at least 4,317 bytes per ms
(about 35 Mbit/s).

**Calls inside a chosen call (proven, then checked).** A call made directly in the body of an exported function the
build runs is counted and can be stored on its own, while the page still computes the function around it. Often the
costly part of a setup is one step inside it, and storing that step's few megabytes beats storing the whole result.

- Proven: the call sits in the function's own body (not in a callback), its callee is a plain name and it spreads no
  argument, and the function's parameters are plain names it never reassigns. The function's reach already holds the
  rules above, so the same parameter values make the same call; the page keys the stored result by them, in the
  function's own module: `cover(made, look)` becomes `read(cover, name, look)(made, look)`.
- Checked, in both runs: the run file wraps the call and counts the work between entering and leaving it. The call
  must run once per call of the function, not return a promise, and change its arguments only by writing into typed
  arrays they hold, the same arrays at the same places and sizes (a call that fills the arrays it is handed); what it
  wrote and what it returned are its result, and both runs must agree on it and on its work. A refusal names the first
  place it changed.
- Proven, for an argument the function made itself (a `const` holding `new ...` or an object literal) and uses
  nowhere else but in reads of named members (no method call on it, no write through it, not handed on): a change to
  any other member is never seen, so the run checks only the members the function reads. A call that also leaves a
  helper on the object (`land.coreH = ...`) the function never reads is then still exact.
- A result of up to `INLINE_SETUP_MAX_BYTES` travels inside the module, as a sync call's does, when its work pays for
  its bytes (Cost); a larger one is read when ready.
- On the page, a larger stored result is read when ready (above), its head start the app files the function read before it
  reached the call; it is started when the page computes the function's picked combination (a function the page
  fetches instead never runs it), or when the module loads if the function has one combination. At the call the page
  writes the stored values into the same arrays and returns the stored return value; if an array is missing or a
  different size, or nothing is ready, it runs the call.
- The report lists each such call whose counted work reaches `SETUP_WORK_MIN`, as `name(…) within outer(...)`.
- Not covered yet: the function's own price still counts the inner call's work, so a page may fetch the whole result on a link where
  computing it with the inner result fetched would be quicker; and two results
  fetched alongside one wait are each priced as if alone on the link.

Measured on 11 December 2026 through the size rule: a chart's counts (1,068 B gzip from 5.6 MB gzip of trips) and a
search index (120 KB gzip from 1.5 MB gzip of notes) are stored by the build. A 3D app's whole prepared land and its
dressing step are declined by the analysis as written (imports it cannot follow, reads of `self`). Run by hand, the
land is 43.7 MB gzip against 6.1 MB gzip of the height maps it reads, so this rule declines it too; the dressing step
can only be a call that reads those same maps, and at 1.95 MB gzip this rule would store it once the analysis lets
it through. The same app's washing line, once its settle is a plain function, reads no file and pays by its work,
but it is refused: the 3D library it reaches keeps scratch objects in its modules, and the analysis cannot yet tell
scratch, written before it is read on every call, from state that outlives a call.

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

The report is a build output, so it holds bytes, work counts, reasons and outcomes, never measured times. `build/build-time-setup.json` holds one entry per candidate, chosen or declined: the call and its place, every reason
with its basis, the cost figures, the key, and the modules and files the key covers.

### Engines

The build's result is the definition: engines may differ in the last bits of `Math` functions ECMAScript leaves to
them. Normal builds never launch a browser; a separate command and a CI lane run the chosen calls in a browser and
record the largest difference against the build.

### Not covered yet

- **Known unsoundness: data modules changed by another module.** A data module (`.json`) hands every importer the same
  object. A stored result computed from it is stale if another module writes through its own import of that data
  after load (`table.rows.push(...)` elsewhere in the app): the page's call would see the changed data, the stored
  result does not. The build decides a call from its reach alone and never sees every importer, so it cannot rule
  this out; the runs only stop the call itself from writing the data. The fix is a whole-program fact, decided once
  the routes' module graph is complete: no importer writes through this data module (or exported object). That fact
  also makes the refusal of exported objects exact.

- Calls at the top level of a `.tsrx` module, outside every component.
- Arguments read from a constant another module re-exports or builds from its own imports.
- `import.meta` reads stay unfollowable for the analysis, though the run file fills in `import.meta.env`.
- The browser comparison command and its CI lane.
- Results travel in a side file of their own until the value format carries binary buffers; then they use it.
