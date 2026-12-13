import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { expect, test } from 'vitest';
import { setupCalls } from '../src/build-time-setup/candidates.ts';
import { decideSetupCalls } from '../src/build-time-setup/decide.ts';
import type { LinkResolveContext } from '../src/link-driver.ts';

// A call's argument may be another call's result: each call is then decided on its own, so a small result that is
// costly to make is stored while the big, cheap result it is made from is still computed by the page.

const app = mkdtempSync(join(tmpdir(), 'markless-result-args-'));
const publicDir = join(app, 'public');
mkdirSync(publicDir, { recursive: true });
writeFileSync(join(publicDir, 'seed.txt'), '20261212');
writeFileSync(
	join(app, 'chain.ts'),
	`export async function grid(size: number) {
	let state = Number(await (await fetch('/seed.txt')).text());
	const cells = new Float64Array(size * size);
	for (let index = 0; index < cells.length; index++) {
		state = (Math.imul(state ^ (state >>> 15), 2246822507) + index) >>> 0;
		cells[index] = state / 4294967296;
	}
	return { size, cells };
}
export function histogram(field: { size: number; cells: Float64Array }, passes: number) {
	const bins = new Float64Array(16);
	for (let pass = 0; pass < passes; pass++)
		for (let index = 0; index < field.cells.length; index++) bins[Math.floor(field.cells[index]! * 16)] += 1 / passes;
	return { bins };
}
export async function noted(size: number) {
	return { ...(await grid(size)), note: undefined };
}
export function scribble(field: { cells: Float64Array }) {
	let total = 0;
	for (let index = 0; index < field.cells.length; index++) total += field.cells[index]!;
	field.cells[0] = 2;
	return { total };
}
export function edges(nodes: number) {
	const list: number[] = [];
	for (let node = 0; node < nodes; node++) list.push(node, (node * 7 + 3) % nodes);
	return list;
}
export function hops(list: number[], rounds: number) {
	const far = new Uint32Array(16);
	for (let round = 0; round < rounds; round++)
		for (let index = 0; index < list.length; index += 2) far[list[index + 1]! % 16] += 1;
	return { far };
}
`,
);
const context = {
	resolve: async (specifier: string) => (specifier === './chain.ts' ? join(app, 'chain.ts') : null),
} as unknown as LinkResolveContext;
const options = { publicDir, workDir: join(app, 'work'), display: (path: string) => path.slice(app.length + 1) };

function candidates(source: string, file = 'page.ts') {
	const { calls, refused } = setupCalls(source, join(app, file));
	return {
		calls: calls.map((call) => ['exportName' in call ? call.exportName : call.local.name, call.args, call.resultArgs?.map((result) => [result.index, result.call, result.awaited]) ?? []]),
		refused: refused.map((found) => `${'callee' in found ? found.callee : ''}: ${found.reason}`),
		found: calls,
	};
}

test("another call's result, passed directly, awaited or kept in a const, is an argument the build knows", () => {
	const { calls, refused } = candidates(
		`import { grid, histogram, edges, hops } from './chain.ts';\nexport async function open() {\n\tconst field = await grid(300);\n\tconst a = histogram(field, 40);\n\tconst b = histogram(field, 20);\n\treturn [a, b, hops(edges(5000), 30), histogram(await grid(10), 1)];\n}\n`,
	);
	expect(calls).toEqual([
		['grid', [300], []],
		['histogram', [null, 40], [[0, 0, true]]],
		['histogram', [null, 20], [[0, 0, true]]],
		['hops', [null, 30], [[0, 4, false]]],
		['edges', [5000], []],
		['histogram', [null, 1], [[0, 6, true]]],
		['grid', [10], []],
	]);
	expect(refused).toEqual([]);
});

test('a kept result that other code also uses is not passed on, because that code could change it first', () => {
	const { calls, refused } = candidates(
		`import { grid, histogram } from './chain.ts';\nexport async function open(draw: (x: unknown) => void) {\n\tconst field = await grid(300);\n\tdraw(field);\n\treturn histogram(field, 40);\n}\n`,
	);
	expect(calls).toEqual([['grid', [300], []]]);
	expect(refused).toEqual([
		'histogram: argument `field` is also used by code the build does not run, which could change it',
	]);
});

