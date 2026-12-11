import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { expect, test } from 'vitest';
import { setupCalls, type SetupCall } from '../src/build-time-setup/candidates.ts';
import { decideSetupCall, decideSetupCalls } from '../src/build-time-setup/decide.ts';
import { runSetupCall, runSetupCalls } from '../src/build-time-setup/evaluate.ts';
import { unpackStoredValue } from '../src/build-time-setup/stored-setup-runtime.ts';
import type { LinkResolveContext } from '../src/link-driver.ts';

// The build runs a call ahead of time only when the analysis finds nothing of the page in its reach and two runs,
// clock and randomness moved between them, agree byte for byte; the cost model then decides whether storing pays.

const app = mkdtempSync(join(tmpdir(), 'markless-build-time-setup-'));
const publicDir = join(app, 'public');
mkdirSync(join(publicDir, 'data'), { recursive: true });
const rows = Array.from({ length: 100_000 }, (_, index) => `${index % 24},${(index * 7) % 50}`).join(
	'\n',
);
writeFileSync(join(publicDir, 'data', 'visits.csv'), rows);
writeFileSync(
	join(app, 'tally.ts'),
	`const scratch: number[] = [];
export const LOG: string[] = [];
export async function visitsByHour(unit: string) {
	const text = await (await fetch('/data/visits.csv')).text();
	const hours = new Float64Array(24);
	for (const line of text.split('\\n')) {
		const [hour, minutes] = line.split(',');
		hours[Number(hour)] += Number(minutes);
		scratch.push(1);
	}
	return { unit, hours };
}
export const labels = (count: number) => Array.from({ length: count }, (_, index) => 'h' + index);
export const stamped = () => {
	let spin = 0;
	for (let index = 0; index < 3e7; index++) spin += index % 3;
	return { at: Date.now(), spin };
};
export const later = (ms: number) => new Promise((done) => setTimeout(() => done({ ms }), ms));
export const width = () => document.body.clientWidth;
export function logged() { LOG.push('x'); return 1; }
`,
);
const context = {
	resolve: async (specifier: string) =>
		specifier === './tally.ts' ? join(app, 'tally.ts') : null,
} as unknown as LinkResolveContext;
const options = { publicDir, workDir: join(app, 'work'), display: (path: string) => path };
const importer = join(app, 'page.ts');

function calleeOf(found: SetupCall) {
	return 'local' in found ? found.local.name : found.exportName;
}

function call(exportName: string, ...args: unknown[]) {
	return { start: 0, end: 1, specifier: './tally.ts', exportName, args };
}

test('calls to imported and same-module functions with arguments the build knows are candidates; others are refused with why', () => {
	const { calls, refused } = setupCalls(
		`import { visitsByHour, labels } from './tally.ts';\nconst local = () => 1;\nconst n = Math.random();\nvisitsByHour('min'); labels(n); local();`,
		'page.ts',
	);
	expect(calls.map((found) => [calleeOf(found), found.args])).toEqual([
		['visitsByHour', ['min']],
		['local', []],
	]);
	expect(refused.map((found) => `${found.callee}: ${found.reason}`)).toEqual([
		'labels: argument `n` is not known at build time',
	]);
});

test('in a .tsrx module, calls in a component body, a handler, attach and a computed are candidates; state and props are refused by name', () => {
	const { calls, refused } = setupCalls(
		`import { computed, state } from '@markless/core';
import { tally } from './tally.ts';
const WIDTH = 4;
export default function Board({ size }: { size: number }) @{
	let count = state(1);
	const rows = tally(WIDTH);
	const total = computed(() => tally(2) + count);
	<main>
		<p>{rows}{total}</p>
		<button onClick={() => { count = tally(3) + tally(count) + tally(size); }}>Go</button>
		<div attach={(element: HTMLElement) => { element.textContent = String(tally(5)); }} />
	</main>
}`,
		'board.tsrx',
	);
	expect(calls.map((found) => [calleeOf(found), found.args])).toEqual([
		['tally', [4]],
		['tally', [2]],
		['tally', [3]],
		['tally', [5]],
	]);
	expect(refused.map((found) => `${found.callee}: ${found.reason}`)).toEqual([
		'tally: argument `count` is state, which only the page knows',
		'tally: argument `size` is a prop, which only the page knows',
	]);
});

