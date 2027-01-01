# Routing

Status: Draft

Markless Router maps files under top-level `pages/` to URL routes.

Supported page extensions:

```txt
.tsui
.mdx
.md
```

An `.md` page has everything an `.mdx` page has (address rules, typed links,
the document, prerendering, in-place navigation, dev reloads, frontmatter left
out of the page) but is parsed as plain Markdown. `{braces}`, `a < b`,
`<jo@example.com>` and lines starting with `import` or `export` are text. HTML
in it is parsed into elements the way a browser parses it, so a tag that is not
an HTML one, such as `<Counter />`, is an unknown element and never a
component. A `<template>` fails the build, because the parser drops its
content. Only files under `pages/` are read this way: every other `.md` file,
and an import of a page's file with a query such as `?raw`, stays with Vite and
the app's own plugins.

A `README.md` under `pages/`, in any letter case, fails the build with
`MARKLESS_README_IN_PAGES`.

A build of an app without `.md` pages names the ending nowhere, so its output
is the same as if the router did not support it.

Unsupported page extensions:

```txt
.tsx
.jsx
.txt
```

Required mappings:

```txt
pages/index.tsui          -> /
pages/index.mdx           -> / if pages/index.tsui is absent
pages/about.tsui          -> /about
pages/docs.mdx            -> /docs
pages/terms.md            -> /terms
pages/blog/[slug].tsui    -> /blog/:slug
pages/docs/[...slug].mdx  -> /docs/**
pages/404.tsui, .mdx, .md -> unmatched page requests, status 404
pages/500.tsui, .mdx, .md -> unhandled errors in a page or its middleware, status 500
```

A page's `params` hold the address decoded, as React Router and TanStack Router
give them: `/blog/tag%3Aone` gives `params.slug === 'tag:one'`. The path is
split at its `/` first and each segment decoded on its own with
`decodeURIComponent`, so `%2F` inside a segment is a `/` in the value and a
catch-all param is its decoded segments joined with `/`
(`/docs/a%20b/c` gives `'a b/c'`). A segment whose escapes are malformed or
not UTF-8 (`/blog/100%zz`) is kept exactly as written rather than failing the
request. The server render, a fragment navigation and a browser-rendered route
give the same values, the phone hosts decode a `[name]` param the same way, and
a typed link built from
`params` encodes each value back, so the value round-trips.

Route conflict rules are extension-neutral. `pages/docs.tsui` and
`pages/docs.mdx` both map to `/docs`, so the router must fail with a direct
conflict error.

`api/` and `middleware/` are top-level request lifecycle folders. A page file
(`.tsui`, `.mdx` or `.md`) under `pages/api/` is a page like any other, so
`pages/api/index.tsui` answers `/api` beside the endpoints in `api/`; other
modules beside it stay page code. Under `/api` only those pages answer, never a
root catch-all page. One address answered by both a page and an endpoint that
takes GET (a file with no method suffix, or `.get`/`.head`) fails the build
with a `Route conflict:` error naming both files; an endpoint for another
method, such as `api/contact.post.ts` beside `pages/api/contact.tsui`, leaves
the page its GET.

A request file's default export is the function the router wraps. It may be
written in the file or come from another module, as
`export { listEndpoint as default } from '#features/ledger/ledger.ts'` or an
imported name exported as default; the build follows the export through
imports and re-exports, using each module's export and import facts, and wraps
the function it reaches exactly as one written in place. A default export that
reaches anything else, or that the build cannot follow (a missing export, a
specifier that names no readable file, a call whose result the build cannot
see), fails the build with a message naming the request file, what its default
export reached, and what to write instead. Another request-file diagnostic (an
HTTP-method export, invalid cache metadata) fails the build the same way. A
default export that is the result of a call to a function from `nitro` or `h3`
is a ready Nitro handler and is served as it is.

Every endpoint in `api/` refuses a write that a browser sent from another site,
before its function runs and before any endpoint cache is read. A write is any
method other than GET, HEAD and OPTIONS. When the request carries
`Sec-Fetch-Site`, only `same-origin` and `none` pass; `same-site` and
`cross-site` are refused. Without `Sec-Fetch-Site`, a request whose `Origin`
differs from the origin of the request's own URL is refused (`Origin: null`
included). A request with neither header passes, so curl and server-to-server
calls are unaffected. The refusal is status 403 with a plain-text body that
starts with `MARKLESS_ROUTER_CROSS_SITE_WRITE_REFUSED`. Middleware still runs
first. The check runs only on the server and adds nothing to the browser.
There is no option to trust another origin: such a site writes through its own
server.

