# The Code component's browser editor and compiler

## The editor

Each file is a server-rendered `<textarea readonly>` over the build's highlighted `<pre>`, both in
one grid cell (`../code-files.tsui`): the `<pre>` sets the size, the textarea is transparent text
with a visible caret, and the pane around both scrolls. A reader's first point at or focus into the
block calls `bootCodeBlock` (`session.ts`), the one entry point every trigger uses. It loads the
highlighter and removes `readonly`. A press on the header's Run again, Reset, line numbers, edit or
full screen button is a framework `onClick` on the block, so it is kept when it lands before the
block's handlers load; `pressTool` (`press.ts`) boots the session if it has not started and runs the
action once the session is ready, so the first press counts, once.

`editor.ts` repaints the `<pre>` on each input with `highlight.ts`: shiki's core on its JavaScript
regex engine, with the same github-light/markless-dark pair, the site's `tsui` grammar and the same
surface pass (`tooling/shiki-surface.ts`) as the build. It writes each line's spans from shiki's
tokens the way shiki's HTML output does, so no HTML serializer ships, and only a block with a `.ts`
file loads the TypeScript grammar (`typescript-grammar.ts`, its own chunk). Dark mode stays a CSS swap. Tab, Shift+Tab,
Enter, Backspace and closing pairs are pure functions in `edit-commands.ts`, ported from shikicode
(MIT, https://github.com/magic-akari/shikicode); the editor applies them through
`execCommand('insertText')`, so the browser's own undo keeps every edit. Escape then Tab leaves
the editor. Each typed character in a `.tsui` or `.ts` file asks the compile worker what may go
at the caret (`completion-facts.ts`): `@` blocks, tags, attributes and component props, class names
from the block's CSS, import paths and exports, and names in scope. The worker reads the yuku
analyzer's tree, scopes and cross-file exports for the place, with every block file analyzed
together, and falls back to the last version of the file that parsed. The editor shows the answer
as a listbox popover (`completion-list.ts`) whose rows insert through the same `insertText` path.
Descriptions come from `CONSTRUCT_DOCS` (`tooling/tsui-docs.ts`) and `HTML_ELEMENTS`
(`tooling/html-elements.ts`). With the tag list open, a space, `>` or `/` after a tag name writes the
whole tag (`<p |></p>`, `<p>|</p>`, `<img />`), and accepting a tag row leaves the caret where its
attributes go (`<span|></span>`). After a typed `>` the worker adds the closing tag an element or `<>`
lacks (read from the file with that `>` as `/>`, kept only when the result parses), tied to the exact
text and caret it was asked about. One rule governs all of this (`ahead.ts`): text the editor wrote for
the reader may be typed over (its `>`, its closing tag character by character, a `<` then `/` starting
it), and nothing else changes what the reader typed; the editor forgets that text once the caret leaves
it. A block with a header (`@if`, `@for`, `@switch`, `@case`, `@else if`) selects its placeholder first,
and Tab or Enter in the header moves the caret into its body. Undo and redo of any edit the editor made
put the selection back where the reader had it. A closing tag never follows an edit of its opening
tag's name: the browser's undo could not keep the two in step, so that was removed. After the element a
`@{ }` body or block arm shows, `@` and `<` still complete, with the reason it will not build yet under
the rows; before the setup lines a single row says why markup cannot go there.

F1, or resting the pointer on a token for `--tip-delay`, shows a card (`info-card.ts`): a construct, tag
or documented name gets the sentence the static blocks show; any other name gets what the analyzer says
it is and where it is declared (no line while the answer comes from the last version that parsed).
Ctrl/Cmd+B or Ctrl/Cmd+click jumps to a name's declaration, switching file tabs; F2 renames a name
across the block's files (`symbol-facts.ts`): it opens only on a name the block declares, each edit is
the name's own span (never a type annotation), a name that is also a property key (`{ value }`) is
refused, every file must parse afterwards and every reference must read the same declaration as before,
and each file takes its edit as one `insertText`, so one undo step. `symbols.test.ts` renames every
name in every `<Code>` sample on the site and back, byte for byte. Each card, the rename box and the
list is one state value changed by one transition function. They follow their place on scroll and
resize while it stays in the code pane on screen, close when it leaves, and never draw outside the pane;
the list keeps the side it opened on.

A build error marks its line, and the worker adds the span it names: the parser's own span for a syntax
error, else the analyzer node the compiler's span starts at (compile diagnostics carry only their start).
A build error with no place in a file, such as a `.ts` file whose types could not be stripped, gives way to
the parser's own errors in that file, with their lines and spans.
The editor underlines it with the CSS Custom Highlight API, keeps it on its code while the reader types,
and shows its message while the caret is in it. The problem list under the result jumps to the line with
`setSelectionRange`.

## The compiler

`<Code>` (`../code.tsui`) compiles the reader's edits in the browser. A docs page has one
compile worker (`compile-worker.ts`), started by the first block that boots and shared by every
block on the page. Each request names its block: the worker keeps only each block's newest edit,
compiles the block that edited most recently first, and places each block's files in their own
folder (`/code/<block>/`), so blocks with the same file names never collide. The package source
one compile reads stays loaded for the next. Every block that boots without a saved or typed
edit sends its starter as a warm-up: the worker runs warm-ups only when no block has an edit
waiting, drops a block's warm-up once that block sends an edit, and the hidden frame links and
renders the result so the first real edit finds it ready. The worker runs `compile.ts`, which drives the Markless bundler's own resolve,
load and transform hooks (`bundle-host.ts`) over the block's files and the package source they import, so a component
from another `.tsui` file or from `@markless/ui` links exactly as in an app build.

Compiles are incremental, the way a dev server's are. Each block keeps one compiler
(`createBlockCompiler`) for its whole life: one bundler state, one dev graph, one build id, and
each module's last build with what it was built from (its loaded text, the resolves its hooks
asked for, the text of every file they resolved or watched, and the code of every module they
loaded). Before a compile, each edited file goes through the bundler's own dev invalidation
(`invalidateEditedGeneratedModules` for an edited `.tsui`, `invalidateAllGeneratedModules` for
the `.tsui` files importing any other edited file), and the modules it names are rebuilt. A
module whose recorded inputs all read the same again returns its last code without running the
transform hook. A compile that fails leaves nothing half-built: the builds it started finish
first, and the files whose transform threw are invalidated before the next compile.
In the worker, package source arrives as the bundler first asks for it, so a synchronous read
of a file not loaded yet misses: the file is loaded, and only the modules that were building
when a read missed are built again.

