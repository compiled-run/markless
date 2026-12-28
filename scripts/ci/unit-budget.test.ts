import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { parse } from 'yaml';
import { holdsSlotForFile } from './in-worker-builds.ts';
import {
	anchorsKey,
	attribute,
	deriveSuite,
	deriveSuiteMargin,
	fileTimes,
	describePeak,
	processLabel,
	readSlots,
	recordSample,
	SLOT_HELD_SHARE,
	SLOT_HOLDER_FAIL_MB,
	SLOT_HOLDER_STALE_MB,
	suiteKey,
} from './unit-budget.mjs';

const script = resolve(import.meta.dirname, 'unit-budget.mjs');
const scratch: string[] = [];

afterEach(() => {
	for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true });
});

type Shard = {
	shard: string;
	cpuS: number;
	peakRssMb: number;
	calibrationS?: number;
	cpuModel?: string;
	run?: string;
	attempt?: number;
	exitCode?: number;
	platform?: string;
	fileMs?: Record<string, number>;
	fileUnslottedPeaksMb?: Record<string, number>;
	filePeaksMb?: Record<string, number>;
	wallS?: number;
	wholeFileSlotS?: number;
};

const measurementsDir = (shards: Shard[]) => {
	const dir = mkdtempSync(join(tmpdir(), 'unit-budget-test-'));
	scratch.push(dir);
	shards.forEach((shard, index) => {
		const folder = join(dir, `unit-budget-shard${index}`);
		mkdirSync(folder, { recursive: true });
		writeFileSync(
			join(folder, 'measurement.json'),
			JSON.stringify({
				version: 2,
				platform: 'linux-x64',
				cpuModel: 'test cpu',
				cpus: 4,
				sha: null,
				run: '42',
				command: [],
				exitCode: 0,
				wallS: 100,
				attempt: 1,
				calibrationS: 1,
				...shard,
			}),
		);
	});
	return dir;
};

const budgetFile = (budget: object) => {
	const dir = mkdtempSync(join(tmpdir(), 'unit-budget-file-'));
	scratch.push(dir);
	const path = join(dir, 'unit-budget.json');
	writeFileSync(path, JSON.stringify(budget));
	return path;
};

const anchored = {
	version: 1,
	platform: 'linux-x64',
	margin: { cpu: 0.05, rss: 0.1, samples: {} },
	anchors: {
		calibrationS: 1,
		cpuS: 300,
		peakRssMb: 2000,
		shards: { '1/2': { cpuS: 100, peakRssMb: 2000 }, '2/2': { cpuS: 200, peakRssMb: 1500 } },
		runs: ['41'],
		sha: null,
	},
	history: [],
};

const correction = (models: { factors?: object; calibrationS?: object; elasticity?: object }) => ({
	factors: models.factors ?? {},
	calibrationS: models.calibrationS ?? {},
	elasticity: models.elasticity ?? {},
});

const run = (...args: string[]) => {
	const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
	return { status: result.status, output: `${result.stdout}${result.stderr}` };
};

const check = (budget: object, shards: Shard[]) =>
	run('check', '--budget', budgetFile(budget), '--measurements', measurementsDir(shards));

describe('check', () => {
	test('passes inside the noise band', () => {
		const result = check(anchored, [
			{ shard: '1/2', cpuS: 104, peakRssMb: 2150 },
			{ shard: '2/2', cpuS: 205, peakRssMb: 1400 },
		]);
		expect(result.output).toContain(
			"total CPU at the anchors' speed: 309 CPU-s against an anchor of 300 CPU-s (+3%",
		);
		expect(result.status).toBe(0);
	});

	test('fails over budget when the summed CPU leaves the band upward', () => {
		const result = check(anchored, [
			{ shard: '1/2', cpuS: 120, peakRssMb: 2000 },
			{ shard: '2/2', cpuS: 200, peakRssMb: 1500 },
		]);
		expect(result.status).toBe(1);
		expect(result.output).toContain("over budget: total CPU at the anchors' speed 320 CPU-s");
		expect(result.output).toContain('accept --from 42 --reason');
	});

	test('fails over budget on memory alone', () => {
		const result = check(anchored, [
			{ shard: '1/2', cpuS: 100, peakRssMb: 2300 },
			{ shard: '2/2', cpuS: 200, peakRssMb: 1500 },
		]);
		expect(result.status).toBe(1);
		expect(result.output).toContain('over budget: largest shard peak RSS 2300 MB');
	});

	test('a suite lighter than the band warns and does not fail: the change did not make it so', () => {
		const result = check(anchored, [
			{ shard: '1/2', cpuS: 80, peakRssMb: 2000 },
			{ shard: '2/2', cpuS: 190, peakRssMb: 1500 },
		]);
		expect(result.status).toBe(0);
		expect(result.output).toContain(
			"::warning::lighter: total CPU at the anchors' speed 270 CPU-s",
		);
	});

	test('fails when the shards differ from the anchored ones', () => {
		const result = check(anchored, [
			{ shard: '1/3', cpuS: 100, peakRssMb: 2000 },
			{ shard: '2/3', cpuS: 100, peakRssMb: 1500 },
			{ shard: '3/3', cpuS: 100, peakRssMb: 1500 },
		]);
		expect(result.status).toBe(1);
		expect(result.output).toContain(
			'stale anchor: the anchors cover shards [1/2, 2/2] but this run measured [1/3, 2/3, 3/3]',
		);
	});

	test('scales each shard by its runner speed: a slower CPU model spends more CPU-seconds on the same work', () => {
		const result = check(anchored, [
			{ shard: '1/2', cpuS: 150, calibrationS: 1.5, peakRssMb: 2000 },
			{ shard: '2/2', cpuS: 200, peakRssMb: 1500 },
		]);
		expect(result.output).toContain("total CPU at the anchors' speed: 300 CPU-s");
		expect(result.status).toBe(0);
	});

	test('divides by the CPU model factor: a model the calibration rates too fast reads at its true work', () => {
		const models = { factors: { 'fast at calibration': 1.2 } };
		const budget = {
			...anchored,
			models,
			anchors: { ...anchored.anchors, models: correction(models) },
			margin: { ...anchored.margin, models: correction(models) },
		};
		const result = check(budget, [
			{ shard: '1/2', cpuS: 120, cpuModel: 'fast at calibration', peakRssMb: 2000 },
			{ shard: '2/2', cpuS: 200, peakRssMb: 1500 },
		]);
		expect(result.output).toContain("total CPU at the anchors' speed: 300 CPU-s");
		expect(result.output).toContain('model factor 1.2');
		expect(result.output).toContain('no factor recorded for this CPU model');
		expect(result.status).toBe(0);
	});

	test("a calibration swing counts only as far as its model's suite follows it", () => {
		const models = {
			factors: { 'test cpu': 1 },
			calibrationS: { 'test cpu': 1 },
			elasticity: { 'test cpu': 0.5 },
		};
		const budget = {
			...anchored,
			models,
			anchors: { ...anchored.anchors, models: correction(models) },
			margin: { ...anchored.margin, models: correction(models) },
		};
		// Calibration 0.6561 reads 34% fast, but the suite ran 19% faster: dividing by it whole reads +7.8%.
		const result = check(budget, [
			{ shard: '1/2', cpuS: 81, calibrationS: 0.6561, peakRssMb: 2000 },
			{ shard: '2/2', cpuS: 200, peakRssMb: 1500 },
		]);
		expect(result.output).toContain("total CPU at the anchors' speed: 300 CPU-s");
		expect(result.output).toContain('counted as 0.81');
		expect(result.status).toBe(0);
	});

	test('a shard on a CPU model with no factor gets the band measured without factors, and a warning', () => {
		const models = { unknownMargin: 0.2, factors: { 'test cpu': 1 } };
		const budget = {
			...anchored,
			models,
			anchors: { ...anchored.anchors, models: correction(models) },
			margin: { ...anchored.margin, models: correction(models) },
		};
		const shards = (cpuModel: string) => [
			{ shard: '1/2', cpuS: 100, peakRssMb: 2000 },
			{ shard: '2/2', cpuS: 230, cpuModel, peakRssMb: 1500 },
		];
		// +10% overall: outside the 5% band, inside 1/3 * 5% + 2/3 * 20% = 15%.
		const known = check(budget, shards('test cpu'));
		expect(known.status).toBe(1);
		expect(known.output).toContain('noise margin ±5%');
		const unknown = check(budget, shards('new runner cpu'));
		expect(unknown.status).toBe(0);
		expect(unknown.output).toContain('noise margin ±15%');
		expect(unknown.output).toContain(
			'::warning::shard 2/2 ran on new runner cpu, a CPU model with no factor',
		);
		expect(unknown.output).toContain('unit-budget.mjs models --from');
	});

	test('fails when the CPU model factors changed after the anchors and the margin', () => {
		const result = check({ ...anchored, models: { factors: { 'test cpu': 1.1 } } }, [
			{ shard: '1/2', cpuS: 110, peakRssMb: 2000 },
			{ shard: '2/2', cpuS: 220, peakRssMb: 1500 },
		]);
		expect(result.status).toBe(1);
		expect(result.output).toContain(
			'stale anchor: the CPU-model correction changed after the anchors were accepted',
		);
		expect(result.output).toContain(
			'stale margin: the CPU-model correction changed after the margin was derived',
		);
	});

	test('reads the latest attempt of a rerun shard', () => {
		const result = check(anchored, [
			{ shard: '1/2', cpuS: 150, peakRssMb: 2000, attempt: 1 },
			{ shard: '1/2', cpuS: 101, peakRssMb: 2000, attempt: 2 },
			{ shard: '2/2', cpuS: 200, peakRssMb: 1500 },
		]);
		expect(result.status).toBe(0);
	});

	test('refuses a failed shard, a Mac measurement, and a budget with no anchors', () => {
		expect(
			check(anchored, [
				{ shard: '1/2', cpuS: 100, peakRssMb: 2000, exitCode: 1 },
				{ shard: '2/2', cpuS: 200, peakRssMb: 1500 },
			]).output,
		).toContain('exited 1; only a green run measures the suite');
		expect(
			check(anchored, [
				{ shard: '1/2', cpuS: 100, peakRssMb: 2000, platform: 'darwin-arm64' },
				{ shard: '2/2', cpuS: 200, peakRssMb: 1500 },
			]).output,
		).toContain('was measured on darwin-arm64; the anchors are linux-x64 from CI');
		const empty = check({ ...anchored, anchors: null, margin: null }, [
			{ shard: '1/2', cpuS: 100, peakRssMb: 2000 },
		]);
		expect(empty.status).toBe(1);
		expect(empty.output).toContain('no anchors');
	});
});

