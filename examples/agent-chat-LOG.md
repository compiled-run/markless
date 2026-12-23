# agent-chat: log of the T3 Code port

The app is in `apps/agent-chat`: an unofficial Markless client that talks to a T3 Code server with T3 Code's own client packages, vendored.
T3's names, logos and icons stay out of it (`apps/agent-chat/vendor/t3code/TRADEMARK.md`).

## State, 22 December 2026

| | |
|---|---|
| Vendored T3 Code | `bc3d09328` (6 December); v0.1.17 (`7d83e0cad`) is next |
| Markless | `origin/integration/ready` at `9ed31dbe8`, from source |
| Works | pairing, projects and threads, starting a thread, a streaming answer, follow-ups |
| Missing | approvals, questions, stop, diffs, git, terminals, files, settings, search beyond titles, notifications, keyboard |

## How to run

```sh
AGENT_CHAT_SERVER=http://127.0.0.1:3773 pnpm --dir apps/agent-chat dev
node apps/agent-chat/journey/web.ts      # starts its own T3 server with the free replay agent; needs ~/src/t3code at the vendored commit
# The step journeys need a running T3 server on port 3773 with replay threads named "Showcase" and "Command output":
node apps/agent-chat/journey/steps-web.ts --t3 ~/src/t3code --base <its base dir> --home <its home>
node apps/agent-chat/journey/steps-web.ts --journey journey/desktop.json --size 1100x760 --t3 ~/src/t3code --base <base> --home <home>
```

## Iterations

1. Merged `origin/integration/ready` (308 commits). Only `pnpm-lock.yaml` conflicted. The router now writes its route types under
   `.output`, so `tsconfig.json` names them there. No component had to change; it type-checked and built at once.
2. The journeys still looked for raw markdown (`` `clamp` ``, `## Done`), from before messages rendered it. They now check the rendered text.
3. The first press of Pair was lost on a dev server without a cache; see below.

## What it taught about Markless

### The first press can be lost on a dev server without a cache

A package first imported by a handler is unknown to Vite until that handler runs. Vite then prepares it and reloads the page, and
what the visitor typed and pressed is gone. Nothing on the page says so. With `vp dev --force`, pressing Pair lost the press 5 times
of 5. Naming the entries (`optimizeDeps.entries`) and, while Markless is served from source, the router's own three packages fixed
it: 3 of 3 worked. An installed Markless already prepares its own packages (`packages/bundler/src/optimized-deps.ts`); an app's own
packages are not covered. Markless knows every handler's imports at start, so it could name them to Vite itself.

The place that works around it: `optimizeDeps` in `apps/agent-chat/vite.config.ts`.

Neutral example: a page with `<button onClick={async () => { const { format } = await import('./uses-a-package.ts'); label = format(); }}>`
in a new app, first press after `vp dev --force`. Not built yet.

### A list inside a new row stayed empty until the visitor pressed something (fixed on this branch)

When `onIdle` or `attach` starts a page, Markless leaves the code that builds rows until the visitor acts. A write wakes the list it
changes, but a list inside the row that write adds is wired afterwards, and nothing woke it: the row showed, its inner list did not, in
dev and in production builds, with no error. A press fills it. Any page whose data arrives by itself is exposed; here it left replies
without their text when a thread was opened by its address.

Neutral example and test: `packages/vitest-browser/browser/on-idle/idle-nested-list.tsrx`. Fix: `packages/web/src/resume-keyed-repeats.ts`,
where a list in a row the browser just built no longer waits. Released 0.25.0 was not tried.

### A const worked out in the component is missing inside attach

`const gap = Number(url.searchParams.get('gap'))` in the component body, read inside `attach={() => ...}`: it builds without a word and
throws `ReferenceError: gap is not defined` in the browser. It should work or be refused. Seen on a small page, not yet reduced further,
and not compared with `fix/attach-reads-props`.

### A warning to settle

`components/Composer.tsrx`: `MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED`, because `@if (!inThread)` holds a `@for` over a constant list.
`inThread` never changes on a page, so nothing breaks today.

## Seen once, not explained

On 22 December, one press of Pair showed "Pairing: paired" and stayed on the page for 20 s. It came before the fix above and has not been seen since.
