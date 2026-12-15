import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { rolldown } from 'rolldown';
import { expect, test } from 'vitest';
import { decideSetupCall } from '../src/build-time-setup/decide.ts';
import { runSetupCalls, type SetupRunCall } from '../src/build-time-setup/evaluate.ts';
import { bundleRunFile } from '../src/build-time-setup/run-file.ts';
import { unpackStoredValue } from '../src/build-time-setup/stored-setup-runtime.ts';
import { WORK_COUNT_EXPORT, workCountExport } from '../src/build-time-setup/work-count.ts';
import type { LinkResolveContext } from '../src/link-driver.ts';
import { packedCircles } from './fixtures/work-count/packing.ts';
import { settledRope } from './fixtures/work-count/rope.ts';
import { relaxedPoints } from './fixtures/work-count/stipple.ts';

// A call that reads no app file is stored when the work it does, counted in the build's run, is large for the size of
// its result. The count is a fact of the code and its arguments, so it is pinned here and must match on every machine.

const fixtures = join(import.meta.dirname, 'fixtures', 'work-count');
const app = mkdtempSync(join(tmpdir(), 'markless-work-count-'));
const publicDir = join(app, 'public');
mkdirSync(publicDir, { recursive: true });
const options = { publicDir, workDir: join(app, 'work'), display: (path: string) => path };

// Resolves as a build does for these fixtures: relative files, and packages from the importer's own node_modules.
const context = {
	resolve: async (specifier: string, importer: string) =>
		specifier.startsWith('.')
			? resolve(dirname(importer), specifier)
			: createRequire(importer).resolve(specifier),
} as unknown as LinkResolveContext;

writeFileSync(
	join(app, 'shapes.ts'),
	`export function gridSum(size: number) {
	let total = 0;
	for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) total += x * y;
	return total;
}
export function fib(n: number): number {
	return n < 2 ? n : fib(n - 1) + fib(n - 2);
}
export const squares = (n: number) =>
	Array.from({ length: n }, (_, i) => i * i).filter((value) => value % 3 === 0).reduce((sum, value) => sum + value, 0);
class Point {
	x: number;
	y: number;
	constructor(x: number, y: number) { this.x = x; this.y = y; }
	plus(other: Point) { return new Point(this.x + other.x, this.y + other.y); }
}
export function walk(steps: number) {
	let at = new Point(0, 0);
	const step = new Point(1, 2);
	for (let i = 0; i < steps; i++) { at = at.plus(step); }
	return { x: at.x, y: at.y };
}
export function edges() {
	'use strict'
	const pairs = [[1, 2], [3, 4]] as const
	const swap = ([a, b]: readonly [number, number]) => ({ a: b, b: a })
	const seen: number[] = []
	new Set(seen)
	let i = 0
	while (i < 3) i++
	do i--; while (i > 0)
	outer: for (const row of [[1, 2], [3]]) for (const cell of row) { if (cell === 2) continue outer; seen.push(cell) }
	const box = { get size() { return seen.length }, ...{ extra: [\`\${[1, 2]}\`] } }
	function* upTo(n: number) { for (let k = 0; k < n; k++) yield k }
	return { swapped: pairs.map(swap), seen, size: box.size!, counted: [...upTo(3)], extra: box.extra }
}
export const tags = (...names: string[]) => names.map((name) => ({ name }));
export function paired(size: number) {
	let total = 0;
	for (let i = 0, j = size; i < size; i++, j--) total += i * j;
	return total;
}
export function rising(from: number, to: number) {
	const out: number[] = [];
	for (let at = from; at < to; ) { out.push(at); at += 1 + Math.abs(at) / 10; }
	return out;
}
export function corner(size: number) {
	const square = (side: number) => ({ side, area: side * side });
	return { small: square(size), big: square(size * 2), at: [0, 0] };
}
export function jittered() {
	let spins = 0;
	const extra = Math.floor(Math.random() * 1000);
	for (let i = 0; i < 2_000_000 + extra; i++) spins = 0;
	return { spins };
}
`,
);