A relative address a page gives to `fetch` while it renders on the server, as in
`computed(async () => (await fetch('/api/todos')).json())`, resolves against the
page's address, as in the browser. The server answers it from its own routes
without a network request, also while a page streams, is rendered at build time
or runs on the dev server. The visitor's `Cookie`, `Authorization` and
`Accept-Language` headers go along, unless the call sets them itself or asks for
`credentials: 'omit'`; no other header of the visitor does, and none goes to
another origin. A `Set-Cookie` in the answer does not reach the visitor. Inside
an endpoint or middleware, and in an app without Nitro, a relative address is
refused as Node refuses it.

The build decides this from the analysis. In each of the app's own modules that
uses the global `fetch`, the page server binds that name to the router's; the
global itself is not replaced. So `globalThis.fetch('/…')` and a `fetch` inside
an installed package are refused as before. Only when a page reaches such a
module do pages render inside the router's `fetch`; an app whose endpoints alone
fetch, or that never does, gets nothing. The dev server always has it.

## Page placement

The page's markup lands where the document's `{children}` sits, with no element
of the router's own around it. When `{children}` sits inside an element that can
hold any content (normally `<body>`), that element is the page's resume
container: the page's top-level elements are its own children and it carries
the container attributes. A `<!--markless:page-end-->` comment
(`PROTOCOL_CONTAINER_END_COMMENT`) closes the page's nodes, and when document
content precedes `{children}` in that element (`<body><header />{children}
<footer /></body>`) a `<!--markless:page-start-->` comment
(`PROTOCOL_CONTAINER_START_COMMENT`) opens them. Document content on either side
stays where the author wrote it and is never counted as the page's: every
position resume reads counts from the start comment. A site's `body > main`,
`header + main`, `body > footer` and sibling selectors between the page's own
parts keep matching on the landing, after a navigation swap and after a client
render of a `#/` route.

- The page's payload and resumer scripts follow its last element, so `+` and
  `:last-child` between the page's last element and what follows it see those
  scripts.
- Only whitespace before `{children}` writes no start comment. Any other
  element `{children}` sits in (a `<ul>`, a `<p>`) keeps a
  `<div data-async-container>` around the page.
- A navigation response carries only the page and the start comment, never the
  document content before it.
- A navigation swap keeps the container element and every node the two pages
  share, and changes only what differs, in one task: a node of the leaving page
  stays when the next page has a node of the same kind at the same place (same
  tag and `id`), and takes the next page's attributes, text and children.
  What both pages render alike (a header, a sidebar) is therefore the same
  nodes afterwards, so the hover under a resting pointer, focus, scroll offsets,
  running CSS transitions and a loaded `<iframe>` survive the swap. A kept node
  takes another page's look in one step: a CSS transition the swap starts is
  cancelled. A navigation that keeps the path, changing only the query or
  `#fragment`, is the page changing its own state, so the transitions it starts
  run, as a drawer opened by `?open=` slides in. The page's
  scripts are always fresh nodes and run again, `<template>` elements are always
  replaced, a custom element is replaced unless it is unchanged, and a form
  control shows the value the server rendered for the next page.
- A navigation that keeps the path leaves alone every field the person changed
  after asking for it: its value or choice, cursor, selection and a word still
  being composed. The request was sent without that change, so the answer knows
  nothing of it. Fields they did not touch since show the server's value. A
  field the swap or a streamed part replaces hands its value and selection to
  the one in its place. A form sent in place counts from its own submit. A
  navigation to another path starts every field fresh.