describe('a shard that skipped because another run went green meanwhile', () => {
	const four = {
		...anchored,
		anchors: {
			...anchored.anchors,
			cpuS: 400,
			shards: Object.fromEntries(['1/4', '2/4', '3/4', '4/4'].map((shard) => [shard, { cpuS: 100, peakRssMb: 2000 }])),
		},
	};
	const measured = (cpuS: number, ...shards: string[]) => shards.map((shard) => ({ shard, cpuS, peakRssMb: 2000 }));
	const checkWith = (marker: string | null, shards: Shard[]) => {
		const dir = measurementsDir(shards);
		const file = join(dir, 'unit-completed.txt');
		if (marker !== null) writeFileSync(file, marker);
		return run('check', '--budget', budgetFile(four), '--measurements', dir, '--marker', file);
	};
	const jobs = (
		parse(readFileSync(resolve(import.meta.dirname, '../../.github/workflows/ci.yml'), 'utf8')) as {
			jobs: Record<string, { steps: { run?: string; uses?: string; with?: Record<string, string> }[] }>;
		}
	).jobs;
	/** What a job of ci.yml writes into the unit lane's marker, once the results it names are filled in. */
	const markerOf = (job: string, results: Record<string, string>) => {
		const line = jobs[job]!.steps.flatMap((step) => step.run?.split('\n') ?? []).find((each) => each.endsWith('> unit-completed.txt'))!;
		const dir = mkdtempSync(join(tmpdir(), 'unit-marker-'));
		scratch.push(dir);
		spawnSync('bash', ['-c', line.replace(/\$\{\{ needs\.([a-z-]+)\.result \}\}/g, (_, name: string) => results[name]!)], { cwd: dir });
		return readFileSync(join(dir, 'unit-completed.txt'), 'utf8');
	};

	test.each(['save-lane-markers', 'carry-queue-markers'])('passes on the marker %s saves, which shows the budget passed too', (job) => {
		const result = checkWith(markerOf(job, { unit: 'success', 'unit-budget': 'success' }), measured(100, '1/4', '3/4', '4/4'));
		expect(result.output).toContain('unit shard 2/4 uploaded no measurement: another run passed the unit tests and the unit budget');
		expect(result.status).toBe(0);
	});

	test.each(['skipped', 'failure'])('fails on a marker whose unit budget was %s, naming the shard and the marker', (budget) => {
		const result = checkWith(markerOf('save-lane-markers', { unit: 'success', 'unit-budget': budget }), measured(100, '1/4', '3/4', '4/4'));
		expect(result.status).toBe(1);
		expect(result.output).toContain('missing measurements: unit shard 2/4 uploaded no measurement');
		expect(result.output).toContain(`it reads "unit=success unit-budget=${budget}" and does not show that the unit budget passed`);
		expect(result.output).not.toContain('stale anchor');
	});

	test('fails with no marker, naming every missing shard', () => {
		const result = checkWith(null, measured(100, '1/4', '4/4'));
		expect(result.status).toBe(1);
		expect(result.output).toContain('missing measurements: unit shards 2/4, 3/4 uploaded no measurement');
		expect(result.output).toContain('have no green marker');
		expect(result.output).not.toContain('stale anchor');
	});

	test('a full set over budget fails, green marker or not', () => {
		const result = checkWith('unit=success unit-budget=success', measured(120, '1/4', '2/4', '3/4', '4/4'));
		expect(result.status).toBe(1);
		expect(result.output).toContain('over budget');
	});

	test('the job reads the marker under the key and path its lane saves', () => {
		const cache = (job: string, action: string) =>
			jobs[job]!.steps.find((step) => step.uses?.startsWith(`actions/cache/${action}@`) && step.with?.path === 'unit-completed.txt')?.with;
		const read = cache('unit-budget', 'restore');
		expect(read).toEqual({ key: '${{ needs.unit.outputs.key }}', path: 'unit-completed.txt' });
		expect(cache('save-lane-markers', 'save')).toEqual(read);
		expect(jobs['unit-budget']!.steps.some((step) => step.run?.includes(`--marker ${read!.path}`))).toBe(true);
	});
});

const mainDir = (runs: Shard[][]) => {
	const dir = mkdtempSync(join(tmpdir(), 'unit-budget-main-'));
	scratch.push(dir);
	runs.forEach((shards, order) => {
		const id = String(100 + order);
		shards.forEach((shard, index) => {
			const folder = join(
				dir,
				`${String(order).padStart(2, '0')}-${id}`,
				`unit-budget-shard${index}`,
			);
			mkdirSync(folder, { recursive: true });
			writeFileSync(
				join(folder, 'measurement.json'),
				JSON.stringify({
					version: 2,
					platform: 'linux-x64',
					cpuModel: 'test cpu',
					cpus: 4,
					sha: null,
					run: id,
					command: [],
					exitCode: 0,
					wallS: 100,
					attempt: 1,
					calibrationS: 1,
					...shard,
				}),
			);
		});
	});
	return dir;
};

// Ten landed runs of main, each with these two shards.
const mainAt = (one: number, two: number, rss = 2000, runs = 10) =>
	mainDir(
		Array.from({ length: runs }, () => [
			{ shard: '1/2', cpuS: one, peakRssMb: rss },
			{ shard: '2/2', cpuS: two, peakRssMb: 1500 },
		]),
	);

const checkAgainstMain = (budget: object, shards: Shard[], main: string) =>
	run(
		'check',
		'--budget',
		budgetFile(budget),
		'--measurements',
		measurementsDir(shards),
		'--main',
		main,
	);

