# The proof harness

On a shared machine, submit rungs to the machine's phone runner instead of booting phones here: see
[`../runner/README.md`](../runner/README.md).

One command runs ladder rungs end to end on both platforms:

```sh
pnpm --filter @markless/mobile proof proofs/03-counter [proofs/01-static-text ...]
```

For each rung folder it compiles `App.tsrx` with `compileNativeComponent()`, builds (or reuses from cache) the iOS app and the
Android APK around the hosts in `src/adapters/`, embeds the payload, installs both on a simulator and an emulator it boots
itself (and shuts down afterwards unless `--keep-devices`), runs the rung's `flow.yaml` with Maestro on each, saves a
screenshot after every step and before every action to `<rung>/screenshots/{ios,android}/`, and checks every step of
`expected.json`.

A styled rung or app page gets its style export from Dragon (`MARKLESS_DRAGON_DIR`). An app's pages export at once, up to one
per worker the machine queue gives (`HEAVY_WORKERS`). Each export is cached under `~/.cache/markless-proof/style-exports` by
a hash of Dragon's commit, `--plan`, every `DRAGON_*` setting but `DRAGON_EXPORT_TRACE`, the system fonts Dragon measures with
(the OS release for macOS, the iOS simulator runtime's build and the Android system image's path, size and time, as the Dragon
checkout's own code picks them), the input file's path and bytes, and every font and image file it names; a Dragon checkout
with uncommitted changes is never cached. A rebuild with nothing changed takes about a second.
It exits 1 unless every rung passes on both platforms; there is no way to run one platform alone.

| What                     | Where                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App id on both platforms | `dev.markless.proof` (`proof-app.ts`); flows say `appId: ${APP_ID}` and the harness sets it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Bytes the shells read    | `markless/payload.json`, `markless/style.json` (optional), `markless-fonts/<sha256>.ttf`, inside the iOS bundle and the APK's assets                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| iOS shell                | `shells/ios/Shell.swift`: a scene delegate that hands the bytes to `MarklessViewController(payload:style:fonts:)`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Android shell            | `shells/android/.../ShellActivity.kt`: a `MarklessActivity` that reads the bytes from assets                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Building                 | iOS: each library target of the host's Swift package (from `swift package describe`) becomes a static module, then `swiftc` links the shell; no Xcode project. Android: `kotlinc`, `d8`, `aapt2`, `zipalign`, `apksigner`; no Gradle. Shell builds are cached under `~/.cache/markless-proof` by the hash of their sources.                                                                                                                                                                                                                                                                                                                                                                                                        |
| Host overrides           | `--ios-host <swift package>`, `--android-host <kotlin src folder>`: prove a host branch before it merges                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Styles                   | A rung whose component has CSS writes `native-style-input.json` and gets Dragon's export at proof time from the Dragon checkout in `MARKLESS_DRAGON_DIR` (default: the runner's own detached worktree at the pin, `~/.cache/markless-proof/dragon/<commit>`, made on first use from the clone in `MARKLESS_DRAGON_REPO`, default `~/dev/open-source/dragon`), which must contain the Dragon commit pinned in `packages/mobile/dragon.json`; fonts come from that checkout, or with `from: "input"` from beside the style input (an app's own font files; for a `.woff` or `.woff2` Dragon's export command writes the decoded sfnt to `dragon-decoded-fonts/<sha256>.ttf` there, so the shells load a plain sfnt), each checked against its `sha256:` id; an app (`pages/`) writes one input per styled page under `native-style-input/`, runs Dragon on each and ships one `markless.native-app-style/0` file (`style-size.json` records its size against the per-page exports) |
| Paths                    | Rungs and the modules they import compile with repo-relative filenames: the scope class hashes the filename, so every checkout builds the same payload                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Devices                  | `--simulator`, `--avd`, `--port` (or `MARKLESS_PROOF_SIMULATOR`, `MARKLESS_PROOF_AVD`, `MARKLESS_PROOF_EMULATOR_PORT`); a missing simulator or AVD is created. Devices already running are reused and left running.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

## On a Mac (Mac Catalyst)

The iOS host also runs in a Mac window, built as a Mac Catalyst app from the same iOS payload and styles:

```sh
MARKLESS_DRAGON_DIR=<Dragon checkout> heavy pnpm --filter @markless/mobile mac build apps/notes --out /tmp/mac
MARKLESS_DRAGON_DIR=<Dragon checkout> heavy pnpm --filter @markless/mobile mac open apps/notes
MARKLESS_DRAGON_DIR=<Dragon checkout> heavy pnpm --filter @markless/mobile mac open src/harness/fixture/mac-hover \
  --shots /tmp/shots --sizes 402x778,1100x760,1800x1000 --hover 150,195 --click 150,195
```

- `build` writes `<out>/<app folder name>.app`, signed ad hoc and runnable with `open`: the same compile as the phone proofs
  (payload, style exports, images and fonts) in the Mac shell, with its own bundle id and the Info.plist entries the app's
  device features need. `open` builds into a temporary folder and opens it.

- The build asks Dragon for plans that reach a Mac (`--plan-reach mac`: 1x and 2x, windows from 320 to 2560 CSS px wide). The
  app style says so in its target's `planReach`, and the host keeps the window inside it.
- On a Mac the host reads `@media` as a fine pointer that hovers (`StyleBands.pointer`). It sends a mouse or trackpad press
  to Dragon's interaction runtime as a mouse (`mouse-down`, `mouse-up`), and the pointer over the page as `move` and `exit`,
  so `:hover` styles show.