The editor sends a compile on each keystroke when its block has none in flight; text typed
while one is in flight goes in the next compile, sent when that one returns. A successful
result shows at once. A build error shows only once the reader has stopped typing for
`ERROR_PAUSE_MS` (`session.ts`), and the last good result stays up meanwhile.
`incremental.test.ts` holds every `<Code>` block on the site to this: after each edit in a fixed
sequence, the incremental output must equal a cold build's, module for module.
A block may hold several `.tsui` files. The engine runs the first `.tsui` in the `files` it is
given; `tooling/code-blocks.ts` puts the page's entry there (the first `.tsui` fence, or the one
`<Code entry="name.tsui">` names) and writes every file beside the generated block module, so
the site build prerenders the entry with its relative imports resolved.
A sample that raises a warning on purpose says so on its fence, `allow="23 MARKLESS_REPEAT_KEY_IS_INDEX: why
it stays"`, with the line, the code and the reason. The site build reads it as a `markless-allow` comment
at the end of that line; the tab and the reader's own compile never do, so the reader still gets the warning.
Every block keeps its own result frame. The session reports compile errors itself and posts the
compiled modules to the frame (`code:modules`); `frame.ts` links every module to a Blob URL,
renders the entry, and reports runtime errors and its height back; each `import()`, computed ones
included, goes through the run that linked it, and runtime imports go through a loader every
later run can still call. Before it renders, the frame runs every module the compiler wrote (the
component's handler and update code, marked `generated`), and a load of a module it has run
answers in the caller's own task (`$mlNow`, `packages/web/src/fns/resident-load.ts`), as a build's
packed code does, so the first write after Run again or an edit reaches the DOM before the
writer returns.
Each run also reports the `storage()` keys its own files declare, with their starting values,
read from the `state` export of the compiler's payload module for each block file
(`stored-values.ts`). Reset saves each of those keys' starting value where the storage plane saves
a write (localStorage, its cookie and its `<html>` attribute), for the keys every run since the last
reset declared and, before it renders, for the first run compiled after the reset.

`@markless/ui` families compile from the package source the worker bundles as text
(`worker-sources.ts`); the bundler reads it through the in-memory `source-fs.ts`. Import a
family as `import { accordion } from '@markless/ui'`; the compiler rejects family subpaths.
Icon tags such as `<lucide.plus />` need the `ui()` build plugin, which reads the Iconify data
under Node, so they do not run in a block. A block that calls `storage()` fails the site build (an open bundler
issue), and a block has no routes or server: it runs one component tree in the frame.

The bundler's hooks import `node:fs`, `node:url` and `vite`, so `tooling/code-client.ts`
swaps each in the worker's bundle for `source-fs.ts` and `bundler-shims.ts`. The compiler's
parser, analyzer and printer, `@markless/yuku`, and its CSS parser, `yuku-css`, are WebAssembly
builds that run in the worker unchanged.

The TSUI parser ships as its own file, `assets/yuku-tsui-<hash>.wasm`, not as base64 inside the
worker's JavaScript. For the worker builds only, `codeParserCore()` points `@markless/yuku`'s core and
yuku's default core at `parser-wasm.ts`, which starts `WebAssembly.compileStreaming(fetch(url))` as
the worker's code runs. Both workers (this one and the compiler explorer's) download the same
file, and a page with a block prefetches it next to the worker. The worker has no top-level
`await`: a module worker drops every message that arrives while its code is still waiting, before
its `message` listener exists, so each handler waits on `parserReady` instead. When the file
cannot be downloaded, every request is answered with "The compiler could not load", which the
block shows as a build error. The server must send the file as `application/wasm`, or
`compileStreaming` refuses it. In dev, the workers keep the parser inlined.
