#!/usr/bin/env node
// Structural check for .github/workflows/ci.yml. The workflow is the merge
// gate, and a typo in a `needs:` name or a lane missing from the `test` gate
// turns the gate green while the work never ran, which no test in this repo
// would catch. The workflow is parsed, never pattern-matched: a text scan has
// its own idea of the shape, so it can pass a workflow the parser would reject
// and disagree with itself about what a job's `if:` even says.

import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const workflowPath = resolve(process.argv[2] ?? resolve(repoRoot, '.github/workflows/ci.yml'));
const source = readFileSync(workflowPath, 'utf8');
// The suite-shape invariants below (test/boxes jobs, receipts in the gate, no advisory
// checks, the self-check step) describe ci.yml specifically; other workflows
// get only the universal hygiene rules.
const isCiSuite = workflowPath.endsWith('/ci.yml');

// `yaml` is a workspace dependency of @markless/cli. pnpm's isolated layout
// keeps it out of the root node_modules, so the package that declares it is
// the second resolution base.
const loadYaml = () => {
	for (const base of ['package.json', 'packages/cli/package.json']) {
		try {
			return createRequire(resolve(repoRoot, base))('yaml');
		} catch {
			continue;
		}
	}
	return null;
};

const yaml = loadYaml();
if (yaml === null) {
	console.error(
		`Cannot resolve the \`yaml\` package from ${repoRoot}. Run \`pnpm install\` and try again: this check parses the workflow and has no pattern-matching fallback to degrade to.`,
	);
	process.exit(1);
}

// Jobs that existed before the `test` job was split and are deliberately not
// part of the test gate. `benchmark-guard` is not required: folding a 30-minute
// benchmark into the gate would make every merge wait on it.
const NON_TEST_JOBS = new Set([
	'agent-files',
	'typecheck',
	'changes',
	'benchmark',
	'benchmark-guard',
	// Writes the green markers for the sharded lanes. A cache write is not a
	// check, so a merge must not hang on it.
	'save-lane-markers',
	// Copies a merge-queue run's markers onto main for a push that queue run already tested.
	'carry-queue-markers',
	// Fills the browser caches the lanes restore; each lane installs its own copy on a miss.
	'prepare-playwright',
]);

// Lanes without a content hash; the gate needs them like any other.
const UNHASHED_LANES = new Set(['package-manager-matrix']);

const GATE_JOB = 'test';
const BOX_JOB_PREFIX = 'boxes-';
const LANES_JOB = 'lanes';
const PLAYWRIGHT_JOB = 'prepare-playwright';

// The analyzer receipt set is checked inside the gate, after its result step.
const RECEIPTS_JOB = GATE_JOB;
// A lane names the runner image from its own probe; jobs after the lanes read it from `lanes`.
const IMAGE_KEYS = ['${{ steps.lane.outputs.image_os }}', '${{ needs.lanes.outputs.image_os }}'];
const BROWSER_CACHE_KEYS = IMAGE_KEYS.map((image) => 'playwright-${{ runner.os }}-' + image + '-chromium-webkit-');
const BROWSER_CACHE_KEY = BROWSER_CACHE_KEYS[0];
const LANE_ACTION = './.github/actions/lane-hash';
const LANE_STEP = 'lane';
const LANE_GATE = "steps.lane.outputs.run == 'true'";

// Jobs the gate depends on that are wiring rather than a content-hashed lane.
const GATE_INFRASTRUCTURE = new Set([LANES_JOB]);

// Checks that share their lane's content hash: the lane's marker waits for them, or a re-run skips both.
const LANE_CHECKS = new Map([['unit-budget', 'unit']]);

// Jobs the gate reads `skipped` past: the gate must need each by name, so its failure lands there as `failure`.
const SKIP_CAUSING_JOBS = ['typecheck', LANES_JOB];

// `boxes-music-player` -> `boxes_music_player`: GitHub expressions read `-` as
// subtraction, so lane outputs and probe step ids use underscores.
const slugOf = (jobName) => jobName.replace(/-/g, '_');
const wordEnd = '(?![A-Za-z0-9_])';

const problems = [];
const fail = (message) => problems.push(message);

const asList = (value) => {
	if (value === undefined || value === null) return [];
	if (Array.isArray(value)) return value.map(String);
	return [String(value)];
};

let document;
try {
	document = yaml.parse(source);
} catch (error) {
	console.error(`${workflowPath} is not valid YAML: ${error.message}`);
	process.exit(1);
}
if (typeof document !== 'object' || document === null) {
	console.error(`${workflowPath} does not parse to a workflow document.`);
	process.exit(1);
}
if (typeof document.jobs !== 'object' || document.jobs === null) {
	console.error(`${workflowPath} declares no \`jobs:\` mapping.`);
	process.exit(1);
}

const jobs = document.jobs;
const jobNames = Object.keys(jobs);

if (jobNames.length === 0) fail('The workflow declares no jobs.');
if (document.concurrency === undefined)
	fail('The workflow has no top-level `concurrency` block, so pushes pile up on one ref.');

const needsOf = (name) => asList(jobs[name] && jobs[name].needs);

// The whole job as text, for the checks that ask whether an expression or a
// command appears anywhere inside it.
const jobText = (name) => JSON.stringify(jobs[name]);

