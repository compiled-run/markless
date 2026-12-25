# agent-chat

**agent-chat is an unofficial web client based on the T3 Code source code. It is not affiliated with, endorsed by or sponsored by T3 Tools Inc.** "T3 Code" and the T3 names, wordmark, logos and icons are trademarks of T3 Tools Inc.; none of them ship in this app (see `vendor/t3code/TRADEMARK.md`).

It is a Markless app that talks to a T3 Code server with T3 Code's own client packages, vendored unchanged:

- `vendor/t3code/packages/{contracts,client-runtime,shared}`: whole, from [pingdotgg/t3code](https://github.com/pingdotgg/t3code) at `7d83e0cad934e53da313b1e4e410695d9706669d`;
- the files of other `@t3tools` packages those reach, found by module graph;
- `vendor/t3code/SOURCE.json`: the commit, the files copied by module graph, and every manifest line changed.

T3 Code is MIT licensed: `vendor/t3code/LICENSE`. Notices for the npm packages the vendored code brings into the browser: `vendor/THIRD-PARTY-NOTICES.md`.

## Layout

- `lib/t3-client.ts`: builds T3's client-runtime connection, atoms and commands in the browser (no Markless state).
- `lib/agent-chat.tsrx`: the one `shared()` state the pages read, written from the client's subscriptions.
- `components/`: the sidebar, timeline and composer. At 768 px and wider they follow T3 Code's desktop markup and Tailwind classes; below that, T3 Code's phone app screens. The timeline rows come from T3's own feed rules (`work-log/thread-feed`).
- `styles/app.css`: Tailwind 4 with T3 Code's theme tokens. `public/fonts/`: Inter (SIL Open Font License, `inter-LICENSE.txt`).
- `pages/`: pairing, home (new thread), a thread, and a new thread for a project.
- `journey/phone-census.ts`: compiles the app for phones with `compileNativeApp` and counts the refusals by cause.
- `journey/phone.json`, `journey/desktop.json`: the phone journey (402x778) and the desktop one (1100x760, the sidebar beside the open thread) in the ladder's step format, for the phones' and the Mac's journeys. `${T3_PAIRING_TOKEN}` stands for a token `t3 pair` mints for the running server and `${RUN}` for a name each run gives its message (`journey/filled.ts` fills both).
- `journey/steps-web.ts`: plays one of them on the web column against the T3 Code server at app.json's origin (`--journey journey/desktop.json --size 1100x760`; the phone's by default).
- `journey/phone-proof.ts`: plays the phone journey on the iOS simulator and the Android emulator through `pnpm --filter @markless/mobile proof`: it writes the filled journey beside the app as `expected.json` with its `flow.yaml` for the run, forwards the server's port to the emulator (`adb reverse`), and removes both files afterwards (`--simulator`, `--avd`, `--port`, `--report`).
- The thread timeline is its own scroll box and follows its end as T3 Code's does: it opens at the end, a thread view that arrives while the reader is within 40 px of the end scrolls it into view, scrolling away stops that, and sending follows again.
- `journey/web.ts`: starts a T3 Code server with the free `devReplay` agent and drives this app and T3's own web app side by side.
- `journey/changes.ts`, `git.ts`, `keys.ts`, `terminal.ts`, `projects.ts`, `worktrees.ts`: one area each, against a server and throwaway folders of their own.

## Run

```sh
pnpm --dir apps/agent-chat run vendor        # re-copy from ~/src/t3code-v0.1.17 at the pinned commit, then pnpm install
AGENT_CHAT_SERVER=http://127.0.0.1:3773 pnpm --dir apps/agent-chat dev
node apps/agent-chat/journey/web.ts --runs 3
```

The dev server proxies `/api`, `/.well-known/t3` and `/ws` to `AGENT_CHAT_SERVER` with Vite's `server.proxy`, so the browser reaches the server same-origin and signs in with the server's browser-session cookie.
