# markless.dev deploy

Run from the docs checkout. Everything happens in a separate deploy tree (`~/wt/markless/site-deploy`, or `MARKLESS_DEPLOY_TREE`); the checkout itself never changes.

| Command | What it does | Measured cost (2026-12-04) |
| --- | --- | --- |
| `node website/scripts/deploy/deploy.mjs go` | snapshot, build, local check; stops there and prints the command to deploy | 92 s (snapshot 3 to 5 s, build 39 to 41 s, check 48 to 51 s); 1.5 to 2.7 s when nothing changed since the last pass |
| `… go --yes-owner-said-deploy` | the same, then upload, preview check, promote | about 92 s + upload 29 s + preview check 42 s + promote 3 s, so about 166 s; about 76 s when the local check is reused |
| `… ready` | snapshot, build, check on this machine; writes `output/deploy-ready.json`; never uploads | 112 s on a busy laptop; 1.4 s unchanged; 13 s when a page is half-written (the build fails early) |
| `… ready --on mini-2` | snapshot here, build and check on the Mac mini, result file copied back | 105 s round trip (send 4 s, build 44 s, check 54 s); 6.7 s unchanged; 134 s the first time on a new clone |
| `… snapshot build check` | the single steps; `--fresh` redoes them even when nothing changed | as above |
| `… check --origin <url>` | the standing check against any address, such as an uploaded preview | 42 s on a preview |
| `… upload --yes-owner-said-deploy`, `… promote <version> --yes-owner-said-deploy` | upload a version; put it live | 29 s; 3 s |

Upload, promote and `go --yes-owner-said-deploy` put things on Cloudflare. Run them only when the owner has said to deploy. Without the flag they refuse.

## Skipping work that is already done

`.deploy/state.json` in the deploy tree records the snapshot's tree hash, plus the tree hash the last successful build (`builtTree`) and the last passing local check (`checkedTree`) covered. If a new snapshot has the same tree hash (no file in `website/`, the lockfile or origin/main changed), the deploy tree is left as it is, and the build and check are skipped with a line saying so. If only the check failed, the next run reuses the build. `--fresh` turns the skipping off.

## What `ready` writes

`output/deploy-ready.json` in the checkout, and one line on stdout (`ready PASS …` or `ready FAIL at <step> on <page>: <error>`). The exit code is 0 for a pass, 1 for a fail and 3 when another run holds the deploy tree.

```json
{ "time": "…", "result": "pass | fail", "snapshot": "<commit>", "snapshotTree": "<tree>", "base": "<origin/main>",
  "checkoutHead": "<HEAD>", "reused": false, "seconds": 99.6, "steps": { "snapshot": 1.3, "build": 44.1, "check": 54.2 },
  "failedStep": "build", "page": "pages/concepts/state.mdx", "error": "<first error line>", "host": "mini-2",
  "log": "<full log on that machine>", "shipSeconds": 4.3, "roundTripSeconds": 104.7 }
```

The fail fields appear only on a fail. The ship and round-trip fields appear only with `--on`. If the mini cannot be reached, the file records a fail at `run on <host>`. Everything else `ready` prints goes to `.deploy/ready.log` in the tree it ran in. A half-written file in the checkout is reported as a fail. A run stopped by a signal, or even by `kill -9`, takes its build, preview server and browsers with it. The mini clone lives at `~/deploy/markless`. The laptop sends it only the snapshot's new objects, as a git pack over ssh: it never pushes to GitHub and never touches `origin`.