test('a loop variable is not another call\'s result', () => {
	const { refused } = candidates(
		`import { histogram } from './chain.ts';\nexport function open(fields: { size: number; cells: Float64Array }[]) {\n\tfor (const field of fields) histogram(field, 1);\n}\n`,
	);
	expect(refused).toEqual(['histogram: argument `field` is not known at build time']);
});

test("in a .tsrx module another call's result is not passed on yet, with why", () => {
	const { refused } = candidates(
		`import { grid, histogram } from './chain.ts';\nexport default function Page() @{\n\tconst shown = histogram(grid(3), 1);\n\t<p>{String(shown)}</p>\n}\n`,
		'page.tsrx',
	);
	expect(refused).toEqual([
		'histogram: an argument is the result of another call, which the build passes on in plain modules only',
	]);
});

test('the costly small result is stored and the cheap big one it is made from is left to the page', async () => {
	const { found } = candidates(
		`import { grid, histogram } from './chain.ts';\nexport async function open() {\n\tconst field = await grid(400);\n\treturn histogram(field, 40);\n}\n`,
	);
	const [made, counted] = await decideSetupCalls(context, join(app, 'page.ts'), found, options);
	expect(made!.chosen).toBe(false);
	expect(made!.reasons.at(-1)!.text).toMatch(/^declined: /);
	expect(counted!.call).toBe(`histogram(the result of grid@${found[0]!.start}, 40) in page.ts@${found[1]!.start}`);
	expect(counted!.chosen).toBe('inline');
	expect(counted!.reasons.some((reason) => /^stored: .* units of work are at least/.test(reason.text))).toBe(true);
}, 60_000);

test('a call that changes the result it is handed is declined by its run', async () => {
	const { found } = candidates(
		`import { grid, scribble } from './chain.ts';\nexport async function open() {\n\treturn scribble(await grid(20));\n}\n`,
	);
	const [scribbled] = await decideSetupCalls(context, join(app, 'page.ts'), found, options);
	expect(scribbled!.chosen).toBe(false);
	expect(scribbled!.reasons.at(-1)!.text).toBe(
		"the run failed: it changes its argument 1, another call's result",
	);
}, 60_000);

test('a result holding undefined reaches the next call as the page has it, so a call that only reads it is stored', async () => {
	const { found } = candidates(
		`import { noted, histogram } from './chain.ts';\nexport async function open() {\n\tconst field = await noted(400);\n\treturn histogram(field, 40);\n}\n`,
	);
	const [, counted] = await decideSetupCalls(context, join(app, 'page.ts'), found, options);
	expect(counted!.chosen).toBe('inline');
}, 60_000);

test('an unawaited promise passed on is refused, with why', async () => {
	const { found } = candidates(
		`import { grid, histogram } from './chain.ts';\nexport function open() {\n\treturn histogram(grid(20), 1);\n}\n`,
	);
	const [passed] = await decideSetupCalls(context, join(app, 'page.ts'), found, options);
	expect(passed!.reasons.at(-1)!.text).toBe(
		`argument 1 is the promise grid@${found[1]!.start} returns, which the page passes on without waiting for it`,
	);
}, 60_000);

test('two unrelated chains in one module decide independently, and a second build reuses every run', async () => {
	const { found } = candidates(
		`import { grid, histogram, edges, hops } from './chain.ts';\nexport async function open() {\n\treturn [histogram(await grid(400), 40), hops(edges(40000), 200)];\n}\n`,
	);
	const first = await decideSetupCalls(context, join(app, 'page.ts'), found, options);
	const again = await decideSetupCalls(context, join(app, 'page.ts'), found, options);
	expect(first.map((decision) => [decision.call.split('(')[0], decision.chosen])).toEqual([
		['histogram', 'inline'],
		['grid', false],
		['hops', 'inline'],
		['edges', false],
	]);
	expect(again.map((decision) => decision.runsReused ?? false)).toEqual([true, false, true, false]);
	expect(again.map((decision) => decision.key)).toEqual(first.map((decision) => decision.key));
}, 60_000);