const SHAPES: readonly (SetupRunCall & { readonly work: number })[] = [
	// One entry, 100 outer and 10,000 inner iterations.
	{ exportName: 'gridSum', args: [100], resultFile: 'grid.bin', work: 10_101 },
	// fib(20) makes 21,891 calls.
	{ exportName: 'fib', args: [20], resultFile: 'fib.bin', work: 21_891 },
	// The arrow, `{ length }`, 300 `from` callbacks, 300 `filter` callbacks and 100 `reduce` callbacks; the arrays
	// the built-ins make are not counted.
	{ exportName: 'squares', args: [300], resultFile: 'squares.bin', work: 702 },
	// Two points made, then per step one iteration, a `plus` call and the point it makes.
	{ exportName: 'walk', args: [1_000], resultFile: 'walk.bin', work: 4_006 },
	// Syntax the counter must keep working: directives, `as const`, no semicolons, loops without braces, labels,
	// getters, spreads, generators. An arrow returning an object counts its entry and the object.
	{ exportName: 'edges', args: [], resultFile: 'edges.bin', work: 35 },
];

async function plainBundle(entry: string, outFile: string) {
	const build = await rolldown({ input: entry, platform: 'node', logLevel: 'silent' });
	await build.write({ file: outFile, format: 'esm', codeSplitting: false });
	await build.close();
}

async function countedBundle(entry: string, outFile: string) {
	const virtual = `${entry}.counted-entry.ts`;
	const names = SHAPES.map((call) => call.exportName).join(', ');
	await bundleRunFile(context, {
		entry: virtual,
		virtualSources: new Map([
			[virtual, `export { ${names} } from ${JSON.stringify(entry)};\n${workCountExport}\n`],
		]),
		env: {},
		outFile,
	});
}

const run = (file: string, seed: number, clockOffsetMs: number, folder: string) => {
	const outDir = join(app, folder);
	mkdirSync(outDir, { recursive: true });
	return runSetupCalls({
		file,
		calls: SHAPES,
		publicDir,
		seed,
		clockOffsetMs,
		outDir,
		workCount: WORK_COUNT_EXPORT,
	});
};

test('the counted work of a call is the same number in every run, pinned for loops, recursion, built-ins and classes', async () => {
	const counted = join(app, 'counted.mjs');
	await countedBundle(join(app, 'shapes.ts'), counted);
	const first = await run(counted, 1, 0, 'counted-a');
	const second = await run(counted, 2, 9_000_000, 'counted-b');
	const work = (outputs: typeof first) => outputs.map((output) => (output.ok ? output.work : output.reason));
	expect(work(first)).toEqual(SHAPES.map((call) => call.work));
	expect(work(second)).toEqual(work(first));
}, 60_000);

test('counting does not change what a call computes', async () => {
	const plain = join(app, 'plain.mjs');
	const counted = join(app, 'counted-same.mjs');
	await plainBundle(join(app, 'shapes.ts'), plain);
	await countedBundle(join(app, 'shapes.ts'), counted);
	const shas = async (file: string, folder: string) =>
		(await run(file, 1, 0, folder)).map((output) => (output.ok ? output.sha : output.reason));
	const plainShas = await shas(plain, 'plain');
	expect(plainShas.every((sha) => /^[0-9a-f]{64}$/.test(sha))).toBe(true);
	expect(await shas(counted, 'counted-same')).toEqual(plainShas);
	const edges = unpackStoredValue(new Uint8Array(readFileSync(join(app, 'counted-same', 'edges.bin'))).buffer);
	expect(edges).toEqual({
		swapped: [
			{ a: 2, b: 1 },
			{ a: 4, b: 3 },
		],
		seen: [1, 3],
		size: 2,
		counted: [0, 1, 2],
		extra: ['1,2'],
	});
}, 60_000);

// Counted by the build on macOS arm64; CI checks the same numbers on Linux x64.
const LIBRARY_WORK = { rope: 8_049_051, points: 494_243 };

const fixtureCall = (file: string, exportName: string, args: unknown[]) =>
	decideSetupCall(
		context,
		join(fixtures, 'page.ts'),
		{ start: 0, end: 1, specifier: `./${file}`, exportName, args },
		options,
	);

