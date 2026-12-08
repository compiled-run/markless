# The phone runner

One runner per machine owns the phones. Workers do not boot simulators or emulators. They submit rungs and read the
results. Do not wrap `wait` or `submit --wait` in `heavy`: the job's chunks need the machine queue's slots
while you wait.

```sh
# From your checkout. The submit compiles the rungs, so it goes through the machine queue; waiting does not.
heavy pnpm --filter @markless/mobile phones submit --affected            # the rungs your change can affect; prints a job id
heavy pnpm --filter @markless/mobile phones submit 03-counter n2-orders  # named rungs
heavy pnpm --filter @markless/mobile phones submit --all                 # the whole ladder
heavy pnpm --filter @markless/mobile phones submit --failed <job>        # each failed rung of <job>, only on the phone it failed on, rebuilt from your checkout
pnpm --filter @markless/mobile phones wait <job>                         # exits 0 only if the job passed
pnpm --filter @markless/mobile phones status                              # the runner's checkout, phones, and jobs not finished yet
pnpm --filter @markless/mobile phones result <job> --copy-screenshots     # report again; copy screenshots into your rung folders
pnpm --filter @markless/mobile phones affected [--base <rev>]             # which rungs, and why, without running them
```

## What happens on `submit`

1. The rungs are compiled **in your checkout**, with your compiler and your `MARKLESS_DRAGON_DIR`. Dragon is the
   style compiler; the variable names its checkout. Unset, the submit uses (and on first use makes) the runner's own
   checkout at the pinned commit, `~/.cache/markless-proof/dragon/<commit>`, so no agent's worktree is needed.
2. The submit writes a bundle under `~/.cache/markless-phones/jobs/<job>/bundle/` (`MARKLESS_PHONES_HOME` moves this
   folder). The bundle holds:
    - each rung's payload, style and fonts;
    - its flow, with the screenshot steps added;
    - its manifest entries;
    - a copy of your hosts (`src/adapters`), shells and conformance vectors.
3. After that the runner never reads your checkout. You can keep editing, switch branches or delete the worktree while
   the job waits.
