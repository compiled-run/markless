import { execFileSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { describe, expect, test } from 'vitest';
import { parse } from 'yaml';

import { readJsfbResultsDirectory } from './jsfb-baseline.mjs';
import { appRootFor } from './prepare-jsfb-markless.mjs';

const workflowPath = join(process.cwd(), '.github/workflows/ci.yml');

test('both sides build the current app, and a baseline whose app files have other names builds its own', async () => {
	const root = await mkdtemp(join(tmpdir(), 'jsfb-app-'));
	const checkout = async (name: string, files: Record<string, string>) => {
		for (const [file, text] of Object.entries(files)) {
			const path = join(
				root,
				name,
				'demos/js-framework-benchmark/frameworks/keyed/markless',
				file,
			);
			await mkdir(dirname(path), { recursive: true });
			await writeFile(path, text);
		}
		return join(root, name);
	};
	try {
		const current = await checkout('current', { 'src/main.ts': 'new', 'src/app.tsui': '' });
		const edited = await checkout('edited', {
			'src/main.ts': 'old',
			'src/app.tsui': '',
			'node_modules/vite/index.js': '',
			'dist/main.js': '',
		});
		const renamed = await checkout('renamed', { 'src/main.ts': 'old', 'src/app.jsx': '' });
		expect(appRootFor(current, current)).toBe(current);
		expect(appRootFor(edited, current)).toBe(current);
		expect(appRootFor(renamed, current)).toBe(renamed);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

describe('CI benchmark workflow', () => {
	test('uses one current Markless JSFB fixture for baseline and current revisions', async () => {
		const workflow = await readFile(workflowPath, 'utf8');
		const find = (marker: string, start = 0) => {
			const index = workflow.indexOf(marker, start);
			expect(index, marker).toBeGreaterThanOrEqual(0);
			return index;
		};

		expect(workflow.match(/pnpm bench:jsfb:prepare/g) ?? []).toHaveLength(1);

		const fixtureInstall = find('- name: Install Markless benchmark fixture');
		const fixturePrepare = find(
			'run: pnpm bench:jsfb:prepare -- --jsfb-root "$JSFB_ROOT"',
			fixtureInstall,
		);
		const timedRun = find('- name: Run interleaved baseline/current benchmark rounds');
		expect(fixturePrepare).toBeLessThan(timedRun);
		// Each side's app is copied afresh and built from that side's revision root, once, and kept
		// for the timing.
		const copy = find('prepare-jsfb-markless.mjs" --jsfb-root "$JSFB_ROOT" --built-by "$1"');
		const build = find('MARKLESS_REPO_ROOT="$1" node --input-type=module', copy);
		const baseline = find('digest "$MARKLESS_BASE_REPO_ROOT"', build);
		const keptBaseline = find(
			'cp -R frameworks/keyed/markless "$RUNNER_TEMP/app-baseline"',
			baseline,
		);
		const current = find('digest "$MARKLESS_REPO_ROOT"', keptBaseline);
		expect(
			find('cp -R frameworks/keyed/markless "$RUNNER_TEMP/app-current"', current),
		).toBeLessThan(timedRun);
		expect(workflow).not.toContain('- name: Install baseline Markless benchmark fixture');
		expect(workflow).not.toContain('- name: Install current Markless benchmark fixture');
	});

	// The job runs only in the merge queue, and only when the app changed, so its shell is run here,
	// with a stand-in for the timer that notes which side's app is in place.
	test('times both sides back to back in three rounds, swapping the order, and keeps every round', async () => {
		const workflow = parse(await readFile(workflowPath, 'utf8')) as {
			jobs: Record<
				string,
				{ env: Record<string, string>; steps: Array<{ name?: string; run?: string }> }
			>;
		};
		const { env, steps } = workflow.jobs.benchmark!;
		const timed = steps.find(
			(step) => step.name === 'Run interleaved baseline/current benchmark rounds',
		)!.run!;
		const root = await mkdtemp(join(tmpdir(), 'jsfb-rounds-'));
		const at = (...parts: string[]) => join(root, ...parts);
		try {
			for (const side of ['baseline', 'current']) {
				await mkdir(at(`app-${side}`, 'dist'), { recursive: true });
				await writeFile(at(`app-${side}`, 'dist/side'), side);
			}
			await mkdir(at('jsfb/frameworks/keyed'), { recursive: true });
			await mkdir(at('jsfb/webdriver-ts'), { recursive: true });
			await mkdir(at('bin'));
			await writeFile(
				at('bin/npm'),
				`#!/bin/bash
side=$(cat frameworks/keyed/markless/dist/side)
while [ "$1" != --benchmark ]; do shift; done
echo "$2 $side" >> "$RUNNER_TEMP/order"
n=$(grep -c "^$2 $side$" "$RUNNER_TEMP/order")
mkdir -p webdriver-ts/results webdriver-ts/traces
echo '{}' > webdriver-ts/traces/trace.json
echo "{\\"framework\\":\\"markless-keyed\\",\\"benchmark\\":\\"$2row\\",\\"type\\":\\"cpu\\",\\"values\\":{\\"total\\":{\\"median\\":$n,\\"values\\":[$n]}}}" > "webdriver-ts/results/markless-keyed_$2row.json"
`,
			);
			await chmod(at('bin/npm'), 0o755);
			execFileSync('bash', ['-e', '-c', timed], {
				cwd: at('jsfb'),
				env: {
					...process.env,
					PATH: `${at('bin')}:${process.env.PATH}`,
					RUNNER_TEMP: root,
					MARKLESS_CI_TEMP: at('ci'),
					MARKLESS_REPO_ROOT: at('repo'),
					MARKLESS_BASE_REPO_ROOT: at('base-repo'),
					MARKLESS_JSFB_BASELINE_RESULTS: at('results/base'),
					MARKLESS_JSFB_RESULTS: at('results/current'),
					MARKLESS_JSFB_BASELINE_TRACES: at('traces/base'),
					MARKLESS_JSFB_TRACES: at('traces/current'),
					MARKLESS_JSFB_CI_COUNT: env.MARKLESS_JSFB_CI_COUNT,
					MARKLESS_JSFB_CI_ROUNDS: env.MARKLESS_JSFB_CI_ROUNDS,
					MARKLESS_JSFB_BENCHMARKS: '02_ 03_',
				},
				stdio: 'pipe',
			});
			const sides = ['baseline', 'current', 'current', 'baseline', 'baseline', 'current'];
			expect((await readFile(at('order'), 'utf8')).trim().split('\n')).toEqual(
				['02_', '03_'].flatMap((row) => sides.map((side) => `${row} ${side}`)),
			);
			// The stand-in's n-th sample is n, so the middle of all three rounds is 2.
			for (const side of ['base', 'current']) {
				expect(
					await readJsfbResultsDirectory(at('results', side), {
						framework: 'markless-keyed',
					}),
				).toEqual({ '02_row': 2, '03_row': 2 });
			}
		} finally {
			await rm(root, { recursive: true, force: true });
		}
	});

	test('timing is skipped, and the guard passes, only when every shard built an app byte-identical to the baseline', async () => {
		const workflow = parse(await readFile(workflowPath, 'utf8')) as {
			jobs: Record<
				string,
				{
					steps: Array<{
						name?: string;
						id?: string;
						if?: string;
						run?: string;
						with?: Record<string, string>;
					}>;
				}
			>;
		};
		const { benchmark, 'benchmark-guard': guard } = workflow.jobs;
		const names = benchmark!.steps.map((step) => step.name);
		const compare = benchmark!.steps.find((step) => step.id === 'bundle')!;
		expect(names.indexOf(compare.name)).toBeGreaterThan(
			names.indexOf('Install Markless benchmark fixture'),
		);
		expect(compare.run).toContain('digest "$MARKLESS_BASE_REPO_ROOT"');
		expect(compare.run).toContain('digest "$MARKLESS_REPO_ROOT"');
		expect(compare.run).toContain('jsfb-bundle-digest.mjs" compare');
		for (const timed of [
			'Start JS Framework Benchmark server',
			'Run interleaved baseline/current benchmark rounds',
		]) {
			const step = benchmark!.steps.find((candidate) => candidate.name === timed)!;
			expect(step.if).toBe("steps.bundle.outputs.identical != 'true'");
			expect(names.indexOf(timed)).toBeGreaterThan(names.indexOf(compare.name));
		}
		expect(
			benchmark!.steps.find((step) => step.name === 'Upload JSFB shard results')!.with!.path,
		).toContain('/markless-jsfb/bundle-*.txt');
		const verdict = guard!.steps.find((step) => step.id === 'bundle')!;
		expect(verdict.run).toContain("grep -q 'identical=false'");
		expect(verdict.run).toContain('exit 1');
		expect(
			guard!.steps.find((step) => step.name === 'Compare benchmark results against baseline')!
				.if,
		).toBe("steps.bundle.outputs.identical != 'true'");
	});

	test('a push to main benchmarks against the last main commit whose CI passed, the same base the skip decision used', async () => {
		const workflow = parse(await readFile(workflowPath, 'utf8')) as {
			jobs: Record<
				string,
				{
					outputs?: Record<string, string>;
					permissions?: Record<string, string>;
					steps: Array<{ name?: string; run?: string; env?: Record<string, string> }>;
				}
			>;
		};
		const { changes, benchmark } = workflow.jobs;
		const filter = changes!.steps.find(
			(step) => step.name === 'Decide whether benchmarks can be affected',
		)!.run!;
		expect(filter).toContain(
			'actions/workflows/ci.yml/runs?branch=main&event=push&status=success&per_page=1',
		);
		expect(filter).toContain('git merge-base --is-ancestor "$base" HEAD');
		expect(filter).toContain('echo "base=$base" >> "$GITHUB_OUTPUT"');
		expect(changes!.outputs!.base).toBe('${{ steps.filter.outputs.base }}');
		expect(changes!.permissions).toEqual({ contents: 'read', actions: 'read' });
		const baseline = benchmark!.steps.find(
			(step) => step.name === 'Resolve benchmark baseline revision',
		)!;
		expect(baseline.env).toEqual({ BASE: '${{ needs.changes.outputs.base }}' });
		expect(baseline.run).toBe('echo "MARKLESS_BASE_SHA=$BASE" >> "$GITHUB_ENV"');
	});

	test('a merge-queue run benchmarks against the main commit the queued change goes on top of', async () => {
		const workflow = parse(await readFile(workflowPath, 'utf8')) as {
			on: Record<string, unknown>;
			jobs: Record<string, { steps: Array<{ name?: string; run?: string }> }>;
		};
		expect(Object.keys(workflow.on)).toContain('merge_group');
		const filter = workflow.jobs.changes!.steps.find(
			(step) => step.name === 'Decide whether benchmarks can be affected',
		)!.run!;
		expect(filter).toMatch(
			/"\$GITHUB_EVENT_NAME" = "merge_group" \]; then\n\s+base="\$\{\{ github\.event\.merge_group\.base_sha \}\}"/,
		);
	});

	test('a pull request benchmarks against the main commit its merge was built on', async () => {
		const workflow = parse(await readFile(workflowPath, 'utf8')) as {
			jobs: Record<string, { steps: Array<{ name?: string; run?: string }> }>;
		};
		const filter = workflow.jobs.changes!.steps.find(
			(step) => step.name === 'Decide whether benchmarks can be affected',
		)!.run!;
		expect(filter).toMatch(
			/"\$GITHUB_EVENT_NAME" = "pull_request" \]; then\n\s+base="\$\(git rev-parse HEAD\^1\)"/,
		);
		expect(filter).not.toContain('pull_request.base.sha');
	});
});
