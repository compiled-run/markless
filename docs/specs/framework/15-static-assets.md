# 15. Static Assets: Known Files, Hashed Names, Fetched Ahead of Need

Status: Draft for owner review (2026-12-10). Slice 1 is implemented:
file imports, the fact, the build report, head preloads, fetch at intent and
fetch at idle, for web pages served by the router. The rest is not.
Owner rulings this draft carries: the build becomes aware of the files each
page, step and handler uses ("Ok then let's do this"); a static import of a
file is the whole authoring surface, with no new API and no marker ("I dont see
why we wouldnt automatically compile static imports"); new files follow the best
encoding with nothing configured by hand; the primitive is Markless's existing
model (compile, then resume in the environment) applied to data; and a
primitive belongs here only if it applies across platforms and has clear value
for an ordinary app, with no API or framing aimed at one kind of app ("The
primitives should just fall into place"). Items marked **proposed, owner to
confirm** are the drafter's recommended defaults and are not yet ruled on.

Read first: [00-overview.md](./00-overview.md) (build model, portability),
[10-render-architecture.md](./10-render-architecture.md) ("Preload
Architecture", "Size Contract"), [06-runtime-resumer.md](./06-runtime-resumer.md)
("Inline resumer boundary", "Progressive runtime execution"), and
[../router/routing.md](../router/routing.md) ("Fetching ahead of a click").
The performance guards named below are defined in
`scripts/benchmarks/perf-guards/README.md`.

## Summary

Markless compiles an app once and lets each environment (a browser, an iOS
app, an Android app) resume it: nothing the build already worked out is worked
out again, and no code is loaded until something needs it. This spec applies
that same model to data. An app's images, fonts, sounds and data files are part
of what a page needs, just as its handler code is. The build already knows
which code each page, async step and handler needs; it now also knows which
files they need, prepares those files, and the environment receives them with
nothing recomputed and nothing fetched until it is needed:

- **One fact.** The build records every file the app names in a way it can see
  (an `import`, a fixed `src`/`href` in markup, a CSS `url()` or `@font-face`)
  and which pages, components and handlers reach it. Web, iOS and Android
  builds read the same fact.
- **Hashed names, cached forever.** Each file is emitted under a name derived
  from its bytes and served with an immutable cache header, so a returning
  visitor never downloads an unchanged file again.
- **Fetched ahead of need.** A file the first render needs but the browser
  would only find late (a font named in CSS, a background image) is preloaded
  in the document head. A file a handler needs is fetched when the visitor
  shows intent toward that control, carried by the handler's own code, never
  at click time and never ahead of the code itself.
- **Pay nothing otherwise.** A page that uses no such file is byte-identical to
  a build without this feature, and the always-loaded runtime and router do not
  change.
- **A receipt.** The build writes a report answering, per file: who uses it,
  how big it is, when it is fetched, and what it added to each page's
  first-load weight.

Delivery is in two steps (**proposed, owner to confirm**): (1) the fact,
hashed emission with immutable caching, and fetching ahead of need, which is
this spec in full; (2) automatic encoding chosen from usage facts, whose hook
this spec defines (listed under "Future work"). Running setup code at build
time is `16-setup-at-build-time.md`.

### Platforms and value

Each part is in this spec because it serves more than one platform or has
clear value for an ordinary app (a product page with photos, a docs site with a
brand font, a settings screen with a sound on save, an app that loads a JSON or
CSV data file). Apps with heavy media, games among them, benefit from the same
parts; none is designed for them alone.

| Part                               | Web | iOS                                          | Android     | Value for an ordinary app                                                                                  |
| ---------------------------------- | --- | -------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------- |
| 1. Authoring (plain imports)       | yes | yes                                          | yes         | One way to name a file, checked by the build; a missing file fails the build, not the visitor              |
| 2. The fact (who uses which file)  | yes | yes                                          | yes         | The phone app packages exactly the files its pages use; the web knows what to fetch when                   |
| 3. Hashed names, immutable caching | yes | no (files ship inside the app)               | no          | Returning visitors re-download only files that changed                                                     |
| 4. Fetching ahead of need          | yes | no network fetch (files are packaged); see 9 | same as iOS | Fonts and CSS images arrive in the first round; a dialog's image or a save sound is ready before the click |
| 5. Pay nothing otherwise           | yes | yes                                          | yes         | Pages with no files are unchanged                                                                          |
| 6. Encoder hook                    | yes | yes                                          | yes         | Smaller images, subset fonts and audio in a format each platform decodes natively                          |
| 7. Build report                    | yes | yes                                          | yes         | An author or agent sees what a new image cost each page before merging                                     |

## 1. Authoring

Platforms: web, iOS, Android (one authoring surface for all three).

There is no new API, no marker and no configuration. An author names a file
the way the web already does, and the build treats every such name it can see
as a tracked file.

### 1.1 What is tracked

| Where                      | Example                                                                     | What the author gets                                  |
| -------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------- |
| Import in `.ts` or `.tsui` | `import photo from './photo.jpg'`                                           | `photo` is the file's URL string, as Vite gives today |
| Import of any binary file  | `import terrain from './terrain.glb'`                                       | the file's URL string; no `?url` needed (section 2.2) |
| Import with `?url`         | `import prices from './prices.csv?url'`                                     | the same as above                                     |
| File URL from the module   | `new URL('./chime.mp3', import.meta.url)`                                   | a `URL`, as Vite gives today (not tracked in slice 1: it makes no module) |
| Glob of files              | `import.meta.glob('./flags/*.svg', { query: '?url' })`                      | a record of URLs; every matched file is tracked       |
| Markup, from an import     | `<img src={photo} />`, `<link href={font} />`                               | the imported URL                                      |
| Markup, fixed text         | `<img src="/logo.svg" />`, `<audio src="/ding.ogg">`                        | see 1.3                                               |
| CSS                        | `background: url('./grass.png')`, `@font-face { src: url('./face.woff2') }` | the hashed URL written into the CSS                   |

These apply in `.tsui` `<style>` blocks, imported stylesheets, and markup in
every component. A request whose contents are compiled into code (`?raw`,
`?inline`, `.json`) is code, not a tracked file: its bytes travel inside the
module that imports it.

### 1.2 What counts as static

A name is static when the build can say which file it is without running app
code. Concretely: the import declarations above, a `new URL` whose first
argument is a string literal, a glob pattern, a markup attribute whose value is
a string literal or a binding the analysis resolves to one of those imports,
and a CSS `url()` with a literal argument. A binding qualifies through the
analyzer's references, not by matching its name: `const hero = photo` and then
`<img src={hero}>` is tracked because the binding's single definition is the
import; a value that may hold one of several imports (`wide ? photo : thumbnail`)
tracks every import it may hold.

### 1.3 Fixed text in markup (proposed, owner to confirm)

- A root-relative path (`src="/logo.svg"`) names a file in `public/`. Its URL
  is a public promise (other sites may link it), so it keeps its name and is
  not hashed. The build checks the file exists, records the reference, and may
  preload it like any other file. A missing file is a build warning naming the
  page and the attribute.
- A relative path (`src="./photo.jpg"`) is resolved against the `.tsui` file and
  treated exactly as `import` of that file, as Vite does for `index.html` and
  Vue does for templates. Today such a string is written to the page unchanged
  and resolves against the page's URL, so the same component points at a
  different file on each nested route. An app that relies on that page-relative
  meaning would change; none was found in `website/` or the fixtures under
  `packages/router/test/fixtures` (searched for `src="./`). See open
  question 2.
- A full URL (`https://…`) is not a tracked file: it is reported, not fetched
  ahead (the build cannot know its size or that it is cacheable).

Attributes read for this: `src`, `srcset` (each candidate), `poster`, `href` on
`<link>` (icons, `rel="preload"`, stylesheets) and `<use>`/`<image>` in SVG,
`data` on `<object>`. `href` on `<a>` is a page link, owned by the router, and
is never treated as a file.

### 1.4 Untracked names (proposed, owner to confirm)

A URL the app builds at run time (`` `/flags/${country}.svg` ``,
`fetch(base + file)`) keeps working exactly as today: the file must sit in
`public/`, and it is served by its own name. The build does not guess which
files such code may fetch and never packages files it cannot see referenced.
It records each such site as **untracked** in the build report (section 7),
with the module, line, and the reason ("built from a value at run time"), and
prints one summary line per build ("3 file names built at run time are not
fetched ahead; see assets.json"). It is not a build error and not a warning per
site, because fetching a user-chosen file by name is legitimate.

How a site is found to be untracked: the analysis reports a call to the
platform's `fetch`, a `URL` construction, or a markup URL attribute whose
argument is not resolved to a static name. Calls into third-party loaders are
not inspected (the build cannot see what a library does with a string); a
string passed to one is tracked only if it is itself a static name.

## 2. The fact

Platforms: web, iOS, Android. Value: the phone app packages only the files
its pages use, and the web knows which file each step needs and when.

### 2.1 What is recorded, and where

The compiler's semantic graph gains one list per module, **file references**.
Each entry records:

- the site: `import` (with its binding), `markup` (host node and attribute),
  `css` (style scope or stylesheet, and the declaration), or `untracked`;
- the request as written, and the source span;
- for `import` sites, the handler, behavior, async step and component code
  that reference the binding, read from the analyzer's references (the same
  facts `symbol-modules.ts` already uses to copy only the imports a handler
  references);
- for `markup` sites, whether the host is rendered in the first render or only
  inside an arm, row or async step (the arm and row facts already in the view
  plan);
- for `css` sites, whether the reference is inside `@font-face`.

The compiler records sites. It does not decide what a request resolves to.

### 2.2 How "file or code" is decided without reading the spelling

Whether `./prices.csv` is a file, a module, or something a plugin turns into code
depends on resolution and on the app's Vite plugins. So classification is the
bundler's, from the build's own outcome, never from a file extension or a
query pattern:

- A request is a **file** in one of two ways:
  1. **Vite loads it as an asset:** one of Vite's own types (`assetsInclude`,
     Vite's implementation, which the overview allows) or an explicit `?url`.
     Vite records this on the module (`vite:asset` meta) and records the
     emitted file's source path, which joins the module to its output name.
  2. **Markless loads it as a file module:** after every other plugin has had
     the chance to load it, a module whose bytes are not text (a NUL byte or
     invalid UTF-8 in its first 8 KB). Markless records it on the module
     (`markless:file` meta: source path, content-named output path, size).
- Those two records are the fact the closures read.
- Anything else the request resolves to is **code**, whatever its spelling.
- A text file of a type Vite does not know (a `.csv`, say) still needs `?url`:
  the build cannot tell it from code by its bytes.

The two existing spelling checks (`STYLESHEET_REQUEST`,
`STRING_EXPORT_QUERY`) are out of scope here, but new code must not add a
third, and the phone build's `MODULE_EXTENSIONS` list is retired by 2.4.

### 2.3 Linking files to pages, steps and handlers

The bundler already builds, per route, the modules each interaction consumer
needs (`interaction-closures.ts`). File needs are derived from the same
closures:

- **First render of a page**: files named by markup the first render shows, by
  stylesheets the page loads, and by modules in the page's `boot` and `render`
  consumers.
- **A handler (`action` consumer) or a revealed arm (`reveal`)**: files whose
  importing module is in that consumer's closure, plus markup files inside the
  arm it reveals.
- **An async step**: files in the modules its runner loads.

The result is one record per emitted file: its hashed name, bytes, media type,
and the list of (route, consumer key, consumer kind) that need it. This record
is the single source for preloading (section 4), the report (section 7), the
encoder hook (section 6) and the phone build (2.4).

### 2.4 One fact for web and phone

The phone build reads the same file references and the same classification
(the bundler's resolution, run for the phone target) to decide what to
package. Its image manifest (`markless/images.json`) and font list are built
from the record above instead of from `MODULE_EXTENSIONS` and its own walk.
What the phone does with a file (packaging it into the app, reading its
natural size) stays phone-owned; which files exist and who uses them is not.

## 3. Emission

Platforms: web. iOS and Android package files inside the app, so names and
cache headers do not apply there; their packaging follows 2.4.

- **Hashed names.**
  - A Markless file module is named `build/assets/<name>-<hash><ext>`, the hash
    taken from its bytes.
    - Vite reads and emits the file; Markless only names its folder. The name
      comes from the bytes, so client and server builds agree, and files with
      the same bytes ship once.
    - A type on neither the list of source types nor the list of binary types
      is read once as text to tell which it is.
    - These files fall under the immutable cache rule that already exists for
      `/build/**`.
  - Vite's asset types keep Vite's content names under `assets/`. They are not
    under that cache rule yet; extending the rule to exactly the names the
    record lists is the next step.
- **Public files.** An import of a root path (`/models/x.glb`) that no module
  answers names a file in `public/`. It becomes a file module like any other,
  under its content name. The public copy still ships, because the build copies
  `public/` whole; an app that imports a file should keep it outside `public/`.
- **Immutable caching.** `cache-control: public, max-age=31536000, immutable`,
  the same header chunks get. `public/` files keep the host's default header.
- **Inlining.** Markless file modules are never inlined as `data:` URLs.
  Vite's types keep Vite's 4 KB rule. Inlining only where the first render
  needs a file would need the closures, which do not exist yet when a module
  loads.
- **Compression.** Text-like files (SVG) go through the same precompression
  path as chunks (`nitro-compressed-assets.ts`); already-compressed formats do
  not.
- **Dev mode.** There is no planning step in dev. Files are served by Vite at
  their source paths, unhashed, with Vite's dev caching. No preload links, no
  fetch-ahead calls, no report. Behaviour is the same, only timing differs.
  A file reference that would be untracked is still listed in the dev
  server's terminal once, so an author learns of it before building.

## 4. Fetching ahead of need

Platforms: web. On iOS and Android packaged files need no network fetch;
preparing them ahead of need is future work (section 9).

Two rules hold everywhere: **no file is fetched at click time**, and **a
file's fetch never delays the code the same interaction needs**.

### 4.1 First render (document head)

The server-rendered head gets a `<link rel="preload" as="fetch" crossorigin
fetchpriority="low">` for each file that a module in the page's `boot` consumer
imports and code reads, after the page's own module preloads (code first).

**Images and fonts are left to the browser.** An image is fetched when markup
or CSS shows it, and a font when text in its face is shown. Neither is
preloaded, fetched at intent or fetched at idle.
- *Why:* a module can import an image and only show it on one branch. In the
  game, the title lettering is imported but replaced by a private face when one
  is present. Preloading every imported image fetched 21.7 KB that was never
  shown.
- *Possible later:* preloading an image or font becomes possible once the build
  knows, from markup and style facts, that the first render shows it. That is
  open question 3's matching, not built.
- *Cost:* an image that code loads itself (for a texture, say) is fetched when
  that code asks, as today.

Only `as="fetch"` files are preloaded. `crossorigin` matches a `fetch()` with
default options; a library that reads the file another way may fetch it a
second time, answered from the HTTP cache under the immutable header.

### 4.2 Navigation

`FragmentPreload` gains `{ href, as, type?, crossOrigin? }` for the same
`as` values. The destination's first-render files from 4.1 ride in the same
list as its code, so the link's intent preload fetches both in one burst
(guard G8). `fragment-navigation.ts` already applies `item.as`; it must also
apply `type` and `crossOrigin` from the item. That is a few bytes in the
navigation module the router already loads, paid by every routed page, so it
is the one place this feature touches always-loaded router code; see open
question 4.

### 4.3 Interactions

**Decision: a handler's files are fetched by its own code, not from a per-page
table.**

- Each file module of the client build ends with a call into a small
  **fetch-ahead module** (`@markless/web/fns/fetch-ahead`), passing its own URL.
  The module imports itself to read that URL. Nothing is written into built
  output after the fact.
- Evaluating the file module, which happens when the code importing it is
  evaluated, appends `<link rel="preload" as="fetch" crossorigin
  fetchpriority="low">` once per address. It does nothing where there is no
  `document` (server render).
- **When it runs.** The runtime imports a control's handler module on
  `focusin` and `pointerover`, and the `onVisible`/`onIdle` triggers import
  theirs when they fire. Importing the module evaluates it and its static
  imports, the file modules among them. So a file is requested at the
  visitor's intent toward the control, after the handler's code has arrived,
  and before the click.
- **Verified for the lean dispatch path too** (router test "with Save-Data …
  the control's file comes at intent, after its code").
- **Where the code lands.** Rolldown places the fetch-ahead function in a chunk
  only pages that import a file reach. It is not a chunk of its own.

Why this choice:

- **No build metadata at startup.** The browser never reads a table to learn
  which files a control needs; the knowledge is inside code it already loads
  on demand (10-render-architecture.md, "must not require build metadata at
  browser startup").
- **Pages without files pay nothing.** Handler modules that need no file are
  unchanged byte for byte, and no page loads the fetch-ahead chunk unless one
  of its handler modules needs it. A per-page table would add a script or
  attribute to every page that has one handler with a file, and code in the
  resumer or runtime to read it, which every page would ship.
- **Code is never delayed.** The fetch starts only after the handler's code
  has arrived and been evaluated, and at `low` priority, so it cannot compete
  with that code. A table read at intent could start both at once.
- **The always-loaded runtime and router do not change**: the runtime's
  intent import path is reused as is.

What this costs, stated plainly:

- A handler module now has one side effect when evaluated: adding preload
  links. It still runs no app code and invokes no handler. The rule "Preloading
  never adds `<script>` tags and never executes app modules"
  (10-render-architecture.md) is about `<link rel="modulepreload">`, which
  this does not change; intent-time `import()` already evaluates handler
  modules today.
- The file request starts one round later than a table would allow (after the
  handler's code arrives). For a handler module the head already preloaded,
  evaluation at intent is immediate, so in the common case the delay is zero.
- The time between intent and click may be shorter than a large file's
  download. The rule "no fetching at click time" is about when a request
  starts, which this meets; whether a large file also arrives in time is a
  separate question, answered by fetching at idle (section 4.5).

### 4.4 Priorities

Code first, then files the current view needs, then files a later
interaction needs: modulepreloads for the first render keep their current
priorities; first-render file preloads are `high` only for fonts and known
above-the-fold images; every interaction file is `low` and starts after its
code. Router intent preloads keep their order (code, stylesheets, then files).

### 4.5 At idle, when the connection allows

Intent is often too late for a large file: the time between a hover and a
click can be shorter than its download.

**What is fetched.** After the page has loaded and the browser is idle, a page
fetches the files that only its controls read, so they are ready before any
control is touched.
- *Order:* the order of the first control that reaches each file.
- *Budget:* within the router's guess budget for a page
  (`FRAGMENT_GUESS_BUDGET_BYTES`, 2 MiB).
- *Conditions:* the router's rules for fetching ahead. Nothing on Save-Data or
  in a hidden tab. Only on a connection the browser reports as `4g`; without
  that report, `FRAGMENT_IDLE_WITHOUT_CONNECTION_INFO` decides.

**Mechanism.** The list (URL and size per file) is a build fact per route. The
server writes it into the page as one small inline script (577 bytes minified
in the test app, list included), only on pages whose controls reach files.
- No always-loaded code changes, and a page whose controls reach no file is
  unchanged.
- This is the per-page list section 4.3 avoids for intent. Here it is the only
  way to know, before any control's code has loaded, what to fetch, and it is
  read at idle, not at startup.
- Files the idle fetch already requested are not requested again at intent:
  the browser answers the second preload from its preload cache (router test:
  one request per file).

### 4.6 Controls that are present but cannot act yet (ruled, specified, not built)

A control the page shows but cannot fire yet, in an ordinary app: a wizard's
"Next" while the step is incomplete, or a disabled "Submit" whose handler opens
a confirmation dialog. In a game: a locked door.

**Ruling (owner, 10 December):** "the default preloading behavior is whatever
is the best UX across all the devices and lets them complete the experience".
These files are not guesses: the visitor must have them to continue.
- They are fetched in need order, at low priority, after the current view's
  files have arrived.
- They are fetched on every connection, slow and Save-Data included. There
  they simply take longer, and the control stays unable to act until they
  arrive.
- The router's guess budget and the Save-Data skip keep applying only to true
  guesses: controls the visitor may never use (section 4.5).

**How the build would tell the two apart, with no library named.** A control
is *waiting* when all three hold; any other control is a guess:
1. Its handler exists: a handler symbol in the view plan.
2. Its first render shows it unable to act. This is one of:
   - a `disabled` (or `aria-disabled`) attribute bound to an expression the
     server renders as true;
   - its handler attached only inside an arm the first render does not show.
3. The state that condition reads is written by code the page itself runs: a
   handler, a behavior or an async step on the same page, so the page will
   flip it.

**Why it is not built.** Facts 1 and 2 exist (the view plan and the rendered
HTML). Fact 3 needs the analysis to report, for each state cell an enabling
condition reads, whether some code on the page writes it. Today that is known
only for writes made through Markless state in compiled handlers, not for
writes made by plain code those handlers call. Approximating it would misfile
guesses as waits, or waits as guesses.
- Until the analysis reports writes through calls (#1511's call reach is the
  natural place), files for such controls follow section 4.5.
- The game's door is not a DOM control at all: its lock is game logic. It
  falls under this rule only if the game expresses the door as a control whose
  enabling state the page writes.

## 5. Feature isolation and the guards that prove it

Platforms: web, iOS, Android. A phone page without files packages nothing
extra; the guards below are web measurements, and the phone test in section 8
checks the packaged list.

- **An app that imports no file is byte-identical to main.** The same app is
  built with main and with the change, from the same checkout path (module ids
  carry the checkout's path). The served output, the build metadata and every
  route's HTML must be identical (**G19 files cost nothing elsewhere**).
  - *Slice 1 result:* identical for a plain page and three router fixtures
    (`fragment-media-app`, `fragment-app`, `route-css-app`).
  - *Why not two pages of one app:* every document carries the import map, which
    names every chunk, so any change to another page's chunks changes every
    page's HTML.
  - *The router test adds a weaker in-app check:* a page that imports no file
    loads no file and no fetch-ahead code.
- **Always-loaded code unchanged.** The inline resumer's gzip cap
  (`packages/bundler/test/inline-resumer.test.ts`) and G10's per-runtime-module
  anchors must not move, except the router navigation module for 4.2, which is
  accepted with its measured bytes and reason.
- **Pay-per-use.** The fetch-ahead module is counted as a runtime module
  (`web/fetch-ahead`) that compiled demand names, so G10 budgets its size and
  G11 checks it ships only on pages whose own demand maps name it.
- **Asset counterparts of existing guards:**
    - **G1 critical path:** a font or CSS image the first render needs is
      requested in the first fetch round (its preload is in the head), not after
      the stylesheet arrives.
    - **G2 zero click-time fetches:** extended from JavaScript to files. On a
      benchmark route that has a handler needing a file, the first trusted click
      (preceded by the pointer crossing a real pointer produces) must start 0
      network requests for files that handler's consumer lists.
    - **G8 navigation in one round:** the destination's first-render files are
      requested in the same burst as its code.
    - **`MLA-S1-PRELOAD-INTEGRITY`** (`packages/analyzer/src/checks/preload-integrity.ts`,
      which counts only `.js`/`.mjs` and `script` requests today through
      `MODULE_URL`, line 34): extended so a file request that starts during an
      action without a prior fetch-ahead fails, and a declared file preload never
      used warns. It must classify requests by the build record's file list, not
      by URL spelling.
- **Load weight (G16)** stays a framework-overhead measure. A file's own bytes
  are app size and are reported, not gated; the fetch-ahead module's bytes are
  framework and are weighed.

## 6. The encoder hook (step 2)

Platforms: web, iOS, Android.

Step 1 ships no encoder, but defines where one plugs in so step 2 needs no
change to the fact or to preloading.

- **Where.** A build-time stage between classification (2.2) and emission (3):
  for each tracked file, the bundler calls the encoders that accept its media
  type, then emits what they return in place of the original bytes.
- **What an encoder receives**: the file (path, bytes, media type, content
  hash) and its usage facts from 2.3, where known: each site (markup element
  and attribute, CSS property, `@font-face`, module import); rendered size in
  CSS pixels when markup or CSS fixes it; whether CSS tiles it
  (`background-repeat`); whether transparency is
  used (for images, read from the file); whether it is needed by the first
  render or only by a later interaction; which interactions need it; and, for
  fonts, the characters the build can see rendered in that face.
- **What it returns**: one or more outputs, each with bytes, media type, and
  what it is for (a width, a format, a character range). Rules:
    - An author's import keeps giving one URL string. When an encoder returns
      several outputs, the compiler writes the choice into markup it controls
      (`srcset`, `<picture>` sources, `unicode-range` font faces); code that
      received a URL string gets the output the encoder marks as the default.
    - Output is deterministic: same input bytes and facts, same output bytes.
    - An encoder that fails or declines leaves the original file in place, and
      the report says why.
- **Encoders are build-time code only.** They never ship to the app. The
  hook gives every platform target its own outputs: each platform's build asks
  for the formats that platform decodes natively, so the web may get AVIF with
  a fallback while iOS and Android get what their image and audio decoders
  read.
- **What is core** (**proposed, owner to confirm**): an encoder is in the
  framework only when all of these hold: (a) it applies to web, iOS and
  Android; (b) it has clear value for an ordinary app; (c) its output needs no
  decoding code shipped to any platform, because each platform decodes it
  natively; (d) it runs on every host the build supports, so it is JavaScript
  or WebAssembly with no native binary (00-overview.md, "Runtime And Build
  Portability"). By that rule, image re-encoding and resizing to the rendered
  size, font subsetting by character range, and audio re-encoding to a natively
  decoded format are core candidates.

Anything only one kind of app needs is outside the framework. A format that
needs a decoder shipped with the app (for example GPU texture formats or
compressed 3D geometry) is a separate package that plugs into this hook, gets
the same usage facts, and, if its output needs decoding code, puts that code
behind the same pay-per-use rules (a feature chunk reached only from pages
whose files use the format, held by G11 and G19). The framework does not design
such encoders, name them, or add API for them; it guarantees only that the hook
and the facts are enough for one to be written.

## 7. Receipts for agents and authors

Platforms: web, iOS, Android (the phone build adds its packaged files to the
same report, with `fetched` reading `packaged`).

The build writes `assets.json` beside `byte-attribution.json` (in
`.output/markless/build/`, the `markless/build` folder next to the client
output, never served). It is an empty file when the app has none, as is every
other build fact a build has none of, so nothing of an earlier build stays.
One entry per file:

- `file`: source path; `emitted`: hashed name; `bytes` and gzip bytes;
  `mediaType`; `inlined` (true when it became a `data:` URL);
- `usedBy`: each (route, component, handler or step, site with source span);
- `fetched`: per route, one of `first render (head preload)`,
  `first render (in HTML)`, `navigation intent`, `control intent: <handler>`,
  `idle`, `visible`; with the `as` and priority used;
- `firstLoadBytes`: per route, the bytes this file adds before the page's first
  idle moment (0 for files fetched only at intent);
- `encodedBy` (step 2): the encoder and its outputs, or why it declined.

A second list, `untracked`, holds every site from 1.4.

An agent answers "who uses this file, how big is it, when is it fetched, and
what did it add to each page's first load" by reading that file, never by
searching the source. A diff of two builds' `assets.json` is the receipt for a
pull request that adds a file. A CLI read command
(`markless assets [file|route]`) printing the same entries is **proposed,
owner to confirm**; the JSON file is the contract either way.

## 8. Tests and proof

Following the repo's style (artifact tests first, witness boxes for browser
claims, alternate-shaped fixtures against hardcoding):

- **Compiler** (`packages/compiler/test`): file-reference facts for each site
  in 1.1, for a binding that aliases an import, a conditional over two
  imports, an import used only inside a handler, only in markup, only inside
  an `@if` arm, and an untracked `fetch` of a template string. Alternate-shaped
  fixtures rename bindings, files, elements and nesting.
- **Bundler classification**: a fixture where a Vite plugin turns `.csv` into
  code (it must be code, not a file) and one where a file has an unusual
  extension Vite emits (it must be a file), proving classification follows the
  build, not the spelling.
- **Bundler fixture** `packages/bundler/fixtures/vite-ssr-assets` (new): pages
  with no file, a markup image, a CSS background and font, a handler that
  imports a sound through a plain `.ts` helper, a `reveal` arm with an image,
  and an untracked name. Unit tests over its output check hashed names under
  `build/assets/`, the head links (`as`, `type`, `crossorigin`,
  `fetchpriority`), the fetch-ahead call present only in the handler modules
  that need files, and `assets.json`.
- **Witness boxes** (`packages/bundler/boxes`, extending the pattern of
  `ssr-preload-network.box.ts` and `ssr-preload-html.box.ts`): in a real
  browser, hover then click the control, and assert the file request starts
  after the handler's code and before the click, and none starts at the click.
- **Router** (`packages/router/test/fixtures`, alongside `fragment-media-app`):
  navigation intent fetches the destination's font and CSS image with the
  right `as`, `type` and `crossorigin` in one burst; a `router-preload-strategy`
  box extension.
- **Phone** (`packages/mobile/test`): the image manifest and font list come
  from the shared record; an image imported in a handler is packaged.
- **Guards**: G19 and the G1, G2, G8 and preload-integrity extensions from
  section 5, each with a failing case in `scripts/benchmarks/perf-guards/evaluate.test.ts`.
  The benchmark app gains one handler that needs a file so the G2 extension
  has a subject.
- Tests that build an app or launch a browser are declared in
  `scripts/ci/heavy-tests.json`.
- **The docs site** is the first consumer: `website/tooling/brand-font.ts`,
  the hand-written font preloads in `website/document.tsui` and `asset()` uses
  that name files a module could import are removed, and the docs site's
  checks pass on the result.

## 9. Future work

- **Step 2, automatic encoding** (web, iOS, Android): encoders from section 6,
  chosen by media type and usage facts with nothing configured by hand. A new
  file follows the best encoding for each platform because the build picks it
  from what the file is and how it is used.
- **Phones: preparing ahead of need** (iOS, Android): a packaged file needs no
  network fetch, but decoding a large image or sound still takes time. The same
  intent and step facts could start decoding when a control shows intent. Not
  designed here.
- Above-the-fold knowledge for images (`fetchpriority="high"` on the largest
  first-view image) needs a layout fact the build does not have.

Apps with heavy media, games among them, would lean hardest on three of these
general primitives, without this spec promising anything for them in
particular: the file fact with need-ordered fetching (sections 2 and 4), so a
level's or screen's files arrive before the step that needs them; automatic
build-time evaluation of deterministic setup (`16-setup-at-build-time.md`), so work done the same
way on every load is done once in the build; and budgets as receipts (section
7 and the guards in section 5), so each added file's cost per page is visible
before it merges. Each is justified by ordinary apps first.

## 10. Open questions for the owner

Recommended answers first; each changes what authors see or what pages pay.

1. **Run-time file names.** Should a URL built at run time stay working but be
   reported as untracked (not an error, not packaged)? Recommend yes, because
   fetching a user-chosen file by name is legitimate, and an error would push
   authors to work around the build instead of telling them what it cannot
   fetch ahead.

2. **Relative paths in markup.** Should `<img src="./photo.jpg">` resolve against
   the `.tsui` file, like an import, instead of against the page's URL?
   Recommend yes, because today that string points somewhere different on each nested route, and
   matching what Vite does for `index.html` means the obvious thing works.

3. **Font preloads.** *Slice 1: no font or image is preloaded or fetched
   ahead; both are left to the browser (section 4.1).* Should the head preload a font only when the build can
   show the page's first render uses that face, using the same style matching
   the phone build already does? Recommend yes, and until that matching runs
   for web pages, preload no fonts automatically, because preloading every
   declared face makes pages that never show it download it, which breaks the
   "pay nothing" rule.

4. **Router bytes for navigation.** Applying `type` and `crossorigin` to file
   preloads adds a few bytes to the navigation code every routed page loads.
   Recommend accepting it with the measured number, because moving it into a
   separate chunk would cost a fetch round on the navigation it is meant to
   speed up. If the owner prefers zero, the alternative is to send file
   preloads for navigation only from the destination's first chunk, one round
   later.

5. **What is core.** Is the rule "in the framework only when it serves web,
   iOS and Android, has clear value for an ordinary app, needs no decoder
   shipped with the app, and runs everywhere the build runs" right, with
   anything only one kind of app needs left to separate packages that plug
   into the hook? Recommend yes, because it keeps every app free of decoder
   code it does not use, keeps the build portable, and keeps the framework
   from growing API for one kind of app.

Researched defaults not listed above (`build/assets/` folder, the `as` table,
the report's file name and place, priority order) are in sections 3, 4 and 7.