describe("check against main's last landed runs", () => {
	test("a run more than the margin above main's median fails, though inside the anchor's band", () => {
		const result = checkAgainstMain(
			anchored,
			[
				{ shard: '1/2', cpuS: 95, peakRssMb: 2000 },
				{ shard: '2/2', cpuS: 195, peakRssMb: 1500 },
			],
			mainAt(90, 180),
		);
		expect(result.status).toBe(1);
		expect(result.output).toContain(
			"over budget: total CPU at the anchors' speed 290 CPU-s against main's median of 270 CPU-s (+7.4%",
		);
		expect(result.output).toContain('more than the margin above main');
	});

	test("memory is held to main's median the same way", () => {
		const result = checkAgainstMain(
			anchored,
			[
				{ shard: '1/2', cpuS: 100, peakRssMb: 2000 },
				{ shard: '2/2', cpuS: 200, peakRssMb: 1500 },
			],
			mainAt(100, 200, 1800),
		);
		expect(result.status).toBe(1);
		expect(result.output).toContain(
			"over budget: largest shard peak RSS 2000 MB against main's median of 1800 MB (+11.1%",
		);
	});

	test("main's median past the committed anchor plus the margin fails every run until a re-anchor", () => {
		const result = checkAgainstMain(
			anchored,
			[
				{ shard: '1/2', cpuS: 107, peakRssMb: 2000 },
				{ shard: '2/2', cpuS: 213, peakRssMb: 1500 },
			],
			mainAt(110, 220),
		);
		expect(result.status).toBe(1);
		expect(result.output).toContain(
			"over budget: total CPU at the anchors' speed on main's last 10 landed runs is 330 CPU-s, over the ceiling of 315 CPU-s",
		);
		expect(result.output).toContain('accept --from 100 101 102 103 104 105 106 107 108 109');
	});

	test("a run past the ceiling by noise alone passes while main's median is under it", () => {
		const result = checkAgainstMain(
			anchored,
			[
				{ shard: '1/2', cpuS: 107, peakRssMb: 2000 },
				{ shard: '2/2', cpuS: 214, peakRssMb: 1500 },
			],
			mainAt(104, 208),
		);
		expect(result.output).toContain(
			"total CPU at the anchors' speed: 321 CPU-s against main's median of 312 CPU-s (+2.9%",
		);
		expect(result.status).toBe(0);
	});

	test("a run inside main's band passes, and one under it only warns", () => {
		const inside = checkAgainstMain(
			anchored,
			[
				{ shard: '1/2', cpuS: 92, peakRssMb: 1900 },
				{ shard: '2/2', cpuS: 184, peakRssMb: 1500 },
			],
			mainAt(90, 180, 1900),
		);
		expect(inside.status).toBe(0);
		const under = checkAgainstMain(
			anchored,
			[
				{ shard: '1/2', cpuS: 80, peakRssMb: 1600 },
				{ shard: '2/2', cpuS: 160, peakRssMb: 1500 },
			],
			mainAt(100, 200),
		);
		expect(under.status).toBe(0);
		expect(under.output).toContain(
			"::warning::lighter: total CPU at the anchors' speed 240 CPU-s",
		);
		expect(under.output).toContain('::warning::lighter: largest shard peak RSS 1600 MB');
	});

	test('warns when main has moved more than half the margin from the committed anchor', () => {
		const result = checkAgainstMain(
			anchored,
			[
				{ shard: '1/2', cpuS: 103, peakRssMb: 2000 },
				{ shard: '2/2', cpuS: 206, peakRssMb: 1500 },
			],
			mainAt(103, 206),
		);
		expect(result.status).toBe(0);
		expect(result.output).toContain(
			"::warning::main moved: total CPU at the anchors' speed on main's last 10 landed runs is 309 CPU-s, +3% from the committed anchor of 300 CPU-s, more than half the ±5% margin",
		);
		expect(result.output).toContain('accept --from 100 101 102 103 104 105 106 107 108 109');
		expect(result.output).not.toContain('main moved: largest shard peak RSS');
	});

	test('with fewer than 10 usable landed runs the run is held to the committed anchors alone', () => {
		const main = mainDir([
			...Array.from({ length: 9 }, () => [
				{ shard: '1/2', cpuS: 90, peakRssMb: 2000 },
				{ shard: '2/2', cpuS: 180, peakRssMb: 1500 },
			]),
			[
				{ shard: '1/2', cpuS: 90, peakRssMb: 2000, exitCode: 1 },
				{ shard: '2/2', cpuS: 180, peakRssMb: 1500 },
			],
		]);
		const result = checkAgainstMain(
			anchored,
			[
				{ shard: '1/2', cpuS: 95, peakRssMb: 2000 },
				{ shard: '2/2', cpuS: 195, peakRssMb: 1500 },
			],
			main,
		);
		expect(result.status).toBe(0);
		expect(result.output).toContain(
			"main's last landed runs gave 9 of 10 usable unit budget measurements",
		);
		expect(result.output).toContain(
			"total CPU at the anchors' speed: 290 CPU-s against an anchor of 300 CPU-s",
		);
	});

	test('drift reports main against the anchors and warns past half the margin', () => {
		const quiet = run('drift', '--budget', budgetFile(anchored), '--main', mainAt(101, 201));
		expect(quiet.status).toBe(0);
		expect(quiet.output).not.toContain('::warning::');
		const moved = run(
			'drift',
			'--budget',
			budgetFile(anchored),
			'--main',
			mainAt(100, 200, 2150),
		);
		expect(moved.status).toBe(0);
		expect(moved.output).toContain(
			"::warning::main moved: largest shard peak RSS on main's last 10 landed runs is 2150 MB, +7.5% from the committed anchor of 2000 MB",
		);
	});
});

describe('accept and margin', () => {
	const runs = [
		[
			{ shard: '1/2', cpuS: 100, peakRssMb: 1000 },
			{ shard: '2/2', cpuS: 200, peakRssMb: 1800 },
		],
		[
			{ shard: '1/2', cpuS: 110, peakRssMb: 1100 },
			{ shard: '2/2', cpuS: 190, peakRssMb: 2000 },
		],
		[
			{ shard: '1/2', cpuS: 104, peakRssMb: 1050 },
			{ shard: '2/2', cpuS: 196, peakRssMb: 1900 },
		],
	];

	test('accept needs a reason', () => {
		const path = budgetFile({ ...anchored, anchors: null });
		const result = run('accept', '--budget', path, '--from', measurementsDir(runs[0]));
		expect(result.status).toBe(2);
		expect(result.output).toContain('accept needs --reason');
	});

	test('accept anchors each shard at its median across runs and records the reason', () => {
		const path = budgetFile({ ...anchored, anchors: null });
		const args = runs.flatMap((shards) => ['--from', measurementsDir(shards)]);
		expect(run('accept', '--budget', path, ...args, '--reason', 'first anchors').status).toBe(
			0,
		);
		const budget = JSON.parse(readFileSync(path, 'utf8'));
		expect(budget.anchors.shards).toEqual({
			'1/2': { cpuS: 104, peakRssMb: 1050 },
			'2/2': { cpuS: 196, peakRssMb: 1900 },
		});
		expect(budget.anchors.cpuS).toBe(300);
		expect(budget.anchors.peakRssMb).toBe(1900);
		expect(budget.history.at(-1)).toMatchObject({
			change: 'anchors',
			from: null,
			to: { cpuS: 300, peakRssMb: 1900 },
			reason: 'first anchors',
		});
	});

	test('accept reads every run after one --from, the form the drift warning prints', () => {
		const path = budgetFile({ ...anchored, anchors: null });
		const dirs = runs.map(measurementsDir);
		const result = run('accept', '--budget', path, '--from', ...dirs, '--reason', 'listed runs');
		expect(result.status).toBe(0);
		expect(result.output).toContain(`from ${runs.length} runs`);
		const budget = JSON.parse(readFileSync(path, 'utf8'));
		expect(budget.anchors.runs).toEqual(dirs);
		expect(budget.anchors.cpuS).toBe(300);
	});

	test('accept anchors at the median runner speed of the samples', () => {
		const path = budgetFile({ ...anchored, anchors: null });
		const fast = runs[0].map((shard) => ({
			...shard,
			cpuS: shard.cpuS / 2,
			calibrationS: 0.5,
		}));
		const args = [fast, runs[1], runs[2]].flatMap((shards) => [
			'--from',
			measurementsDir(shards),
		]);
		expect(run('accept', '--budget', path, ...args, '--reason', 'mixed runners').status).toBe(
			0,
		);
		const budget = JSON.parse(readFileSync(path, 'utf8'));
		expect(budget.anchors.calibrationS).toBe(1);
		expect(budget.anchors.cpuS).toBe(300);
	});

	test('margin is the largest deviation of a shard sample from its median, and needs three samples a shard', () => {
		const path = budgetFile({ ...anchored, margin: null });
		const two = runs.slice(0, 2).flatMap((shards) => ['--from', measurementsDir(shards)]);
		const short = run('margin', '--budget', path, ...two, '--reason', 'too few');
		expect(short.status).toBe(2);
		expect(short.output).toContain('a margin needs at least 3 per shard');
		const all = runs.flatMap((shards) => ['--from', measurementsDir(shards)]);
		expect(run('margin', '--budget', path, ...all, '--reason', 'three reruns').status).toBe(0);
		const budget = JSON.parse(readFileSync(path, 'utf8'));
		// 1/2 CPU: 110 against a median of 104 is +5.77%; RSS: 1000 against 1050 is -4.76%.
		expect(budget.margin.cpu).toBe(0.058);
		expect(budget.margin.rss).toBe(0.053);
	});
});