const outputsOf = (name) => Object.keys((jobs[name] && jobs[name].outputs) || {});

const stepsOf = (name) => {
	const steps = jobs[name] && jobs[name].steps;
	return Array.isArray(steps) ? steps : [];
};

const usesAction = (step, action) =>
	typeof step === 'object' &&
	step !== null &&
	typeof step.uses === 'string' &&
	step.uses.startsWith(action);

const withOf = (step) => (typeof step.with === 'object' && step.with !== null ? step.with : {});

const pathList = (step) =>
	step === undefined
		? ''
		: String(withOf(step).path ?? '')
				.split('\n')
				.map((line) => line.trim())
				.filter(Boolean)
				.join(', ');

// The job-level `if:` expression, and only that: a step's `if:` answers a
// different question and must never satisfy a check about the job.
const ifOf = (name) => String((jobs[name] && jobs[name].if) ?? '');

// 1. Every `needs:` name has to be a real job, or the run silently skips work.
for (const name of jobNames) {
	for (const dependency of needsOf(name)) {
		if (!jobNames.includes(dependency))
			fail(`Job \`${name}\` needs \`${dependency}\`, which is not a job in this workflow.`);
	}
}

// 2. No cycles: a cycle makes the whole workflow fail to load on GitHub.
const state = new Map();
const walk = (name, trail) => {
	if (state.get(name) === 'done') return;
	if (state.get(name) === 'open') {
		fail(`Job dependency cycle: ${[...trail, name].join(' -> ')}`);
		return;
	}
	state.set(name, 'open');
	for (const dependency of needsOf(name)) {
		if (jobNames.includes(dependency)) walk(dependency, [...trail, name]);
	}
	state.set(name, 'done');
};
for (const name of jobNames) walk(name, []);

// 3. Every job needs a wall-clock cap; the 28-minute Playwright hang is why.
for (const name of jobNames) {
	if (jobs[name] === null || jobs[name]['timeout-minutes'] === undefined)
		fail(`Job \`${name}\` has no \`timeout-minutes\`.`);
}

// 4. Nothing may be advisory: the suite is the merge gate. `continue-on-error: false` restates the default and weakens
// nothing. The one exception is a checkout, which rule 11 holds to a second checkout that does fail the job.
const isAdvisory = (part) => ![undefined, null, false].includes(part?.['continue-on-error']);
if (isCiSuite) {
	for (const name of jobNames) {
		if (isAdvisory(jobs[name]) || stepsOf(name).some((step) => isAdvisory(step) && !usesAction(step, 'actions/checkout')))
			fail(`\`continue-on-error\` is set in job \`${name}\`; no check in this suite may be advisory.`);
	}
}

// 5. The gate job keeps the required-status-check name and must depend on
// every test lane, with `if: always()` so a failed lane still reaches it.
if (!jobNames.includes(GATE_JOB)) {
	if (isCiSuite) fail(`There is no \`${GATE_JOB}\` job; the required status check would disappear.`);
} else {
	const gateNeeds = new Set(needsOf(GATE_JOB));
	const lanes = jobNames.filter((name) => name !== GATE_JOB && !NON_TEST_JOBS.has(name));
	for (const lane of lanes) {
		if (!gateNeeds.has(lane))
			fail(`Job \`${GATE_JOB}\` does not need lane \`${lane}\`, so that lane cannot block a merge.`);
	}
	// The parsed job-level value, so `${{ always() }}` and the bare `always()`
	// both pass and a step's `if:` cannot stand in for the job's.
	if (!ifOf(GATE_JOB).includes('always()'))
		fail(`Job \`${GATE_JOB}\` must set \`if: always()\` or a failed lane skips the gate instead of failing it.`);
	if (!/needs\.\*\.result/.test(jobText(GATE_JOB)))
		fail(`Job \`${GATE_JOB}\` does not inspect \`needs.*.result\`, so \`if: always()\` would make it pass regardless.`);
	// The gate reads `skipped` as "this lane's content hash already went green",
	// so every job whose failure would skip a lane has to reach the gate under
	// its own name, where it lands as `failure` instead.
	if (!/skipped/.test(jobText(GATE_JOB)))
		fail(`Job \`${GATE_JOB}\` never mentions \`skipped\`, so \`unit-budget\` skipping after a \`unit\` hash hit would read as a failure.`);
	for (const guard of SKIP_CAUSING_JOBS) {
		if (jobNames.includes(guard) && !gateNeeds.has(guard))
			fail(`Job \`${GATE_JOB}\` does not need \`${guard}\`, so its failure could pass for a skip.`);
	}
}

// 5b. A lane may skip pull requests only as `if: github.event_name != 'pull_request'`, and then the gate's
// `QUEUE_ONLY_RESULTS` must name it, so a merge-queue or `main` run that skipped it still fails.
const PR_EXCLUSION = "github.event_name != 'pull_request'";
const queueOnly = (name) =>
	ifOf(name) === PR_EXCLUSION || ifOf(name).startsWith(`${PR_EXCLUSION} && `);