- The address changes when the navigation commits: in the task that swaps the
  next page in, so the address bar never names a page that is not on screen.
  Its history entry is added at the click, still naming the page shown (marked
  `waiting` in the entry's state), and takes the new address in the swap. A
  page already fetched takes its address at the click. A navigation updated in place (below) commits at the
  click: its page is already on screen. `replace` replaces the current
  entry at that moment instead of adding one. The leaving page stays on screen
  and interactive until the next page's response has ended or the navigation
  deadline (`MARKLESS_NAV_SETTLE_DEADLINE_MS`) has passed since the click; past
  it the page swaps in showing its `@pending` arms.
- Until the swap the navigation can be cancelled, and a cancelled page never
  shows. A newer navigation cancels it, so only the last one swaps in and adds
  one entry. Back cancels it and stays on the page shown, so Back pressed just
  after a link never leaves the site, whether or not the router's code had
  arrived. The cancelled entry stays ahead, still naming the page shown; the
  next link takes its place. A click on a link to the page shown cancels it,
  steps back off that entry and shows this page again; a click on a `#anchor` of the page cancels it and
  adds the browser's own entry after it.
- A link, a GET form or `navigate()` to the address shown does what a browser
  does with it on a plain page, in place (decided 2026-12-23; Chromium, Firefox
  and WebKit agree). With no `#` in the link, the page is asked for again and
  swapped in as any other: its values are read from the address again, its own
  `state()`, fields and open details start afresh, and it is scrolled to the
  top (`scroll: false` keeps the position). The history entry is replaced;
  only when the address shown has a `#fragment` the link lacks is one added, as
  in a browser. A link with a `#`, to this page, stays the browser's: it scrolls
  and reads nothing, the same `#` again included.
  - Kept, as in every in-place navigation and unlike a load: `shared()` values,
    a layout part both renders share with what is typed in it, focus, and a
    field changed after the press.
  - The page shown stays until the whole answer has arrived, its `@try` blocks
    included, however long that takes: its own values never give way to
    `@pending`.
  - No answer fetched before the press is used, nor one the browser kept under a
    `max-age`: the request goes to the server. Of several presses the last
    counts and drops the request of the one before it.
  - A save already sent lands first: the page is asked for once every write to
    this origin has been answered. A page with async values tracks its writes
    from its start, any other page from when the router's click code has loaded.
  - A page written at build time (`data-markless-built` on its link bridge
    script) has nothing new to read: it starts afresh from the text this tab
    holds, or from the browser's cached copy of its document.
- The next page's head changes in the swap as well: before it, only its
  stylesheets (not applied) and preloads are added, so a cancelled navigation
  leaves the head of the page shown.
- After a reload the document holds the page it was loaded with, and Back or
  Forward from it shows the page of the entry it lands on, whether or not the
  router's code had arrived when the visitor pressed it.
- Back to a page restores the scroll offset it had when it was swapped out, not
  the one at the click. A navigation whose fetch or code fails to load loads the
  page as a document, adding its entry as a link would (`replace` replaces it),
  unless the document is being left: a browser aborts those requests when the
  user goes elsewhere, and loading the page then would cancel that navigation.
- A page swapped in while its response still streams resumes its `@pending`
  boundaries from the arms the server streams, as a landing does: the browser
  never runs their async work again.
- Nothing of the leaving page's runtime survives on the kept nodes: the swap
  retires its runtime, its startup scripts' listeners go quiet, and the state
  the framework kept on the container and on any node of it is dropped before
  the next page starts, exactly as on a landing. Attributes a script set on the
  container stay, and the document's nodes before the start comment and after
  the end comment are not touched.
- A navigation updated in place: a link, a GET form, `navigate()`, Back or Forward that
  changes only the query of the page shown (same path, no `#`) updates that
  page instead of fetching it, when the build finds that the page reads its
  query only in `computed()` values and markup expressions. The page's `url`
  is a read-only value derived from the address, so in the task of the click
  the address and its history entry change, `url` becomes the new URL, and
  what reads it re-runs as it does for any value it depends on: a sync
  computed over values already loaded shows its result in the next frame, and
  an async computed whose inputs changed loads only its own value. Nothing is
  fetched for the page and nothing is swapped; focus, scroll and the page's
  `state()` values stay. `http` is not read again: what the page works out
  from it keeps its landing value. A page that reads its query any other way
  (a plain `const` over `url` in the page body, an event handler, a helper
  handed the whole `url`, a component's prop or child, a markup expression
  holding a function, `http.url`, `http.request.url`, or `http` or
  `http.request` handed on whole; `http.request.headers` and
  `http.request.method` carry no address) is fetched and swapped as above.
  The build decides this from the page's code; nothing is written for it, a
  page that does not read its query ships nothing for it, and `PageProps` is
  unchanged.

## Page request and response

A page component receives `PageProps`: `params`, `url`, `status`, and `http`.
`url` is the page's `URL`, on the server and in the browser, so `url.searchParams` reads its query.
`http` is the same `HttpContext` that API routes and middleware receive:

```txt
http.request            the incoming Request
http.url                its URL
http.locals             the object middleware wrote for this request
http.response.status    the page response status (defaults to the route status)
http.response.headers   headers added to the page response
```

Example, `pages/invoices/[id].tsui`:

```tsrx
import type { PageProps } from '@markless/router';
import { findInvoice } from '../../src/invoices.ts';

export default function Invoice({ params, http }: PageProps<{ id: string }>) @{
	const invoice = findInvoice(params.id);
	if (!invoice) http.response.status = 404;
	const title = invoice ? `Invoice ${invoice.number}` : 'No such invoice';

	<h1>{title}</h1>
}
```

`GET /invoices/missing` answers 404 with the page's own body.

Rules:

- A page-body statement may read an async value only if it also reads
  `http`; the compiler records it (`semanticGraph.responseStatements`) and
  the server render runs it once those values settle, awaited as a `@try`
  without `@pending` awaits, so its status and header writes always precede
  the first byte. On that first load the value's `@pending` arm is not sent.
  If a value it reads fails, the render fails and the router answers 500.
  Any other component-body statement that reads an async value is refused
  with `MARKLESS_ASYNC_BOUNDARY_REQUIRED`. A page with no such statement
  emits no wait.
- `http` exists only while the page renders on the server. Pages rendered in
  the browser (`mode: 'hash'` routing, client-rendered route changes) receive
  no `http`.
- The status and headers go out with the first byte. Blocking and streaming
  responses both honor writes made before that. Pages re-run their body for
  each render pass, so repeating a write that matches what was sent is
  allowed, and an identical `headers.append` is kept once. A later write that
  changes the status, status text, or headers throws
  `MARKLESS_ROUTER_RESPONSE_COMMITTED`; on a streamed page that error ends the
  stream.
- Headers middleware adds to `http.response.headers` (including every
  `set-cookie`) go out with every page response, whatever its status: a
  matched page, a page that set an error status, and the `404`/`500` status
  pages. A page header replaces a middleware header of the same name;
  `set-cookie` values are kept from both.
- A page response whose render reads `http.request` (its cookies and headers)
  or `http.locals` belongs to that visitor: the router answers it, and its
  fragment and prefetch responses, with `Cache-Control: private` and adds
  `cookie` to `Vary`, as it does for a page that renders `storage()`. The
  compiler records which members of `http` a page's code reads, so a read in an
  `@try` arm that settles after the headers went out still counts, and so does
  a page that hands `http` to other code. A read the document makes before the
  headers go out counts too. A `Cache-Control` or `Vary` the page or middleware
  sets replaces the router's. A page that reads only `http.url` or writes
  `http.response` keeps the headers it had. Request data read another way, such
  as Nitro's `useRequest()`, is not seen.
- Page props are serialized into the resumable payload; the router leaves
  `http` out of that payload.
- The compiler refuses browser code that reads `http`: event handlers,
  `attach` behaviors, a `computed()` that re-runs after resume (sync or
  async), markup the browser rebuilds (`@if`, `@for`, `@try` arms), and props
  passed to a child that reads them in browser code. The diagnostic is
  `MARKLESS_SERVER_ONLY_PROP_BROWSER_READ`. To give the browser one value,
  copy it into `state()` in the page body.
- The compiler learns which prop is server-only from the router: the router
  declares `http` on the default export of every `pages/` module through the
  Markless plugin. The rule follows that declaration, not the type annotation,
  so an untyped page is checked the same way.
- The router has no prerender mode of its own. A page prerendered by Nitro's
  `prerender` option renders once at build time against Nitro's build request:
  `http` describes that request, not a visitor, and a static host does not
  replay the headers the page set. Nitro writes no file for a route that
  answers with an error status such as 404, and lists it as a failed route
  (the build stops only with `prerender.failOnError`).
- Where the server sends its own files, as on Node, an HTML file goes out with
  `cache-control: no-cache` beside the `etag` and `last-modified` Nitro sets,
  so a browser asks again and gets a 304 until a deploy changes the page. A
  `cache-control` from a route rule is kept. On a host that serves the files
  itself, its own rules apply.
- A static build (Nitro's `static` preset and the presets built on it) writes
  `pages/404.tsui` to `404.html`, the file a static host sends for an address
  it has no file for; a `404.html` in the app's public folder is kept instead.
  The build then names each page it wrote no file for, with the reason: nothing
  links to it, it answered with an error status, or it answered without a page,
  as a redirect does.
- In the dev server, a request whose URL matches a key of Vite's
  `server.proxy` goes to that proxy before the router or Nitro sees it,
  matched as Vite matches it: a key starting with `^` is a regular expression,
  any other key a path prefix. Paths outside every key stay with the router.

## Navigation

A route change fetches the destination's page region from the server and
swaps it in. That request names its own path: the page path under the prefix
`/_markless/fragment` (`FRAGMENT_PATH_PREFIX` in
`packages/router/src/vite/fragment-navigation.ts`), with the page's query kept,
so `/docs?tab=a` is fetched as `/_markless/fragment/docs?tab=a`. The server
answers that path with the region document and renders the page for the page
URL, so `url` and `http.url` never show the prefix. Every request to the page
URL itself answers the whole document.

- A page response depends on its URL alone, so a CDN or ISR cache that keys
  on the URL and ignores `Vary` keeps navigation fetches and page loads apart.
- A host rewrite that drops the query string keeps them apart too. On Vercel,
  Nitro's ISR rewrite passes the function only the path: a `/**` ISR rule
  matches the fragment path and caches it under that path, and a narrower
  rule such as `/docs/**` does not match it, so the fragment renders fresh.
  A prerendered page's static file never answers its fragment path on Vercel;
  on the Node server, Nitro's static handler sees the page path and answers a
  prerendered page's fragment path with its whole document.
- Route rules, middleware and request files see the page path: the router's
  Nitro plugin rewrites the request URL before routing, so a guard on a page
  path also guards its fragment. `http.request.url` keeps the fragment path.
- The address bar and history entries show the page URL, never the prefix.
- A click on a link to the page already shown (the same path and query, and no
  `#` in its `href`) keeps that page as it is: nothing is fetched or swapped, no
  history entry is added, and scroll positions and page state stay; a
  navigation still waiting for its page is cancelled. A link to
  the same page with a `#anchor` is left to the browser, which scrolls to it.
- A built app does not send its inline boot scripts again. The document a tab
  landed on marks where each script text sits in its own scripts, and names one
  immutable file that holds every text the build can serve
  (`packages/web/src/held-script.ts`). A fragment refers to the texts; the swap
  writes the scripts out before it adopts the page, marked the same way. Every
  page fetch names the texts its document holds in `x-markless-texts`, and a
  script that needs another one comes whole, as every script does for a fetch
  that names none. So no page waits for the file and no visit downloads it ahead
  of need. The answer varies on the header; behind a cache that ignores that,
  the swap fetches the file for a text the tab lacks, and a script served as references
  also fetches it by itself when run, as an older tab does after a deploy.
- A fragment does not send the document's inline head scripts and styles again.
  A page fetch names those its document holds, each by a hash of its text, in
  `x-markless-head-texts`; the answer leaves those texts out, names what it left
  out in the same header and varies on it. The text goes back in before anything
  reads the answer, so the swap sees the page as it is served whole. An answer
  that leaves out a text the document does not hold loads the page as a document.
  An app whose `document.tsui` writes no such text in its head ships none of the
  code for this.
- A fragment carries no early event capture: the document it lands in finished
  loading.
- A redirect off the fragment path answers with a whole document; the router
  then loads the destination as a document.
- A page whose code before it is shown reads a server module is never drawn
  in the browser (`docs/specs/framework/11-platform-organization.md`, "Server reads
  before the page is shown"). A navigation that would draw it there, such as a
  `#/` route, replaces the history entry with the page's own address and loads
  it from the server as a document; a `#/x` route loads `/x`.
- A `GET` of `/_markless/values/<names>/<page path>` with the page's query and
  the `x-markless-values` header (decided 2026-12-21) is a page asking for its
  own loaded values that never run in the browser (`docs/specs/framework/11-platform-organization.md`,
  "Server reads before the page is shown"): `/docs?tab=a` asks for `computed:rows`
  at `/_markless/values/computed~3Arows/docs?tab=a`. The names are one path
  segment, separated by commas and percent-encoded with `~` in place of `%`,
  which some proxies decode in a path (`pageValuesPath` in
  `packages/web/src/fns/page-values-protocol.ts`). The router renders the page as
  it renders that address for a whole-page load, with the same request and
  middleware, and answers JSON holding only the named values that render
  settled, as the page's payload carries them, with the path and query it
  rendered: no HTML, no document, no stream. The answer has `cache-control:
  no-store` and `Vary: x-markless-values`, set after every header a page,
  middleware or route rule sets and with any CDN-only cache header removed,
  so no shared cache keeps one visitor's values for another. A malformed name
  is answered `400`. It is a read: it never drops pages fetched ahead, and the
  router never fetches it ahead or serves it from pages fetched ahead.
  - The address is not the page's, so a cache that keys on the address alone
    never answers the page with its values or the values with the page. The
    page's own address answers the page whatever headers it is sent.
  - Without the header the request is a visit to that address, typed, shared
    or crawled, and is answered `303` with the page's address. No link, form
    or other site can send the header, so none can read the values either.
  - Route rules, middleware and request files see the page path, as they do
    for a fragment, and `http.request.url` keeps the values path. A route
    rule that caches the page is skipped for the request: Nitro keys that
    cache on the page path and would answer the cached page. The router's
    Nitro plugin adds a `range` header, which that cache never holds.
  - On Vercel, when any route rule caches, the router adds
    `/_markless/values/**: { isr: false }`, so a `/**` ISR rule does not
    answer for it without its cookies and header.
  - A prerendered page has no server render to ask. Where a static file
    answers its page path, as on the Node server, the value fails in its
    `@catch`.
- A page applies an answer to that request only when it came from the address
  the page asked, which is the page's own `url`, not the address bar (after
  Back, the bar already names the next page). Any other answer (an error
  status such as `401`, `403`, `404` or `500`, a document from a
  cache or a static file, JSON that names another address) fails the value in its
  `@catch` with an error naming the address and what it answered.
- When that address now redirects, because the page's render or a
  `middleware/` file answers `301`, `302`, `303`, `307` or `308`, the visitor
  ends up where a load of the address would take them, and no value of the
  target is ever applied to the page that asked. The server answers with the
  location in a header, no body, no values, and the redirect's other headers
  (cookies included), so the target is not rendered for the request. The page
  then goes there as a click on a link would, replacing its history entry, as
  a load does; its values keep what they show until it is swapped out.
  - Another query of the same page is asked for the values first. A page
    updated in place ("A navigation updated in place") then takes that
    address, stays, and shows that answer; any other page is swapped. Queries
    that redirect to each other fail the value in its `@catch`.
  - Another site is loaded as a document.
  - A redirect the router does not answer itself, such as one from a route
    rule or a proxy in front of the app, cannot be read by the page, so the
    page's address is loaded as a document and the browser follows it.
  - A redirect answered to a run that a newer one replaced, or after the
    visitor started leaving the page, is dropped.
- A value read from server code whose only inputs are the page's `url` or
  `params` (decided 2026-12-21) asks the same request of
  the address shown whenever that address changes in place: a query-only
  link, `GET` form, `navigate()`, Back or Forward on a page updated in place
  sends one values request for the new address and nothing else, and when
  two changes come close together only the last answer shows. When the new
  address redirects, the rules above apply and the entry the change added
  takes the address the visitor lands on. A navigation
  that fetches the next page brings its values with it and sends no values
  request. The router declares `url` and `params` as the page props derived
  from the address alone, beside the server-only `http`
  (`PAGE_ADDRESS_PROPS` in `packages/router/src/vite/index.ts`).
- The prefix is root-relative; apps served under a non-root base path are not
  covered yet.
- A `shared()` instance outlives the swap: the next page is served with its
  defaults, and before it is shown the router binds its reads to the live
  value, so the first frame already shows it. See "Where an instance lives" in
  `docs/specs/framework/03-state-graph.md`.

### Fetching ahead of a click

The code that acts on links (the run half) loads when the page is idle, or on
the first press or touch of a link. On a link whose own page came at
`FRAGMENT_IDLE_BYTES_PER_SECOND` or faster it loads as soon as the listening
half runs, and still runs only when idle or pressed. On a slower or unmeasured
one it never shares the line with the page's own code.

The router may fetch a linked page's fragment, and preload its code, before
the click. `router({ prefetch })` sets when, as plain data (`RouterPrefetch` in
`packages/router/src/vite/prefetch-policy.ts`). Each trigger runs on `'all'`
networks, `'fast'` ones, or `'none'`:

- `intent` (default `'all'`): a mouse resting on a link, keyboard focus, a
  press or a touch. The visitor has shown intent, and the fetch is the one the
  click needs, so it runs on slow links too.
- `viewport` (default `'none'`): every page link while it is on screen, the one
  nearest the pointer (else the viewport's centre) first, as links scroll in.
- `idle` (default `'fast'`): once the page is idle, up to six page links on
  screen.
- `concurrency` (default 6, as many as the idle tier's links): viewport and
  idle fetches in flight at once; the rest wait for a free slot. With the
  default, the links on screen when the page goes idle are all fetched
  together, so each is on hand one server answer after load. Intent fetches are outside it: a hover or press
  never waits for a slot, and guesses still arriving are cancelled to make
  room for it.
- `budget` (default 2 MiB, `FRAGMENT_GUESS_BUDGET_BYTES`): wire bytes viewport
  and idle fetches may spend per page shown, counted from each response's
  declared length, else from Resource Timing or the bytes read. Once spent, they stop until the
  next page is shown; intent still fetches. Intent's own fetches never count;
  a guess that intent or a click adopts keeps what it already counted. Every
  guess counts what it received however it ends (finished, stopped for size,
  cancelled, failed), so the budget can be passed by at most the guesses in
  flight when it runs out: `concurrency` times 256 KiB of an uncompressed page
  with no declared length, or 4 MiB decoded of a compressed one. A guess
  cancelled to make room for intent is not guessed again on that page. A
  migrated site sets it from what
  its original spent before a click.
- Tools read two performance marks (`PREFETCH_MARKS`): `markless:prefetch-budget-spent`
  once per page shown when its budget runs out, or when guessing starts with a
  budget of 0 (`detail: { page, bytes }`, `page` the pathname only), and
  `markless:prefetch-skipped` once per page shown when guessing it would do is
  ruled out (`detail: { page, reason: 'save-data' | 'hidden' | 'network', triggers }`).
- Guessing reads only two things from navigation: a navigation started, and a
  page is shown; the swap module's own navigation phase stays its own (#569).
- The viewport trigger observes the page's page links when a page is shown,
  and links the page adds later once it is idle after a click or key press.

A network is fast when the browser reports no slower link than
`effectiveType: '4g'` (or reports nothing) and the page's own downloads
crossed it at Slow 4G speed (250 kB/s) or better; with too few bytes measured
to tell, only a browser reporting `'4g'` counts as fast.
It is measured again at the first idle moment of each page shown, from what
arrived since the last look, with no request of its own. After the landing only
code, styles and images can show it slow: a streamed page or an app's own
request takes the server's time too. Under 64 KB, a later page's downloads show
it fast only when at least 4 KB came after each answer's first 1,500 bytes, and
came at that speed: a first packet arrives at once on any link. The wait for an
answer never counts, since a busy server or a long way there takes it too.
With too few bytes to tell, the last measured answer stands.
`prefetch: false` (or `'none'`) fetches nothing early.

Never early, whatever the config says: under Save-Data, in a hidden tab, to an
endpoint path, or to a link marked `prefetch={false}`. A mouse press is the
click starting, not a guess, so with intent on (any level) it fetches its page
even under Save-Data or on a slow link; a touch does not, since it may begin a
scroll.

A page that sets a cookie or clears the browser's data runs on the click alone;
before it only its files are fetched. The compiler marks a page that calls
`http.response.headers.set` or `append` with `set-cookie`, `clear-site-data` or
a name it cannot read, or that hands `http`, `http.response` or its headers to
code it does not follow (`watchedCalls`). The build writes the marked pages
beside each page's links; the server answers an early fetch of one with 204 and
does not run it, which covers links added later and development. Cookies that
middleware or `document.tsui` set are not seen: such a link needs
`prefetch={false}`.

A link marked
`prefetch="intent"` is left out of the viewport and idle triggers; one marked
`prefetch="viewport"` is fetched on screen even with the viewport trigger off
(on fast links then). A click, Back or Forward cancels every early fetch still
arriving except its own page's and the page the visit began on (below), and
drops queued ones, so none competes with the navigation. A viewport or idle fetch stops once its page passes 256 KiB on
the wire (4 MiB decoded when a compressed answer declares no length), and that
page is left for intent. The viewport trigger's code is a bridge file of its
own, loaded only when the config or a link on the page asks for links in view.
A page cancelled before it arrived may be fetched ahead again. Pages fetched
ahead are kept as text (a guess's document is parsed only when a click or
intent wants it) for 30 s, and up to 8 Mi characters of text in all, the
oldest to arrive dropped first (`FRAGMENT_HELD_CHARS`). Showing one does not
use it up: once its page has finished arriving, it stays kept for the rest of
the 30 s counted from its fetch, so a later link to it within that time shows
it again with no request. A submitted form, or a `fetch` to the page's own
site that is not a read (as it starts and as it ends), drops every kept page,
so a page fetched before the visitor's own save is never shown after it. A save
that succeeds once the visitor has moved to another page loads that page's async
values again, quietly, as Back does: its HTML was rendered before the save. This
covers a save sent once the navigation code runs, which is at idle or at the
first press on a link. Apps that fetch nothing ahead build without this code.

Back to the page the visit began on needs no request either. Its document held
the only copy of it, so the first page navigated to fetches it first at idle,
under the idle trigger's network rule and the page's budget. A click made while it
is still arriving does not cancel it: it is low priority, and every page until then
would ask for it again. A page whose own document was over the size a guess
may read is not fetched, since it would only be thrown away. It is kept for
Back past the 30 s, until a write; the write's answer fetches it again. Shown by
Back after that time, it loads its async values again quietly, as any page Back
returns to does.

A page that keeps state across a navigation lists the small modules its swap
needs (`shared-swap`, `kept-swap`; the same files for every page). A guess
fetches them too, once and at low priority, so a press on a page fetched ahead
waits for nothing. A page without such state lists none and fetches none.

Fetching ahead never competes with a press. The code of pages guessed ahead
is asked for at low priority: all at once when the server has started any answer
of this page's within 100 ms, since the browser then empties its queue before
most presses; else six files at a time, the connections a browser opens to one
HTTP/1.1 server, so an early press finds few guesses ahead of it. A press, a touch or a key stops new guesses for
`FRAGMENT_PRESS_HOLD_MS` (1 s), or until the page a link press asked for is on
screen. Off a link it also drops the pages still arriving, which are guessed
again afterwards. A pressed link's own page and code start at once.

Guessing (the viewport and idle triggers) has one state per tab: paused while
a navigation is on its way, then for each page shown: shown, armed at the
main thread's first idle moment after it (nothing is guessed, and no guess
code runs, in the page's load), and watching once the idle scan ran. A swap, or a navigation cancelled by a click on the page shown or by
Back or Forward to it, arms it again for the page that is shown.

### Kept parts

A part of the page that both pages render alike stays on screen across an in-place navigation, as
it is, including what scripts did to it and the state the reader gave it; the page's own content
inside it is replaced, never morphed. Nothing is authored: the server decides from what it
rendered. A part with state behaves like a layout in Next.js: it keeps its state and its handlers,
and the props the next page passes flow into it.

- When the router's page server renders a component (a child component, or a component an MDX page
  places) that carries no resume records (no state of its own, events, behaviours, element
  handles, branches, async content, lists or DOM updates, except the update that places its
  `{children}` and updates of attributes whose values come from its props alone), it marks the
  component's root element with `data-markless-keep="<hash>"` (`PROTOCOL_KEEP_ATTRIBUTE` in
  `packages/serializer/src/protocol/keep.ts`). The hash covers the component's markup without the
  children the page passed and without the values of those prop-set attributes, so equal hashes are
  equal bytes but for those values.
- A component with state of its own is marked the same way when nothing its state drives can add,
  remove or swap nodes: no branches, async content or behaviours, and lists only over its props (or
  values computed from its props alone). Its events, element handles and DOM updates of text,
  attributes, `class` and `style` are allowed; an update of a field's live value (`value`,
  `checked`, `selected`) or one the compiler does not locate by document order keeps it out. Its
  root also gets `data-markless-instance="<path>"` (`PROTOCOL_KEEP_INSTANCE_ATTRIBUTE`), the
  instance path its graph nodes carry on this page. Its hash leaves out every value its DOM updates
  write and adds the shape of its records without their values, so two different components with
  the same markup never share a hash.
- Each element carrying a value that differs between pages gets `data-markless-vary="<names>"`
  (`PROTOCOL_VARY_ATTRIBUTE`), the space-separated attribute names: those a prop sets; for a part
  with state, those any DOM update writes, `m:on` on an element hosting an event (the event's place
  in the page's event list differs between pages), and `#text` (`PROTOCOL_VARY_TEXT`) where an
  update writes the element's own text. A site header whose nav links set `data-active` from a
  `path` prop is kept on every route that renders it; only `data-active` differs.
- When those children are the whole content of one element of the component, that element gets
  `data-markless-own` (`PROTOCOL_OWN_ATTRIBUTE`). Children placed any other way leave the page's
  content in the hash, so the part is only kept on pages that render it identically.
- A part under 512 characters of markup (without the page's children) is not marked, and a part
  inside a kept part loses its own mark: a small part saves less than its mark costs.
- In the swap, an element whose keep hash matches the next page's element at the same place stays;
  each element in it with a vary mark takes the next page's value of exactly what it names (an
  attribute set, or removed when the next page leaves it out; `#text` the element's own text, run by
  run between its child elements), pairing the marked elements of both sides in document order, and
  each of its outermost own elements takes the next page's children, as new nodes. No other
  attribute, text or node of the kept element changes, so focus, an attribute a script set, a
  native `<details>` the reader opened and a running transition survive. If the two sides hold a
  different number of own elements or of marked elements, the element is morphed as before. Vary
  marks inside an own element belong to the page's content and are not paired.
- A part with state also stays only when its elements and comments, outside its own elements, are
  the same tags in the same order as the next page's (a script or its state may have changed them
  since it was served); otherwise it is morphed and starts from the next page's state.
- The kept part's instance carries over: the swap keeps its nodes, and the next page's runtime
  adopts its live state. Before the next page shows, the router reads the live value of each of
  the part's own `state()` cells (not its props or the callbacks its parent passed) from the leaving
  page's runtime, under the leaving instance path, and decides each one as if the next page's props
  had reached the live part: a value both pages serve alike keeps its live value, and a value the
  two pages serve differently (a widget field the part's props set, like a tree item's `open`)
  takes the next page's; for a plain object this holds field by field. The values that differ
  from what the next page serves are written, off screen, into a graph of the next page, which
  paints the texts and attributes that read them, computed values included, before the vary marks
  copy them onto the kept nodes. The container then starts the next page's runtime from those
  values (the live values every runtime tier reads before the served ones), under the next page's
  instance path. A part whose leaving page never resumed holds no live state, and takes the next
  page's values through its vary marks alone.
- Why this instead of keeping the old runtime: an instance is its graph cells, its nodes and its
  compiled handlers, which hold nothing of their own and read the graph. Keeping the leaving
  page's runtime alive would put two runtimes, two graphs and two event routes over one container;
  handing the live values to the next page's runtime, with the nodes kept, needs one module the
  navigation loads only when a kept part with state is on the page, and nothing at load. A cell
  that keeps its live value hands over the same object, not a copy.
- A full reload starts every part from what the server renders.
- Marks are attributes, so they move no element or comment index the resume payload counts.
- Not yet: parts whose state drives branches, async content, behaviours or lists, and leaving kept
  markup out of the navigation fetch.

`navigate(href, { replace, scroll })` from `@markless/router` navigates from
code exactly as a click on `<Link href={href} replace scroll>` does: a page of
the app swaps in place, and anything the router cannot take (a path that names
no page, another origin, a call before the router has started) loads as a
document. The address shown reads its page again. `replace` replaces the
current history entry; `scroll: false` keeps the scroll position. It returns a
promise that resolves once the new page is in place; a navigation that loads a
new document leaves the page, so its promise never settles. It runs in the
browser only and throws `MARKLESS_ROUTER_NAVIGATE_SERVER` on the server.

The router package may integrate with an HTTP runtime through an adapter, but
shared route manifesting and request-file parsing must stay runtime-agnostic.
Renderer work must consume Markless compiled `.tsui` artifacts; it must not
reintroduce TSX, client component re-execution, VDOM, or app-authored client/server entry ceremony.