describe('models', () => {
	const sample = (shard: string, cpuModel: string, cpuS: number): Shard => ({
		shard,
		cpuModel,
		cpuS,
		peakRssMb: 1000,
	});
	// Model B spends 21% more CPU-s per calibration second than model A on the same shards.
	const runs = Array.from({ length: 5 }, (_, index) => [
		sample('1/2', 'A', 100 + index),
		sample('2/2', 'B', 242 + index),
		sample('1/2', 'B', 121 + index),
		sample('2/2', 'A', 200 + index),
	]);

	test('fits each model factor from its samples against the shard medians', () => {
		const path = budgetFile(anchored);
		const args = runs.flatMap((shards) => ['--from', measurementsDir(shards)]);
		const result = run('models', '--budget', path, ...args, '--reason', 'two models');
		expect(result.status).toBe(0);
		const budget = JSON.parse(readFileSync(path, 'utf8'));
		expect(budget.models.factors.B / budget.models.factors.A).toBeCloseTo(1.21, 2);
		expect(budget.models.factors.A * budget.models.factors.B).toBeCloseTo(1, 2);
		expect(budget.models.samples).toEqual({ A: 10, B: 10 });
		expect(budget.history.at(-1)).toMatchObject({ change: 'models', reason: 'two models' });
	});

	test('accept and margin record the factors they were computed with', () => {
		const path = budgetFile(anchored);
		const args = runs.flatMap((shards) => ['--from', measurementsDir(shards)]);
		expect(run('models', '--budget', path, ...args, '--reason', 'two models').status).toBe(0);
		expect(run('accept', '--budget', path, ...args, '--reason', 'anchors').status).toBe(0);
		expect(run('margin', '--budget', path, ...args, '--reason', 'margin').status).toBe(0);
		const budget = JSON.parse(readFileSync(path, 'utf8'));
		expect(budget.anchors.models).toEqual(correction(budget.models));
		expect(budget.margin.models).toEqual(correction(budget.models));
	});

	test("fits how far each model's suite follows a calibration swing", () => {
		// 12 runs; on model A the suite moves by the square root of the calibration's swing, on B by all of it.
		const swings = [0.8, 1.25, 0.9, 1.1, 1, 0.85, 1.2, 0.95, 1.05, 1.15, 0.88, 1.12];
		const swung = swings.map((k, index) => {
			const k2 = swings[(index + 5) % swings.length];
			const at = (
				shard: string,
				cpuModel: string,
				work: number,
				swing: number,
				elastic: number,
			) => ({
				...sample(shard, cpuModel, work * swing ** elastic),
				calibrationS: (cpuModel === 'B' ? 1.2 : 1) * swing,
				run: String(100 + index),
			});
			return [
				at('1/2', 'A', 100, k, 0.5),
				at('2/2', 'B', 242, k2, 1),
				at('1/2', 'B', 121, k2, 1),
				at('2/2', 'A', 200, k, 0.5),
			];
		});
		const path = budgetFile(anchored);
		const args = swung.flatMap((shards) => ['--from', measurementsDir(shards)]);
		expect(run('models', '--budget', path, ...args, '--reason', 'swings').status).toBe(0);
		const { models } = JSON.parse(readFileSync(path, 'utf8'));
		expect(models.elasticity.A).toBeCloseTo(0.5, 1);
		expect(models.elasticity.B).toBeCloseTo(1, 1);
		expect(models.calibrationS).toEqual({ A: 1.025, B: 1.23 });
	});

	test('a model with too few samples gets no factor, and one model alone fits nothing', () => {
		const path = budgetFile(anchored);
		const few = runs.slice(0, 2).flatMap((shards) => ['--from', measurementsDir(shards)]);
		const result = run('models', '--budget', path, ...few, '--reason', 'too few');
		expect(result.status).toBe(2);
		expect(result.output).toContain('at least two CPU models with 5 samples each');
	});
});