const stored = (decision: Awaited<ReturnType<typeof fixtureCall>>) =>
	unpackStoredValue(new Uint8Array(decision.stored!).buffer);

const LIBRARY_CALLS: readonly SetupRunCall[] = [
	{ exportName: 'settledRope', args: [64, 1_200], resultFile: 'rope.bin' },
	{ exportName: 'relaxedPoints', args: [120, 10, 640, 480], resultFile: 'points.bin' },
];

// Hand-written in the shapes of a 3D maths library (a vector class with module scratch) and a triangulation library
// (a module scratch array): the PR records the same checks run on the real libraries outside the repo.
test('library-shaped code: counting changes nothing it computes, and its counts are the same in every run', async () => {
	const entry = join(fixtures, 'libraries.counted-entry.ts');
	const exports = `export { settledRope } from './rope.ts';\nexport { relaxedPoints } from './stipple.ts';\n`;
	const plainEntry = join(app, 'libraries.ts');
	writeFileSync(
		plainEntry,
		`export { settledRope } from ${JSON.stringify(join(fixtures, 'rope.ts'))};\nexport { relaxedPoints } from ${JSON.stringify(join(fixtures, 'stipple.ts'))};\n`,
	);
	const counted = join(app, 'libraries-counted.mjs');
	await bundleRunFile(context, {
		entry,
		virtualSources: new Map([[entry, `${exports}${workCountExport}\n`]]),
		env: {},
		outFile: counted,
	});
	const plain = join(app, 'libraries-plain.mjs');
	await plainBundle(plainEntry, plain);
	const runLibraries = (file: string, seed: number, folder: string) => {
		const outDir = join(app, folder);
		mkdirSync(outDir, { recursive: true });
		return runSetupCalls({
			file,
			calls: LIBRARY_CALLS,
			publicDir,
			seed,
			clockOffsetMs: 0,
			outDir,
			workCount: WORK_COUNT_EXPORT,
		});
	};
	const first = await runLibraries(counted, 1, 'libraries-a');
	const second = await runLibraries(counted, 2, 'libraries-b');
	const bare = await runLibraries(plain, 1, 'libraries-plain');
	const facts = (outputs: typeof first) =>
		outputs.map((output) => (output.ok ? [output.sha, output.work] : output.reason));
	expect(facts(first)).toEqual(facts(second));
	expect(first.map((output) => (output.ok ? output.work : null))).toEqual([LIBRARY_WORK.rope, LIBRARY_WORK.points]);
	expect(bare.map((output) => (output.ok ? output.sha : output.reason))).toEqual(
		first.map((output) => (output.ok ? output.sha : output.reason)),
	);
	const value = (folder: string, file: string) =>
		unpackStoredValue(new Uint8Array(readFileSync(join(app, folder, file))).buffer);
	expect(value('libraries-a', 'rope.bin')).toEqual(settledRope(64, 1_200));
	expect(value('libraries-a', 'points.bin')).toEqual(relaxedPoints(120, 10, 640, 480));
}, 60_000);

test('plain code that reads no app file and works hard for a small result is stored, bit-identical to computing it', async () => {
	const circles = await fixtureCall('packing.ts', 'packedCircles', [300, 120]);
	expect(circles.chosen).toBe('inline');
	expect(circles.reasons.at(-2)!.text).toBe(
		'a second run, clock moved and randomness reseeded, gave byte-identical output, twice in the same module instance, and the same count of work',
	);
	expect(circles.reasons.at(-1)!.text).toMatch(
		/^stored: a \d+-byte result is \d+ B gzip, the call reads no app file, and its \d+ units of work are at least the 2000000 a result that size needs$/,
	);
	expect(stored(circles)).toEqual(packedCircles(300, 120));
}, 60_000);

test('code that keeps scratch objects in its modules stays in the browser until the analysis can tell scratch from state', async () => {
	for (const [file, exportName, args] of [
		['rope.ts', 'settledRope', [64, 1_200]],
		['stipple.ts', 'relaxedPoints', [120, 10, 640, 480]],
	] as const) {
		const decision = await fixtureCall(file, exportName, [...args]);
		expect(decision.chosen).toBe(false);
		expect(decision.reasons.some((reason) => reason.basis === 'proven' && reason.text.startsWith('changes '))).toBe(true);
	}
}, 60_000);