// The required checks and the jobs the gate reads `skipped` past have to report on every pull request.
const EVERY_PULL_REQUEST = [GATE_JOB, 'agent-files', ...SKIP_CAUSING_JOBS];
if (isCiSuite && jobNames.includes(GATE_JOB)) {
	const gateNeeds = needsOf(GATE_JOB);
	for (const name of jobNames) {
		if (EVERY_PULL_REQUEST.includes(name) && queueOnly(name))
			fail(`Job \`${name}\` skips pull requests, but every pull request needs it to report.`);
		if (gateNeeds.includes(name) && !queueOnly(name) && /github\.event_name/.test(ifOf(name)))
			fail(
				`Lane \`${name}\` gates on the event in a form the gate cannot hold to account; skip pull requests only as \`if: ${PR_EXCLUSION}\`, alone or ahead of \`&&\`.`,
			);
	}
	const gateStep = stepsOf(GATE_JOB).find((step) => step.id === 'gate');
	const gateEnv = (gateStep && typeof gateStep.env === 'object' && gateStep.env) || {};
	const listed = String(gateEnv.QUEUE_ONLY_RESULTS ?? '')
		.split(/\s+/)
		.filter(Boolean);
	const expected = gateNeeds.filter(queueOnly);
	for (const name of expected) {
		if (!listed.includes(`${name}=\${{needs.${name}.result}}`))
			fail(
				`The \`${GATE_JOB}\` gate step does not list \`${name}=\${{needs.${name}.result}}\` in \`QUEUE_ONLY_RESULTS\`, so a merge-queue run that skipped \`${name}\` would pass.`,
			);
	}
	for (const entry of listed) {
		const name = entry.split('=')[0];
		if (!expected.includes(name) || entry !== `${name}=\${{needs.${name}.result}}`)
			fail(
				`\`QUEUE_ONLY_RESULTS\` lists \`${entry}\`, which is not a lane the gate needs with \`if: ${PR_EXCLUSION}\`.`,
			);
	}
	if (expected.length > 0) {
		const run = String((gateStep && gateStep.run) ?? '');
		if (
			gateEnv.EVENT !== '${{ github.event_name }}' ||
			!run.includes('"$EVENT" != "pull_request"') ||
			!run.includes('$QUEUE_ONLY_RESULTS')
		)
			fail(
				`The \`${GATE_JOB}\` gate step must read \`QUEUE_ONLY_RESULTS\` whenever \`EVENT: \${{ github.event_name }}\` is not \`pull_request\`, so the queue-only lanes block the merge queue and \`main\`.`,
			);
	}
	const receiptsEnv = String(
		(jobs[RECEIPTS_JOB] && jobs[RECEIPTS_JOB].env && jobs[RECEIPTS_JOB].env.RUN_RECEIPTS) ?? '',
	);
	if (
		jobNames.some((name) => name.startsWith(BOX_JOB_PREFIX) && queueOnly(name)) &&
		!receiptsEnv.startsWith(`\${{ ${PR_EXCLUSION} && `)
	)
		fail(
			`Box lanes skip pull requests, so \`${RECEIPTS_JOB}\` has to set \`RUN_RECEIPTS\` false on them (\`\${{ ${PR_EXCLUSION} && ... || 'false' }}\`); otherwise it restores receipts no lane wrote.`,
		);
}