describe("the suite's own test files as the yardstick", () => {
	const files = Array.from({ length: 25 }, (_, index) => `test/file-${index}.test.ts`);
	const timed = (ms: number, slower: Record<string, number> = {}) =>
		Object.fromEntries(files.map((file) => [file, slower[file] ?? ms]));
	const models = {
		factors: { 'test cpu': 1 },
		calibrationS: { 'test cpu': 1 },
		elasticity: { 'test cpu': 1 },
	};
	const suite = {
		minimumMs: 100,
		pace: { 'test cpu': 1 },
		samples: { 'test cpu': 10 },
		files: timed(1000),
	};
	const budget = {
		...anchored,
		models,
		suite,
		margin: { ...anchored.margin, models: correction(models) },
		anchors: {
			...anchored.anchors,
			models: correction(models),
			suite: suiteKey({ suite }),
			shards: {
				'1/2': { cpuS: 100, peakRssMb: 2000, suite: 100, typical: 100 },
				'2/2': { cpuS: 200, peakRssMb: 1500, suite: 200, typical: 200 },
			},
		},
	};

	test('a shard whose calibration misreads its host counts by its own test files', () => {
		// The same work on a host whose calibration read 15% fast: by calibration alone, +5.9%.
		const shards = (fileMs?: Record<string, number>) => [
			{ shard: '1/2', cpuS: 100, calibrationS: 0.85, peakRssMb: 2000, fileMs },
			{ shard: '2/2', cpuS: 200, peakRssMb: 1500, fileMs },
		];
		const byCalibration = check(budget, shards());
		expect(byCalibration.status).toBe(1);
		expect(byCalibration.output).toContain('a shard has no file timings');
		const byFiles = check(budget, shards(timed(1000)));
		expect(byFiles.output).toContain("total CPU at the anchors' speed: 300 CPU-s");
		expect(byFiles.status).toBe(0);
	});

	test('a slow host whose calibration saw it stays on budget', () => {
		const result = check(budget, [
			{ shard: '1/2', cpuS: 120, calibrationS: 1.2, peakRssMb: 2000, fileMs: timed(1200) },
			{ shard: '2/2', cpuS: 200, peakRssMb: 1500, fileMs: timed(1000) },
		]);
		expect(result.output).toContain("total CPU at the anchors' speed: 300 CPU-s");
		expect(result.status).toBe(0);
	});

	test('a change that slows every test file alike is over budget', () => {
		const result = check(budget, [
			{ shard: '1/2', cpuS: 112, peakRssMb: 2000, fileMs: timed(1120) },
			{ shard: '2/2', cpuS: 224, peakRssMb: 1500, fileMs: timed(1120) },
		]);
		expect(result.output).toContain('every test file at once: +12%');
		expect(result.status).toBe(1);
		expect(result.output).toContain("over budget: total CPU at the anchors' speed 336 CPU-s");
	});

	test('a few slower files are over budget', () => {
		const slower = { [files[0]]: 5000, [files[1]]: 5000, [files[2]]: 5000 };
		const result = check(budget, [
			{ shard: '1/2', cpuS: 136, peakRssMb: 2000, fileMs: timed(1000, slower) },
			{ shard: '2/2', cpuS: 200, peakRssMb: 1500, fileMs: timed(1000) },
		]);
		expect(result.status).toBe(1);
		expect(result.output).toContain("over budget: total CPU at the anchors' speed 336 CPU-s");
	});

	describe('gated as two readings', () => {
		const split = {
			...budget,
			margin: {
				...budget.margin,
				suite: { files: 0.04, everyFile: 0.08, anchored: anchorsKey(budget) },
			},
		};

		test('a host that slowed during its tests, unseen by its calibration, stays on budget', () => {
			// Counted as one total, this run reads +7.5%, over the 5% margin.
			const result = check(split, [
				{ shard: '1/2', cpuS: 115, peakRssMb: 2000, fileMs: timed(1150) },
				{ shard: '2/2', cpuS: 200, peakRssMb: 1500, fileMs: timed(1000) },
			]);
			expect(result.output).toContain(
				"CPU by the shards' own test files: 300 CPU-s against an anchor of 300 CPU-s (+0%",
			);
			expect(result.output).toContain(
				'CPU per unit of test file time: 1.075 times the anchors against an anchor of 1 times the anchors (+7.5%',
			);
			expect(result.status).toBe(0);
		});

		test('a few slower files are over budget by their own test files', () => {
			const slower = { [files[0]]: 5000, [files[1]]: 5000, [files[2]]: 5000 };
			const result = check(split, [
				{ shard: '1/2', cpuS: 136, peakRssMb: 2000, fileMs: timed(1000, slower) },
				{ shard: '2/2', cpuS: 200, peakRssMb: 1500, fileMs: timed(1000) },
			]);
			expect(result.status).toBe(1);
			expect(result.output).toContain("over budget: CPU by the shards' own test files 336 CPU-s");
		});

		test('a change that slows every test file alike is over budget per unit of test file time', () => {
			const result = check(split, [
				{ shard: '1/2', cpuS: 112, peakRssMb: 2000, fileMs: timed(1120) },
				{ shard: '2/2', cpuS: 224, peakRssMb: 1500, fileMs: timed(1120) },
			]);
			expect(result.status).toBe(1);
			expect(result.output).toContain('over budget: CPU per unit of test file time 1.12 times');
		});

		test('suite margins derived against other anchors are stale', () => {
			const result = check(
				{ ...split, margin: { ...split.margin, suite: { ...split.margin.suite, anchored: 'other' } } },
				[
					{ shard: '1/2', cpuS: 100, peakRssMb: 2000, fileMs: timed(1000) },
					{ shard: '2/2', cpuS: 200, peakRssMb: 1500, fileMs: timed(1000) },
				],
			);
			expect(result.status).toBe(1);
			expect(result.output).toContain('stale margin: the suite margins were derived against other anchors');
		});

		describe('a change that moves the median test file', () => {
			// #1394's readings against main's median: total -6.2% (3,169.5 CPU-s against 3,380), CPU per unit of
			// test file time -14.2%, CPU by the shards' own test files +9.3%; and its margins: 3.7%, 9.3%, total 8.9%.
			const real = {
				...budget,
				margin: { ...budget.margin, cpu: 0.089 },
				anchors: {
					...budget.anchors,
					cpuS: 3380,
					shards: {
						'1/2': { cpuS: 1690, peakRssMb: 2000, suite: 1690, typical: 1690 },
						'2/2': { cpuS: 1690, peakRssMb: 1500, suite: 1690, typical: 1690 },
					},
				},
			};
			const shifted = {
				...real,
				margin: { ...real.margin, suite: { files: 0.037, everyFile: 0.093, anchored: anchorsKey(real) } },
			};
			const mainLevel = () =>
				mainDir(
					Array.from({ length: 10 }, () => [
						{ shard: '1/2', cpuS: 1690, peakRssMb: 2000, fileMs: timed(1000) },
						{ shard: '2/2', cpuS: 1690, peakRssMb: 1500, fileMs: timed(1000) },
					]),
				);
			// 15 of 25 files (#1394 sped up 58%) take 14.2% less time, so the median file does too; the rest do not move.
			const faster = timed(858, Object.fromEntries(files.slice(15).map((file) => [file, 1000])));
			const runWith = (one: number, two: number, fileMs = faster) =>
				checkAgainstMain(
					shifted,
					[
						{ shard: '1/2', cpuS: one, peakRssMb: 2000, fileMs },
						{ shard: '2/2', cpuS: two, peakRssMb: 1500, fileMs },
					],
					mainLevel(),
				);

			test('most files faster and less CPU in total passes, gated as the total', () => {
				const result = runWith(1584.75, 1584.75);
				expect(result.output).toContain("CPU by the shards' own test files: 3694.1 CPU-s (+9.3% against main's median)");
				expect(result.output).toContain('CPU per unit of test file time: 0.858 times the anchors (-14.2% against main\'s median), under its band of -9.3%. Neither reading is gated on this run.');
				expect(result.output).toContain(
					'so their total is gated instead, against main\'s median read the same way, with the ±8.9% margin the check uses when it counts by calibration alone',
				);
				expect(result.output).toContain(
					"total CPU at the anchors' speed by the shards' calibration: 3169.5 CPU-s against main's median of 3380 CPU-s (-6.2%, noise margin ±8.9%",
				);
				expect(result.status).toBe(0);
			});

			test('the same run under the two readings would fail on the first', () => {
				const result = checkAgainstMain(
					{ ...shifted, margin: { ...shifted.margin, suite: { ...shifted.margin.suite, everyFile: 0.2 } } },
					[
						{ shard: '1/2', cpuS: 1584.75, peakRssMb: 2000, fileMs: faster },
						{ shard: '2/2', cpuS: 1584.75, peakRssMb: 1500, fileMs: faster },
					],
					mainLevel(),
				);
				expect(result.status).toBe(1);
				expect(result.output).toContain("over budget: CPU by the shards' own test files 3694.1 CPU-s");
			});

			test('most files faster but more CPU in total than the total margin fails', () => {
				const result = runWith(1859, 1859);
				expect(result.status).toBe(1);
				expect(result.output).toContain(
					"over budget: total CPU at the anchors' speed by the shards' calibration 3718 CPU-s against main's median of 3380 CPU-s (+10%",
				);
				expect(result.output).toContain(
					'more than the margin above main (gated by calibration because CPU per unit of test file time read -14.2%, under its band: most test files got faster in this change)',
				);
			});

			test('one shard heavier while the others sped up fails on the calibration total, which the shared scale would hide', () => {
				const shard = { cpuS: 1000, peakRssMb: 1000, suite: 1000, typical: 1000 };
				const three = { ...real, anchors: { ...real.anchors, cpuS: 3000, shards: { '1/3': shard, '2/3': shard, '3/3': shard } } };
				const gated = { ...three, margin: { ...three.margin, suite: { files: 0.037, everyFile: 0.093, anchored: anchorsKey(three) } } };
				const level = mainDir(
					Array.from({ length: 10 }, () =>
						['1/3', '2/3', '3/3'].map((name) => ({ shard: name, cpuS: 1000, peakRssMb: 1000, fileMs: timed(1000) })),
					),
				);
				// Counted with one scale for the run, the median of [1, 0.8, 0.8], this run reads 3120 CPU-s (+4%).
				const result = checkAgainstMain(
					gated,
					[
						{ shard: '1/3', cpuS: 1400, peakRssMb: 1000, fileMs: timed(1000) },
						{ shard: '2/3', cpuS: 1000, peakRssMb: 1000, fileMs: timed(800) },
						{ shard: '3/3', cpuS: 1000, peakRssMb: 1000, fileMs: timed(800) },
					],
					level,
				);
				expect(result.status).toBe(1);
				expect(result.output).toContain(
					"over budget: total CPU at the anchors' speed by the shards' calibration 3400 CPU-s against main's median of 3000 CPU-s (+13.3%",
				);
			});

			test("main past a reading's ceiling still fails a run gated by calibration", () => {
				const result = checkAgainstMain(
					shifted,
					[
						{ shard: '1/2', cpuS: 1690, peakRssMb: 2000, fileMs: faster },
						{ shard: '2/2', cpuS: 1690, peakRssMb: 1500, fileMs: faster },
					],
					mainDir(
						Array.from({ length: 10 }, () => [
							{ shard: '1/2', cpuS: 1800, peakRssMb: 2000, fileMs: timed(1000) },
							{ shard: '2/2', cpuS: 1800, peakRssMb: 1500, fileMs: timed(1000) },
						]),
					),
				);
				expect(result.output).toContain('Neither reading is gated on this run');
				expect(result.status).toBe(1);
				expect(result.output).toContain(
					"over budget: CPU by the shards' own test files on main's last 10 landed runs is 3600 CPU-s, over the ceiling of 3505.1 CPU-s",
				);
			});

			test('a few much heavier files, the median file unchanged, fail on their own test files as before', () => {
				const slower = timed(1000, { [files[0]]: 3000, [files[1]]: 3000 });
				const result = runWith(1859, 1690, slower);
				expect(result.status).toBe(1);
				expect(result.output).toContain("over budget: CPU by the shards' own test files");
				expect(result.output).not.toContain('Neither reading is gated');
			});

			test('a slow runner its calibration saw passes as before', () => {
				const result = checkAgainstMain(
					shifted,
					[
						{ shard: '1/2', cpuS: 2028, calibrationS: 1.2, peakRssMb: 2000, fileMs: timed(1200) },
						{ shard: '2/2', cpuS: 1690, peakRssMb: 1500, fileMs: timed(1000) },
					],
					mainLevel(),
				);
				expect(result.output).toContain("total CPU at the anchors' speed: 3380 CPU-s, gated as the two readings below");
				expect(result.status).toBe(0);
			});

			test('every file slower alike reads the same whether the runner or the change slowed it, and fails per unit of test file time', () => {
				// A runner that slowed after its calibration and a change that slows every file by 12% leave the same numbers.
				const result = runWith(1892.8, 1892.8, timed(1120));
				expect(result.status).toBe(1);
				expect(result.output).toContain('over budget: CPU per unit of test file time 1.12 times');
				expect(result.output).not.toContain('Neither reading is gated');
			});

			test('a runner faster than its calibration saw is gated as the total too, and passes', () => {
				const result = runWith(1436.5, 1436.5, timed(850));
				expect(result.output).toContain('Neither reading is gated on this run');
				expect(result.status).toBe(0);
			});

			describe('once main lands the change', () => {
				const mainWith = (count: number, cpuS = 1584.75) =>
					mainDir(
						Array.from({ length: 10 }, (_, index) =>
							index < count
								? [
										{ shard: '1/2', cpuS, peakRssMb: 2000, fileMs: faster },
										{ shard: '2/2', cpuS, peakRssMb: 1500, fileMs: faster },
									]
								: [
										{ shard: '1/2', cpuS: 1690, peakRssMb: 2000, fileMs: timed(1000) },
										{ shard: '2/2', cpuS: 1690, peakRssMb: 1500, fileMs: timed(1000) },
									],
						),
					);
				const shard = (one: number, two = one, fileMs = faster) => [
					{ shard: '1/2', cpuS: one, peakRssMb: 2000, fileMs },
					{ shard: '2/2', cpuS: two, peakRssMb: 1500, fileMs },
				];

				test("main whose test files got faster passes its ceiling while its calibration total is under it, at every count of such runs", () => {
					for (const count of [0, 4, 5, 6, 10]) {
						const result = checkAgainstMain(shifted, shard(1584.75), mainWith(count));
						expect(result.status, `${count} of main's runs faster`).toBe(0);
						if (count < 5) expect(result.output).not.toContain('stale suite reference');
						else expect(result.output).toContain(`main's median of ${count} runs whose test files got faster`);
					}
					const result = checkAgainstMain(shifted, shard(1584.75), mainWith(10));
					expect(result.output).toContain(
						"stale suite reference: 10 of main's last 10 landed runs read CPU per unit of test file time under its band against the anchors, because most test files got faster on main",
					);
					expect(result.output).toContain('`node scripts/ci/unit-budget.mjs suite --from <runs>... --reason "..."`, then `accept`, then `landed-margin`');
					expect(result.output).toContain(
						"main's total CPU at the anchors' speed by the shards' calibration: 3169.5 CPU-s (ceiling 3680.8 CPU-s",
					);
					expect(result.output).toContain(
						"CPU by the shards' own test files: 3694.1 CPU-s against main's median of 3694.1 CPU-s (+0%, noise margin ±3.7%; main's median of 10 runs whose test files got faster, so no ceiling from the anchor)",
					);
				});

				test("main whose test files got faster still fails every run once its calibration total passes the ceiling", () => {
					const result = checkAgainstMain(shifted, shard(1859), mainWith(10, 1859));
					expect(result.status).toBe(1);
					expect(result.output).toContain(
						"over budget: total CPU at the anchors' speed by the shards' calibration on main's last 10 landed runs is 3718 CPU-s, over the ceiling of 3680.8 CPU-s",
					);
				});

				test('a run with more CPU on such a main fails on its own test files against the faster runs', () => {
					for (const count of [5, 10]) {
						const result = checkAgainstMain(shifted, shard(1743.2), mainWith(count));
						expect(result.status, `${count} of main's runs faster`).toBe(1);
						expect(result.output).toContain("over budget: CPU by the shards' own test files 4063.4 CPU-s against main's median of 3694.1 CPU-s (+10%");
					}
				});

				test('a change that undoes the speed-up fails per unit of test file time', () => {
					const result = checkAgainstMain(shifted, shard(1690, 1690, timed(1000)), mainWith(10));
					expect(result.status).toBe(1);
					expect(result.output).toContain('over budget: CPU per unit of test file time 1 times the anchors against main\'s median of 0.858');
				});

				describe('a heavier shard cannot hide behind faster ones', () => {
					const equal = { cpuS: 1000, peakRssMb: 1000, suite: 1000, typical: 1000 };
					const three = { ...real, anchors: { ...real.anchors, cpuS: 3000, shards: { '1/3': equal, '2/3': equal, '3/3': equal } } };
					const gated = { ...three, margin: { ...three.margin, suite: { files: 0.037, everyFile: 0.093, anchored: anchorsKey(three) } } };
					const level = () =>
						mainDir(
							Array.from({ length: 10 }, () =>
								['1/3', '2/3', '3/3'].map((name) => ({ shard: name, cpuS: 1000, peakRssMb: 1000, fileMs: timed(800) })),
							),
						);

					test('one shard heavier, the others level, fails on its own test files', () => {
						const result = checkAgainstMain(
							gated,
							[
								{ shard: '1/3', cpuS: 1400, peakRssMb: 1000, fileMs: timed(800) },
								{ shard: '2/3', cpuS: 1000, peakRssMb: 1000, fileMs: timed(800) },
								{ shard: '3/3', cpuS: 1000, peakRssMb: 1000, fileMs: timed(800) },
							],
							level(),
						);
						expect(result.status).toBe(1);
						expect(result.output).toContain("over budget: CPU by the shards' own test files 4250 CPU-s against main's median of 3750 CPU-s (+13.3%");
					});

					test('one shard heavier while the others sped up further fails on the calibration total', () => {
						// Counted with one scale for the run, the median of [0.8, 0.8, 0.64, 0.64, 0.64, 0.64], this run reads 3120 CPU-s (+4%).
						const result = checkAgainstMain(
							gated,
							[
								{ shard: '1/3', cpuS: 1400, peakRssMb: 1000, fileMs: timed(800) },
								{ shard: '2/3', cpuS: 1000, peakRssMb: 1000, fileMs: timed(640) },
								{ shard: '3/3', cpuS: 1000, peakRssMb: 1000, fileMs: timed(640) },
							],
							level(),
						);
						expect(result.status).toBe(1);
						expect(result.output).toContain(
							"over budget: total CPU at the anchors' speed by the shards' calibration 3400 CPU-s against main's median of 3000 CPU-s (+13.3%",
						);
					});
				});
			});

			test('replay judges each run against the landed runs before it, with measurements scaled as asked', () => {
				const dir = mkdtempSync(join(tmpdir(), 'unit-budget-replay-'));
				scratch.push(dir);
				for (let id = 100; id <= 110; id += 1)
					['1/2', '2/2'].forEach((shard, index) => {
						const folder = join(dir, String(id), `unit-budget-shard${index}-attempt1`);
						mkdirSync(folder, { recursive: true });
						writeFileSync(
							join(folder, 'measurement.json'),
							JSON.stringify({ version: 2, platform: 'linux-x64', cpuModel: 'test cpu', run: String(id), shard, attempt: 1, exitCode: 0, calibrationS: 1, cpuS: 1690, peakRssMb: 1000, fileMs: timed(1000) }),
						);
					});
				const landed = join(dir, 'landed.txt');
				writeFileSync(landed, Array.from({ length: 10 }, (_, index) => 100 + index).join('\n'));
				const only = join(dir, 'only.txt');
				writeFileSync(only, '110');
				const replay = (...args: string[]) =>
					spawnSync(
						process.execPath,
						[resolve(import.meta.dirname, 'unit-budget-replay.mjs'), '--runs', dir, '--landed', landed, '--only', only, '--budget', budgetFile(shifted), ...args],
						{ encoding: 'utf8' },
					).stdout;
				expect(replay()).toContain('replayed 1 runs (0 more lack a shard\'s measurement)\n  after: 0 fail');
				// Every file 14.2% faster at 10% more CPU: the total fails.
				expect(replay('--files', '0.858', '--cpu', '1.1')).toContain('after: 1 fail (CPU 1, memory 0, other 0)');
				expect(replay('--files', '0.858', '--cpu', '0.938')).toContain('after: 0 fail');
			});
		});

		test('landed-margin takes the largest deviation of each reading from the runs before it', () => {
			const measured = (run: number, cpu: number, fileMs: number) => ({
				source: String(run),
				measurements: ['1/2', '2/2'].map((shard, index) => ({
					version: 2,
					platform: 'linux-x64',
					cpuModel: 'test cpu',
					exitCode: 0,
					attempt: 1,
					run: String(run),
					shard,
					calibrationS: 1,
					cpuS: cpu * (index + 1),
					peakRssMb: 1000,
					fileMs: timed(fileMs),
				})),
			});
			// Run 13 spends 6% more CPU while its files take 6% longer; run 14 spends 3% more CPU in files that take no longer.
			const runs = [
				...[10, 11, 12].map((run) => measured(run, 100, 1000)),
				measured(13, 106, 1060),
				measured(14, 103, 1000),
				measured(15, 100, 1000),
			];
			const derived = deriveSuiteMargin(split, runs.reverse(), 'six runs', '2026-11-29', 3, 3);
			expect(derived.margin.suite).toMatchObject({
				files: 0.03,
				everyFile: 0.06,
				anchored: anchorsKey(split),
				readings: 3,
			});
			expect(derived.history.at(-1)).toMatchObject({ change: 'suite margin', reason: 'six runs' });
			expect(() => deriveSuiteMargin(split, runs, 'six runs', '2026-11-29', 3, 4)).toThrow('a margin needs 4');
			// Run 21 read 10% low and never landed: against landed runs alone, run 22 reads level.
			const queue = [measured(20, 100, 1000), measured(21, 90, 900), measured(22, 100, 1000)];
			expect(deriveSuiteMargin(split, queue, 'queue', '2026-11-29', 1, 2).margin.suite.everyFile).toBe(0.112);
			const landed = new Set(['20', '22']);
			expect(deriveSuiteMargin(split, queue, 'queue', '2026-11-29', 1, 2, landed).margin.suite.everyFile).toBe(0);
			// After the suite is divided over more shards, the runs from before are read by the budget of their time.
			const redivided = {
				...split,
				anchors: {
					...split.anchors,
					shards: Object.fromEntries(['1/3', '2/3', '3/3'].map((shard) => [shard, split.anchors.shards['1/2']])),
				},
			};
			expect(() => deriveSuiteMargin(redivided, runs, 'six runs', '2026-11-29', 3, 3)).toThrow('0 runs counted');
			expect(deriveSuiteMargin(redivided, runs, 'six runs', '2026-11-29', 3, 3, null, split).margin.suite).toMatchObject({
				files: 0.03,
				everyFile: 0.06,
				anchored: anchorsKey(redivided),
			});
			// As in main's baseline, a run without file timings fills a place in the window and gives no reading.
			const untimed = measured(31, 100, 1000);
			for (const m of untimed.measurements) delete (m as { fileMs?: unknown }).fileMs;
			const mixed = [measured(30, 100, 1000), untimed, measured(32, 106, 1060)];
			expect(deriveSuiteMargin(split, mixed, 'mixed', '2026-11-29', 2, 1).margin.suite).toMatchObject({
				everyFile: 0.06,
				readings: 1,
			});
		});
	});

	test("the committed margin refuses a test set just heavier than it against main's median", () => {
		const committed = JSON.parse(readFileSync(resolve(import.meta.dirname, 'unit-budget.json'), 'utf8'));
		const { files } = committed.margin.suite;
		const cpuModel = 'AMD EPYC 7763 64-Core Processor';
		const anchors = committed.anchors.shards as Record<string, { suite: number; peakRssMb: number }>;
		const heavier = (by: number): Shard[] =>
			Object.entries(anchors).map(([shard, anchor]) => ({
				shard,
				cpuModel,
				cpuS: anchor.suite * committed.suite.pace[cpuModel] * (1 + by),
				calibrationS: committed.models.calibrationS[cpuModel],
				peakRssMb: anchor.peakRssMb,
				fileMs: committed.suite.files,
			}));
		const main = mainDir(Array.from({ length: 10 }, () => heavier(0)));

		const passed = checkAgainstMain(committed, heavier(files - 0.001), main);
		expect(passed.output).toContain("CPU by the shards' own test files");
		expect(passed.output).toContain("against main's median");
		expect(passed.status).toBe(0);
		const refused = checkAgainstMain(committed, heavier(files + 0.001), main);
		expect(refused.status).toBe(1);
		expect(refused.output.match(/over budget: .*?(?= [\d.]+ CPU-s)/g)).toEqual([
			"over budget: CPU by the shards' own test files",
		]);
	});

	test('anchors accepted with another suite reference are stale', () => {
		const result = check({ ...budget, suite: { ...suite, pace: { 'test cpu': 1.1 } } }, [
			{ shard: '1/2', cpuS: 100, peakRssMb: 2000, fileMs: timed(1000) },
			{ shard: '2/2', cpuS: 200, peakRssMb: 1500, fileMs: timed(1000) },
		]);
		expect(result.status).toBe(1);
		expect(result.output).toContain(
			'stale anchor: the suite reference changed after the anchors were accepted',
		);
	});

	test('renamed test files keep the anchors, a changed, added or removed time does not', () => {
		const key = suiteKey(budget);
		const entries = Object.entries(suite.files);
		const withFiles = (files: [string, number][]) =>
			suiteKey({ suite: { ...suite, files: Object.fromEntries(files) } });
		const [[first, ms], ...rest] = entries;
		const mixed: [string, number][] = [[first, ms + 5], ...rest];
		expect(withFiles([...rest, ['test/moved/renamed.test.ts', ms]])).toBe(key);
		expect(withFiles([...rest, ['test/moved/renamed.test.ts', ms + 5]])).toBe(withFiles(mixed));
		expect(withFiles(mixed)).not.toBe(key);
		expect(withFiles(rest)).not.toBe(key);
		expect(withFiles([...entries, ['test/added.test.ts', ms]])).not.toBe(key);
	});

	test('a new suite file name must name a file, one the base already had may not', () => {
		const shards = measurementsDir([
			{ shard: '1/2', cpuS: 100, peakRssMb: 2000 },
			{ shard: '2/2', cpuS: 200, peakRssMb: 1500 },
		]);
		const named = (...names: string[]) =>
			budgetFile({ ...budget, suite: { ...suite, files: Object.fromEntries(names.map((name) => [name, 1000])) } });
		const against = (base: string, ...names: string[]) =>
			run('check', '--budget', named(...names), '--measurements', shards, '--base-budget', named(base)).output;
		const here = 'scripts/ci/unit-budget.test.ts';
		const complaint = 'no such file exists';
		expect(against('test/old.test.ts', 'test/typo.test.ts')).toContain(`::error::test/typo.test.ts is new`);
		expect(against('test/old.test.ts', here)).not.toContain(complaint);
		expect(against('test/old.test.ts', 'test/old.test.ts')).not.toContain(complaint);
	});

	test("suite fits each file's reference and each model's CPU-s per unit of pace; accept anchors each reading", () => {
		// Model B spends 1.5 times A's CPU-s on a shard while its files run 1.2 times slower: 1.25 times the CPU-s per unit of pace.
		const runs = Array.from({ length: 6 }, (_, index) => [
			{
				shard: '1/2',
				cpuModel: 'A',
				cpuS: 100,
				peakRssMb: 1000,
				run: String(10 + index),
				fileMs: { ...timed(1000), 'test/rare.test.ts': 500, 'test/quick.test.ts': 50 },
			},
			{
				shard: '2/2',
				cpuModel: 'B',
				cpuS: 300,
				peakRssMb: 1000,
				run: String(10 + index),
				fileMs: timed(1200),
			},
			{
				shard: '1/2',
				cpuModel: 'B',
				cpuS: 150,
				peakRssMb: 1000,
				run: String(10 + index),
				fileMs: timed(1200),
			},
			{
				shard: '2/2',
				cpuModel: 'A',
				cpuS: 200,
				peakRssMb: 1000,
				run: String(10 + index),
				fileMs: timed(1000),
			},
		]);
		runs[0][0].fileMs = { ...runs[0][0].fileMs, 'test/new.test.ts': 800 };
		const path = budgetFile(anchored);
		const args = runs.flatMap((shards) => ['--from', measurementsDir(shards)]);
		expect(run('suite', '--budget', path, ...args).output).toContain('suite needs --reason');
		const measured = runs.flatMap((shards, index) =>
			shards.map((shard) => ({ version: 2, platform: 'linux-x64', exitCode: 0, attempt: 1, calibrationS: 1, ...shard, source: String(index) })),
		);
		// The command itself also starts Vitest to list the files that share a worker.
		const fit = (reason: string, sharing?: Set<string>) =>
			deriveSuite(anchored, [{ source: 'all', measurements: measured }], reason, undefined, undefined, undefined, undefined, sharing);
		const fitted = fit('two models');
		writeFileSync(path, JSON.stringify(fitted));
		expect(Object.keys(fitted.suite.files)).toEqual([...files, 'test/rare.test.ts'].sort());
		expect(fitted.suite.files[files[0]]).toBe(1100);
		expect(fitted.suite.pace.B / fitted.suite.pace.A).toBeCloseTo(1.25, 2);
		expect(fitted.history.at(-1)).toMatchObject({ change: 'suite', reason: 'two models' });
		const withoutShared = fit('one file shares a worker', new Set([files[0]!]));
		expect(Object.keys(withoutShared.suite.files)).toEqual(Object.keys(fitted.suite.files).filter((file) => file !== files[0]));
		expect(run('accept', '--budget', path, ...args, '--reason', 'anchors').status).toBe(0);
		const { anchors } = JSON.parse(readFileSync(path, 'utf8'));
		expect(anchors.suite).toBe(suiteKey(fitted));
		expect(anchors.shards['1/2'].suite).toBeGreaterThan(0);
		expect(anchors.shards['2/2'].suite).toBeGreaterThan(0);
	});
});