4. The job is split into chunks: up to 8 rungs on one platform each (`--chunk <n>` changes the size). A free phone of
   that platform takes the next chunk of the oldest short job, one with at most 2 chunks left on that platform (a
   long job's last chunks count). When no short job waits, it takes the oldest job's next chunk. So a 1-rung job no
   longer waits behind a 115-rung one. With two phones of a platform, a job's chunks for that platform run
   on both at once.
5. Each chunk runs through the machine queue (`~/.claude/bin/heavy`, reserving 2 GB; the measured peak was 0.9 GB):
    - it builds or reuses the shell around **your** hosts, cached by source content in `~/.cache/markless-proof`;
    - it runs the hosts' own tests, which are remembered per source set and simulator;
    - then, for each rung, it installs the app and runs the flow with Maestro, the tool that drives the phone through
      each flow. Maestro's driver app is installed once per phone boot, not before every flow.
6. Before a phone takes a chunk, the runner checks that the phone answers (the simulator reads Booted and answers `simctl ui <udid> appearance` within 60 s; the emulator is
   an adb `device` with `sys.boot_completed` 1). A phone that does not answer is restarted first, so a job never starts
   on a dead phone. Idle phones are checked every 30 s as well. A simctl call in a chunk that does not answer in 60 s
   fails that chunk's remaining rungs by name ("the simulator is stuck"), and the runner restarts the simulator.
   A simulator booted longer than a day (its `launchd_sim` age) is restarted before its next chunk too, and the runner
   logs it: after about three days up, each synthesized tap took twice as long or more and double taps failed.
   Before each iOS chunk the runner also quits Xcode's DeviceHub if it runs, logs that, and restarts the simulator. While
   DeviceHub runs it attaches the Mac's keyboard to every booted simulator as a hardware keyboard, so the on-screen
   keyboard stays down after typing and a swipe that follows does not scroll. macOS reopens DeviceHub at login if it was
   open before a restart.
7. A rung whose flow never reached the phone (Maestro exited without recording one command, as with "Device emulator-5570
   was requested, but it is not connected") runs once more. If the phone also stops answering, the runner restarts it
   and runs every failed rung of that chunk once more. The result lists those rungs under "ran again because its phone was
   unreachable"; a rung that fails twice is a failure.

### Reused passes

The submit hashes each rung's bundle on each platform. That covers its flow, its manifest and the bytes its shell
carries, together with that platform's host sources: `src/adapters/<platform>`, `src/harness/shells/<platform>` and
`conformance/`. When an earlier job passed that rung on that platform with the same hash, the job reuses that pass
instead of running the rung again.

The runner files each pass under `~/.cache/markless-phones/passes/<platform>/<hash>.json`, keeping the first job that
passed. The report never hides a reused pass:

- the rung's entry in `result/<platform>.json` carries `reusedFrom: <job>`;
- `result/summary.json` lists it under `reused`;
- `phones result` prints `PASS <rung> <platform> (reused pass from job <job>)`.

So a compiler change that leaves a rung's bytes alone does not run that rung again, and an iOS host change does not run
the Android rungs again. `--no-reuse` runs every rung. `--failed` always runs.

A rung that does not compile fails at `build` on every platform it was asked for, and never reaches a phone. A host whose
own tests fail fails every rung of that chunk at `host-tests`.

## Where results go

`~/.cache/markless-phones/jobs/<job>/`:

| Path                                     | What                                                                                                                                      |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `result/ios.json`, `result/android.json` | The harness's `markless.proof-report/0` reports, in the order you named the rungs. `phones result` and the harness's `verdict` read them. |
| `result/summary.json`                    | Passed or failed, the problems, the job's wall time, and the rungs that ran again.                                                        |
| `screenshots/<rung>/<platform>/`         | A screenshot after each step and before each action, plus Maestro's shot at a failure.                                                    |
| `logs/<chunk>.log`                       | Each chunk's own log: queue waits, host tests, PASS or FAIL per rung with timings.                                                        |
| `bundle/`                                | Exactly what ran.                                                                                                                         |

The runner's log is `~/.cache/markless-phones/daemon.log`, and the phones' states are in `phones.json`.

While no job is running, at most every 6 hours, the runner deletes entries of `~/.cache/markless-proof/{style-exports,android-shell,ios-shell}` unused for 7 days and `runs/` work folders left more than 3 days by a killed run. A cache hit renews its entry's folder time, because macOS updates a file's access time only on the first read after a write. A deleted entry is rebuilt on its next miss: a shell plus host tests took up to 3.5 minutes per platform (iOS 176 s, 2026-12-02).

## Starting and stopping

`submit` starts the runner if none runs, with the default pool: simulator `markless-runner` and AVD
`markless_runner` on console port 5570. To pick the phones yourself:

```sh
pnpm --filter @markless/mobile phones start --ios markless-runner --android markless_runner@5570
pnpm --filter @markless/mobile phones stop            # the phones keep running for the next runner
pnpm --filter @markless/mobile phones stop --phones   # and shut the pool's own phones down
```

The runner runs its own copy of the run code, from the checkout that started it (`phones status` names that checkout, how far behind origin/main it is, and why the runner keeps it there when it does). That copy's harness also builds every job's apps (for example, whether Dragon's engine is linked into the host), so a checkout kept behind main builds them the old way whatever the submitter's tree holds.
The data comes from each job's bundle, so the bundle carries your hosts, shells, flows and payloads. The code that
installs an app and drives Maestro (`src/harness/{ios,android,maestro}.ts`, `src/runner/run-chunk.ts`) is the runner's.
If you changed that code, restart the runner from your checkout before you submit, or run the harness directly as
before (`pnpm --filter @markless/mobile proof ...`).

The runner keeps its own checkout on `origin/main`. Every minute it fetches `origin/main`. When the checkout is behind,
it starts no new job, lets every job already under way finish, and then does three things:

- moves the checkout to `origin/main`;
- runs `pnpm install --frozen-lockfile`;
- hands its phones to a runner started from the new code.

The phones keep running through the handover. A failed install puts the checkout back where it was. The runner never
moves a checkout that is somebody's work: one on a branch other than `main`, one with uncommitted changes, or one with
commits `origin/main` lacks. It logs why it left such a checkout alone.

A rung that fetches (`server: 'echo'` in its `expected.json`) reaches the test's echo server, which the runner serves on
`127.0.0.1:28761` while a chunk holding such a rung runs, and closes after, so a web test or the harness can take the port
between jobs; on Android the chunk forwards that port to the emulator (`adb reverse`).

## Android on another machine

A pool phone written `--android <avd>@<port>@<ssh host>` is an emulator on another machine, the owner's PC, which runs
Android at about 3 minis' worth (four emulators). The runner reaches it through `<ssh host>` from this machine's ssh
config, so no address or key appears on a command line:

```sh
pnpm --filter @markless/mobile phones start --ios markless-runner --ios markless-runner-2 \
  --android markless_runner@5570 --android markless_pc1@5570@pc-phones --android markless_pc2@5572@pc-phones
```

- **Who runs what.** While a remote Android phone is ready or busy, this machine's own Android phone stands by and
  takes no chunk, so the mini keeps its processor for iOS, which only a Mac can run. Results, screenshots, logs,
  reruns and reused passes are written exactly as for a local phone; the chunk's log starts with the remote side's lines.
- **Fallback.** A remote phone whose machine does not answer, or answers "not now", is `away`: paused for games,
  WSL stopped, or a checkout of this runner's commit still being prepared there. A chunk it held goes back to the queue
  whole, and this machine's own Android phone takes it. The runner asks an away phone again every minute.
- **Same code on both ends.** The PC's agent (`pc-agent.ts`) runs `run-chunk.ts` from its own checkout of the runner's
  commit, which must be on a branch of origin, and the job's Dragon at the job's Dragon commit. It prepares both on first
  use, so the first chunk after a runner update falls back to the mini for a few minutes.
- **On the PC** (WSL; files in `pc/`): the phones run as `ghphone`, only through a dedicated sshd on WSL's loopback,
  inside a systemd sandbox (no Windows drives or programs, no other user's files, no LAN; internet for git and pnpm).
  Each mini's key may only run the agent, on that mini's ports. The PC opens a reverse link to each mini
  (`pc-phones-link@<mini>`, as `ghlink`), whose key on the mini may only listen on that mini's loopback port. The
  "Runner pause (game mode)" file `/opt/markless-runner/stop` also pauses the phones: new chunks are refused, and once
  running ones finish, `pc-phones-pause` stops the emulators.

## Which rungs `--affected` picks

The choice comes from the yuku project graph (`packages/analyzer/test-support/project-graph.ts`), the same graph the
pre-commit hook uses to pick unit tests. No text in the code is searched.

| Change                                                                                                                           | Rungs                                |
| -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| A path that is a run-all rule of the graph (lockfile, any `package.json`, tsconfig and similar)                                  | every rung                           |
| Anything under `src/adapters/`, `src/harness/shells/` or `conformance/` (the hosts)                                              | every rung                           |
| A module that the harness or the runner imports, directly or not: compiler, runtime, router, web, serializer, the harness itself | every rung                           |
| A file inside a rung's folder                                                                                                    | that rung                            |
| A module that a rung's `App.tsrx`, pages or `document.tsrx` imports, directly or not                                             | that rung                            |
| `proofs/app.json`                                                                                                                | every rung                           |
| A rung whose imports include one that does not resolve                                                                           | that rung, whenever anything changed |

Changed files are those committed since the merge base with `--base`, plus uncommitted and untracked ones. The default
base is `origin/cw/native-integration` when that branch exists, else `origin/main`.

The graph links `@markless/web`'s inline defer loader to the UI families through a declared dynamic import. Because the
harness reaches web through the router, a change in `@markless/ui` selects every rung.

## Phone facts this runner works around

- An iOS run and an Android run at the same time were stable: 6 of 6 rounds passed with the driver not reinstalled
  (2026-11-18). The older harness runs them one after the other.
- `heavy` stops processes a job leaves behind. So the runner boots phones itself, holding a queue admission only while
  the phone boots, and only each chunk runs inside the queue.