test('a same-module function runs with only the imports and constants it names; one that uses a module variable stays in the browser', () => {
	const { calls, refused } = setupCalls(
		`import { scale, unused } from './math.ts';
const STEP = 3;
let hits = 0;
const width = window.innerWidth;
function grid(size: number) { return Array.from({ length: size }, (_, index) => scale(index * STEP)); }
function counted() { hits++; return hits; }
export default function Grid() @{ const cells = grid(4); const seen = counted(); <p>{cells.length}{seen}{width}{unused}</p> }`,
		'grid.tsrx',
	);
	expect(calls.map((found) => ('local' in found ? found.local.module : ''))).toEqual([
		[
			'import { scale } from "./math.ts";',
			'const STEP = 3;',
			'function grid(size: number) { return Array.from({ length: size }, (_, index) => scale(index * STEP)); }',
			'export { grid as __marklessBuildCall };',
		].join('\n'),
	]);
	expect(refused.map((found) => `${found.callee}: ${found.reason}`)).toEqual([
		'scale: it sits outside a component, in code the browser copies as written',
		'counted: counted uses `hits`, a module variable that can change before the call runs; only imports and constants go with it',
	]);
});

// Each module calls a same-module function from a component, so the whole module has loaded before the call runs.
function localCallIn(top: string, call: string) {
	const { calls, refused } = setupCalls(
		`${top}\nexport default function Page() @{ const shown = ${call}; <p>{shown}</p> }`,
		'page.tsrx',
	);
	return [
		...calls.map((found) => ('local' in found ? found.local.module : found.exportName)),
		...refused.filter((found) => found.callee === call.slice(0, call.indexOf('('))).map((found) => found.reason),
	];
}

test('a same-module function whose constants other code of its module changes before the call stays in the browser', () => {
	expect([
		localCallIn(`const table: number[] = [];\ntable.push(1, 2, 3);\nfunction total() { return table.length; }`, 'total()'),
		localCallIn(`import { register } from './registry.ts';\nconst registry = new Map();\nregister(registry);\nfunction size() { return registry.size; }`, 'size()'),
		localCallIn(`const config = { scale: 1 };\nconfig.scale = 4;\nfunction scaled() { return config.scale * 2; }`, 'scaled()'),
		localCallIn(`class Shape {}\nShape.prototype.sides = 3;\nfunction sides() { return new Shape().sides; }`, 'sides()'),
		localCallIn(`const items = [3, 1, 2];\nitems.sort();\nfunction first() { return items[0]; }`, 'first()'),
		localCallIn(`const items = [3, 1, 2];\nconst sorted = items;\nexport function sortAll() { sorted.sort(); }\nfunction first() { return items[0]; }`, 'first()'),
		localCallIn(`function total() { return 3; }\ntotal = () => 4;`, 'total()'),
	]).toEqual([
		['total uses `table`, which code the run leaves out changes before the call runs: it calls a method on it at 28'],
		['size uses `registry`, which code the run leaves out changes before the call runs: it hands it to other code at 79'],
		['scaled uses `config`, which code the run leaves out changes before the call runs: it writes through it at 29'],
		['sides uses `Shape`, which code the run leaves out changes before the call runs: it writes through it at 15'],
		['first uses `items`, which code the run leaves out changes before the call runs: it calls a method on it at 25'],
		['first uses `items`, which code the run leaves out changes before the call runs: it hands it to other code at 40'],
		['total uses `total`, which code the run leaves out changes before the call runs: it assigns it at 31'],
	]);
});

test('a same-module function that reads imports or globals stays in the browser when its module runs code first that the run leaves out', () => {
	expect([
		localCallIn(`import './patch-math.ts';\nimport { factors } from './math.ts';\nfunction biggest() { return Math.max(...factors); }`, 'biggest()'),
		localCallIn(`import { nextId } from './ids.ts';\nconst first = nextId();\nconst second = nextId();\nfunction label() { return second; }`, 'label()'),
		localCallIn(`import { config, configure } from './config.ts';\nawait configure({ scale: 4 });\nfunction scaled() { return config.scale * 2; }`, 'scaled()'),
		localCallIn(`globalThis.FACTOR = 3;\nfunction scaled() { return globalThis.FACTOR * 2; }`, 'scaled()'),
		localCallIn(`function setFactor() { globalThis.FACTOR = 3; }\nconst shape = Array.from([1], () => setFactor());\nfunction scaled() { return globalThis.FACTOR * 2; }`, 'scaled()'),
	]).toEqual([
		['biggest reads imports or globals, which code the run leaves out can change before the call runs: the module imports ./patch-math.ts for its effects'],
		['label reads imports or globals, which code the run leaves out can change before the call runs: the module runs code at 49'],
		['scaled reads imports or globals, which code the run leaves out can change before the call runs: the module runs code at 49'],
		['scaled reads imports or globals, which code the run leaves out can change before the call runs: the module runs code at 0'],
		['scaled reads imports or globals, which code the run leaves out can change before the call runs: the module runs code at 84'],
	]);
});

