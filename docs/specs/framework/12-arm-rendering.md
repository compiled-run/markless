# 12. Arm Rendering: Update Escalation Ladder, Arm-Relative Coordinates, Out-of-Order Streaming

Status: Ratified and implemented. Checked against main on 2026-11-10 (b79a5bab0);
the arm-expression rule under "Arms picked by index" on 2026-12-15.
Ratified with owner: 2026-07-07; D8 ratified 2026-07-08 and revised 2026-10-25,
2026-11-04 and 2026-11-06. The ladder, arm-relative records, streaming and
client navigation have landed; the async error and
refresh model in D8 landed in #540 (2026-11-09), with #257 (refreshes keep
content), #397 (reads after an await join the key), #510 (an `@try` in a row
added after load) and #586 (a `@try` whose code loads after a click).
Unresolved work is listed under "Open items" at the end.

## D1. The update escalation ladder

The compiler always selects the SMALLEST update tier it can statically prove.
Range replacement is the last resort, never the default.

| Tier | Mechanism                                        | Component execution | Used for                                |
| ---- | ------------------------------------------------ | ------------------- | --------------------------------------- |
| 1    | value slots (text/attribute graph subscriptions) | no                  | most state changes                      |
| 2    | keyed row ops                                    | no                  | repeat mutations                        |
| 3    | branch range flips (static parts + slots)        | no                  | @if/@switch, incl. inside arms          |
| 4    | arm commit (`commitArm`)                         | YES                 | transitions: mount, async settle, error |
| 5    | route swap                                       | YES                 | tier 4 at page scale                    |

Steady-state interactions run at the vanilla-JS floor (the tiers ARE the
textContent/replaceChildren calls a hand-writer would make, selected at
compile time). Component execution is paid exactly once per appearance of
content. The destructive edge of range replacement is confined to moments
where destruction is semantically meaningless; `commitArm` captures/restores
focus and scroll.

Doctrine note: executing components during a tier-4/5 render is INITIAL
render happening in the browser, which the unified render/resume model allows.
The resume model forbids re-executing components over existing server HTML; it
does not forbid rendering new content client-side.

### Arms picked by index

A two-arm `@if` is picked by the truthiness of its test, and a `@switch` whose
case tests are all literals is picked by comparing the discriminant's value with
`armTests` (the literal per arm, `null` for `@default`). Two shapes are picked by
INDEX instead: an `@if … @else if … @else` chain, and a `@switch` whose case
tests are not all literals (`@switch (true) { @case charge > 50: … }`). For
these the compiler mints one synthetic computed that asks the tests in order
and answers the arm index (`(a) ? 0 : (b) ? 1 : 2`, or `(v) === (t0) ? 0 : …`
ending in the `@default` arm's index, or one past the last arm when there is
none); the site's `armTests` lists every arm's index, so the same picker the
literal `@switch` uses selects by it. A chain with no final `@else` ends in an
empty arm the computed answers when every test fails. The site records the
index expression as `armIndexSource`, which the SSR module, the browser
prerender evaluator, and row templates evaluate wherever they would otherwise
evaluate the authored test text. Both shapes stay in tier 3: the flip rebuilds
the chosen arm from compiled markup and never escalates for the chain itself.

An expression an arm shows runs only while that arm is shown: on the server
render, at resume and after a flip. A value the compiler lifts into a computed
(a call or operator over graph values, as text, an attribute, a component prop
or a `@for` collection) carries every enclosing `@if`/`@switch` test as a guard
and answers `undefined` while a test does not hold; a `@try` block that waits on
it settles on that answer instead of running the arm's code. One exception: a
value that reads no async value is not guarded by a test that reads one, so it
stays a plain-state value; it cannot fail on the async test's input because it
does not read it.

## D2. Escalation is never silent

If tier 3 cannot handle a flip (e.g. the @if contains a component), the
compiler escalates AND emits a diagnostic with a restructure suggestion
(`MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER`, a warning naming the component it
runs); the flip still replaces only the `@if`'s own range. The
sharp edge (a toggle wiping sibling DOM state) may only exist where a
diagnostic already said so. Silent failure is a defect class.

A test that names a `const` of the component body holding no state or prop
(`level >= bossLevel`), or that calls a function declared there, carries that
definition, so it follows the state beside it or inside the function. A `const`
over state or a prop is left as written.

