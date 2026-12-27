

<!-- Source: .ruler/AGENTS.md -->

# Agent Guidance

Agent rules and skills for this repo are generated from `.ruler/` by [Ruler](https://github.com/intellectronica/ruler). Edit sources in `.ruler/` and run `pnpm rules` to sync; never edit generated files directly.

A change known to affect a consuming application must pass that application's checks before it lands; the framework's own suite passing is not sufficient evidence.
Every write-task verify array must include `pnpm run typecheck`, TypeScript 7.1 reading `.tsui` through the content mapper; type red or test red blocks task completion, so never report a write task complete on a tree that does not typecheck or whose tests fail.
Every write-task verify array must also include `pnpm ci:local --affected`, which runs CI's fast jobs with the exact commands from `.github/workflows/ci.yml`: lint, the typecheck and the agent-file check in full, plus the unit tests the yuku module graph selects for the diff from the merge base with origin/main (commits, staged and unstaged edits, untracked files), leaving the selected tests that `scripts/ci/heavy-tests.json` declares (app builds, browser launches) to the PR's unit job unless you pass `--with-heavy`; a config, lockfile, workspace manifest or unclassified change runs every unit test, heavy ones included. The pre-commit hook runs the same selection for the staged change, and skips it when a passing `ci:local` run recorded the exact tree being committed (git's tree hash) and covered the tests the commit selects, so commit straight after a passing `--affected` run on a fully staged tree. Neither is the receipt: the full unit suite and everything heavier (browser, boxes-*, build-scale, perf-guards, benchmark, demo and website boxes, migrate checks) run on GitHub Actions, the pull request's green CI run is the receipt, and no task is reported done before that run is green. Do not sit watching your own CI (`gh pr checks --watch`, `gh run watch`): push, do the next piece of work or send your report, and check the run once when it should be done (a PR CI run takes a median of 13.8 minutes). Run the whole unit suite (`pnpm ci:local --fast`) or a heavy job (`pnpm ci:local --job <id>`) locally only to debug a specific CI failure. `VITEST_MAX_WORKERS=<n>` caps a local unit run's workers. Passing only tests you picked by hand is not verification.
When your PR merges or your task ends, remove your git worktree (`git worktree remove`) and your /tmp scratch, and stop any servers you started.
Before adding a boolean, nullable field, timer or promise that tracks a lifecycle, or another flag beside an existing one, read `docs/rules/one-state.md`.

## One analysis, used everywhere

The yuku analyzer analyzes the whole project once: modules, imports and exports, scopes, bindings, references and the semantic graph. That analysis is the single source of truth. Every later stage (compiler, bundler, router, migrator, editor tooling) consumes those facts and never re-derives them by scanning text, matching regexes or re-parsing its own output. Emit correct output from the facts rather than editing output afterwards. If a stage needs a fact the analysis lacks, add it to the analyzer once so every stage gets it.
Agents: before writing any check, scan, probe or rewrite over code or build output, name the analyzer or build fact that answers it and use that. A regex, string search or ad hoc parse over code is an architecture violation, not a shortcut; if the fact is missing, add it to the analyzer or return blocked.

## Decide at build time

Assume the build knows. Markless compiles the whole app, so before putting a decision, a check, a cost or a registry in the browser, name the build fact that settles it and use that fact. Whether a page uses a feature is such a fact: a page that does not use a feature downloads and runs nothing for it, and its bytes match a build without the feature. Code for an opt-in feature lives in its own chunk, reached only from pages whose analysis shows the feature; the always-loaded runtime and router never reference it.
Do the work at runtime only when deciding at build time is seriously impractical, and say why in the pull request with the evidence. A byte or time cost on pages that do not use the feature is never recorded as an accepted budget change; it is a defect to remove.

## No dependence on Node

Markless does not depend on Node, in apps or at build time. Code in `packages/*/src` imports no `node:` module and uses no Node global (`process`, `Buffer`, `__dirname`).
In the bundler and router, do not read or write the disk yourself: get modules through `this.load` and `this.resolve`, keep build facts in memory or in the bundle, and hand output to Vite with `this.emitFile` and `generateBundle`. `this.fs` is no way out: it is Node's `fs` under another name and throws in Rolldown's browser build. For the rest use web standards (`URL`, `crypto.subtle`, `CompressionStream`) and `pathe` for paths.
Work that only makes a build faster, such as extra processes, threads or a cache on disk, may use the host's own features behind one small host file, and a build without that file gives the same output.
No file is exempt: the ones that still import `node:` are being cleaned now, and a change that touches one finishes it. Tests, scripts and the `create-markless` command may use Node. An experimental Vite or Rolldown API is fine; a deprecated one is not.

## Strict types

Write the type that is true, so that a typo or a wrong field fails the typecheck. In `packages/*/src`:

- No `any`, no `as unknown as`, no `[key: string]: unknown` shape for data whose fields are known. A cast that has to stay says why in one line.
- A value with a known set of values is a union of literals, not `string`. States that exclude each other are a union of shapes, not a set of optional fields.
- `unknown` is for data from outside, checked once where it enters; after that check it has a real type.
- A type another package owns is imported from it: the browser's own `Element` and `Event`, the protocol's records, Yuku's nodes. Never write a second version by hand.

No file is exempt. Before changing code that reads a syntax tree (compiler, analyzer, bundler, router's Vite plugin), read `docs/rules/syntax-trees.md`.

## No library-specific code in the framework

Markless supports JavaScript libraries by handing them an element, a moment and build facts; it never knows a library. No production package imports, names, detects or special-cases a third-party library (three.js, Babylon, Chart.js, MapLibre, GSAP, anime.js, Motion and the like): no check on a package name, and none on a library's classes, methods, file layout or object shapes, in code, diagnostics or specs.
State every mechanism as a build fact any code can satisfy ("this setup's inputs are known at build time", "its result is plain data", "this handler reaches these files"). Before it lands, show it working on two unrelated libraries and on an ordinary app that uses neither.
Work that depends on a file format, such as a texture or mesh encoder, lives in a separate package behind a hook keyed by file type, never by the library that loads the file. Library names belong only in tests, benchmarks, fixtures and docs examples. If a feature cannot be built without knowing the library, return blocked.

## CI discipline

CI exists to catch real defects. Never make a check pass by weakening it: no skipping, deleting, loosening assertions, adding retries, or raising a budget without a measured, stated reason. When a check fails, classify it before touching it (environment or config drift, a regression you introduced, a failure that was already there, or nondeterminism) and fix the root cause; a flaky test gets its nondeterminism fixed (random ports, awaited readiness, no wall-clock races), or is quarantined in `docs/ci-process.md` with an owner and an expiry date.
A unit test that builds an app or launches a browser is declared in scripts/ci/heavy-tests.json; the placement check and the CI unit CPU budget fail otherwise, and raising a budget needs a measured reason.
Never commit with `--no-verify` or bypass `.githooks`. Never push onto a red `main` except the change that makes it green. Before reporting work done, the pull request's CI run on your tree must be green; a local pass of an ad hoc subset is not a receipt. See `docs/ci-process.md`.

Protocol and config facts are imported from their owning package, never restated as literals.
The task packet or active goal card defines scope. Stay inside its named files and preserve unrelated work.
If a required decision is missing from the packet, return blocked; do not improvise.
Crew and GoalBuddy artifact-writing packets/cards must declare `Workflow guidance: <one or more .ruler/skills/*/<file>.md paths>`.
If that declaration is missing, or says `Workflow guidance: none` for a write task, stop before editing and return blocked.
Read-only scout/critique packets may declare `Workflow guidance: none`.
For direct interactive user requests, read `.ruler/skills/markless-implementation/implementation.md` (the base) plus the matching overlay (`compiler.md`, `bundler.md`, `performance.md`, `release.md`), or `.ruler/skills/markless-spec-maintenance/spec.md` for specs.
Merging or pushing to main, pushing any shared branch, or closing a goal requires an explicit owner directive for that specific change set. A prior directive does not carry forward to new commits, follow-up fixes, or "finishing" work. When in doubt, prepare the commit locally and ask.

## Pull request feedback

Opening a PR is not the end of the work. Before calling any PR done, fetch every reviewer finding — human and bot (CodeRabbit) — and adjudicate each one: fix what is valid, reply on the PR with the reason when a finding is stale or wrong, and carry upstream-owned findings into the ledger. A PR with unanswered review feedback is not finished.

Production package folders: `packages/analyzer`, `packages/bundler`, `packages/cli`, `packages/compiler`, `packages/core`, `packages/router`, `packages/runtime`, `packages/serializer`, `packages/vitest-browser`, and `packages/web`.

Write user-facing explanations in clear, concise language without reducing technical precision. Prefer concrete wording over unexplained jargon. Use established domain terminology when it is the most precise choice, and briefly define it when the intended audience may not know it. Preserve material evidence, constraints, tradeoffs, caveats, and uncertainty. Do not rewrite code, identifiers, commands, quoted text, or prescribed formats merely to satisfy this style rule.

Owner-facing decision menus must be skimmable in seconds and written for a reader with none of the goal's context loaded. Lead with one sentence: what is being asked and what you recommend. Surface only the items where the owner's choice genuinely changes the outcome or carries real risk, as a short list — one everyday-language item each stating the choice, the recommendation, and the reason it is right ("because ..."), each item its own paragraph separated by blank lines (no `-`/`*` list markers: markdown renderers collapse list spacing), never a single prose block; batch the rest as "researched defaults" behind a pointer to the note. The full summary must live inside whatever the owner actually sees at decision time: text emitted before an interactive prompt is not displayed, and prompt boxes render literally, so no markdown markup — structure with blank lines and a `Name:` prefix per bullet. When styled text matters more than an interactive menu, deliver the summary as a normal final message (markdown renders there: bold decision names, plain gray prose) and take the choice as a typed reply. No internal shorthand — task IDs, metric nicknames, codes like A1/D2 — without saying what it means in plain words, and no parenthetical asides carrying essential meaning. Generic process words count as jargon too ("baseline", "matrix", "artifact", "cut cards"): say what physically happens instead. If the owner wants depth, they will open the note or ask.

<!-- guessless-integration:begin -->
## Structural claims about JavaScript/TypeScript

Do not assert that you have found *all* call sites, *every* reference, or that a symbol is safe to
delete, unless you can show a guessless receipt for that exact claim. `grep` cannot see re-exports,
aliased imports, `export * from`, or property access through a namespace object, so "all" derived
from a text search is a guess.

To price a completeness claim:

    npx guessless query envelope.json

where `envelope.json` is `{"inputs": [{"path": "...", "source": "..."}], "request": {...}}`. The
answer is a receipt whose `state` is one of:

- `complete` — the result set is exhaustive. This is the only state that licenses the word "all".
- `partial` — plus a named `unresolved` site for every place the engine could not classify. Say the
  answer is partial and name the gaps.
- `refused` — the question was not answered. It supports no claim at all.

If you have no receipt, say which sites you checked instead of saying "all". A qualified answer is
always acceptable; an unpriced "all" is not.
<!-- guessless-integration:end -->

## Code comments

Comments are a last resort: write one only for value a maintainer could not easily get from the code itself (a constraint the code cannot show, a measured landmine, a non-obvious why) — and even then, AT MOST one terse line at the site, never a paragraph. A family-wide constraint gets one line at the top of the file, not a repeat per handler. Doc comments on public props/types (consumer API surface) stay. A source file should carry a handful of comment lines, not dozens. Everything else is noise — delete it on sight when you touch a file.

Never write, and always remove when seen: comments naming task/unit/defect numbers or internal process shorthand (U123, T045, "defect 84", packet/receipt language) — that history lives in the goal board and git, not in source; comments narrating what the next line does; comments justifying a change to a reviewer; restated ruling text. A pin comment in a test may cite the mechanism it pins, in plain words, without process numbers.

## @markless/ui part naming

Any work adding or renaming a part in packages/headless/components follows `packages/headless/components/SPEC.md` (component roles + semantic prefixes, the 3-use-case rule for new roles, capability-naming rules). A name outside the established set is a blocked owner question, never an improvisation.

## @markless/ui DOM access

Family source in packages/headless/components (`*.tsui` and helper `.ts` beside it) reaches other elements only through `element()` handles the family binds. `closest`, `querySelector*`, `matches`, `getElementById`, `getElementsBy*`, `parentElement`/`parentNode`, `children`/`childNodes`, `*ElementChild`, `*ElementSibling` and selector-string lookups are banned there; walks iterate registered handles, never the DOM; `handle.contains(node)` on a family-bound handle is the one allowed predicate. Tests, scenarios and transcripts may query freely. See `packages/headless/components/SPEC.md` "DOM access".

## @markless/ui CSS and recursion

Family CSS defaults (anchor positioning, hidden-until-open, stacking) live in a `<style>` block inside the part's `.tsui` under `@layer markless`, keyed off `ui-*` attributes; JS never builds CSS strings. Nesting families recurse with the same parts (`item` > `content` > `item`), each nesting `item` rooting its own instance — no second root. See `packages/headless/components/SPEC.md` "CSS defaults" and "Recursive composition".

## Website CSS lives with its component

A rule whose subject element is rendered by exactly one component belongs in a `<style>` block inside that component's `.tsui` (its rules reach only that component's elements, never another component's, even in the same file), not in `website/styles/global.css` or `brand.css`. The global stylesheets keep only what one component cannot own: tokens on `:root`/`html`, typography for MDX prose, markup emitted by tooling or generated playground modules, and classes several components share. Before adding a global rule, name the file that renders its subject; if there is one, put the rule there.

## @markless/ui timing

Family source in packages/headless/components never polls frames: no `requestAnimationFrame` retry loops waiting for the DOM to reflect a write the handler just made. That is a runtime defect to witness and fix (the write commits, then focus lands). Hover-intent and long-press `setTimeout`s are behaviour and stay. See `packages/headless/components/SPEC.md` "Timing".



<!-- Source: .ruler/claude.md -->

# Claude Notes

Use the `markless-implementation` skill for implementation work and `markless-spec-maintenance` for spec work; their folders carry the full workflow doctrine.
Command policy is enforced mechanically in `.claude/settings.json`.

<!-- guessless-integration:begin -->
## Structural claims about JavaScript/TypeScript

Do not assert that you have found *all* call sites, *every* reference, or that a symbol is safe to
delete, unless you can show a guessless receipt for that exact claim. `grep` cannot see re-exports,
aliased imports, `export * from`, or property access through a namespace object, so "all" derived
from a text search is a guess.

To price a completeness claim:

    npx guessless query envelope.json

where `envelope.json` is `{"inputs": [{"path": "...", "source": "..."}], "request": {...}}`. The
answer is a receipt whose `state` is one of:

- `complete` — the result set is exhaustive. This is the only state that licenses the word "all".
- `partial` — plus a named `unresolved` site for every place the engine could not classify. Say the
  answer is partial and name the gaps.
- `refused` — the question was not answered. It supports no claim at all.

If you have no receipt, say which sites you checked instead of saying "all". A qualified answer is
always acceptable; an unpriced "all" is not.
<!-- guessless-integration:end -->