test('reads elsewhere in the module, values that cannot change, and changes made after a top-level call leave a same-module call a candidate', () => {
	expect([
		localCallIn(`const table = [1, 2, 3];\nconst count = new Intl.NumberFormat('en');\nfunction total() { return table.length; }\nexport function Count() @{ const size = table.length; <p>{size}{table[0]}{count.format(1)}</p> }`, 'total()'),
		localCallIn(`import { box, plot } from './draw.ts';\nconst SIZE = 4;\nconst BOX = { w: 2, h: 3 };\nfunction cell(index: number) { return index * SIZE; }\nfunction area() { return BOX.w * BOX.h * SIZE + cell(1); }\nconst grid = Math.max(SIZE, 2);\nconst outline = box(SIZE, BOX.w, [1, 2].map(cell));`, 'area()'),
		setupCalls(`const table: number[] = [];\nfunction total() { return table.length; }\nexport const shown = total();\ntable.push(1, 2, 3);\n`, 'page.ts').calls.map((found) => ('local' in found ? found.local.module : '')),
	]).toEqual([
		['const table = [1, 2, 3];\nfunction total() { return table.length; }\nexport { total as __marklessBuildCall };'],
		['const SIZE = 4;\nconst BOX = { w: 2, h: 3 };\nfunction cell(index: number) { return index * SIZE; }\nfunction area() { return BOX.w * BOX.h * SIZE + cell(1); }\nexport { area as __marklessBuildCall };'],
		['const table: number[] = [];\nfunction total() { return table.length; }\nexport { total as __marklessBuildCall };'],
	]);
});

test('an async call over an app file is run, checked and stored as a file', async () => {
	const decision = await decideSetupCall(context, importer, call('visitsByHour', 'min'), options);
	expect(decision.chosen).toBe('file');
	expect(decision.inputs?.files).toEqual([join(publicDir, 'data', 'visits.csv')]);
	expect(decision.reasons.map((reason) => reason.basis)).toEqual([
		'proven',
		'checked',
		'checked',
		'checked',
	]);
}, 60_000);

test('a result that moves with the clock is declined, with what moved', async () => {
	const decision = await decideSetupCall(context, importer, call('stamped'), options);
	expect(decision.chosen).toBe(false);
	expect(decision.reasons.at(-1)).toEqual({
		basis: 'checked',
		text: 'result changes between runs: 1 values differ, first at result.at',
	});
}, 60_000);