// 6. Receipt aggregation: every box lane must upload, and the gate must need
// those lanes and download what they uploaded before it checks them, only after
// its result step found every lane green.
const boxJobs = jobNames.filter((name) => name.startsWith(BOX_JOB_PREFIX));
if (isCiSuite && boxJobs.length === 0) fail('No `boxes-*` jobs found; the box lanes went missing.');
if (isCiSuite && !jobNames.includes(RECEIPTS_JOB)) {
	fail(`No \`${RECEIPTS_JOB}\` job found; nothing validates the analyzer receipt set.`);
} else if (isCiSuite) {
	const receiptsNeeds = new Set(needsOf(RECEIPTS_JOB));
	const receiptsText = jobText(RECEIPTS_JOB);
	const receiptSteps = stepsOf(RECEIPTS_JOB);
	const gateStep = receiptSteps.findIndex((step) => step.id === 'gate' && /needs\.\*\.result/.test(String(step.run ?? '')));
	const checkStep = receiptSteps.findIndex((step) => /receipts:check/.test(String(step.run ?? '')));
	if (gateStep === -1 || checkStep === -1 || checkStep < gateStep)
		fail(`Job \`${RECEIPTS_JOB}\` must check the receipts after its \`gate\` step reads \`needs.*.result\`, so a receipt set built on a red lane never passes.`);
	if (!/needs\.lanes\.outputs\.run_receipts(?![A-Za-z0-9_])/.test(receiptsText))
		fail(`Job \`${RECEIPTS_JOB}\` never reads \`needs.lanes.outputs.run_receipts\`, so the receipts content hash decides nothing.`);
	const receiptsProbe = stepsOf(LANES_JOB).find((step) => step.id === 'receipts');
	const receiptsSave = receiptSteps.find(
		(step) => usesAction(step, 'actions/cache/save') && /needs\.lanes\.outputs\.key_receipts(?![A-Za-z0-9_])/.test(String(withOf(step).key ?? '')),
	);
	if (receiptsSave === undefined)
		fail(`Job \`${RECEIPTS_JOB}\` never saves the receipts marker under \`needs.lanes.outputs.key_receipts\`, so receipts re-run forever on an unchanged tree.`);
	for (const name of jobNames) {
		for (const step of stepsOf(name)) {
			if (!usesAction(step, 'actions/cache/save')) continue;
			if (!/needs\.lanes\.outputs\.key_receipts(?![A-Za-z0-9_])/.test(String(withOf(step).key ?? ''))) continue;
			if (receiptsProbe !== undefined && pathList(step) !== pathList(receiptsProbe))
				fail(`\`${step.name ?? 'a cache save'}\` in \`${name}\` saves the receipts marker under paths [${pathList(step)}] but its probe looks up [${pathList(receiptsProbe)}], so the probe never finds it.`);
		}
	}
	for (const boxJob of boxJobs) {
		if (!receiptsNeeds.has(boxJob))
			fail(`Job \`${RECEIPTS_JOB}\` does not need \`${boxJob}\`, so it would check stale or missing receipts.`);
		const artifact = boxJob.replace(BOX_JOB_PREFIX, 'receipts-');
		if (!new RegExp(`receipts-${boxJob.slice(BOX_JOB_PREFIX.length)}(?![\\w-])`).test(jobText(boxJob)))
			fail(`Job \`${boxJob}\` does not upload an artifact named \`${artifact}\`.`);
		if (!new RegExp(`receipts-${boxJob.slice(BOX_JOB_PREFIX.length)}(?![\\w-])`).test(receiptsText))
			fail(`Job \`${RECEIPTS_JOB}\` does not download the \`${artifact}\` artifact.`);
	}
	if (!/receipts:check/.test(receiptsText))
		fail(`Job \`${RECEIPTS_JOB}\` never runs \`receipts:check\`.`);
	if (!/analyzer-contract-receipts/.test(receiptsText))
		fail(`Job \`${RECEIPTS_JOB}\` never uploads the \`analyzer-contract-receipts\` artifact.`);
	// A box lane that hit its content hash uploads nothing, so its receipts come back out of the cache entry saved under that key.
	for (const boxJob of boxJobs) {
		if (!new RegExp(`needs\\.${boxJob}\\.outputs\\.key${wordEnd}`).test(receiptsText))
			fail(`Job \`${RECEIPTS_JOB}\` never restores \`${boxJob}\` receipts from \`needs.${boxJob}.outputs.key\`, so a box lane that hit its content hash would leave the receipt set short.`);
		if (!new RegExp(`needs\\.${boxJob}\\.outputs\\.run${wordEnd}`).test(receiptsText))
			fail(`Job \`${RECEIPTS_JOB}\` never reads \`needs.${boxJob}.outputs.run\`, so it cannot tell a box lane that ran from one that hit its content hash.`);
	}
	// `fail-on-cache-miss` has to be set to true, not merely mentioned: the
	// key's default is false, and false is exactly the value that would turn a
	// missing receipt set into a silent pass.
	const receiptRestores = receiptSteps.filter((step) =>
		usesAction(step, 'actions/cache/restore'),
	);
	if (receiptRestores.length < boxJobs.length)
		fail(`Job \`${RECEIPTS_JOB}\` has ${receiptRestores.length} cache restore step(s) for ${boxJobs.length} box lane(s); a skipped lane would leave the receipt set short.`);
	for (const step of receiptRestores) {
		if (withOf(step)['fail-on-cache-miss'] !== true)
			fail(`Job \`${RECEIPTS_JOB}\` restores \`${step.name ?? 'a cache entry'}\` without \`fail-on-cache-miss: true\`, so a missing cache entry would pass as an empty receipt set.`);
	}
}

// 7. Content-hash lanes. A lane may only skip its work because its key already carries a green marker. Each lane
// decides that itself with the lane-hash action as its first step after checkout, so it waits for no other job
// (each `needs:` hop is another wait in the runner queue), and every later step gates on that verdict.
const laneAction = loadLaneAction();
const laneHashStep = (lane) =>
	(laneAction?.runs?.steps ?? []).find((step) => step.id === slugOf(lane) && String(step.if ?? '').includes(`inputs.lane == '${lane}'`));
const markerPaths = (lane) =>
	String(laneHashStep(lane)?.env?.MARKER_PATHS ?? '')
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean)
		.join(', ');
