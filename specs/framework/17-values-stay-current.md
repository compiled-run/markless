# Loaded Values Stay Current

Status: Draft for owner review (2026-12-16). The restart rule under "A value still loading" landed in PR #1613. The
core (connection, server check, change counter, api writes, `reportChange`) is built on a draft branch; the channel
between processes, the host-preset rule and the phone note are not built. Names marked **proposed** are not final
until the owner has seen them.
Evidence: the live-data funnel ledger (rounds one and two, variants 1e and 1g) and the reload research note,
both kept with the task handoff, not in this repository.

## The rule

When the app's data changes, every open page that shows a loaded value receives that value's new answer
before the person next looks at it, and a page whose answers did not change receives nothing. The page
author writes only the load:

```tsrx
const job = computed(async ({ signal }) => loadJob(params.id, signal));
```

There is no counter, no read made only to cause a reload, no refresh call, no timer and no stream code on
the page. A loaded value stays a plain value.

## What the build records

- **Per page:** whether it shows a loaded value, that is an async `computed` read inside a `@try`. This is
  the fact that already decides whether the page loads its async wiring (`view.asyncBoundaries`). A page
  without one gets no code for this feature, no payload field and no header. Its bytes are identical to a
  build without the feature.
- **Per app:** whether any page shows a loaded value. Only then does the app's server answer the changes
  connection and count changes. An app with no such page builds exactly as before.
- **Per api route:** its method, from its file name (`*.post.ts`). Every route that is not `GET`, `HEAD`
  or `OPTIONS` reports a change when it answers with a status below 400.
- **Optional, from any tool through a build hook (second step):** "this module reads these named things",
  used to skip checks a named change cannot affect. Markless never knows which tool supplied a fact. When
  no tool supplies facts, every check runs.

## What counts as a change

1. A successful write through the api: any `api/` route answering a non-`GET`/`HEAD`/`OPTIONS` request
   with a status below 400. The router owns the wrapper every api route runs through, so this needs no
   author code.
2. A change the app reports itself, for writers that do not go through the api (a database trigger heard
   through `LISTEN`, a queue worker, a script): one server call, **proposed** `reportChange()`, optionally
   with the names of what changed (`reportChange('jobs')`). Names only narrow which checks run (second
   step); a change with no names checks everything.

A failed or refused write (status 400 and above, a thrown handler, a cross-site write refused with 403)
reports nothing.

## The change counter

Each server process keeps a counter: its own random identity and the number of changes it has heard,
written `<process>.<count>`. A page that shows loaded values carries, in its payload, the counter at the
moment its render started. Every message on the changes connection carries the counter at the moment the
answers in it were produced. An answer produced at count `k` includes every change up to `k`.

The counter is what makes these cases safe:

- **The page's own save.** The page already loads its shown values again after its own save (D8, "Refresh
  after a save"). The write's request names the page's connection (a header the save path adds to
  same-origin writes from a handler on a page with a connection), so the server sends that page no copy of the same answer and records
  that the page holds the answer as of the write.
- **A write that lands while a value is still loading.** See "A value still loading" below.
- **A reconnect.** The page sends the counter it last heard. If no change happened since, nothing is sent.
- **A server restart, or a different process.** The identity differs, so the server checks the page's
  values at once and sends every answer that differs from what the page holds.

## Who is asking

A check runs a load as the person viewing it, never as anyone else, and one person's answer is never sent
to another person. Two viewers share one check only when all of these are equal:

- the page address, path and query;
- the `Cookie` and `Authorization` headers of the connection request;
- every other request header the page could read, when the build shows the page reads `http.request` or
  `http.locals` (the existing per-visitor fact); otherwise only the two headers above;
- what middleware put in `http.locals` for the connection request.

The check runs with the connection request's headers and middleware locals, with the headers that only
describe that request (`accept`, `accept-encoding`, `sec-fetch-*`, `cache-control`, `pragma`,
`last-event-id`, `upgrade`, `sec-websocket-*`) replaced by a page load's. A load that learns who is asking
in another way, such as a global request context a library keeps, is covered because the check runs with
that viewer's own request; it is only never shared when the headers above differ.

## What runs where

**When the page is idle:** a page that shows loaded values opens one connection to the app (`GET
/_markless/changes`, server-sent events in a browser), sending its address, its connection identity and
its counter. A few lines of script the page carries beside its other wake scripts open it without waking
the page: a page whose answers all arrived settled runs none of its own code, and keeps it that way until
an answer arrives (or the connection fails), when the runtime wakes and takes the open connection over. A
page navigation in place moves the connection to the new page.

**After a change:** the server takes each distinct load on screen (above), at most one at a time per load,
and renders that page's loaded values for that viewer in place, through the same code and the same payload
serializer that render the page. It compares each value with the answer the viewer holds and sends only
the values that differ, as payload records. A value the page holds under a different key than the
server's (a key the person changed by hand, a value the server's render did not show) cannot be checked
for that viewer. The page tells: it records each shown value's inputs when it connects, and takes a
received answer only for a value whose inputs are still those; any other value it loads again itself,
quietly. The server's render carries no usable key for this comparison (a served snapshot's key is null),
so the inputs are compared on the page.