test('measure without an output file runs the command and keeps its exit code', () => {
	const result = spawnSync(
		process.execPath,
		[script, 'measure', '--', process.execPath, '-e', 'process.exit(3)'],
		{
			encoding: 'utf8',
			env: { ...process.env, MARKLESS_UNIT_BUDGET_OUT: '' },
		},
	);
	expect(result.status).toBe(3);
});

describe('peak attribution', () => {
	const MB = 2 ** 20;
	// 1: vitest main; 10 and 20: workers; 11: a Chromium under worker 10, 12 its renderer; 21: a build child of worker 20.
	const procs = [
		{ pid: 1, ppid: 0, rss: 300 * MB },
		{ pid: 10, ppid: 1, rss: 400 * MB },
		{ pid: 11, ppid: 10, rss: 500 * MB },
		{ pid: 12, ppid: 11, rss: 250 * MB },
		{ pid: 20, ppid: 1, rss: 200 * MB },
		{ pid: 21, ppid: 20, rss: 600 * MB },
	];
	const fileOf = new Map([
		[10, 'packages/a/test/browser.test.ts'],
		[20, 'packages/b/test/build.test.ts'],
	]);
	const kinds = new Map([
		[1, 'node vitest.mjs'],
		[10, 'node forks.js'],
		[11, 'chrome'],
		[12, 'chrome'],
		[20, 'node forks.js'],
		[21, 'node fixture-build-child.ts'],
	]);

	test('a test file owns every process under its worker, largest file first', () => {
		const groups = attribute(procs, fileOf, ({ pid }) => kinds.get(pid) ?? '?');
		expect(groups).toEqual([
			{
				file: 'packages/a/test/browser.test.ts',
				mb: 1150,
				parts: { chrome: 750, 'node forks.js': 400 },
			},
			{
				file: 'packages/b/test/build.test.ts',
				mb: 800,
				parts: { 'node fixture-build-child.ts': 600, 'node forks.js': 200 },
			},
			{
				file: expect.stringContaining('no test file'),
				mb: 300,
				parts: { 'node vitest.mjs': 300 },
			},
		]);
	});

	test('the report lists the files alive at the peak', () => {
		const groups = attribute(procs, fileOf);
		const text = describePeak({ shard: '1/3', peakRssMb: 2250, atPeak: { atS: 12.5, groups } });
		expect(text.split('\n')).toEqual([
			'  shard 1/3 at its peak (2250 MB, 12.5 s in):',
			'    1150 MB  packages/a/test/browser.test.ts  (process 1150)',
			'    800 MB  packages/b/test/build.test.ts  (process 800)',
			expect.stringMatching(/^ {4}300 MB {2}\(no test file/),
		]);
		expect(describePeak({ shard: '2/3', peakRssMb: 1 })).toContain('no per-file attribution');
	});

	test('a process is named by its program, or for node by the script it runs', () => {
		expect(
			processLabel([
				'/opt/ms-playwright/chromium_headless_shell-1/chrome-headless-shell --type=renderer --no-sandbox',
			]),
		).toBe('chrome-headless-shell');
		expect(
			processLabel([
				'/usr/bin/node',
				'--require',
				'/repo/node_modules/vitest/suppress-warnings.cjs',
				'--conditions',
				'node',
				'/repo/node_modules/vitest/dist/workers/forks.js',
			]),
		).toBe('node forks.js');
		expect(
			processLabel(['/usr/bin/node', '/repo/test/support/fixture-build-child.ts', '{}']),
		).toBe('node fixture-build-child.ts');
	});
});

describe('memory held outside the build slot', () => {
	const big = 'packages/a/test/big.test.ts';
	const heavyFile = (slotHolders: { test: string }[]) => {
		const dir = mkdtempSync(join(tmpdir(), 'unit-budget-heavy-'));
		scratch.push(dir);
		const path = join(dir, 'heavy-tests.json');
		writeFileSync(
			path,
			JSON.stringify({ inWorkerBuilds: { tests: [] }, slotHolders: { tests: slotHolders } }),
		);
		return path;
	};
	const changedFile = (files: string[]) => {
		const dir = mkdtempSync(join(tmpdir(), 'unit-budget-changed-'));
		scratch.push(dir);
		const path = join(dir, 'changed.txt');
		writeFileSync(path, files.join('\n'));
		return path;
	};
	const checkWith = (
		shard1: Partial<Shard>,
		{ holders = [], changed }: { holders?: { test: string }[]; changed?: string[] } = {},
	) =>
		run(
			'check',
			'--budget',
			budgetFile(anchored),
			'--measurements',
			measurementsDir([
				{ shard: '1/2', cpuS: 100, peakRssMb: 2000, ...shard1 },
				{ shard: '2/2', cpuS: 200, peakRssMb: 1500 },
			]),
			'--heavy',
			heavyFile(holders),
			...(changed ? ['--changed', changedFile(changed)] : []),
		);
	const over = { fileUnslottedPeaksMb: { [big]: SLOT_HOLDER_FAIL_MB + 1 } };

	test('fails for a file the change touches when it is over the line, naming it and both ways out', () => {
		const result = checkWith(over, { changed: [big] });
		expect(result.status).toBe(1);
		expect(result.output).toContain(
			`::error::${big} held ${SLOT_HOLDER_FAIL_MB + 1} MB outside the build slot (shard 1/2, run 42)`,
		);
		expect(result.output).toContain('list it under "slotHolders"');
		expect(result.output).toContain('or make it keep less outside the slot');
	});

	test('only reports a file the change did not touch, however far over', () => {
		const result = checkWith(over, { changed: ['packages/other/src/x.ts'] });
		expect(result.status).toBe(0);
		expect(result.output).toContain(`::warning::${big} held ${SLOT_HOLDER_FAIL_MB + 1} MB`);
		expect(result.output).toContain('files over the 1024 MB slot line without holding the slot: 1');
	});

	test('fails nothing without a changed-file set', () => {
		expect(checkWith(over).status).toBe(0);
	});

	test('a touched file between the line and the noise margin is reported, not failed', () => {
		const result = checkWith(
			{ fileUnslottedPeaksMb: { [big]: SLOT_HOLDER_FAIL_MB } },
			{ changed: [big] },
		);
		expect(result.status).toBe(0);
		expect(result.output).toContain(`::warning::${big} held ${SLOT_HOLDER_FAIL_MB} MB`);
	});

	test('a listed file passes', () => {
		expect(checkWith(over, { holders: [{ test: big }], changed: [big] }).status).toBe(0);
	});

	test('a listed file far under the line is stale: reported, and failed when touched', () => {
		const light = { fileMs: { [big]: 1000 }, filePeaksMb: { [big]: SLOT_HOLDER_STALE_MB - 1 } };
		const untouched = checkWith(light, { holders: [{ test: big }], changed: [] });
		expect(untouched.status).toBe(0);
		expect(untouched.output).toContain(`::warning::stale: ${big} is listed under "slotHolders"`);
		expect(checkWith(light, { holders: [{ test: big }], changed: [big] }).status).toBe(1);
	});

	test('reports the share of a shard under whole-file holds, and fails a list change past the ceiling', () => {
		const serial = { wallS: 100, wholeFileSlotS: 100 * SLOT_HELD_SHARE + 1 };
		const result = checkWith(serial, { changed: [] });
		expect(result.status).toBe(0);
		expect(result.output).toContain('shard 1/2 ran 51 s of its 100 s under a whole-file slot hold (51%, ceiling 50%)');
		expect(checkWith(serial, { changed: ['scripts/ci/heavy-tests.json'] }).status).toBe(1);
	});

	test('reads which files hold a slot and whether one is held for a whole file', () => {
		const dir = mkdtempSync(join(tmpdir(), 'unit-budget-slots-'));
		scratch.push(dir);
		mkdirSync(join(dir, '0'));
		writeFileSync(join(dir, '0', 'pid'), '20');
		writeFileSync(join(dir, '0', 'held'), 'file');
		mkdirSync(join(dir, '1'));
		const fileOf = new Map([
			[10, 'packages/a/test/a.test.ts'],
			[20, 'packages/b/test/b.test.ts'],
		]);
		const reading = readSlots(dir, fileOf);
		expect([...reading.holding]).toEqual(['packages/b/test/b.test.ts']);
		expect(reading.wholeFile).toBe(true);
		expect(readSlots(join(dir, 'missing'), fileOf)).toEqual({ holding: new Set(), wholeFile: false });
	});

	test('a file that held a slot at either read of a sample is not charged with memory outside it', () => {
		const state = { filePeaks: new Map(), unslottedPeaks: new Map(), wholeFileHeldSamples: 0 };
		const groups = [
			{ file: 'packages/a/test/build.test.ts', mb: 1500, parts: {} },
			{ file: 'packages/b/test/sweep.test.ts', mb: 1200, parts: {} },
			{ file: '(no test file: vitest main process, pnpm, the wrapper)', mb: 900, parts: {} },
		];
		const none = { holding: new Set<string>(), wholeFile: false };
		recordSample(state, groups, { holding: new Set(['packages/a/test/build.test.ts']), wholeFile: false }, none);
		recordSample(state, groups, none, { holding: new Set(), wholeFile: true });
		expect(state.filePeaks.get('packages/a/test/build.test.ts')).toBe(1500);
		expect([...state.unslottedPeaks]).toEqual([
			['packages/b/test/sweep.test.ts', 1200],
			['packages/a/test/build.test.ts', 1500],
		]);
		expect(state.wholeFileHeldSamples).toBe(1);
	});

	test('the setup file holds the slot for files under inWorkerBuilds and slotHolders', () => {
		const manifest = {
			inWorkerBuilds: { scope: [], tests: [{ test: 'a.test.ts', why: '' }] },
			slotHolders: { why: '', tests: [{ test: 'b.test.ts', peakMb: 2000, run: '1', why: '' }] },
		};
		expect(holdsSlotForFile(manifest, 'a.test.ts')).toBe(true);
		expect(holdsSlotForFile(manifest, 'b.test.ts')).toBe(true);
		expect(holdsSlotForFile(manifest, 'c.test.ts')).toBe(false);
	});
});

test('the recorded file times are the median of the green measurements, for files of a second or more', () => {
	const measured = (run: string, ms: number, exitCode = 0) => ({
		run,
		exitCode,
		fileMs: { 'long.test.ts': ms, 'short.test.ts': 40 },
	});
	const runs = [measured('3', 5000), measured('1', 3000), measured('2', 4000), measured('4', 90_000, 1)];
	expect(fileTimes(runs.map((m) => ({ measurements: [m] })))).toEqual({
		runs: ['1', '2', '3'],
		files: { 'long.test.ts': 4000 },
	});
});