An `@if` or `@switch` whose test reads only its component's props is the caller's
to change, so what ships depends on the callers. Two reads of props do not count
as that, so their `@if` escalates like one over `state()` whoever calls: an async
computed, whose value a save or a retry reads again, and the query in a page's
`url` when a navigation updates that page in place (routing, "A navigation
updated in place"). Validated by
`packages/compiler/test/page-query-branch-arms.test.ts` and
`packages/router/test/vite/query-in-place.test.ts`.

While every caller passes the deciding props values that never change, the
component ships no flip and no warning. Once the build finds a caller that
changes one, handed on through other components or not, content that cannot be
rebuilt from compiled markup renders in the browser as it does under a test over
state, with the same warning, for every instance of that component, in keyed rows
too. The client builds a second time to learn this, because no module's own
compile knows its callers; a dev server, which cannot know them either, always
takes this path. A value a page derives from its own query and passes to a child
counts as changing when a navigation can change that query in place. The build
still refuses the caller (`MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED`) when the
content is one a test over state refuses. A value off the caller's own `@for` row
item counts like any other: when the item changes under its key, a component that
keeps state stays in its row and flips the arm there, with its elements, typed
text and state (`packages/vitest-browser/browser/row-arm-keeps-state`); one that
keeps no state is built again with the new item. Content that starts a `shared()` widget gives each instance
its own. Validated by `packages/router/test/vite/found-defects/prop-decided-arm.ts`.

The warning sits on the `@if`/`@switch` keyword, so `markless-allow` on the
line above it applies, for an `@if` in an `@try` too. The build prints it;
TypeScript 7.1 shows no Markless warnings yet (`08-deferred-decisions.md`).
Two cases are quiet. The first is content that needs the browser render only for a nested
`@if` or `@switch` and holds no component, `@try` block or dynamic tag at
any depth: nothing in it keeps anything, so there is nothing to start fresh
(`packages/compiler/test/arm-escalation-candidates.test.ts`). The second is a
plain `@if` whose test only asks whether one local is null or
undefined (`x === null`, `x != null`, `!x`, `x`), where the only content
that runs components is the arm shown while the local holds a value and
every one of those components takes a prop that reads it. Those
components cannot render without the value and cannot move outside the
`@if`, and the value coming back is a new one, so there is nothing to keep.
A build prints each warning once, however many times the app's config is
evaluated in the process.

## D3. Arm-relative coordinate spaces

All records inside an async boundary arm (locators, events, behaviors, nested
branch sites) index relative to the boundary's start anchor. Arms become
closed, movable, replaceable, streamable units; the anchor pair is the only
coupling to the page. Enables per-boundary lazy record loading; retires
events-in-arm misalignment and in-arm compose offset arithmetic.

An arm a `@try` block served settled is as live as the page around it: the
events of every `@if` it painted, and of every `@try` nested in it, join the
page's listened events and carry their sync policies on their hosts, so the
first press runs the handler (a `preventDefault()` included). A handler beside
a component in an `@if` nested in another `@if` of the arm is the boundary's
record, since the inner `@if` carries no records of its own.

A keyed `@for` row the browser builds after load (a row added by a write)
registers each `@try` block its component renders the same way a settled arm
registers the blocks nested in it: the block's anchors index the row's own
comments, and the block settles and re-settles on its own like a served one.

A row the browser cannot finish from its markup or from one component (several
components, a component beside a nested `@for`, an `@if` or `@switch` over the row
item whose arm renders a component) is rendered whole, once, when its key first
appears: that is new content, so running its components is allowed, and they
start fresh. From then on it is an ordinary row. Page state it shows, and a plain
`@if` over page state, change in place in served and added rows alike, and nested
lists keep building their own rows. A row the browser could not keep current once
drawn is refused with `MARKLESS_KEYED_REPEAT_ROW_MINT_UNSUPPORTED`; today that is
an `@if` or `@switch` over page state whose arm renders a component beside a
nested `@for` or `@try`, a nested
`@for` with an `@empty` block beside a component, a `@try` showing an async value
its component owns when that component is not the page itself, and a page value that shares its
element with another node or follows a component whose element count is unknown.

A list that can never change draws no row, but its served rows still follow the
page state they show. It ships the row markup that patches them, without the row
component, and warns with `MARKLESS_KEYED_REPEAT_ROW_VALUE_UNPAINTED` when a value
in the row cannot be reached.
Its record is `lazy`: resume leaves the row code, and the
page's render data with it, unloaded until the page writes a value the rows show.
Rows whose `@if` arms hold an event or a behavior are not, because row code wires them.

A row that wraps a component is never rebuilt for a value it shows, since that
would reset the component. It is patched instead, one run of text at a time: all
the text an element holds between two of its elements, or on its own, ships as one
value. The wrapped component bounds a run when it renders exactly one element. A
value beside anything else keeps its old text, because the browser cannot tell the
row's text from its neighbour's, and the build warns with
`MARKLESS_KEYED_REPEAT_ROW_VALUE_UNPAINTED`.

When page state picks an arm of a row's `@if` or `@switch` that renders a component
(`@if (item.id === openId) { <Details /> }`), the browser draws that arm alone and
puts it in place. The rest of the row, its elements and its components' state stay.
The arm's own components start fresh each time it opens, as in any other `@if`.
This holds for rows of a constant list too. When only props decide both the rows and
the arm, the build checks each caller instead: fixed values ship no drawing code, and
a caller passing a value that changes is refused with `MARKLESS_ROW_BRANCH_FLIP_UNSUPPORTED`.

When a field of the row's item changes under its key, the text and attributes that show it are
written in place, whether or not the row's component keeps state, so the row's elements stay and
fields keep typed text (`packages/vitest-browser/browser/row-field-keeps-row`).

A component in the row can copy its props into `shared()` state, as a library's field does. When the
item changes, that state takes the new values, field by field, and the parts that read it write
them in place; what the row itself stored there stays
(`packages/vitest-browser/browser/row-keeps-shared-field`).

The same goes for an arm the row's item picks (`@if (item.open) { ... }`) in a row that
holds a component: when the item changes under its key, the browser draws the new arm alone,
so the components beside it keep their state and fields keep typed text
(`packages/vitest-browser/browser/row-own-if-keeps-row`). An `@if` further down, inside
another one or in a component that keeps no state, is swapped alone too, together with the
handlers and state its content holds
(`packages/vitest-browser/browser/row-inner-if-keeps-row`,
`packages/vitest-browser/browser/row-keeps-typing`). The row is still built again when it
holds an `@try`, or when something else in it changes that the browser cannot write in place.

## D4. Author vocabulary in diagnostics

"Arm", "boundary", "tier", "anchor" are contributor vocabulary. Diagnostics
speak the author's words: "@try block", "@pending content", "this @if
contains <Shell>". Every diagnostic fixture asserts its message text.

## D5. Streaming mechanism

The server flushes the document with each still-pending boundary showing its
@pending arm between its existing comment anchors, and keeps the response
open. When a boundary settles, the server appends to the same stream, always
in this order:

    <template m:arm="boundary:N">settled arm html</template>
    <script type="markless/arm" data-boundary="boundary:N">arm records (arm-relative)</script>
    <script type="markless/state-patch" data-graph-node="...">incremental state patch</script>
    <script>__mArm("boundary:N", [boundaries it depends on])</script>

Two boundaries that show one shared value name the same graph node, so a patch
belongs to the arm records right before it, never to the node alone.

The dependency list is present only when the boundary reads another
boundary's async values; the executor uses it to order reveals (D8).

The template parses inert (the browser builds its DOM without rendering it);
the once-installed executor moves that content into the boundary's anchor
range — the same `commitArm` operation the client tiers use — and the records
register against the fresh DOM. The pending arm is genuinely replaced, not
hidden and kept.

A streamed commit is one fragment move plus record registration, nothing
else. The anchor pair is the only address a boundary has, and it is already
in the document; graph cells are addressed by id, records by anchor plus
arm-relative index. Settled content is therefore live the moment it lands.

Markless has no runtime representation of the document. The DOM is the only
tree; the runtime holds graph state (cells addressed by id) and record
registrations (addressed by anchor and arm-relative index). Streamed content
therefore needs no integration step beyond the fragment move and record
registration above.

## D6. Sequencing and defaults (amended 2026-07-07, owner ruling)

Ordering groups (parallel/sequential/reverse) are a deferred nicety.

STREAMING IS THE DEFAULT SSR POSTURE. Blocking the whole page on every async
boundary defeats @try's purpose; the router server entry streams by default and
blocking render is the explicit opt-out. When scripts run, streaming degrades
gracefully: a buffering proxy delivers one complete document whose inert
templates commit on parse — early paint is lost, correctness never. With
scripting disabled no template commits: a boundary still pending at the first
flush keeps its @pending arm for good, and only boundaries in the shell show
(those whose value item 2 holds, and those settled by the deadline, item 3).
This is a documented limit, not a defect (owner ruling 2026-12-15).

Three-layer opt-in semantics (no configuration creep — structure and timing
decide):

1. Entry: streaming default; `render: 'blocking'`-style option opts out.
2. Boundary: an authored @pending arm IS the boundary's streaming declaration
   (it is the waiting UI). A @try without @pending (if the grammar permits one)
   HOLDS the stream — the structural deferStream equivalent. A value a page-body
   statement sets the response from also HOLDS the stream, whatever arms read
   it (docs/specs/router/routing.md, page `http`). In the browser a @try
   without @pending holds the @try around it the same way: that one keeps what
   it shows until both answers are in. An outer @try that loads nothing itself
   keeps its @pending the same way: the compiler gives it a value that is ready
   at once, so it has something to settle on. One without a @pending shows its
   content at once.
3. Per-request: a first-flush deadline renders fast-settling boundaries inline
   (no pending flash, no template bytes); only boundaries still pending at
   flush time stream out of order. Latency decides, not configuration.
4. A page that wakes while a boundary still streams takes that boundary's
   answers from the stream, one per value it reads, and asks for none of them
   again, also when the `@pending` is in a component from another file. Only a value's first run may take it: a later run has a new input or
   a save behind it, so it runs for real.
5. A `shared()` value is loaded once per request, however many components read
   it: every `@try` that shows it streams its own arm with that one answer. A
   component's own values are loaded per instance. Those of a `shared()` scoped
   to a widget (`scope: 'subtree'`) are loaded once per rendered widget, and its
   root and every part show that one answer.

## D7. Navigation

The router routes CLIENT-SIDE: dispatchRouteUpdate -> the route renderer
renders the destination in the browser -> boundaries settle via commitArm,
under the navigation hold in D8. The Link
component owns SPA navigation; Back and Forward are client navigations too.
A plain anchor to a path is a document load. The one plain-anchor case the
router takes is a hash change toward a `#/...` route path in a hash-routed
app; any other hash change is an in-page jump and stays with the browser.

## D8. Deadline-gated pending (ratified 2026-07-08, owner)

`@try` / `@pending` / `@catch` is the ONLY async status vocabulary. There is
no property-style status surface: no `navigation.pending`, no `model.pending`,
no compiler lowering of status reads in templates (rejected by owner
2026-07-08). Anything an author wants to show about async progress is
expressed structurally in an arm.

@pending shows only when the wait is genuinely long, under one uniform rule
across all three cases:

- First load: the server's first-flush deadline renders fast-settling
  boundaries inline; only genuinely slow boundaries flush @pending and stream.
- Navigation: the outgoing page stays live and interactive until the
  destination settles or the client deadline passes; past the deadline the
  destination's @pending shows.
- Re-settle (mutation refresh, recompute; revised 2026-10-25, owner, on the
  async-refresh proof): the boundary keeps its last settled content
  (snapshots are versioned with status, so the prior value is always
  addressable) and every element whose binding reads a refreshing async
  value carries `aria-busy="true"` from the moment that value's refresh
  starts. A binding is a text or attribute update, a prop a child component
  shows, or a keyed list (its parent element is marked); it reads the value
  directly or through sync computeds, which the compiler records per
  boundary (per-element marks, 2026-11-04). Elements that read only sync state are never marked,
  even inside the block. Two async values in one block mark their own
  elements; a value that settles while another is still running clears its
  own marks, and the last one clears with the commit that shows it. `@pending`
  never replaces the held content, however long the refresh takes (revised
  2026-11-11, owner, on the async-dx research check: swapping shown content
  for `@pending` loses scroll position, focus, the caret and typed input, so
  keeping it wins; the 5000 ms stall threshold is removed). A refresh that
  fails keeps the content and opens `@catch` after it, as below. An author who
  wants a cue for a long refresh styles it from `aria-busy`, for example a
  CSS transition delay on the busy style. A refreshing value no arm record
  binds (bare text at the block's top level, an arm that registered no
  records, a `@catch` arm reading only the error) falls back to the block's
  host: its parent element when the block is that element's only content,
  otherwise each top-level element of the shown arm. That fallback is decided
  at runtime because a component whose root is the boundary cannot see its
  parent at build time. Client-rendered, server-rendered and resumed
  boundaries follow the same rule. Starting over from `@pending` on a new
  subject is the author's choice, made by keying a one-row list by that
  subject, which mounts a new block whose first load shows `@pending`. Live regions inside a busy
  boundary can be silenced by NVDA with Firefox, so announcements belong in a
  status element outside the boundary.
- Quiet re-settle (2026-11-06, async-error-states, submit-quiet-design.md
  Q2; rule changed 2026-11-11, owner, research UC4, UC6, UC37 and UC38): a
  refresh is loud by default, and quiet only when a repeating timer started
  it. Loud means the busy mark above and the announcement
  (`refresh-announcer.ts`). So a click, a socket or `EventSource` message, a
  `window` listener (a keyboard shortcut), a one-off `setTimeout` (a
  debounced search), a write an attach makes, and a promise continuation all
  start loud refreshes. Quiet means a `setInterval` callback written in a
  `.tsui` handler, callback prop or attach: the compiler sees the call
  through the analyzer (`setInterval`, `window.setInterval`,
  `globalThis.setInterval` or `self.setInterval`, when the module binds none
  of those names itself) and passes the tick through
  `marklessRepeatingTimer` (`@markless/web/fns/repeating-timer`), which
  marks the tick's synchronous run quiet, ending when that run returns or
  throws, never held by a promise the tick returns: a hung request in a tick
  must not keep the page quiet. A callback prop the tick calls in that run
  keeps the turn once its code has loaded, through its own awaits. So the
  quiet poll is a tick that changes state directly and lets the async value
  do the fetch; a tick that writes after its own `await` is loud. A save
  sent while a poll runs is still marked from the send and announced (the
  save hold below). An answer that lands carries its own quietness to the values that
  read it, so a poll's refresh is quiet all the way down a chain and a
  click's is loud all the way down, whatever turn is open when it lands. A
  quiet refresh still swaps in the new content the moment it lands, and a
  quiet refresh that rejects still follows the failed-refresh rule below
  (the kept content stays, the `@catch` arm opens right after it) and still
  announces, because a silent failure is worse than an unexpected one. A
  first load is never marked or announced, whoever started it: it has no
  shown content to mark. Limits: a `setInterval` in a plain `.ts` module or
  a library is not lowered, so its poll is loud; a poll written as a chain
  of `setTimeout` calls is loud, because each call is a one-off timer; and
  JavaScript carries no context across an `await`, so while a callback prop
  a tick called is still waiting on its own `await`, a write from an
  unrelated listener in that window is quiet too.
- Refresh after a save (2026-11-11, owner): when an event handler's write
  succeeds, every async value the page shows inside a `@try`, and every
  async value those read through sync computeds or other async values,
  re-asks with its current key, with no author code: no refresh or
  invalidate call, no action API, no status read. A write is a `fetch` the
  page sends to its own origin with a method other than `GET`, `HEAD` or
  `OPTIONS`, while at least one dispatch Markless runs for an authored
  handler is in flight; listeners added with `addEventListener` and other
  libraries' handlers are not such dispatches. It succeeds when its
  response is `ok`. Writes are never aborted, and latest-wins never applies
  to them. The refresh runs once, after every write in flight has settled
  and every dispatch known to have sent one of them has ended (2026-11-11,
  PM: a write sent in a dispatch's own synchronous run, before its first
  `await` or in a callback prop the handler calls there, is that
  dispatch's; a write sent after an `await` is no dispatch's, so its
  refresh waits for none). A dispatch that is merely running when a write
  is sent, such as one waiting for a dialog, holds nothing; a sender that
  never ends holds its refresh. It is loud: a save the
  person started is the person's change, so readers are marked busy and the
  refresh is announced as in the re-settle rule above. Busy from the send
  (2026-11-11, owner, research UC3, UC4 and UC6): the marks start when the
  write is sent, not when it answers. At that moment every value the
  refresh will re-ask (the same set, writers excluded) is held busy: a
  settled value takes the entry mark a handler writing its key input takes,
  and a value already loading is held as it is; one loading quietly (a
  poll) turns loud, so it is marked from the send too. While any write
  that holds a value is still out, a run of that value that lands (a poll,
  a key the handler changed, the previous save's refresh) is kept, not
  published, and the value stays marked; the refresh's own run supersedes
  it, and the kept answer is published only if the hold ends with nothing
  newer running. The holds end when every write of the round has settled
  and its known senders have ended, as the refresh starts; from then each
  value's mark clears when its own refreshed answer lands. So the mark is
  continuous from the send until that answer, and a second save sent while
  the first one's refresh loads keeps one continuous mark and one
  announcement pair. Holds count their holders: a handler's key write and
  every save holding a value each end their own hold. A hold whose holders
  are gone while a run is in flight is ending: that run's landing ends it
  and says how the saves ended. The content's mark lands with the first
  graph flush after the send, which can be one frame later when that flush
  waits for code still loading (the busy-marking module loads on a page's
  first loud refresh, never at page load).
  Only a known sender's element is marked: the element whose handler sent
  the write in its own synchronous run, set in the same task so it shows in
  the frame after the send. A write sent after an `await` marks the content
  but no control, because the browser cannot name its sender, and its round
  ends when that write has answered and its refresh has landed; the same
  handler saving again is a second round and a second refresh. A `submit`
  dispatch marks no control here; its form holds itself (Form submit
  pending below). Each sending dispatch has its own round: it opens at its
  first write, and again for a write sent in its own run after an earlier
  round of the same dispatch ended. Its control's mark and its `refreshed`
  promise, which the form's hold waits on, end when no value its round
  asked is pending any more, heard in the flush pass that publishes the
  last answer, after the subscriptions that clear the content's marks in
  that pass, so control, form and content clear in one frame; or at once
  when every write in the round failed. A container that unregisters (a
  navigation that removes the page) drops its values from every round, so
  a control in a part that stays is released. Control, form and content
  share `aria-busy` through its owners; an `aria-busy` the author wrote on
  such a control is cleared with it. The lean event path that runs a
  container's first event, before its full runtime loads, opens the same
  dispatch, so a control in a part with no async value of its own is
  marked too. The browser cannot tell a write is coming before it is sent
  (the analyzer has no fact for a `fetch` call site), so a handler that
  awaits something else first is marked from its write, and a handler that
  never writes marks nothing. When every write fails or answers with a
  non-`ok` status, the holds end as the last one settles, before the
  handler's own continuation runs, so a handler that throws on the failure
  reaches `@catch` with nothing marked; a value whose earlier refresh is
  still loading stays marked until that refresh lands. A write whose answer
  sends the page elsewhere ends its round at once and silently (the write
  watch's `'left'` outcome): for a form sent in place, an answer that names
  another page of the site, or a redirect `fetch` followed to one; a
  handler's own request that `fetch` redirected stays on the page. A
  redirect that changes only the query of a page updated in place (routing,
  "A navigation updated in place") stays on the page too: the outcome is read
  after the form has followed the redirect, so the page's values load again
  and the form clears as for an answer that names the page shown. A quiet refresh (a timer, a poll) marks nothing
  on its own. Announcements ride the value marks, one pair per continuous
  busy span: "Updating…" once they have held for the settle deadline (250
  ms), then one closing line a reveal cadence (300 ms) after the last
  clears; a span that ends sooner says only the closing line. That line is
  "Updated", or "Update failed" when a save that held one of the span's
  values failed (a network error, a 4xx or 5xx, whether the handler ignores
  it or throws into `@catch`) or a refreshed answer was rejected: the
  failure travels on the snapshot that ends that value's mark
  (`writeFailed`), so only the blocks whose marks it held can say it, once.
  The announcer counts a busy block by its anchor, so content the block
  re-renders while busy does not end its share; a block whose anchor left
  the page no longer counts. Limits: a save a recipe sends after its
  dispatch ended (the draft-row recipe) marks and reloads nothing; and on a
  server-rendered page, a reader blocked behind an input a failed save
  marked asks its unchanged key once when the input is given back.
  A value no `@try` on the page shows when the
  writes settle, because the `@if` or `@switch` around it is closed, sends
  nothing then: it runs again, on its current key, the next time something
  shows it. The arm opens on `@pending` until that answer lands, never on the
  answer from before the save. Only a value that outlives the arm can owe
  this (one the component around the `@if` keeps, or a `shared()` one): a
  component inside the arm starts fresh each time it opens. The compiler
  knows those arms (`showsKeptAsync`), and only their flip code carries the
  rule (`fns/ask-when-shown.ts`), so other pages pay nothing. A hidden run
  already in flight when the writes settle starts over, as a shown one does.
  Inputs re-ask before
  their readers, so a value keyed by another async value waits for that
  input's answer and runs once. A value that started a run after the writes
  settled (the handler changed its key) is not asked again. A value whose
  run was already in flight when the writes settled starts that run over,
  so an answer requested before the save landed never shows. A value whose
  recipe sent a non-`GET` request in the synchronous start of its latest
  run counts as a writer and is never re-asked by this rule, because that
  would send the write again; and while a dispatch is in flight, that
  request also counts as a write, so the other values refresh. Both hold
  for a read sent as a `POST` (GraphQL, RPC), which is therefore not
  refreshed after a save and, when a handler changes its key, refreshes the
  rest of the page (open item below). A write that fails, rejects, is sent
  outside any dispatch (a timer, a socket message) or to another origin
  refreshes nothing; neither does a write made through `XMLHttpRequest`,
  `sendBeacon`, a WebSocket or a `fetch` reference taken before the page
  wired its async values. A write that never settles holds every later
  refresh on the page until it does; an author bounds it with the request's
  own `signal` (`AbortSignal.timeout`). Every container wired when the
  writes settle refreshes, including one a navigation rendered while a
  write was in flight. A recipe that sends a write after an `await` is not
  attributed: a refresh re-runs it and sends the write again. A write that
  no dispatch can be named for, sent while a refresh that itself came from
  such a write still has a re-asked value loading, is not a new save, so
  such a recipe stops after one extra round (one more write, one more
  refresh). A handler's write sent after an `await` while a known sender's
  refresh loads is a save as any other and refreshes the page; the cost of
  the bound is that one sent after an `await` while a refresh from another
  unnamed write is loading is not refreshed. Authoring
  rule: writes start before a recipe's first `await` or live in handlers;
  in development the runtime warns when a write is sent outside any
  dispatch while a run a refresh started is still loading. No compile-time
  check exists, because the analyzer has no fact for a fetch call site's
  method or for what a recipe reaches across functions. Validated by
  `packages/vitest-browser/browser/mutations-refresh` and the docs recipe
  `async-recipes/mugs.tsui`; the marks from the send by
  `packages/vitest-browser/browser/save-busy`.
  A field the person changed after the save was sent keeps what they typed or
  chose, with its cursor and selection, when the refresh would write its value
  or rebuild the block it is in; the save was sent without that change. Fields
  they did not touch since show the new value. Only a loaded value, or one
  worked out from one, is kept off; what `state()` holds still shows. The
  compiler names the painted value on a bound `value`, `checked` or `selected`
  only when it can be such a value: one from a prop or another file's helper
  counts, as one file cannot tell. A write that names none lands. In a rebuilt block an edit moves to the field with the same `id`, or
  to the only one of the same kind, name and label; among repeated fields, to
  the only one served with the same value. When none is certain, the new field
  shows the new value. Validated by `packages/router/test/vite/typed-stays.test.ts`.
  The save watch starts with the page's full runtime. A handler that a
  compiled closure could run without that runtime therefore starts it anyway
  when both hold: the page, or a component it renders, has an async value,
  and the compiler cannot prove from call reach that the handler sends no
  request. A `fetch`, an imported function, and a value whose functions the
  module does not name all count as sending one. Every other handler keeps
  the closure, and a page with no async value keeps it for all of them.
  Validated by `packages/router/test/vite/found-defects/save-from-arrow.ts`.
- Server reads reload from the page (decided 2026-12-21;
  `docs/specs/framework/11-platform-organization.md`, "Server reads
  before the page is shown"). An async value with no input the browser can
  change, whose code reaches a server module, is never run in the browser.
  Its re-ask (the refresh after a save, a page shown again, a `@catch`
  reset) asks the page's own address instead: one `GET` under
  `/_markless/values` naming the values and the current path and query,
  shared by every such value whose re-ask starts in the same turn. The
  answer holds only those values, in the form the page's payload carries
  them; each settles its value through the same run the browser would have
  made, so the marks, the holds and latest-wins above apply unchanged, and
  an answer to a request sent before the latest save is dropped because
  that save's refresh started a newer run. Nothing is redrawn but what
  reads the values: typed text, open widgets and the scroll position stay.
  An answer from any other address, or an error status, fails the value in
  its `@catch`. When the page's address now redirects (the session ended),
  the values keep what they show and the visitor goes where it points
  (`docs/specs/router/routing.md`, "Navigation"). The request is a read, so it
  is never a save. Validated by
  `packages/router/test/vite/server-boundary.test.ts` ("after a save, a
  server read reloads from the page").
- Matched values during a re-settle (2026-11-04, async-error-states): the
  held content keeps showing pairs that belong together. A binding in the
  arm that reads the refreshing value beside an input of its key shows that
  input as the shown value was fetched with it, and a binding that reads an
  input outside the key updates in place at once (03-state-graph "Values
  shown together never mix"). So a client-settled arm registers update
  records for any binding whose value can change between settles: a sync
  computed or template expression that reads a live input, and an async
  value that reads one beside an async input.
- The clicked control's own text (2026-11-10, owner, UC23): the one place
  values shown together may mix. A pager button labelled
  `Next: page {page} of {rows.count}` shows the new page on the click, next
  to the count it already shows; every other reader of `page` beside `rows`,
  such as a `Page {page} of {rows.count}` line next to the button, stays
  matched until the new rows land. The rule, from compiler facts only: a
  text read whose value is one per-site template expression reaching an
  async value, whose nearest enclosing element in the same component's
  markup (itself included) is a control element (`button`, `select`,
  `option`, `textarea`, `label`, the same set the
  `MARKLESS_ASYNC_INPUT_BESIDE_VALUE` warning treats as showing the user's
  own choice), reads each state that control's own event handlers write as
  written; its other inputs and its async parts read as shown. The compiler
  marks those dependencies `writtenByControl` on the computed record. Not
  covered, so still matched: text a child component renders inside its own
  control (the child cannot see that its callback prop writes the parent's
  state), text in a keyed `@for` row (a row rebuilds from one shown read
  for the whole row), a sync computed read in the text (only the written
  state read directly counts), attributes such as `disabled`, and a
  container with a handler that is not a control element (a `form` or
  `div`). The rule is static, so every control that writes the state shows
  it as written, not only the one clicked. The control stays marked busy
  while its async part refreshes.
- Failed refresh (2026-11-04, async-error-states): a refresh that rejects
  keeps the last good value. The rejected snapshot carries the previous
  settled `value` and the `valueKey` it was fetched for; a first-load failure
  has neither. A boundary showing `@try` content does not replace it: the
  content stays, its busy mark clears, and the `@catch` arm renders right
  after it, inside the same boundary, in a range opened by a runtime comment
  anchor that page-level comment walks skip. A later refresh that fulfills
  commits the `@try` arm over the whole boundary, which removes the `@catch`
  content; one that rejects again replaces only that range. A `@catch` a
  handler's rejection opened is the exception (handler rejection, below). On the first load
  `@catch` is still the only content. Every boundary follows this rule, nested
  or not; a nested boundary's failure is handled by that boundary and never
  reaches an outer `@catch`, because the outer boundary does not read the
  inner one's async values.
  A block decides its status across every async value it reads: one async
  value never stands for the block alone, because a value below a failed link
  keeps its last answer. A chain the block shows (2026-11-29, async-dx Errors
  UC13: one async value fetched from another the same block shows) stays
  matched on a failed link. While the chain refreshes, each link shows its own
  answer as it lands and stays marked until then. When a link fails, `@catch`
  opens after the kept content, and every link above the failed one that
  landed a new answer shows again the answer it had when the block last
  showed every link settled, so no new answer sits beside an old one from the
  same chain. The new answers show once the failed link is asked again (a
  reset or a new key). Not covered: a sync computed or template expression
  over a link and a keyed list of a link's rows (only a text or attribute
  binding that reads the link itself is matched), two
  values in one block that share a key input without one reading the other,
  the same link shown in another block, and a block inside an MDX page's
  island (its route installs the async planes from the state alone).
- Reset: `@catch (error, reset)` binds `reset` to a function an event handler
  in that arm may name or call (`onClick={reset}`, `() => reset()`). The
  compiler lowers it to a call that retries the boundary's async reads with
  their current keys: it lists them upstream first, each with the async values
  it reads, and a rejected value re-runs, or, when it is rejected because an
  async input is, that input re-runs instead. It is
  not a closure over the body, so it survives server render and resume.
  While the retry runs the shown content is held busy under the same rule as
  any refresh. `reset` may also be handed to a child component as a prop
  (`onRetry={reset}` or an inline arrow, through any number of components);
  each lowers to the same retry call. A handler in `@catch` still refuses any
  other body local the browser cannot recompute, including `error`.
- Text beside the error (2026-11-11, async-dx): text in a `@catch` arm that
  joins the error with page state in one run of text, such as
  `<p>{error.message} (attempt {attempt})</p>`, updates in place when the
  state changes, like any other joined text: the element stays and its text
  is rewritten whole. The compiler resolves the error binding by its
  declaration, not its name, and gives that boundary a cell holding the error
  the shown `@catch` renders. The server writes the cell when it renders the
  arm, inline or streamed, as the error's name and message (the same durable
  form a rejected snapshot carries), and every browser commit of the arm
  writes it before the arm's updates subscribe. While a retry runs the
  `@catch` content stays and nothing rewrites the cell, so the text keeps the
  error it shows; the next `@catch` commit writes the new one. A boundary
  whose `@catch` text never joins the error with a graph read gets no cell.
  Unchanged: a handler in `@catch` refuses `error` (rule above), and one
  `{...}` template literal mixing the error with state is still refused at
  build time.
- Handler rejection (2026-11-09, #540): an async event handler inside a
  `@try` whose returned promise rejects fails that block the way a failed
  refresh does: the content stays and the `@catch` arm renders after it. The
  failure reaches only the nearest `@try` around the handler's element, also
  when the handler is a callback prop a child or grandchild calls. Nothing
  rejected among the block's async values, so `reset` clears the `@catch`
  without fetching again. The `@catch` stays until `reset` or the next
  failure: a later refresh of the block's values that fulfills, such as
  the reload after another press's save, updates the kept content and
  leaves the `@catch` open, so a failure is never erased before the person
  saw it. A promise the handler starts but neither returns nor awaits is
  not watched.
- Form submit pending (2026-11-11, owner; extent per the async-dx
  research): while a `submit` handler's returned promise runs, the
  submitted form carries `aria-busy="true"` and the control that submitted
  it (`event.submitter`) carries `aria-disabled="true"`. When the handler's
  dispatch sent a same-origin write that succeeded, the marks and the
  repeat hold below stay until the refresh after a save that write caused
  has landed: they clear in the flush that commits the refreshed content,
  or that commits its failure. When no refresh follows (no write, or every
  write in the round failed) they clear once the promise settles and the
  dispatch ends. Writes that overlap join one refresh round, so the marks
  of every dispatch in that round clear together; a dispatch still running
  when another sends its write is part of that round, so one that never
  ends keeps the round, and its marks, open. A rejection still follows the
  handler-rejection rule above. No author code and no status read: authors
  style `form[aria-busy="true"]`. `disabled` is not used because it drops
  keyboard focus from the pressed control and does not give it back; focus
  stays on the control throughout. `aria-disabled` does not itself block
  activation. A handler that returns no promise marks nothing. Other submit
  controls of the form are not marked.
  - Repeat hold: what a submission carries is read when its dispatch
    reaches the handler, before the handler runs: the value and checked
    state of every control in `form.elements`, all selected options of a
    select, each file's name, size and last-modified time, and the
    submitter element (an image button included; no submitter is its own
    case). A second submit of the form whose record and submitter equal
    those of a submission still held is cancelled before any handler hears
    it, with no message. Any other submit starts at once, because holding
    it back would lose it and replaying it later would read the form after
    the first run may have cleared it. Disabled and unnamed controls take
    part, which errs toward sending. A form-associated custom element's
    value set only through `ElementInternals` is not seen, so a change to it
    alone can be held as a repeat.
  - The hold lives in a module that loads on the first submit whose handler
    returns a promise, never at page load, and starts as soon as it is
    loaded; every later submission is held as its handler returns. A repeat
    pressed before the first hold has started is sent. Closing that needs
    the submit event record to say the handler can return a promise, so the
    hold starts at dispatch, at a download cost on every page; not done.
  - `aria-busy` on an element is true while any owner holds it: a refresh
    showing that element's value, or a submission of that form. Each owner
    clears only its own hold.
  - A submit event record carries `authoredSubmitAriaDisabled` when a
    control that submits its form has an author-written `aria-disabled`
    (static or bound; the analyzer's fact, not a DOM read). Such a form
    then writes `aria-disabled` on none of its controls, so an unbound
    second submit control of that form is not marked either; the form's
    `aria-busy` and the repeat hold still apply.
  - `MARKLESS_ASYNC_ARIA_BUSY_MANAGED` refuses an authored `aria-busy` on a
    form whose own or enclosing `submit` handler can return a promise. A
    form busy for another reason marks it with a class or a `data-`
    attribute.
  - A form inside a shadow root is not marked: the submit event does not
    leave the shadow tree, so it reaches no dispatcher outside it.
- Form sent in place (2026-11-11, owner): a `<form>` with
  no `submit` handler is sent by the runtime without a page load when the
  analyzer and the submit both say it is a same-origin `POST` in this tab.
  The server side is the app's own route (a router `api/` endpoint or any
  same-origin URL); Markless adds no client action API.
  - Analyzer fact: a host `<form>` whose `method` is the string `post` in
    any case, or an expression (decided at submit), inside a `@try` that
    has a `@catch`, with no `submit` handler on it or on an enclosing
    element of the same component, and no spread attribute. It gets a
    `submit` record with no symbols, the sync policy
    `{ when: { type: 'submits-in-place' }, actions: ['preventDefault'] }`
    (served as the event-host code `f`) and `inPlaceSubmit`: `keep` when
    an element in the form has a bound property (a field showing state),
    otherwise `reset`. The `@try` joins the boundaries whose `@catch` takes
    handler failures, so it carries `catchesHandlers` and its own gate. A
    form whose `method` is an expression, or that holds an element with a
    `formmethod` attribute, may also be submitted as a `GET`: its policy
    lists `methods: ['post', 'get']` (code `fg`) and its `GET` is followed
    as below. A form with a spread, or a posting one with no enclosing
    `@try`/`@catch`, gets no record for its `POST`, and the browser submits
    it. A submit
    handler in another component around the form is not seen; that form is
    both sent in place and handed to the handler.
  - Never worse than the browser's own submit: with JavaScript on, the
    page's listeners and the server see what they would see without it.
  - Submit-time check, one self-contained function shared by the boot and
    the runtime (`inPlaceSubmission`, `packages/web/src/inline/sync-policy-core.ts`).
    The policy does not cancel at once: it waits until the event has
    passed every listener (a bubble listener on the window, registered for
    that one event), so every listener on the page runs first and sees
    `defaultPrevented` false. Only if none cancelled it, and the event
    reached the window, is the submit kept from the browser and sent in
    place. A listener that cancels it sends nothing through Markless; one
    that stops it leaves it to the browser. It is kept when the method
    (the submitter's `formmethod`, else the form's) is `post`; the target
    (`formtarget`, else the form's, else a `<base target>`) is empty or
    `_self`; the form's `rel` has no `external`; and the action
    (`formaction`, else the form's) has this page's origin. The form is
    read through `HTMLFormElement.prototype` and `Element.prototype`, since
    a field named `action`, `target`, `method`, `enctype`, `relList`,
    `elements` or `reset` shadows the form's own property. The event
    carries a promise of the kept submission, which the dispatch awaits.
    The check ships as its own inline script only on a page whose records
    hold an in-place form; the boot's sync-policy variants carry only the
    call.
  - First press: the boot marks the kept form `aria-busy` at once, before
    the runtime has loaded. If the runtime or the sender cannot load, the
    browser's own submit runs (`requestSubmit` through the prototype,
    with the submitter), so a form that would have worked natively still
    works. A repeat pressed before the hold module has loaded is sent, as
    for handlers.
  - Send: inside the submit's own dispatch, as a handler's save, so the
    refresh after a save, the form submit pending marks and repeat hold,
    and the handler-rejection rule apply unchanged. The request is the one
    the browser would send: the action URL, `POST`, a body in the chosen
    encoding (`multipart/form-data` as form data with files,
    `application/x-www-form-urlencoded` with each file's name, `text/plain`
    as `name=value` lines; line breaks as CRLF), the submitter's name and
    value, and no referrer under `rel="noreferrer"`. It carries the request
    header `IN_PLACE_REQUEST_HEADER` (`packages/web/src/fns/in-place-headers.ts`).
  - Answer: the generated wrapper of every router `api/` route, after the
    cross-site write check, answers a marked `POST`'s 301, 302 or 303 (a
    `Response`, or h3's `redirect()` answer, which has the same shape)
    whose location resolves to an `http:` or `https:` address with a
    body-less 200 carrying the location in `IN_PLACE_LOCATION_HEADER` and
    every other header (cookies included), `cache-control: no-store` and
    `vary` on the request header; `content-length` and `content-encoding`
    are dropped and the redirect's body is cancelled. Any other method,
    any other location, and a 307 or 308 (which repeats the `POST`) keep
    the redirect. The client follows only an `http:` or `https:` location;
    any other is a failed save in the `@catch`, so no `javascript:` or
    `data:` address runs on the page. So the page a
    redirect names is never rendered and thrown away: a location on this
    page refreshes the shown values; another page of this site is followed
    as a link click (the router swaps it in place); another site loads
    with `location.assign`. A save whose answer leaves the page asks
    nothing on it again. A route the wrapper does not answer (middleware,
    or a same-origin URL outside `api/`) keeps today's behaviour: `fetch`
    follows its redirect and the followed page is rendered once and not
    shown. Any other success keeps the page: the shown values refresh,
    and the form resets (through the prototype) when `inPlaceSubmit` is
    `reset`. A non-`ok` answer rejects into the `@catch` with an `Error`
    whose message is a JSON body's `message`, a `text/plain` body, or the
    status text; a network failure rejects with the browser's error. In
    both the content and typed values stay. The mark changes only how an
    accepted request's redirect is answered, never whether a write is
    accepted.
  - Opt-out without a new word: `rel="external"` on the form, the same
    token that makes the router leave a link to the browser.
  - GET form followed in place (2026-12-15, owner): any other `<form>`
    with no `submit` handler on it or around it, no spread, no `target`,
    no `rel="external"` and no action on another site, whose `method` is
    missing, any written value but `post` or `dialog`, or an expression,
    or that holds an element with a `formmethod` attribute, gets a
    `submit` record with no symbols, `inPlaceSubmit: 'navigate'` and the
    policy `{ when: { type: 'submits-in-place', methods: ['get'] },
    actions: ['preventDefault'] }` (code `g`). It needs no `@try`, makes
    no boundary catch handlers, and loads no sender. The submit-time check
    (`inPlaceNavigation`, `packages/web/src/inline/in-place-navigation.ts`)
    waits for every listener as the POST check does; when the submit is
    then a same-origin `GET` in this tab (`formmethod`, `formtarget` and
    `formaction` first, a `<base target>` counted), it keeps the submit
    from the browser and clicks a link to the action with the form's
    fields as the query, leaving out each field whose value (a file's
    name) is empty and writing line breaks as CRLF. The router takes that
    click as any link: one pushed history entry, the page rendered for the
    new address, Back and Forward rendering the address they return to,
    so the fields show what the address says rather than what the browser
    restored. Without the router the browser loads that address. Its
    `POST` submits stay the browser's. The check ships as its own inline
    script only on a page whose records hold a form with `get` among its
    methods; a page with only `POST` forms carries the POST check alone.
    Without JavaScript the browser's own `GET` submit runs, empty fields
    included.
  - Not covered: a prerendered client-rendered page's boot applies no
    sync policies, so its forms keep the browser's submit; a form inside a
    shadow root is not dispatched; a form whose `@try` is in another
    component file is not seen and stays the browser's. If the page is
    replaced by an in-place navigation after the boot has kept a submit
    but before the dispatch reaches the sender, the submission leaves with
    the page and nothing is sent, as a navigation started right after a
    native submit replaces it.

Fast paths never show pending — testable as a frame-sampled invariant. Once
pending UI shows, it stays a minimum duration (no blink). The client
deadline, min-duration and reveal-cadence constants live in one documented
module (`packages/web/src/pending-timing.ts`: deadline 250 ms, minimum pending
visibility 200 ms, reveal-train cadence 300 ms); the server's first-flush deadline (10 ms) lives with the stream
renderer. The timing state machine is pure and tested under a fake clock
across sweeps of settle times. Reveal choreography is
tier-aware: value-slot commits are layout-safe and commit immediately; range
commits join dependency-ordered reveal trains. A streamed train whose waits are
already over leaves in the next frame, before the browser lays out the rest of a
long page; a background tab draws no frames, so there it leaves from a timer.
All timing behavior is
structural or latency-decided — never per-block configuration. TSUI syntax is
unchanged.

## Open items

Known gaps on main as of 2026-11-11. Each is either being fixed or deferred;
none changes a ruling above.

- Independent blocks settle one after another (being fixed). Two `@try`
  blocks on one page that read unrelated values should reveal together, but
  a fragment render settles them in turn: two 1 s values take about 2 s.
- Reveal ordering groups (deferred, D6). Authors cannot ask for
  parallel/sequential/reverse reveal; streamed reveals follow the
  compiler-known dependency order only.
- Loud vs quiet across awaits (open, D8 "Quiet re-settle"). While a
  callback prop a tick called is still waiting on its own `await`, any write
  in that window that no handler's entry mark covers is quiet. Closing it
  needs the compiler to rewrap each `await`, or a platform async context.
- Async reads inside `@pending` and `@catch` (deferred). The rules above
  cover the `@try` arm's async reads; reading an async value directly in a
  `@pending` or `@catch` arm is not specified.
- Optimistic edits of existing rows (open). Adding a row optimistically is
  quiet, but an optimistic edit of a row already shown (a like, a toggle)
  still marks that row busy while its save runs.
- Mutations (partly specified). Refresh after a save, form submit
  pending and form sent in place are ruled above. Narrowing which values a
  save refreshes is not approved.
- Requests from inside an async value (open, owner, D8 "Refresh after a
  save"). Today a non-`GET` request a recipe sends counts as a write, which
  keeps a recipe that saves (a draft row) from being sent twice, but treats
  a read sent as a `POST` as a save. The alternative, every request inside
  an async value is a read and saves live only in handlers, refreshes
  `POST` reads but re-sends a recipe's save on every refresh.
- Writes after an `await` in a recipe (open, D8 "Refresh after a save").
  Covered by an authoring rule and a development warning only; a compile
  error needs an analyzer fact for fetch call sites and what a recipe
  reaches.
