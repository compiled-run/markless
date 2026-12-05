#!/usr/bin/env node
// Replays unit-budget.mjs check over downloaded CI measurements, each run against the landed runs before it, with this file's logic and, given --before, another copy's.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

const USAGE = `usage: node scripts/ci/unit-budget-replay.mjs --runs <dir> --landed <file> [--before <unit-budget.mjs>] [--budget <file>] [--only <file>] [--cpu <factor>] [--files <factor>] [--json]

  --runs    one folder per CI run, named by its run id, holding that run's unit-budget-* artifacts
  --landed  run ids of main's landed merge-queue runs, one per line: each replayed run is compared with the newest of
            them before it, as \`unit-budget.mjs main\` downloads them for check
  --before  another copy of unit-budget.mjs (\`git show origin/main:scripts/ci/unit-budget.mjs\`) to replay beside this one
  --only    replay only the run ids listed in this file (default: every folder under --runs)
  --cpu     multiply each replayed run's CPU-seconds by this factor (default 1)
  --files   multiply each replayed run's test file durations by this factor (default 1)`;

const value = (args, name) => {
	const at = args.indexOf(name);
	return at === -1 ? undefined : args[at + 1];
};

const ids = (path) => readFileSync(path, 'utf8').split(/\s+/).filter(Boolean);

/** What a verdict failed on: 'cpu', 'memory', 'other', or nothing. */
export function failedOn(failures) {
	const kinds = new Set();
	for (const failure of failures) {
		if (failure.startsWith('over budget: largest shard peak RSS')) kinds.add('memory');
		else if (failure.startsWith('over budget: ')) kinds.add('cpu');
		else kinds.add('other');
	}
	return [...kinds].sort();
}

/** Scales a run's measurements: its CPU-seconds by `cpu`, every test file's duration by `files`. */
export function scaled(measurements, cpu, files) {
	return measurements.map((m) => ({
		...m,
		cpuS: m.cpuS * cpu,
		fileMs: m.fileMs
			? Object.fromEntries(Object.entries(m.fileMs).map(([file, ms]) => [file, ms * files]))
			: m.fileMs,
	}));
}

/** Each run's verdict under every given copy of the check, against the landed runs before it, oldest run first. */
export function replay({ checks, budget, heavy, runs, landed, only = null, cpu = 1, files = 1, keep = checks.after.MAIN_RUNS }) {
	const order = [...runs.keys()].sort((a, b) => Number(a) - Number(b));
	const landedOrder = order.filter((id) => landed.has(id));
	const rows = [];
	const shards = Object.keys(budget.anchors?.shards ?? {}).sort().join(',');
	const complete = (id) => [...checks.after.latestPerShard(runs.get(id)).keys()].sort().join(',') === shards;
	for (const id of order) {
		if (only && !only.has(id)) continue;
		if (!complete(id)) {
			rows.push({ run: id, landed: landed.has(id), incomplete: true });
			continue;
		}
		const mainRuns = landedOrder
			.filter((other) => Number(other) < Number(id))
			.slice(-keep)
			.reverse()
			.map((other) => ({ source: other, measurements: runs.get(other) }));
		const measurements = scaled(runs.get(id), cpu, files);
		const verdicts = Object.fromEntries(
			Object.entries(checks).map(([name, check]) => {
				const result = check.evaluate(budget, measurements, heavy, null, mainRuns);
				return [name, { failed: failedOn(result.failures), failures: result.failures, report: result.report }];
			}),
		);
		rows.push({ run: id, landed: landed.has(id), verdicts });
	}
	return rows;
}

const readRuns = (dir, readMeasurements) => {
	const runs = new Map();
	for (const name of readdirSync(dir)) {
		const path = join(dir, name);
		if (!/^\d+$/.test(name) || !statSync(path).isDirectory()) continue;
		const measurements = readMeasurements(path);
		if (measurements.length) runs.set(name, measurements);
	}
	return runs;
};

async function main(args) {
	const dir = value(args, '--runs');
	const landedFile = value(args, '--landed');
	if (!dir || !landedFile) {
		console.error(USAGE);
		return 2;
	}
	const after = await import(pathToFileURL(join(here, 'unit-budget.mjs')).href);
	const checks = { after };
	const beforePath = value(args, '--before');
	if (beforePath) checks.before = await import(pathToFileURL(resolve(beforePath)).href);
	const budget = JSON.parse(readFileSync(resolve(value(args, '--budget') ?? join(here, 'unit-budget.json')), 'utf8'));
	const heavy = JSON.parse(readFileSync(join(here, 'heavy-tests.json'), 'utf8'));
	const onlyFile = value(args, '--only');
	const rows = replay({
		checks,
		budget,
		heavy,
		runs: readRuns(resolve(dir), after.readMeasurements),
		landed: new Set(ids(resolve(landedFile))),
		only: onlyFile ? new Set(ids(resolve(onlyFile))) : null,
		cpu: Number(value(args, '--cpu') ?? 1),
		files: Number(value(args, '--files') ?? 1),
	});
	if (args.includes('--json')) {
		console.log(
			JSON.stringify(
				rows.map(({ run, landed, incomplete, verdicts }) =>
					incomplete
						? { run, landed, incomplete }
						: { run, landed, verdicts: Object.fromEntries(Object.entries(verdicts).map(([name, v]) => [name, { failed: v.failed, failures: v.failures, report: v.report }])) },
				),
			),
		);
		return 0;
	}
	const names = Object.keys(checks);
	const skipped = rows.filter((row) => row.incomplete).length;
	const read = rows.filter((row) => !row.incomplete);
	const failing = (name, kind) => read.filter((row) => row.verdicts[name].failed.includes(kind)).length;
	console.log(`replayed ${read.length} runs (${skipped} more lack a shard's measurement)`);
	for (const name of names)
		console.log(
			`  ${name}: ${read.filter((row) => row.verdicts[name].failed.length).length} fail (CPU ${failing(name, 'cpu')}, memory ${failing(name, 'memory')}, other ${failing(name, 'other')})`,
		);
	if (checks.before)
		for (const row of read) {
			const was = row.verdicts.before.failed.includes('cpu');
			const now = row.verdicts.after.failed.includes('cpu');
			if (was === now) continue;
			console.log(`\nrun ${row.run}: CPU ${was ? 'failed' : 'passed'} before, ${now ? 'fails' : 'passes'} now`);
			console.log(row.verdicts.after.report.split('\n').filter((line) => /CPU|test file time|Why/.test(line)).join('\n'));
		}
	return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
	main(process.argv.slice(2)).then(
		(code) => process.exit(code),
		(error) => {
			console.error(error.message);
			process.exit(2);
		},
	);