test('reading the page, writing a value other modules can read, or waiting on a timer is declined by the analysis alone', async () => {
	const page = await decideSetupCall(context, importer, call('width'), options);
	expect(page.reasons[0]).toMatchObject({ basis: 'proven' });
	expect(page.reasons[0]!.text).toMatch(/^runs on the visitor's machine: reads document.body/);
	const exported = await decideSetupCall(context, importer, call('logged'), options);
	expect(exported.reasons[0]!.text).toMatch(/^writes LOG, which its module exports/);
	const waits = await decideSetupCall(context, importer, call('later', 800), options);
	expect(waits.reasons[0]).toMatchObject({ basis: 'proven' });
	expect(waits.reasons[0]!.text).toMatch(
		/^waits on setTimeout at .*: the page would see the wait, a stored result would skip it$/,
	);
});

test('a call that reaches a .tsrx module is declined by the analysis: the run executes plain modules only', async () => {
	writeFileSync(join(app, 'rows.tsrx'), `export const SEED = 5;\nexport function Row() @{ <span>{SEED}</span> }\n`);
	writeFileSync(
		join(app, 'seeded.ts'),
		`import { SEED } from './rows.tsrx';\nexport function seeded(size: number) { return { size: size * SEED }; }\n`,
	);
	const rows = {
		resolve: async (specifier: string) =>
			({ './seeded.ts': join(app, 'seeded.ts'), './rows.tsrx': join(app, 'rows.tsrx') })[specifier] ??
			null,
	} as unknown as LinkResolveContext;
	const decision = await decideSetupCall(
		rows,
		importer,
		{ start: 0, end: 1, specifier: './seeded.ts', exportName: 'seeded', args: [2] },
		options,
	);
	expect(decision.reasons).toEqual([
		{
			basis: 'proven',
			text: `reaches ${join(app, 'rows.tsrx')}, a .tsrx module, which the run does not compile`,
		},
	]);
});

test('a cheap sync call is run but not worth storing', async () => {
	const decision = await decideSetupCall(context, importer, call('labels', 3), options);
	expect(decision.chosen).toBe(false);
	expect(decision.reasons.at(-1)!.text).toMatch(/^declined: a \d+-byte result/);
}, 60_000);

test('a call to a same-module function is bundled into one file and checked like an imported one', async () => {
	const file = join(app, 'summary.ts');
	const summary = setupCalls(
		`import { visitsByHour } from './tally.ts';\nconst UNIT = 'min';\nasync function summary() {\n\tconst visits = await visitsByHour(UNIT);\n\treturn { unit: visits.unit, total: visits.hours.reduce((sum, hour) => sum + hour, 0) };\n}\nexport const shown = summary();\n`,
		file,
	).calls.find((found) => 'local' in found);
	const decision = await decideSetupCall(context, file, summary!, options);
	expect(decision.call).toBe(`summary() in ${file}@${summary!.start}`);
	expect(decision.inputs?.modules).toEqual([
		`${file}.summary.markless-build-call.ts`,
		join(app, 'tally.ts'),
	]);
	expect(decision.reasons.map((reason) => reason.basis)).toEqual([
		'proven',
		'checked',
		'checked',
		'checked',
	]);
	expect(decision.chosen).toBe('file');
}, 60_000);

test("one module's calls share one bundle, a call too cheap to store gets no second run, and a call that writes module state gets its own copy", async () => {
	writeFileSync(
		join(app, 'counter.ts'),
		`let total = 0;\nexport function add(step: number) {\n\ttotal += step;\n\treturn { total };\n}\n`,
	);
	const file = join(app, 'counted.ts');
	const { calls } = setupCalls(
		`import { add } from './counter.ts';\nexport const one = add(1);\nexport const two = add(2);\n`,
		file,
	);
	const counter = {
		resolve: async (specifier: string) =>
			specifier === './counter.ts' ? join(app, 'counter.ts') : null,
	} as unknown as LinkResolveContext;
	const decided = await decideSetupCalls(counter, file, calls, {
		...options,
		workDir: join(app, 'work-batch'),
	});
	// Too cheap to store, so the first run settles both and no second run is made.
	expect(decided.map((decision) => decision.reasons.map((reason) => reason.text.split(':')[0]))).toEqual([
		[expect.stringMatching(/^reaches/), 'finished in the build host, and its result is plain data', 'declined'],
		[expect.stringMatching(/^reaches/), 'finished in the build host, and its result is plain data', 'declined'],
	]);
	expect(
		readdirSync(join(app, 'work-batch')).filter((name) => name.endsWith('.run.mjs')),
	).toHaveLength(1);
	const outDir = join(app, 'work', 'counted');
	mkdirSync(outDir, { recursive: true });
	await runSetupCalls({
		file: join(app, 'counter.ts'),
		calls: [
			{ exportName: 'add', args: [1], resultFile: 'one.bin', writesModuleState: true },
			{ exportName: 'add', args: [2], resultFile: 'two.bin', writesModuleState: true },
		],
		publicDir,
		seed: 1,
		clockOffsetMs: 0,
		outDir,
	});
	const total = (name: string) =>
		(unpackStoredValue(new Uint8Array(readFileSync(join(outDir, name))).buffer) as { total: number })
			.total;
	expect([total('one.bin'), total('two.bin')]).toEqual([1, 2]);
}, 60_000);

test('when a shared process fails, each call runs again alone, so only the failing one is declined', async () => {
	writeFileSync(
		join(app, 'mixed.ts'),
		`export function forever() { for (;;) {} }\nexport function quick(size: number) { return { size }; }\n`,
	);
	const outDir = join(app, 'work', 'mixed');
	mkdirSync(outDir, { recursive: true });
	const outputs = await runSetupCalls({
		file: join(app, 'mixed.ts'),
		calls: [
			{ exportName: 'forever', args: [], resultFile: 'forever.bin' },
			{ exportName: 'quick', args: [3], resultFile: 'quick.bin' },
		],
		publicDir,
		seed: 1,
		clockOffsetMs: 0,
		outDir,
		limits: { milliseconds: 1_000, megabytes: 64 },
	});
	expect(outputs.map((output) => output.ok)).toEqual([false, true]);
	expect(existsSync(join(outDir, 'quick.bin'))).toBe(true);
}, 60_000);

test('a second build with no module and no read file changed reuses the runs; a changed file runs again', async () => {
	const first = await decideSetupCall(context, importer, call('visitsByHour', 'hours'), options);
	writeFileSync(join(publicDir, 'data', 'visits.csv'), `${rows}\n1,1`);
	const changed = await decideSetupCall(
		context,
		importer,
		call('visitsByHour', 'hours'),
		options,
	);
	const again = await decideSetupCall(context, importer, call('visitsByHour', 'hours'), options);
	expect(changed.key).not.toBe(first.key);
	expect(again.key).toBe(changed.key);
	expect([changed.runsReused, again.runsReused]).toEqual([undefined, true]);
	writeFileSync(join(publicDir, 'data', 'visits.csv'), rows);
}, 60_000);

test('a call that can reach the file system is refused by the analysis, and the build-time process blocks it anyway', async () => {
	const target = join(app, 'written-by-setup.txt');
	writeFileSync(
		join(app, 'disk.ts'),
		`import { writeFileSync } from 'node:fs';\nexport async function save(path: string) { writeFileSync(path, 'x'); return 1; }\nexport async function sneak(path: string) { process.getBuiltinModule('node:fs').writeFileSync(path, 'x'); return 1; }\n`,
	);
	const disk = {
		resolve: async (specifier: string) =>
			specifier === './disk.ts' ? join(app, 'disk.ts') : null,
	} as unknown as LinkResolveContext;
	const declined = await decideSetupCall(
		disk,
		importer,
		{ start: 0, end: 1, specifier: './disk.ts', exportName: 'save', args: [target] },
		options,
	);
	expect(declined.reasons[0]).toMatchObject({ basis: 'proven' });
	expect(declined.reasons.map((reason) => reason.text).join('\n')).toMatch(
		/imports node:fs, a Node built-in/,
	);
	const sneaked = await decideSetupCall(
		disk,
		importer,
		{ start: 0, end: 1, specifier: './disk.ts', exportName: 'sneak', args: [target] },
		options,
	);
	expect(sneaked.reasons.map((reason) => reason.text).join('\n')).toMatch(
		/uses process.getBuiltinModule, which only Node has/,
	);
	const forced = await runSetupCall({
		file: join(app, 'disk.ts'),
		exportName: 'sneak',
		args: [target],
		publicDir,
		seed: 1,
		clockOffsetMs: 0,
		outFile: join(app, 'work', 'forced.bin'),
	});
	expect(forced.ok).toBe(false);
	expect(existsSync(target)).toBe(false);
}, 60_000);

test('a call that throws, never ends or runs out of memory is declined, and so is anything that goes wrong while deciding', async () => {
	writeFileSync(
		join(app, 'faults.ts'),
		`export function boom() { throw new Error('boom'); }\nexport function forever() { for (;;) {} }\nexport function hog() { const keep: number[][] = []; for (;;) keep.push(new Array(1e6).fill(1)); }\n`,
	);
	const run = (exportName: string, limits = { milliseconds: 20_000, megabytes: 64 }) =>
		runSetupCall({
			file: join(app, 'faults.ts'),
			exportName,
			args: [],
			publicDir,
			seed: 1,
			clockOffsetMs: 0,
			outFile: join(app, 'work', `${exportName}.bin`),
			limits,
		});
	expect((await run('boom')).ok).toBe(false);
	expect((await run('forever', { milliseconds: 1_000, megabytes: 64 })).ok).toBe(false);
	expect((await run('hog')).ok).toBe(false);
	const broken = {
		resolve: async () => {
			throw new Error('resolver down');
		},
	} as unknown as LinkResolveContext;
	const decision = await decideSetupCall(
		broken,
		importer,
		call('visitsByHour', 'min'),
		options,
	);
	expect(decision.chosen).toBe(false);
	expect(decision.reasons[0]!.text).toMatch(
		/^the build could not decide, so the call runs in the browser: Error: resolver down/,
	);
}, 60_000);

test('two builds that each run a call afresh write the same reasons, so the report is the same bytes', async () => {
	const first = await decideSetupCall(context, importer, call('visitsByHour', 'once'), {
		...options,
		workDir: join(app, 'work-a'),
	});
	const second = await decideSetupCall(context, importer, call('visitsByHour', 'once'), {
		...options,
		workDir: join(app, 'work-b'),
	});
	expect(second.reasons).toEqual(first.reasons);
	expect(second.key).toBe(first.key);
}, 60_000);