- `--shots` has the app draw its own window at each size into the folder, then quit; no screen recording is needed. With
  `--hover` it moves the Mac's mouse to that window point first, and with `--click` it left-clicks there, each drawn again.
  The events are made with AppKit inside the app (`shells/mac/Pointer.swift`) and handed to the mouse methods of the view
  under the point, the one route that reaches UIKit without the window server (sent through the app or the window, they do
  not). A right click and the scroll wheel do not reach UIKit that way either; they need the window server, which needs
  Accessibility permission for the sender.
- `open <app> -- -markless-sweep <out.jsonl> -markless-sweep-from 1100x760,1800x1000` measures live resizing: the window
  grows one point per layout through 60 points and back, 3 times from each size (`-markless-sweep-px`, `-markless-sweep-runs`),
  and each line holds the layout's split (choosing entries, Dragon's plan layout, the resolve, the views) and the time until
  the run loop idles after it, Core Animation's commit included. The budget is 16 ms per resize event.
- An app whose `app.json` origin is the app server port needs that server. `open` serves its `api/` routes while it runs,
  on a port the system picks (the app is built with that origin), so a phone runner on the same Mac keeps its port. A built
  app opened another way has no server.
- `journey <rung or app folder> [--steps <file>] [--size <w>x<h>]` plays a rung's `expected.json` (or `--steps`, a file holding
  `{ "steps": [...] }`) in the Mac app, since Maestro does not drive one: the shell (`MacJourney` in `shells/ios/MacJourney.swift`)
  sizes its window (402x778 by default, the web column's phone), does each step's action and polls its looks for up to 30 s,
  reading the accessibility elements on screen as a UI test does. A tap is a left click with the Mac's own mouse events; typing
  clicks the field and types into it as the keyboard does, a character at a time. It plays `tap`, `type`, `submit`, `erase` and
  `wait`, and checks `visible` (with iOS's `visibleOn`), `absent`, `offScreen`, `hidden`, `disabled`, `order`, `placed`,
  `fields`, `title`, `invalid`, `clearOfWindowControls` (a text beside the window buttons and under none, read with AppKit in
  `shells/mac/WindowButtons.swift`) and the test labels; any other action or look is refused by name before the build. A rung with
  `server: "echo"` has the echo server meanwhile. It prints each step and exits 1 on the first that fails. Opening an app needs a
  logged-in screen.
- An app whose `app.json` has `"mac": { "titlebar": "hiddenInset" }` hides the Mac window's title bar: the content reaches the
  window's top and the window buttons sit over it. Phones ignore it; only the Mac build's payload carries it.
- No CI job runs the Mac build.

## How a flow is checked

`flow.yaml` must be exactly what `renderFlow()` in `proofs/ladder.ts` writes from `expected.json` (regenerate with
`node packages/mobile/proofs/write-flows.ts`); the harness refuses a flow that drifted, so the flow's checks are the
rung's expected texts, including `order` and `fields`. `flowSteps()` gives each step's commands, and the harness runs an
instrumented copy with a `takeScreenshot` after each step and before each action (none before the launch: no app is on
screen yet). A failure is named from Maestro's own record of the run (`commands.json`): the step, its action, the Maestro
command and Maestro's message, plus Maestro's screenshot at the failure.

The two platforms' Maestro runs go one after the other: with an iOS Maestro run beside it, Android's run lost its device
connection in 4 of 8 tries on mini-2 (0 of 3 alone). On a loaded machine (load 20 to 45 on 18 cores) an Android run can still
drop with `device offline` or `Device server died`; that message names a device failure, not a wrong text, and nothing
retries it.

## Proving the harness itself

`fixture/` holds hand-made rungs run against `stub-host/` (`--host stub`), stand-ins with the hosts' entry points and a
screen that ignores the payload except for a per-platform button label:

```sh
pnpm --filter @markless/mobile proof --host stub src/harness/fixture/00-harness                   # passes on both
pnpm --filter @markless/mobile proof --host stub src/harness/fixture/00-harness-wrong-text        # fails on both: expected.json is wrong
pnpm --filter @markless/mobile proof --host stub src/harness/fixture/00-harness-ios-differs       # fails on iOS only, exit 1
pnpm --filter @markless/mobile proof --host stub src/harness/fixture/00-harness-android-differs   # fails on Android only, exit 1
```

## On CI

`.github/workflows/native-proofs.yml` (pull requests into main that change this package, and by hand) runs iOS on a
macOS runner and Android on a Linux runner with KVM, since GitHub's Apple silicon runners cannot run the Android emulator.
Each job runs `--platform <ios|android> --report <dir>`, which exits on its own platform's result but says it is not a
proof; the `verdict` job runs `node src/harness/checks/verdict.ts ios.json android.json`, which fails unless both reports exist,
cover the same rungs and passed every one.

On a pull request push, a Linux job first prints the iOS job's pass key (`node src/harness/ios/proof-key.ts <rungs>`):
each rung bundled as the phone runner bundles it, the iOS host, the rest of `src` but Android's sources and the runner,
the rung folders, `proofs/ladder.ts`, `dragon.json`, the lockfile and the workflow. When an earlier push of the same pull
request passed on iOS with that key, the macOS job does not run and the verdict reads that run's iOS report, naming the
run. A rung that does not build on Linux gives no key, so the job runs. The same split works locally:

```sh
pnpm --filter @markless/mobile proof --platform ios --report /tmp/r proofs/03-counter
pnpm --filter @markless/mobile proof --platform android --report /tmp/r proofs/03-counter
pnpm --filter @markless/mobile proof verdict /tmp/r/ios.json /tmp/r/android.json
```