**On the page:** a value received for inputs the page still holds replaces the shown answer quietly, as a
repeating timer's refresh does (D8, "Quiet re-settle"), with no request. Readers of it update as for any
other new answer. Answers that arrived before the runtime woke are applied once the page is idle, after its
blocks are wired to show them.

**A value that includes the time it loaded** (a `loadedAt: new Date()` the load adds) differs on every
check, so it is sent after every change. That is correct for a value that uses the time (which tasks are
due), and a cost for one that only displays it; such a field belongs outside the loaded value.

## Hygiene

- **Bursts.** Checks of one load never overlap. The first change starts a check at once; changes heard
  while it runs, or within 250 ms of its start, cause one more check after it. So a single change is shown
  as fast as possible, a burst costs at most four checks a second per load, and 250 ms is about the
  shortest gap at which people read two updates as separate events.
- **Hidden pages.** A page whose document is hidden closes its connection and receives nothing. When shown
  again it reconnects with its counter and receives only what differs. The server keeps what a closed
  connection held for five minutes, so a page returning in that time is compared, not resent.
- **A value still loading.** A value loading when its new answer arrives does not keep that load's answer:
  the received answer replaces it (same key). A value loading when the page is told to load it again starts
  that load over (`rerun(id, true)` restarts a run in flight, PR #1613); it is never skipped.
- **What a page holds.** A page render records the answers it served, by distinct load and count, once they
  have all settled (streamed ones included). A page that connects at that count is compared with that record
  and costs no check, so a page view runs its loads once. A page whose record is missing (another process
  served it, or it was evicted) is sent every answer at the first change, which costs bytes, not requests.
- **A page whose own render failed.** A page that went out with a failed value carries no count, so it is
  checked when it connects and sent its answers. A value still streaming when the head went out carries the
  answer its render produced; an answer that reaches the page before it lands waits for it, then replaces it.
- **A failed check.** When a check fails for a value (the load throws or rejects), the server tells that
  page to load the value again itself; the page's own load then follows the failed-refresh rule (D8): the
  last answer stays and `@catch` opens after it.
- **A lost connection.** The page reconnects after 1 s, then 2 s, 4 s, up to 30 s. How the page says it may
  be out of date while disconnected is an owner question (below); until decided it says nothing.

## More than one server process

Each process hears the changes made through its own api routes. A change made through another process
reaches it only through a channel between processes. The default channel is the process itself. An app
with several processes plugs in one module, **proposed** `router({ changeChannel: './server/change-channel.ts' })`,
whose default export has `send(change)` and `listen(hear)`, backed by whatever the app already shares
(a database `LISTEN`, Redis). An app whose database already announces every write to every process (a
trigger heard in each process through `reportChange()`) needs no channel. Markless names no database and
no client.

## Hosts that cannot hold a connection open

On a host that runs each request as a short function, the changes connection is closed when the function
ends. Nothing breaks: the page reconnects with its counter, is caught up on reconnect, and otherwise its
values load again on the existing rules (its own save, a return from the back/forward cache). Proposed,
not built: the build leaves the connection code out for host presets known to run per-request functions
and says so in its output.

## Phones

A phone's script engine has a WebSocket (with the app's cookies) but no `EventSource`, and no page origin,
so a relative address is refused. A phone page would open the same connection as a WebSocket to the
absolute server address from build configuration, and the native host would need an op that applies a
received value to a shown cell (only `reset`, which re-runs failed cells, exists). Not built in the first
step: a phone build of a page with loaded values says, once per build, that those values do not yet stay
current on phones, and the work is recorded in `docs/goals/native-targets-api/`.

## Wire format

Page to server, once per connection, in the address:
`/_markless/changes?page=<path and query>&viewer=<id>&at=<process>.<count>`.

Server to page, one JSON object per event:

```txt
{ "at": "p1.42" }                                  caught up; nothing differs
{ "at": "p1.43", "values": [{ "graphNodeId", "value" }] }  new answers, each value in payload form
{ "at": "p1.43", "load": ["<graphNodeId>", ...] }  load these again yourself (their check failed)
{ "at": "p1.43", "load": "all" }                   the check threw: load everything shown
```

Comment lines every 15 s keep the connection open through proxies.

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

## Validation

- A page with no loaded value: byte-identical build output against main.
- The vendor dispatch app with its hand-written stream removed: zero missed changes on the ledger's 19
  changed answers, zero requests to viewers whose answer did not change, at least 80% of the ledger's
  variant 1e on each of its rows, and the app's own tests passing.
- Runtime: a received value for a value still loading replaces that load; a re-ask of a running load
  restarts it.
- Server: a check never shares an answer across differing `Cookie` or `Authorization` headers.