test('a call the analysis bounds under the least work that pays is not run', async () => {
	const straight = await decideSetupCall(
		context,
		join(app, 'page.ts'),
		{ start: 0, end: 1, specifier: './shapes.ts', exportName: 'corner', args: [2] },
		options,
	);
	expect(straight.chosen).toBe(false);
	expect(straight.reasons.at(-1)).toEqual({
		basis: 'proven',
		text: 'reads no app file and can do at most 7 units of work, under the 2000000 a stored result needs: it is not run',
	});
	const bounded = async (exportName: string, ...args: unknown[]) =>
		(
			await decideSetupCall(
				context,
				join(app, 'page.ts'),
				{ start: 0, end: 1, specifier: './shapes.ts', exportName, args },
				options,
			)
		).reasons.at(-1)!.text;
	// A loop over a number argument and a callback once per rest argument: the bound is the exact count here.
	expect(await bounded('gridSum', 100)).toMatch(/can do at most 10101 units/);
	expect(await bounded('tags', 'a', 'b', 'c')).toMatch(/can do at most 7 units/);
	// A counter the body moves by a computed amount has no stated trip count, so the call runs and is counted.
	expect(await bounded('rising', 0, 50)).toMatch(/^declined: .* units of work are under/);
	expect(await bounded('paired', 10)).toMatch(/^declined: .* units of work are under/);
}, 60_000);

test('a call over an imported data file runs with the data frozen, and its store says what it assumes', async () => {
	writeFileSync(
		join(app, 'table.json'),
		JSON.stringify({ rows: Array.from({ length: 5_000 }, (_, index) => (index * 7919) % 1_009) }),
	);
	writeFileSync(
		join(app, 'from-json.ts'),
		`import table from './table.json';\nexport function rowTotal() { let total = 0; for (const row of table.rows) total += row; return { total }; }\n`,
	);
	// Its own module: a function beside rowTotal that reads the table too would keep the table in the bundle.
	writeFileSync(
		join(app, 'sort-json.ts'),
		`import table from './table.json';\nexport function sortedRows() { const rows = table.rows; rows.sort((a, b) => a - b); return { first: rows[0] }; }\n`,
	);
	const decide = (exportName: string, specifier: string) =>
		decideSetupCall(
			context,
			join(app, 'page.ts'),
			{ start: 0, end: 1, specifier, exportName, args: [] },
			options,
		);
	const total = await decide('rowTotal', './from-json.ts');
	expect(total.chosen).toBe('inline');
	expect(total.reasons.at(-1)!.text).toMatch(
		/^reads .*table\.json, frozen in its runs, so the call itself writes none; that no other module writes them after they load is assumed, not proven$/,
	);
	// Sorting the imported rows in place, through an alias the analysis does not follow, writes the frozen data: the
	// run fails and the call stays in the browser.
	const sorted = await decide('sortedRows', './sort-json.ts');
	expect(sorted.chosen).toBe(false);
	expect(sorted.reasons.at(-1)!.text).toMatch(/^the run failed: TypeError/);
}, 60_000);

test('a call that does little work for its result stays in the browser, and so does one whose count changes between runs', async () => {
	const table = await fixtureCall('packing.ts', 'rows', [100]);
	expect(table.chosen).toBe(false);
	expect(table.reasons.at(-1)!.text).toMatch(
		/^declined: a \d+-byte result is \d+ B gzip, the call reads no app file, and its 202 units of work are under the 2000000 a result that size needs$/,
	);
	const jittered = await decideSetupCall(
		context,
		join(app, 'page.ts'),
		{ start: 0, end: 1, specifier: './shapes.ts', exportName: 'jittered', args: [] },
		options,
	);
	expect(jittered.chosen).toBe(false);
	expect(jittered.reasons.at(-1)!.text).toMatch(
		/^its counted work changes between runs \(\d+ then \d+\), so two builds could choose differently$/,
	);
}, 60_000);
