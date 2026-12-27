import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { expect, test } from 'vitest';
import { setupCalls, type SetupCall } from '../src/build-time-setup/candidates.ts';
import { decideSetupCall, decideSetupCalls } from '../src/build-time-setup/decide.ts';
import {
	runSetupCalls,
	type SetupRunInput,
	type SetupRunOutput,
} from '../src/build-time-setup/evaluate.ts';
import { unpackStoredValue } from '../src/build-time-setup/stored-setup-runtime.ts';
import type { LinkResolveContext } from '../src/link-driver.ts';
import { createModuleSources } from '../src/module-sources.ts';
import { runtimeHost } from '../src/runtime-host.ts';

// The build runs a call ahead of time only when the analysis finds nothing of the page in its reach and two runs,
// clock and randomness moved between them, agree byte for byte; storing then pays only if the result is smaller than
// the app files the call reads, or the call's counted work is large for its result's size.

const app = mkdtempSync(join(tmpdir(), 'markless-build-time-setup-'));
const publicDir = join(app, 'public');
mkdirSync(join(publicDir, 'data'), { recursive: true });
const rows = Array.from({ length: 100_000 }, (_, index) => `${index % 24},${(index * 7) % 50}`).join(
	'\n',
);
writeFileSync(join(publicDir, 'data', 'visits.csv'), rows);
writeFileSync(
	join(app, 'tally.ts'),
	`export const LOG: string[] = [];
export async function visitsByHour(unit: string) {
	const text = await (await fetch('/data/visits.csv')).text();
	const hours = new Float64Array(24);
	for (const line of text.split('\\n')) {
		const [hour, minutes] = line.split(',');
		hours[Number(hour)] += Number(minutes);
	}
	return { unit, hours };
}
export const labels = (count: number) => Array.from({ length: count }, (_, index) => 'h' + index);
export const stamped = async () => {
	const text = await (await fetch('/data/visits.csv')).text();
	return { at: Date.now(), lines: text.split('\\n').length };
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
const options = {
	publicDir,
	workDir: join(app, 'work'),
	display: (path: string) => path,
	sources: createModuleSources(runtimeHost),
};
const importer = join(app, 'page.ts');

// Runs exports of one of the app's files, each in the process a build would start for them.
const runExports = (
	file: string,
	calls: readonly { readonly exportName: string; readonly args?: readonly unknown[]; readonly writesModuleState?: boolean }[],
	more: Partial<SetupRunInput> = {},
): Promise<SetupRunOutput[]> =>
	runSetupCalls({
		file: join(app, file),
		calls: calls.map((made) => ({ args: [], label: `${made.exportName}() in ${file}`, ...made })),
		publicDir,
		workDir: options.workDir,
		seed: 1,
		clockOffsetMs: 0,
		...more,
	});

const valueOf = (output: SetupRunOutput) =>
	output.ok ? unpackStoredValue(new Uint8Array(output.result).buffer) : output.reason;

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

test('in a .tsui module, calls in a component body, a handler, attach and a computed are candidates; state and props are refused by name', () => {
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
		'board.tsui',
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
		'grid.tsui',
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

test('a same-module function keeps an import made by a string name', () => {
	const { calls } = setupCalls(
		`import { 'scale-up' as scale } from './math.ts';
function grid(size: number) { return scale(size); }
export const cells = grid(4);`,
		'grid.ts',
	);
	expect(calls.map((found) => ('local' in found ? found.local.module : ''))).toEqual([
		`import { "scale-up" as scale } from "./math.ts";
function grid(size: number) { return scale(size); }
export { grid as __marklessBuildCall };`,
	]);
});

// Each module calls a same-module function from a component, so the whole module has loaded before the call runs.
function localCallIn(top: string, call: string) {
	const { calls, refused } = setupCalls(
		`${top}\nexport default function Page() @{ const shown = ${call}; <p>{shown}</p> }`,
		'page.tsui',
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

test('a call that reaches a .tsui module is declined by the analysis: the run executes plain modules only', async () => {
	writeFileSync(join(app, 'rows.tsui'), `export const SEED = 5;\nexport function Row() @{ <span>{SEED}</span> }\n`);
	writeFileSync(
		join(app, 'seeded.ts'),
		`import { SEED } from './rows.tsui';\nexport function seeded(size: number) { return { size: size * SEED }; }\n`,
	);
	const rows = {
		resolve: async (specifier: string) =>
			({ './seeded.ts': join(app, 'seeded.ts'), './rows.tsui': join(app, 'rows.tsui') })[specifier] ??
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
			text: `reaches ${join(app, 'rows.tsui')}, a .tsui module, which the run does not compile`,
		},
	]);
});

test('a call that reads no app file runs, and is declined when it does too little work for its result', async () => {
	const decision = await decideSetupCall(context, importer, call('labels', 3), options);
	expect(decision.chosen).toBe(false);
	expect(decision.reasons.at(-1)).toEqual({
		basis: 'checked',
		text: 'declined: a 48-byte result is 63 B gzip, the call reads no app file, and its 5 units of work are under the 2000000 a result that size needs',
	});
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

test("one module's calls share one bundle; a call that changes a value its module keeps stays in the browser, and the runs give such a call its own copy", async () => {
	writeFileSync(
		join(app, 'counter.ts'),
		`let total = 0;\nexport async function add(step: number) {\n\tconst text = await (await fetch('/data/visits.csv')).text();\n\ttotal += step;\n\treturn { total, size: text.length };\n}\n`,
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
	// The page computes 1 then 3; storing each call's own run would hand it 1 and 2.
	expect(decided.map((decision) => decision.chosen)).toEqual([false, false]);
	expect(decided[0]!.reasons).toContainEqual({
		basis: 'proven',
		text: `changes total at ${join(app, 'counter.ts')}@120, a value its module keeps: the page would lose that change once the result is stored`,
	});
	const together = await decideSetupCalls(
		context,
		join(app, 'two.ts'),
		[call('visitsByHour', 'a'), call('visitsByHour', 'b')],
		{ ...options, workDir: join(app, 'work-batch') },
	);
	expect(together.map((decision) => decision.chosen)).toEqual(['file', 'file']);
	expect(
		readdirSync(join(app, 'work-batch')).filter((name) => name.endsWith('.run.mjs')),
	).toHaveLength(1);
	const outputs = await runExports('counter.ts', [
		{ exportName: 'add', args: [1], writesModuleState: true },
		{ exportName: 'add', args: [2], writesModuleState: true },
	]);
	expect(outputs.map((output) => (valueOf(output) as { total: number }).total)).toEqual([1, 2]);
}, 60_000);

test('a call that reads state other code changes after its module loads stays in the browser', async () => {
	writeFileSync(
		join(app, 'held.ts'),
		`let held = false;
let gave = false;
const queue: (() => void)[] = [];
export const settings = { scale: 2 };
export function holdUntilReady() { held = true; }
export function ready() { gave = true; }
export function waiting() { return held && !gave; }
export function enqueue(job: () => void) { queue.push(job); }
export function pending() { return { count: queue.length }; }
export function scaled(size: number) { return { size: size * settings.scale }; }
`,
	);
	writeFileSync(
		join(app, 'shelf.ts'),
		`const SHELF = { rows: 3, label: 'oak' };
const items: number[] = [];
export function keep(list: number[]) { return list; }
export function remember() { keep(items); return 1; }
export function itemCount() { return { count: items.length }; }
export class Tally { static total = 0; static add() { Tally.total += 1; } }
export function tallied() { return { total: Tally.total }; }
export function shelfSize(extra: number) { return { size: SHELF.rows * 10 + extra, wide: SHELF.rows > 2 }; }
`,
	);
	writeFileSync(join(app, 'uses-held.ts'), `import { gave2 } from './live.ts';\nexport function seen() { return { gave: gave2 }; }\n`);
	writeFileSync(join(app, 'live.ts'), `export let gave2 = false;\nexport function give() { gave2 = true; }\n`);
	writeFileSync(join(app, 'all.ts'), `export * from './live.ts';\n`);
	writeFileSync(join(app, 'uses-all.ts'), `import { gave2 } from './all.ts';\nexport function seenThrough() { return { gave: gave2 }; }\n`);
	writeFileSync(
		join(app, 'kept.ts'),
		`export const nextId = (() => { let n = 0; return () => ({ id: ++n }); })();
export const remembered = (() => { const memo: number[] = []; return (key: number) => { memo.push(key); return { size: memo.length }; }; })();
`,
	);
	writeFileSync(
		join(app, 'fresh.ts'),
		`export function settle(steps: number) { const at = { x: 0 }; const step = () => { at.x += 1; }; for (let i = 0; i < steps; i++) step(); return { x: at.x }; }\n`,
	);
	const files: Record<string, string> = {
		'./held.ts': join(app, 'held.ts'),
		'./shelf.ts': join(app, 'shelf.ts'),
		'./uses-held.ts': join(app, 'uses-held.ts'),
		'./live.ts': join(app, 'live.ts'),
		'./kept.ts': join(app, 'kept.ts'),
		'./fresh.ts': join(app, 'fresh.ts'),
		'./all.ts': join(app, 'all.ts'),
		'./uses-all.ts': join(app, 'uses-all.ts'),
	};
	const state = {
		resolve: async (specifier: string) => files[specifier] ?? null,
	} as unknown as LinkResolveContext;
	const decide = (specifier: string, exportName: string, ...args: unknown[]) =>
		decideSetupCall(state, importer, { start: 0, end: 1, specifier, exportName, args }, options);
	const why = async (specifier: string, exportName: string, ...args: unknown[]) =>
		(await decide(specifier, exportName, ...args)).reasons
			.map((reason) => `${reason.basis}: ${reason.text.replace(/ at \S+@\d+/, '')}`)
			.filter((text) => /changes|can change/.test(text));
	const reads = (name: string) =>
		`proven: reads ${name}, which can change after its module loads: the page could get another result than the build`;
	const changes = (name: string) =>
		`proven: changes ${name}, a value its module keeps: the page would lose that change once the result is stored`;
	// A flag one export sets and another reads, as a page that holds work until the player has control does.
	expect(await why('./held.ts', 'waiting')).toEqual([reads('held'), reads('gave')]);
	expect(await why('./held.ts', 'holdUntilReady')).toEqual([changes('held')]);
	// A queue other calls fill, a settings object importers can change, an object handed to other code, static state.
	expect(await why('./held.ts', 'pending')).toEqual([reads('queue')]);
	expect(await why('./held.ts', 'scaled', 3)).toEqual([reads('settings')]);
	expect(await why('./shelf.ts', 'itemCount')).toEqual([reads('items')]);
	expect(await why('./shelf.ts', 'tallied')).toEqual([reads('Tally')]);
	// An imported binding its own module reassigns.
	expect(await why('./uses-held.ts', 'seen')).toEqual([reads('gave2')]);
	expect(await why('./uses-all.ts', 'seenThrough')).toEqual([reads('gave2')]);
	// State a function keeps between its calls in a closure around it; state made anew by each call is fine.
	const kept = (name: string) =>
		`proven: changes ${name}, a value a function keeps between its calls: the page would lose that change once the result is stored`;
	expect(await why('./kept.ts', 'nextId')).toContain(kept('n'));
	expect(await why('./kept.ts', 'remembered', 2)).toEqual(
		expect.arrayContaining([
			kept('memo'),
			'proven: reads memo, which can change between calls: the page could get another result than the build',
		]),
	);
	expect(await why('./fresh.ts', 'settle', 3)).toEqual([]);
	// A constant read only for plain values, never handed on or changed, is still a candidate.
	const shelf = await decide('./shelf.ts', 'shelfSize', 4);
	expect(shelf.reasons.filter((reason) => /changes|can change/.test(reason.text))).toEqual([]);
	expect(shelf.reasons[0]!.basis).toBe('proven');
}, 60_000);

test('a call whose result depends on earlier calls in the same run is declined by the repeat check', async () => {
	writeFileSync(
		join(app, 'history.ts'),
		`export function nextId() { const box = globalThis as unknown as { n?: number }; box.n = (box.n ?? 0) + 1; return { id: box.n }; }\nexport function fixed() { return { id: 1 }; }\n`,
	);
	const outputs = await runExports('history.ts', [{ exportName: 'nextId' }, { exportName: 'fixed' }], {
		seed: 2,
		repeat: true,
	});
	const [next, fixed] = outputs.map((output) => (output.ok ? output.sha === output.repeatSha : output.reason));
	expect([next, fixed]).toEqual([false, true]);
}, 60_000);

test('when a shared process fails, each call runs again alone, so only the failing one is declined', async () => {
	writeFileSync(
		join(app, 'mixed.ts'),
		`export function crash() { process.exit(3); }\nexport function quick(size: number) { return { size }; }\n`,
	);
	const outputs = await runExports(
		'mixed.ts',
		[{ exportName: 'crash' }, { exportName: 'quick', args: [3] }],
		{ limits: { milliseconds: 1_000, megabytes: 64 } },
	);
	expect(outputs.map((output) => output.ok)).toEqual([false, true]);
	expect(outputs.map(valueOf)).toEqual(['it ended its process (exit code 3)', { size: 3 }]);
}, 60_000);

test('a call with a promise nobody waits for that fails is the only one declined: the build and the calls beside it go on', async () => {
	writeFileSync(
		join(app, 'saves.ts'),
		`export { visitsByHour } from './tally.ts';
export function save() { fetch('/api/visits', { method: 'POST' }).then((answer) => answer.json()); return 1; }
export async function saveLater() { (async () => { throw new Error('nobody waits for me'); })(); return (await fetch('/data/visits.csv')).status; }
`,
	);
	const saves = {
		resolve: async (specifier: string) =>
			({ './saves.ts': join(app, 'saves.ts'), './tally.ts': join(app, 'tally.ts') })[specifier] ?? null,
	} as unknown as LinkResolveContext;
	const told: string[] = [];
	const decided = await decideSetupCalls(
		saves,
		importer,
		[
			{ start: 0, end: 1, specifier: './saves.ts', exportName: 'save', args: [] },
			{ start: 2, end: 3, specifier: './saves.ts', exportName: 'visitsByHour', args: ['min'] },
			{ start: 4, end: 5, specifier: './saves.ts', exportName: 'saveLater', args: [] },
		],
		{ ...options, tell: (message) => told.push(message) },
	);
	expect(decided.map((decision) => decision.chosen)).toEqual([false, 'file', false]);
	expect(decided[0]!.reasons.at(-1)!.text).toMatch(
		/^the run failed: a promise it does not wait for failed: SyntaxError/,
	);
	expect(decided[2]!.reasons.at(-1)!.text).toBe(
		'the run failed: a promise it does not wait for failed: Error: nobody waits for me',
	);
	expect(told).toEqual([]);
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
	const [forced] = await runExports('disk.ts', [{ exportName: 'sneak', args: [target] }]);
	expect(valueOf(forced!)).toMatch(/Access to this API has been restricted/);
	expect(existsSync(target)).toBe(false);
}, 60_000);

test('a call that throws, never ends or runs out of memory is declined, and so is anything that goes wrong while deciding', async () => {
	writeFileSync(
		join(app, 'faults.ts'),
		`export function boom() { throw new Error('boom'); }\nexport function forever() { for (;;) {} }\nexport function hog() { const keep: number[][] = []; for (;;) keep.push(new Array(1e6).fill(1)); }\nexport const never = () => new Promise(() => {});\n`,
	);
	const told: string[] = [];
	const run = async (exportName: string, limits = { milliseconds: 20_000, megabytes: 64 }) =>
		valueOf((await runExports('faults.ts', [{ exportName }], { limits, tell: (message) => told.push(message) }))[0]!);
	expect(await run('boom')).toBe('Error: boom');
	expect(told).toEqual([]);
	expect(await run('forever', { milliseconds: 4_000, megabytes: 64 })).toBe(
		'it was still running after 4 seconds',
	);
	expect(await run('hog')).toBe(
		'its process was aborted, as happens when it needs more than 64 MB of memory',
	);
	expect(await run('never')).toBe('it waits on a promise that nothing settles');
	expect(told).toEqual([
		'forever() in faults.ts is still running at build time after 3 seconds',
		'stopped forever() in faults.ts at build time: it was still running after 4 seconds. It runs in the browser instead',
		'stopped hog() in faults.ts at build time: its process was aborted, as happens when it needs more than 64 MB of memory. It runs in the browser instead',
		'stopped never() in faults.ts at build time: it waits on a promise that nothing settles. It runs in the browser instead',
	]);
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
