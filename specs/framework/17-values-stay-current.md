# Loaded Values Stay Current

Status: Draft for owner review (2026-12-17). The restart rule under "A value still loading" landed in PR #1613. The
core (signal connection, the page's own ask, change version, api writes, Nitro tasks) is built on a draft branch,
and one run for every viewer of a public page on a draft stacked on it; the host-preset rule, the phone note, and a
signal bus for more than one server process are not built. The feature adds no name an author writes.
Evidence: the live-data funnel ledger (rounds one and two, variants 1e and 1g), the reload research note, the
isolation review of the first build (its failing tests are the safety suite) and the design comparison of
17 December 2026, all kept with the task handoff, not in this repository.

## The rule

When the app's data changes, every open page that shows a loaded value receives that value's new answer
before the person next looks at it, and a page whose answers did not change receives nothing. The page
author writes only the load:

```tsrx
const job = computed(async ({ signal }) => loadJob(params.id, signal));
```

There is no counter, no read made only to cause a reload, no refresh call, no timer and no stream code on
the page. A loaded value stays a plain value.

## Who may receive what

**A viewer is only ever sent an answer that a fresh request by that same viewer, for that same page, would
have been given at that moment.** The design makes any other outcome impossible rather than checked:

- The server never runs a load on its own. It only tells open pages that something changed. Each page then
  asks for its loaded values again through an ordinary request of its own: same origin, the browser's current
  cookies, the page's own path. So nothing runs in another viewer's request context, and nothing is shared
  between viewers.
- That request is a request for the page itself (its own path and query, plus one reserved parameter), so the
  browser sends every cookie the page's own request carried, including one scoped to the page's path.
- That request passes every route rule and middleware with the page's own path, and the page's own code
  decides its status, as a document request would. An answer that is not 200 (a redirect, a refusal, an
  error) carries no values, and the page stops following its values.
- Identity is whatever the request carries now. A viewer who signed out, whose session ended on the server,
  or whose role changed, is answered as who they are at the next ask.
- The connection names no page and no identity, so naming one gains nothing, and it is refused to a browser
  on another site exactly as a write is (403). The ask is refused the same way.
- The server keeps nothing for a page beyond its open connection: no answers, no credentials, no loads.
- Cookies the ask's middleware or page sets reach the browser like any response's.

This is the same safety `shared()` has: the value is made inside the viewer's own request, the server keeps
nothing after the response, and the value travels only in that response.

### One run for viewers who cannot differ

A public page with thousands of anonymous viewers would otherwise run its loads once per viewer per write. When
a page's answer cannot depend on who asks, one request produces it and every such viewer receives it, through the
page's own cacheability rather than a second mechanism. An ask is answered from one run when all of these hold,
which is the rule the router's edge cache already uses for whole pages:

- the ask carries no `cookie` and no `authorization`;
- the build shows the page never reads the visitor (no read of `http.request` or `http.locals`), and the run did
  not read either or render a `storage()` value;
- the build shows the page's server code, followed through every import, never reaches the host's request context
  (Nitro's `useRequest()`), through which a load could read any header; a build that has not recorded this shares
  nothing;
- the page's own `cache-control`, as the run committed it, says `public` and neither `private` nor `no-store`,
  and the page sets no cookie;
- the run answered 200.

Such a run reads nothing of the request beyond what its key holds, so sharing it cannot leak an identity or let one
asker decide another's answer.

- **Keyed by origin, address and version.** The key is the version the page heard, then the page's origin as the
  request names it (host and protocol, after any forwarded headers the host applies), path and query, so a forged
  `Host`, `X-Forwarded-Host` or `X-Forwarded-Proto` gets a run of its own that no honest viewer is given.
- **The page's own `vary` is kept.** A shared answer is given only to an ask carrying the same value as the run's
  own request for every header the page's `vary` names beyond `accept-encoding`, `cookie` and `authorization`, and
  `vary: *` shares nothing.
- **Keyed by address and version.** The ask's address carries the version the page heard and the digests it holds
  (below), so after one write every viewer who cannot differ asks for the same address.
- **No stampede.** Asks that arrive while the run is going wait for it. Later asks at the same version take its
  answers for as long as the page's `s-maxage` (else `max-age`) says a shared cache may keep it; a page that states
  no lifetime is shared only while its run is going. A process drops every kept run when it signals a change.
- **A cache in front answers too.** The response keeps the page's own `cache-control` and adds `vary: cookie,
  authorization`, so a shared cache keeps it for asks that carry neither and never hands it to one that does. The
  router's Cloudflare edge cache, which only ever serves requests with neither, keeps such answers.
- **Everyone else asks as themselves,** exactly as above, and is answered `private, no-store` whatever the page,
  its middleware or a route rule's `headers` says: the host's last look at the response makes every answer that is
  not a shared one private. A viewer whose page turns personal mid-session (a cookie appears, someone signs in) is answered as itself
  from its next ask, at the same address.
- **The object holding the connections on Workers** keeps only the sockets and the version, and relays the signal.
  It never runs app code, never makes the shared run and holds no credential: the run is an ordinary request to a
  Worker, answered by the edge cache after the first.

## What the build records

- **Per page:** whether it shows a loaded value, that is an async `computed` read inside a `@try`. This is
  the fact that already decides whether the page loads its async wiring (`view.asyncBoundaries`). A page
  without one gets no code for this feature, no payload field and no header. Its bytes are identical to a
  build without the feature.
- **Per app:** whether any page shows a loaded value. Only then does the app's server answer the changes
  connection and the page asks. An app with no such page builds exactly as before.
- **Per api route:** its method, from its file name (`*.post.ts`).
- **Per Nitro task:** the task files Nitro registers (`tasks/`, or the app's Nitro `tasks` config). The router
  serves each through its own wrapper, as it serves api routes.
- **Narrowing** (draft PR #1671, merged into the fixes branch): what each page read and each write touched, as
  tokens, when every data source a file reaches reports what it reads and writes. A write the build and its data
  sources show touched nothing signals no one; a write that could not say makes every open page ask.

## What counts as a change

A change is server work the framework ran that finished. There is no call for an author to make.

1. An api write: any `api/` route answering a non-`GET`/`HEAD`/`OPTIONS` request with a status below
   400. The router owns the wrapper every api route runs through.
2. A Nitro task (`defineTask`) that finishes without throwing, whether Nitro ran it on its schedule
   (`scheduledTasks`) or something ran it through `runTask`. The router owns the wrapper every task runs
   through, the same way.

A failed or refused write (status 400 and above, a thrown handler, a cross-site write refused with 403)
and a task that throws count as nothing. A write whose file the build lists, and whose data sources reported no
write, touched nothing and counts as nothing. A task run that changed nothing still counts, so each open page
asks once per run. A separate program writing to the database is not supported for now: open pages do not
hear its writes.

## The change version

A version is a time in milliseconds, written in base 36, so versions from any server instance compare. A signal's
version is no earlier than the newest write it covers, rounded up to a quarter of a second, and always later than the
signal before it. A page carries, in its head, the time its render began (less one second where instances share
writes, for clocks that differ), and a digest of each loaded value whose answer had settled when the head went out.
A page asks only when it hears a version later than the one its values were produced at; after an answer, its values
are as new as the version it asked at.

- **More than one instance.** A page produced on one instance and connected to another that heard the same writes
  hears no later version, so it does not ask; no instance needs another's state to stamp a page.
- **The page's own save.** The page already loads its shown values again after its own save (D8, "Refresh
  after a save"). The write's request names the page's connection (a header the save path adds), and a
  signal whose only write was that page's own save is not sent to it. A forged name can only spare the named
  connection one signal.
- **An answer and the page's own load.** An answer to an ask that went out before the page started loading a value
  again itself never replaces that load, and the page forgets that value's digest, so its next ask sends it again.
- **A write that lands while a value is still loading.** See "A value still loading" below.
- **A reconnect.** The connection's first message is the current version; a page produced before it asks.
- **A server restart, or a new instance.** An instance that has heard no write since it started gives its start
  time as its version, since it cannot know of writes before that, so a page produced earlier asks once.

## What runs where

**When the page is idle:** a page that shows loaded values opens one connection (`GET
/_markless/changes`, server-sent events in a browser). A few lines of script the page carries beside its
other wake scripts hold it and make the asks without waking the page: a page whose asks bring nothing new runs
none of its own code.

**After a change:** the server sends every open connection the new version, at most four times a second
(below), with the time `w` over which the asks it causes are spread. Each page that hears a later version than its
own waits a random moment within `w`, then for the page to be idle, and asks: `GET <page path and
query>?_markless_answers=<version>.<held>` (`&` when the page has a query), naming the version it heard and the
digests of the values it shows. Nitro's route-rule cache keeps a page whole by its path, so the ask is marked as a
ranged request, which that cache neither serves nor stores. The router serves that request exactly as it serves the page
(route rules and middleware see the page path, the page's code runs with the same props and `http` object, the
page's status is committed the same way), and then:

- a status other than 200: that status, with its headers and no body;
- otherwise the loaded values whose answer's digest differs from the page's, as payload records, with their
  new digests;
- `204` when none differ, or `{}` when the answer came from one shared run (a shared cache keeps a 200, not a 204).

**On the page:** the script keeps each value's digest. When values arrive it wakes the runtime and hands them
over; a value received for inputs the page still holds replaces the shown answer quietly, as a repeating
timer's refresh does (D8, "Quiet re-settle"). A value the page holds under different inputs (a key the person
changed by hand, a value not shown at render) loads again itself. A value whose answer failed is loaded
again by the page itself. A redirect, a refusal or a missing page (any answer that is
not 200 or 204, other than below) ends following: the page keeps what it shows and closes the connection. A server
error, a timeout or `429`, and an ask that never reached the server, pass: the page asks again after 1 s, 2 s, 4 s up
to 30 s, each with jitter, or at the next signal, whichever comes first. A page navigated in place to another address stops following too.

**A value that includes the time it loaded** (a `loadedAt: new Date()` the load adds) differs on every
ask, so it is sent after every change. Such a field belongs outside the loaded value.

## Hygiene

- **Bursts.** Writes merge into one signal per window, and signals go out on quarter-second boundaries. A window is
  250 ms, or the time a process's open pages need to ask at 250 asks a second (`pages / 250` seconds, at most 30 s),
  whichever is longer; each signal tells the pages to spread their asks over that time. So writes at any rate cost a
  process at most 250 asks a second (333 at the 10,000-connection bound), and each page asks at most once a window.
- **One ask at a time.** On the page, one ask waits or is in flight at a time; signals heard meanwhile make one more
  ask after it, at the newest version.
- **Hidden pages.** A page whose document is hidden closes its connection. When shown again it reconnects
  and asks only if the version moved.
- **A value still loading.** A value loading when its new answer arrives does not keep that load's answer:
  the received answer replaces it (same key), unless the page started that load after the ask went out. A value
  loading when the page is told to load it again starts that load over (`rerun(id, true)` restarts a run in flight,
  PR #1613); it is never skipped. A value still streaming when the head went out has no digest, so the first ask
  after a change sends it once.
- **A page whose own render failed.** A page that went out with a failed value carries an empty version, so it
  asks as soon as it connects.
- **A lost connection.** The browser reconnects after the `retry` the server sent that connection, a random 1 to 5 s,
  so a restart is not met by every page at once; a page whose connection dropped spreads its next ask over at least
  2 s. A connection the browser gave up is reopened after 1 s, 2 s, 4 s, up to 30 s, each with jitter.
- **Bounds, the same on every target.** One person (the cookies and authorization a connection carries) may hold 32
  connections, one client address 1,000 (generous, since a proxy or a carrier's NAT puts many people behind one),
  and a process 10,000; past any, a new connection is answered 503 with `retry-after: 30`. On Workers, the address is
  the one Nitro's Cloudflare entry reads from `cf-connecting-ip`. An ask is an ordinary page request, bounded by
  whatever limits the app sets on its pages.

## What the signal tells

Anyone may open a connection, so anyone learns that some write the app could not describe finished within a given
quarter of a second: never which, how many, by whom, or to what. A write narrowing describes reaches every page as
tokens salted per signal, which only a page holding one recognises, so others learn of it no more than of an
undescribed write. Coarser timing would delay every page's update by the same amount, so this is where it stops.

## Cost

**Worst case for one outside request.** One POST from anywhere, to an api route the build cannot describe, costs one
ask per open page connected to that process, spread over `pages / 250` seconds; before these rules it cost the same
asks within a few milliseconds, and four such POSTs a second cost four asks per page a second. Any number of them now
cost at most 250 asks a second per process. To a route the build describes as touching nothing, it costs nothing.

For signed-in viewers, each write costs one ask per open page: one request and one run of that page's loads
for that viewer. The first build ran one check per distinct cookie too, so the loads run the same number of
times; the ask adds one small request per viewer per write, answered `204` when nothing differs.

A public page's anonymous viewers cost one run per address per write, plus one cheap answer per viewer (or none,
behind a shared cache). Measured on a built Node server with no cache in front, one write, a page whose load makes
nine sequential store reads: at 1,000 viewers 1,002 runs and 628 ms of server processor before, 2 runs (one shared,
one signed-in viewer's own) and 88 ms after; at 10,000 viewers 10,002 runs and 5.6 s before, 2 runs and 0.48 s
after, the last viewer answered at 5.1 s before and 0.49 s after.

## More than one server process

A stated limit for now: each server process signals only the connections it holds, after the writes and tasks
it ran. The only state that would have to cross processes is the signal itself; a bus interface with an
in-memory and a Durable Object implementation is proposed, not built.

## Hosts that cannot hold a connection open

On a host that runs each request as a short function, the changes connection is closed when the function
ends. Nothing breaks: the page reconnects, asks if the version moved, and otherwise its values load again on
the existing rules (its own save, a return from the back/forward cache). Proposed, not built: the build leaves
the connection code out for host presets known to run per-request functions and says so in its output.

## Phones

A phone's script engine has a WebSocket (with the app's cookies) but no `EventSource`, and no page origin,
so a relative address is refused. A phone page would open the same connection as a WebSocket to the
absolute server address from build configuration and ask with a plain `fetch`, and the native host would need
an op that applies a received value to a shown cell (only `reset`, which re-runs failed cells, exists). Not
built in the first step: a phone build of a page with loaded values says, once per build, that those values do
not yet stay current on phones, and the work is recorded in `docs/goals/native-targets-api/`.

## Wire format

The head tag `<meta name="markless-changes" content="…">` holds `{ "v": "<version>", "held": { "<graphNodeId>": "<digest>" } }`,
plus the key `k` and tokens `t` when narrowing knows what the page read.
A digest is 53 bits of a fast string hash of the value's payload form, in base 36. A streamed document whose
values settle after its head ends with a script that hands the opener `{ "v", "page": "<path and query>", "held" }`
for those values and removes itself; the opener takes it only for its own address and version.

Page to server: `GET /_markless/changes?viewer=<id>`; no page, no identity, no data.

Server to page, one JSON object per event: `{ "v": "<version>", "w": <ms> }`, plus, for a narrowed signal, the
previous version `p`, the token key `k`, the salt `s` and the salted tokens `t`. Comment lines every 15 s keep the
connection open through proxies.

The ask: `GET <path and query>?_markless_answers=<version>.<held>` (`&` when the page has a query). `<held>` is the base64url form of
`[["<graphNodeId>", "<digest>"], …]` sorted by name, so equal holdings give equal addresses; `-` stands for no
version or no digests. Its 200 body:

```txt
{ "held": { "<graphNodeId>": "<digest>" }, "values": [{ "graphNodeId", "value" }], "load": ["<graphNodeId>"] }
```

`values` are new answers in payload form; `load` names values whose answer failed, which the page loads again
itself. An answer from one shared run keeps the page's own `cache-control` and adds `vary: cookie,
authorization`; every other answer is `cache-control: private, no-store`.

## Rulings this revises

- D8 "Refresh after a save" (`12-arm-rendering.md`): a write is still the page's own save there; this adds
  writes the page did not make. "No refresh or invalidate call" is kept and widened.
- D8 "Quiet re-settle": a received answer is quiet with no repeating timer. The spec's list of loud
  causes includes a socket or `EventSource` message, while the docs and code make it quiet; this draft
  follows the code.
- `13-resume-cache.md` "Non-goals": cross-tab propagation is a sync-engine tripwire there. This is
  propagation between people and tabs through the server's own answers, with no client cache, no write
  log and no conflict resolution, so it does not trip it.
- `08-deferred-decisions.md`: `revalidate(computed)` stays deferred, and the counter stops being the
  documented way to follow other people's changes. The docs keep a counter only for a Reload button the
  person presses and for data the app's server never hears about.
- `website/pages/concepts/async.mdx`: the rules on what makes a loaded value load again gain "someone else
  changed the data" as a cause.

## Owner decisions open

- What a page does when an ask answers a redirect or a refusal: built as "stop following and keep what it
  shows"; the alternative is a full reload, which runs the page's own guard visibly.
- One run for every anonymous viewer of a page whose own `cache-control` says `public`, under the edge cache's
  rule, with its stated hole: a load that tells anonymous visitors apart through a request context must not say
  `public`. Built on a draft; the alternative is one run per viewer per write.
- Whether a page may learn when writes happen at all: the signal is app-wide, so it tells anyone with a connection
  that some write happened within a quarter of a second (never how many, never which). Narrowing tells pages that
  hold no token nothing more.

## Validation

- A page with no loaded value: no changes tag, no opener, byte-identical output against main.
- The isolation suite on a built server with Nitro's request context on: a guarded page's values reach no one
  the guard turns away; a page that redirects all but the record's owner sends the record to no one else; a
  write by one account never reaches another viewer as that account; a cross-site connection and ask are
  refused; a sign-out, a session ended on the server and a role taken away while connected are answered as such
  at the next ask; an ask whose page now redirects sends no values; the connection carries only opaque versions.
- One run per address and version for asks with no cookie and no authorization on a page that says `public`
  (200 simultaneous asks, one run); a viewer with a cookie or an authorization header at the same address is
  answered from its own run, `private, no-store`; a page that does not say `public`, or reads the visitor, runs
  once per ask; under `wrangler dev`, the edge cache answers later asks with no run.
- The vendor dispatch app with its hand-written stream removed: zero missed changes on the ledger's 19
  changed answers, and the app's own tests passing.
- Runtime: a received value for a value still loading replaces that load; a re-ask of a running load
  restarts it.