function laneKeyPattern(lane) {
	return new RegExp(`needs\\.lanes\\.outputs\\.key_${slugOf(lane)}${wordEnd}|needs\\.${lane}\\.outputs\\.key${wordEnd}`);
}
if (jobNames.includes(GATE_JOB) && !jobNames.includes(LANES_JOB)) {
	fail(`There is no \`${LANES_JOB}\` job, so nothing names the lane keys the jobs after the lanes read.`);
} else if (jobNames.includes(GATE_JOB)) {
	const laneOutputs = new Set(outputsOf(LANES_JOB));
	const hashedLanes = needsOf(GATE_JOB).filter(
		(name) =>
			jobNames.includes(name) &&
			name !== GATE_JOB &&
			!GATE_INFRASTRUCTURE.has(name) &&
			!LANE_CHECKS.has(name) &&
			!NON_TEST_JOBS.has(name) &&
			!UNHASHED_LANES.has(name),
	);
	if (hashedLanes.length === 0) fail('The gate depends on no content-hashed lane.');
	if (laneAction === null) fail(`\`${LANE_ACTION}/action.yml\` is missing or does not parse, so no lane can decide whether it runs.`);
	for (const lane of hashedLanes) {
		const slug = slugOf(lane);
		const hashStep = laneHashStep(lane);
		if (hashStep === undefined) {
			fail(`\`${LANE_ACTION}\` has no step with id \`${slug}\` for \`inputs.lane == '${lane}'\`, so lane \`${lane}\` has no content hash.`);
		} else {
			if (!/hashFiles\('ci-base-key\.txt'/.test(String(hashStep.env?.KEY ?? '')))
				fail(`\`${LANE_ACTION}\` hashes lane \`${lane}\` without \`ci-base-key.txt\`, so it would skip on a tree whose shared sources changed.`);
			if (markerPaths(lane) === '') fail(`\`${LANE_ACTION}\` names no MARKER_PATHS for lane \`${lane}\`.`);
		}
		if (!laneOutputs.has(`key_${slug}`))
			fail(`Job \`${LANES_JOB}\` has no \`key_${slug}\` output, so a queue-tested push cannot carry lane \`${lane}\`'s marker.`);
		if (needsOf(lane).length > 0)
			fail(`Lane \`${lane}\` needs ${needsOf(lane).join(', ')}; it decides from its own probe, so waiting on another job only adds a runner-queue wait.`);
		if (ifOf(lane) !== '' && ifOf(lane) !== PR_EXCLUSION)
			fail(`Lane \`${lane}\` has a job-level \`if:\` other than \`${PR_EXCLUSION}\`; only its probe may skip its work.`);
		const steps = stepsOf(lane);
		const probeIndex = steps.findIndex((step) => step.id === LANE_STEP && step.uses === LANE_ACTION);
		const probe = steps[probeIndex];
		const installIndex = steps.findIndex((step) => /pnpm install/.test(String(step.run ?? '')));
		if (probe === undefined) {
			fail(`Lane \`${lane}\` has no \`${LANE_ACTION}\` step with id \`${LANE_STEP}\`, so its content hash decides nothing.`);
			continue;
		}
		if (withOf(probe).lane !== lane) fail(`Lane \`${lane}\` probes the hash of lane \`${withOf(probe).lane}\`.`);
		if (withOf(probe).probe !== undefined && String(withOf(probe).probe) !== 'true')
			fail(`Lane \`${lane}\` runs its probe with \`probe: ${withOf(probe).probe}\`, so it never looks its marker up.`);
		if (installIndex !== -1 && installIndex < probeIndex)
			fail(`Lane \`${lane}\` installs before its probe, so the content hash sees node_modules.`);
		for (const step of steps.slice(probeIndex + 1)) {
			if (!String(step.if ?? '').startsWith(LANE_GATE))
				fail(`Step \`${step.name ?? step.uses ?? 'unnamed'}\` in lane \`${lane}\` does not start its \`if:\` with \`${LANE_GATE}\`, so it runs on a tree whose marker is already green.`);
		}
		for (const [output, source] of [['run', 'steps.lane.outputs.run'], ['key', 'steps.lane.outputs.key']]) {
			if (!String(jobs[lane]?.outputs?.[output] ?? '').includes(source))
				fail(`Lane \`${lane}\` has no \`${output}\` output from \`${source}\`, so the jobs after it cannot tell whether it ran.`);
		}
		// actions/cache versions an entry by its path list, so a save naming other paths than the probe is never found.
		let saved = false;
		for (const name of jobNames) {
			for (const step of stepsOf(name)) {
				if (!usesAction(step, 'actions/cache/save')) continue;
				const key = String(withOf(step).key ?? '');
				const own = name === lane && /steps\.lane\.outputs\.key(?![A-Za-z0-9_])/.test(key);
				if (!own && !laneKeyPattern(lane).test(key)) continue;
				saved = true;
				if (hashStep !== undefined && pathList(step) !== markerPaths(lane))
					fail(`\`${step.name ?? 'a cache save'}\` in \`${name}\` saves lane \`${lane}\`'s marker under paths [${pathList(step)}] but \`${LANE_ACTION}\` looks it up under [${markerPaths(lane)}], so the lane re-runs on every tree.`);
			}
		}
		if (!saved) fail(`No job saves lane \`${lane}\`'s marker, so it re-runs forever on an unchanged tree.`);
	}
	if (laneAction !== null) {
		const actionSteps = laneAction.runs?.steps ?? [];
		if (actionSteps.some((step) => usesAction(step, 'actions/cache/save') || usesAction(step, 'actions/cache@')))
			fail(`\`${LANE_ACTION}\` writes a cache; a lane's key may only be marked green by the lane that ran.`);
		const lookups = actionSteps.filter((step) => usesAction(step, 'actions/cache/restore'));
		if (lookups.length === 0) fail(`\`${LANE_ACTION}\` never looks a marker up.`);
		for (const step of lookups) {
			if (withOf(step)['lookup-only'] !== true)
				fail(`Probe \`${step.name ?? step.id ?? 'unnamed'}\` in \`${LANE_ACTION}\` does not set \`lookup-only: true\`, so it unpacks a marker instead of only reading whether one exists.`);
		}
	}
	for (const step of stepsOf(LANES_JOB)) {
		if (usesAction(step, 'actions/cache/restore') && withOf(step)['lookup-only'] !== true)
			fail(`Probe \`${step.name ?? step.id ?? 'unnamed'}\` in \`${LANES_JOB}\` does not set \`lookup-only: true\`.`);
		if (usesAction(step, 'actions/cache/save') || usesAction(step, 'actions/cache@'))
			fail(`Job \`${LANES_JOB}\` writes a cache; a lane's key may only be marked green by the lane that ran.`);
	}
}

function loadLaneAction() {
	try {
		return yaml.parse(readFileSync(resolve(repoRoot, LANE_ACTION, 'action.yml'), 'utf8'));
	} catch {
		return null;
	}
}

// 7b. A lane check gates on its lane's success, and every save of that lane's marker waits for the check.
if (isCiSuite) {
	for (const [check, lane] of LANE_CHECKS) {
		if (!jobNames.includes(check)) {
			fail(`There is no \`${check}\` job; nothing checks lane \`${lane}\`'s measurements.`);
			continue;
		}
		if (!needsOf(check).includes(lane))
			fail(`Job \`${check}\` does not need \`${lane}\`, so it can run before the lane it checks.`);
		if (!new RegExp(`needs\\.${lane}\\.result\\s*==\\s*'success'`).test(ifOf(check)))
			fail(`Job \`${check}\` does not gate on \`needs.${lane}.result == 'success'\`, so it could skip while its lane ran.`);
		const laneKey = laneKeyPattern(lane);
		const checkPassed = new RegExp(`needs\\.${check}\\.result\\s*==\\s*'success'`);
		for (const name of jobNames) {
			// A merge-queue run that concluded green already passed every check, so its markers carry over whole.
			if (/needs\.lanes\.outputs\.queue_run(?![A-Za-z0-9_])/.test(ifOf(name))) continue;
			for (const step of stepsOf(name)) {
				if (!usesAction(step, 'actions/cache/save') || !laneKey.test(String(withOf(step).key ?? ''))) continue;
				if (!needsOf(name).includes(check) || !checkPassed.test(String(step.if ?? '')))
					fail(`\`${step.name ?? 'a cache save'}\` in \`${name}\` saves lane \`${lane}\`'s marker without waiting for \`${check}\` to pass, so a re-run after a red \`${check}\` skips both.`);
			}
		}
	}
}

// 8. A lane split over a matrix must not save its own marker: one green job next to a red
// one would let the whole lane skip on the next identical tree.
for (const name of jobNames) {
	const text = jobText(name);
	const matrix = jobs[name]?.strategy?.matrix !== undefined;
	if (matrix && /actions\/cache\/save/.test(text))
		fail(`Lane \`${name}\` saves a cache marker from inside its own matrix, so one green job could mark a red lane complete.`);
}

// 9. One Chromium download per run: only the prepare job installs a browser
// unconditionally, and anything that installs one shares its cache path.
if (isCiSuite && !jobNames.includes(PLAYWRIGHT_JOB)) {
	fail(`There is no \`${PLAYWRIGHT_JOB}\` job; every browser lane would download its own Chromium.`);
} else if (isCiSuite) {
	if (!/PLAYWRIGHT_BROWSERS_PATH/.test(jobText(PLAYWRIGHT_JOB)))
		fail(`Job \`${PLAYWRIGHT_JOB}\` does not set \`PLAYWRIGHT_BROWSERS_PATH\`, so the cache it saves is not the one the lanes read.`);
	for (const name of jobNames) {
		// `install-deps` is per-runner system libraries, not the browser.
		if (!/playwright install(?!-deps)/.test(jobText(name))) continue;
		if (!/PLAYWRIGHT_BROWSERS_PATH/.test(jobText(name)))
			fail(`Job \`${name}\` installs a Playwright browser without \`PLAYWRIGHT_BROWSERS_PATH\`, so it cannot share the prepared cache.`);
		if (name !== PLAYWRIGHT_JOB && !restoresBrowserCache(name))
			fail(`Job \`${name}\` installs a Playwright browser without first restoring the \`${BROWSER_CACHE_KEY}\` cache \`${PLAYWRIGHT_JOB}\` fills.`);
	}
	// Each \`needs:\` hop waits for a runner again, so no lane waits on the cache-filling job.
	for (const name of jobNames) {
		if (needsOf(name).includes(PLAYWRIGHT_JOB))
			fail(`Job \`${name}\` needs \`${PLAYWRIGHT_JOB}\`; a lane restores the browser cache itself instead of queueing behind the job that fills it.`);
	}
	// actions/cache rejects `..` (a warning, not a failure), and a path inside the checkout gets linted.
	for (const name of jobNames) {
		const browsersPath = jobs[name]?.env?.PLAYWRIGHT_BROWSERS_PATH;
		if (browsersPath === undefined) continue;
		if (/(^|\/)\.\.(\/|$)/.test(browsersPath) || /^\$\{\{\s*github\.workspace\s*\}\}\//.test(browsersPath) || !/^(\/|\$\{\{)/.test(browsersPath))
			fail(`Job \`${name}\` sets \`PLAYWRIGHT_BROWSERS_PATH\` to \`${browsersPath}\`; it must be an absolute path outside the checkout with no \`..\` segment.`);
		for (const step of stepsOf(name)) {
			if (!usesAction(step, 'actions/cache')) continue;
			const cachePath = withOf(step).path;
			if (typeof cachePath === 'string' && cachePath.includes('ms-playwright') && cachePath !== browsersPath)
				fail(`Step \`${step.name ?? step.id ?? 'unnamed'}\` in \`${name}\` caches \`${cachePath}\`, not the job's \`PLAYWRIGHT_BROWSERS_PATH\` \`${browsersPath}\`.`);
			const keys = [withOf(step).key, ...String(withOf(step)['restore-keys'] ?? '').split('\n')].map((key) => String(key ?? '').trim()).filter(Boolean);
			if (typeof cachePath === 'string' && /ms-playwright|playwright-apt/.test(cachePath) && keys.some((key) => !IMAGE_KEYS.some((image) => key.includes(image))))
				fail(`Step \`${step.name ?? step.id ?? 'unnamed'}\` in \`${name}\` keys \`${cachePath}\` without the runner image; WebKit and its system packages differ per Ubuntu release.`);
		}
	}
	// A job reading the image from `lanes` keys its cache on lanes' runner, so it has to run where lanes runs; a lane's
	// own probe names the image of the runner it is on.
	const lanesRunner = jobs[LANES_JOB]?.['runs-on'];
	if (lanesRunner === 'ubuntu-latest')
		fail(`Job \`${LANES_JOB}\` runs on \`ubuntu-latest\`, which moves between Ubuntu releases mid-rollout; pin the release.`);
	for (const name of jobNames) {
		if (jobText(name).includes(IMAGE_KEYS[1]) && jobs[name]?.['runs-on'] !== lanesRunner)
			fail(`Job \`${name}\` keys a cache on \`${LANES_JOB}\`'s runner image but runs on \`${jobs[name]?.['runs-on']}\`, not \`${lanesRunner}\`.`);
	}
	// A self-hosted runner is reachable only from a merge_group run; the runner's own job-started hook refuses the rest.
	const HOSTED_RUNNER = /^(ubuntu|macos|windows)-[0-9a-z.-]+$/;
	const LISTED = (list) => String.raw`contains\(format\(' \{0\} ', vars\.${list}\), ' [a-z0-9-]+ '\) && `;
	const MINIS = `(?:${LISTED('MERGE_QUEUE_RUNNER_JOBS')})?vars\\.MERGE_QUEUE_RUNNER`;
	const PC = `${LISTED('MERGE_QUEUE_LINUX_JOBS')}vars\\.MERGE_QUEUE_LINUX_RUNNER`;
	const QUEUE_RUNNER = new RegExp(
		String.raw`^\$\{\{ github\.event_name == 'merge_group' && (?:${MINIS}|${PC}|\(${MINIS} \|\| ${PC}\)) \|\| 'ubuntu-[0-9.]+' \}\}$`,
	);
	for (const name of jobNames) {
		const runsOn = jobs[name]?.['runs-on'];
		if (typeof runsOn === 'string' && HOSTED_RUNNER.test(runsOn)) continue;
		const queue = typeof runsOn === 'string' && QUEUE_RUNNER.test(runsOn);
		const listedAs = queue ? [...runsOn.matchAll(/, ' ([a-z0-9-]+) '\)/g)].map((match) => match[1]) : [];
		if (!queue)
			fail(`Job \`${name}\` runs on \`${JSON.stringify(runsOn)}\`; use a GitHub-hosted image, or a merge_group-only MERGE_QUEUE_RUNNER or MERGE_QUEUE_LINUX_JOBS expression with a hosted fallback.`);
		for (const listed of listedAs.filter((each) => each !== name))
			fail(`Job \`${name}\` is routed to a self-hosted runner under the name \`${listed}\`; use its own job name.`);
		// A self-hosted job user has no sudo and its system packages are installed once by the runner's owner.
		for (const step of queue ? stepsOf(name) : []) {
			if (/\bsudo\b|playwright install-deps|playwright-packages\.sh/.test(String(step.run ?? '')) && !String(step.if ?? '').includes("runner.environment == 'github-hosted'"))
				fail(`Step \`${step.name ?? 'unnamed'}\` in \`${name}\` needs root, but \`${name}\` can run on a self-hosted runner; gate it on \`runner.environment == 'github-hosted'\`.`);
		}
	}
	const launchers = nodeTestsLaunchingBrowsers();
	if (launchers.length > 0 && jobNames.includes('unit')) {
		const unitText = jobText('unit');
		if (
			!restoresBrowserCache('unit') ||
			!/PLAYWRIGHT_BROWSERS_PATH/.test(unitText) ||
			!/playwright install/.test(unitText)
		)
			fail(`Job \`unit\` runs node tests that launch a Playwright browser (${launchers[0]} and ${launchers.length - 1} more) but does not restore the browsers \`${PLAYWRIGHT_JOB}\` installs.`);
	}
}

function restoresBrowserCache(name) {
	return stepsOf(name).some(
		(step) =>
			usesAction(step, 'actions/cache/restore') &&
			BROWSER_CACHE_KEYS.some((prefix) => String(withOf(step).key ?? '').startsWith(prefix)) &&
			withOf(step)['lookup-only'] !== true,
	);
}

function nodeTestsLaunchingBrowsers() {
	const found = [];
	const walk = (dir) => {
		let entries;
		try {
			entries = readdirSync(dir, { withFileTypes: true });
		} catch {
			return;
		}
		for (const entry of entries) {
			if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.')) continue;
			const path = resolve(dir, entry.name);
			if (entry.isDirectory()) walk(path);
			else if (entry.name.endsWith('.test.ts')) {
				const text = readFileSync(path, 'utf8');
				if (/from '@playwright\/test'/.test(text) && /\.launch\(/.test(text))
					found.push(path.slice(repoRoot.length + 1));
			}
		}
	};
	for (const dir of readdirSync(resolve(repoRoot, 'packages'))) walk(resolve(repoRoot, 'packages', dir, 'test'));
	walk(resolve(repoRoot, 'scripts'));
	return found;
}

// 10. Token posture. Nothing in this workflow pushes, comments or publishes,
// so the default token stays read-only and no checkout leaves credentials in
// `.git/config` for a later step to pick up.
if (document.permissions === undefined) {
	fail('The workflow has no top-level `permissions:` block, so every job runs with the default token scope.');
} else if (document.permissions === 'read-all') {
	// The string form grants read on every scope; nothing here needs more.
} else if (typeof document.permissions !== 'object' || document.permissions === null) {
	fail('The top-level `permissions:` value is neither a scope map nor `read-all`, so its effective grants cannot be validated.');
} else {
	if (document.permissions.contents !== 'read')
		fail('Top-level `permissions.contents` must be `read`: nothing in this workflow pushes, and a wider grant would survive every later edit unnoticed.');
	for (const [scope, level] of Object.entries(document.permissions)) {
		if (level === 'write')
			fail(`Top-level \`permissions.${scope}: write\` hands a write-capable token to every job; nothing in this workflow needs one.`);
	}
}
for (const name of jobNames) {
	for (const step of stepsOf(name)) {
		if (!usesAction(step, 'actions/checkout')) continue;
		if (withOf(step)['persist-credentials'] !== false)
			fail(`Job \`${name}\` checks out without \`persist-credentials: false\`, so the token stays in \`.git/config\` for every later step.`);
	}
}

// 11. Checkouts get a second round. actions/checkout tries three times and a crawling connection can outlast that, so
// each one is allowed to fail and the next step is the same checkout again, run only then. Without that second step
// `continue-on-error` would let a job go on with no files.
const SECOND_ROUND = "steps.checkout.outcome == 'failure'";
if (isCiSuite) {
	for (const name of jobNames) {
		const steps = stepsOf(name);
		for (let index = 0; index < steps.length; index++) {
			const step = steps[index];
			if (!usesAction(step, 'actions/checkout')) continue;
			const again = steps[index + 1];
			if (step.id !== 'checkout' || step['continue-on-error'] !== true)
				fail(`Job \`${name}\` has a checkout without \`id: checkout\` and \`continue-on-error: true\`, so three slow tries fail it.`);
			else if (again?.uses !== step.uses || again.if !== SECOND_ROUND || again['continue-on-error'] !== undefined)
				fail(`Job \`${name}\` does not follow its checkout with the same checkout under \`if: ${SECOND_ROUND}\`, so a failed one leaves it without files.`);
			else if (JSON.stringify(withOf(again)) !== JSON.stringify(withOf(step)))
				fail(`Job \`${name}\` checks out with other settings the second time.`);
			else index++;
		}
	}
}

// 12. This checker only protects the workflow if the workflow runs it - as a
// parsed `run` step in `typecheck`, after the install that provides the `yaml`
// package it parses with. A source-text scan would stay green on a comment.
if (isCiSuite) {
	const typecheckSteps = stepsOf('typecheck');
	const runLine = (step) =>
		typeof step === 'object' && step !== null && typeof step.run === 'string' ? step.run : '';
	const checkerIndex = typecheckSteps.findIndex((step) =>
		runLine(step).includes('node scripts/ci/check-workflow.mjs .github/workflows/ci.yml'),
	);
	const installIndex = typecheckSteps.findIndex((step) =>
		runLine(step).includes('pnpm install --frozen-lockfile'),
	);
	if (checkerIndex === -1)
		fail('The `typecheck` job has no `run` step invoking `node scripts/ci/check-workflow.mjs .github/workflows/ci.yml`, so none of these invariants are enforced in CI.');
	else if (installIndex === -1 || checkerIndex < installIndex)
		fail('The checker step in `typecheck` must come after `pnpm install --frozen-lockfile`: it resolves the `yaml` package from node_modules.');
}

console.log(`Workflow: ${workflowPath}`);
console.log('Parsed with: the `yaml` package');
console.log('');
const width = Math.max(...jobNames.map((name) => name.length), 4);
for (const name of jobNames) {
	const needs = needsOf(name);
	console.log(`  ${name.padEnd(width)}  needs: ${needs.length === 0 ? '(none)' : needs.join(', ')}`);
}
console.log('');

if (problems.length > 0) {
	console.error(`${problems.length} workflow problem(s):`);
	for (const problem of problems) console.error(`  - ${problem}`);
	process.exit(1);
}
console.log(`${jobNames.length} jobs check out.`);
