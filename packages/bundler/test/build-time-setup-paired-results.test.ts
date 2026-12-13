import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { expect, test } from 'vitest';
import { setupCalls } from '../src/build-time-setup/candidates.ts';
import { decideSetupCalls } from '../src/build-time-setup/decide.ts';
import { storedByValues } from '../src/build-time-setup/stored-setup-runtime.ts';
import type { LinkResolveContext } from '../src/link-driver.ts';

// A call that takes another call's result, where that call comes in one result per value of a `const`, takes the
// result made with the page's value of that `const`: the costly small result is stored per value, the cheap big one
// it is made from is computed by the page.

const app = mkdtempSync(join(tmpdir(), 'markless-paired-results-'));
const publicDir = join(app, 'public');
mkdirSync(publicDir, { recursive: true });
writeFileSync(join(publicDir, 'seed.txt'), '20261213');
writeFileSync(
	join(app, 'land.ts'),
	`export async function land(fine: boolean) {
	let state = Number(await (await fetch('/seed.txt')).text());
	const size = fine ? 400 : 300;
	const cells = new Float64Array(size * size);
	for (let index = 0; index < cells.length; index++) {
		state = (Math.imul(state ^ (state >>> 15), 2246822507) + index) >>> 0;
		cells[index] = state / 4294967296;
	}
	return { size, cells };
}
export function dress(field: { size: number; cells: Float64Array }, look: string) {
	const bins = new Float64Array(16);
	const passes = look === 'dense' ? 40 : 30;
	for (let pass = 0; pass < passes; pass++)
		for (let index = 0; index < field.cells.length; index++) bins[Math.floor(field.cells[index]! * 16)] += 1 / passes;
	return { look, bins };
}
`,
);
const context = {
	resolve: async (specifier: string) => (specifier === './land.ts' ? join(app, 'land.ts') : null),
} as unknown as LinkResolveContext;
const options = { publicDir, workDir: join(app, 'work'), display: (path: string) => path.slice(app.length + 1) };

const PAGE = [
	"import { land, dress } from './land.ts';",
	"const LOOKS = ['dense', 'sparse'] as const;",
	'export async function open(query: URLSearchParams) {',
	"\tconst asked = query.get('look');",
	"\tconst look = (LOOKS.includes(asked as never) ? asked : 'dense') as string;",
	"\tconst fine = query.get('fine') !== '0';",
	'\tconst field = await land(fine);',
	'\treturn dress(field, look);',
	'}',
].join('\n');

function candidates(source: string) {
	const { calls, refused } = setupCalls(source, join(app, 'page.ts'));
	return {
		calls: calls.map((call) => [
			'exportName' in call ? call.exportName : call.local.name,
			call.args,
			call.finite?.keys ?? [],
			call.keyValues ?? [],
			call.resultArgs?.map((result) => [result.index, result.call]) ?? [],
		]),
		refused: refused.map((found) => `${found.callee}: ${found.reason}`),
		found: calls,
	};
}

test("a call taking a result made per value of a const takes the one made with the same value", () => {
	const { calls, refused } = candidates(PAGE);
	expect(calls).toEqual([
		['land', [true], [], [], []],
		['land', [false], [], [], []],
		['dress', [null, 'dense'], ['fine'], [true], [[0, 0]]],
		['dress', [null, 'dense'], ['fine'], [false], [[0, 1]]],
		['dress', [null, 'sparse'], ['fine'], [true], [[0, 0]]],
		['dress', [null, 'sparse'], ['fine'], [false], [[0, 1]]],
	]);
	expect(refused).toEqual([]);
});

test('a const the taking call also passes itself is one set of values, not two', () => {
	const { calls } = candidates(PAGE.replace('dress(field, look)', 'dress(field, fine)'));
	expect(calls.filter(([name]) => name === 'dress').map(([, args, keys, values, taken]) => [args, keys, values, taken])).toEqual([
		[[null, true], [], [], [[0, 0]]],
		[[null, false], [], [], [[0, 1]]],
	]);
});

test('a value the page does not keep in a const, or keeps where the taking call cannot read it, is refused with why', () => {
	const inline = candidates(
		PAGE.replace('const field = await land(fine);', "const field = await land(query.get('fine') !== '0');"),
	);
	expect(inline.refused).toEqual([
		'dress: argument land(...) comes in one result per value of its argument 1, which is not kept in a `const` this call can read',
	]);
	const shadowed = candidates(PAGE.replace('\treturn dress(field, look);', '\treturn ((fine: number) => dress(field, look))(1);'));
	expect(shadowed.refused).toEqual([
		'dress: argument land(...) comes in one result per value of `fine`, which this call cannot read',
	]);
});

test('each value of the const gets its own stored result, taken from the land made with it', async () => {
	const { found } = candidates(PAGE);
	const decided = await decideSetupCalls(context, join(app, 'page.ts'), found, options);
	expect(decided.map((decision) => decision.chosen)).toEqual([false, false, 'inline', 'inline', 'inline', 'inline']);
	expect(decided[3]!.call).toBe(
		`dress(the result of land@${found[0]!.start} for fine = false, "dense") in page.ts@${found[2]!.start}`,
	);
	expect(new Set(decided.slice(2).map((decision) => decision.key)).size).toBe(4);
}, 120_000);

test("the page picks the stored result by the const's value and its own argument", () => {
	const ran: unknown[] = [];
	const dress = (field: string, look: string) => (ran.push([field, look]), `computed ${field} ${look}`);
	const read = storedByValues(
		[1],
		[
			['[true,"dense"]', () => () => 'stored fine dense', false],
			['[false,"dense"]', () => () => 'stored coarse dense', false],
		],
	);
	expect(read(dress, true)('fine land', 'dense')).toBe('stored fine dense');
	expect(read(dress, false)('coarse land', 'dense')).toBe('stored coarse dense');
	expect(read(dress, false)('coarse land', 'sparse')).toBe('computed coarse land sparse');
	expect(ran).toEqual([['coarse land', 'sparse']]);
});
