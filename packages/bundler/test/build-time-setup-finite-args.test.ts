import { expect, test } from 'vitest';
import { setupCalls } from '../src/build-time-setup/candidates.ts';
import { storedByValues } from '../src/build-time-setup/stored-setup-runtime.ts';

// An argument the page supplies, drawn from a set of values the build can list, makes the call one candidate per
// combination; the page then reads the stored result for its own values.

function candidates(source: string, file = '/app/page.ts') {
	const { calls, refused } = setupCalls(source, file);
	return {
		calls: calls.map((call) => ['exportName' in call ? call.exportName : call.local.name, call.args, call.finite?.indices ?? []]),
		refused: refused.map((found) => `${found.callee}: ${found.reason}`),
	};
}

test('a comparison, a conditional over listed values and a const list checked with includes are listable', () => {
	const { calls, refused } = candidates(
		[
			"import { land } from './land.ts';",
			"const LOOKS = ['a', 'b', 'c'] as const;",
			'export function open(query: URLSearchParams) {',
			"\tconst asked = query.get('look');",
			"\tconst look = (LOOKS.includes(asked as never) ? asked : 'a') as string;",
			"\tconst detail = query.get('detail') !== '0';",
			"\treturn land('forest', look, detail);",
			'}',
		].join('\n'),
	);
	expect(calls).toEqual([
		['land', ['forest', 'a', true], [1, 2]],
		['land', ['forest', 'a', false], [1, 2]],
		['land', ['forest', 'b', true], [1, 2]],
		['land', ['forest', 'b', false], [1, 2]],
		['land', ['forest', 'c', true], [1, 2]],
		['land', ['forest', 'c', false], [1, 2]],
	]);
	expect(refused).toEqual([]);
});

test('a value the build cannot list, a list checked against another read, and too many combinations are refused', () => {
	const { calls, refused } = candidates(
		[
			"import { land } from './land.ts';",
			"const LOOKS = ['a', 'b'];",
			'const MANY = Array.from({ length: 5 }, (_, index) => index);',
			'export function open(query: URLSearchParams, n: number) {',
			"\tland(query.get('look'));",
			"\tland(LOOKS.includes(query.get('look') as never) ? query.get('look') : 'a');",
			'\tland(n > 1, n > 2, n > 3, n > 4, n > 5);',
			"\tland(n > 1 ? 'x' : 'y');",
			'}',
		].join('\n'),
	);
	expect(calls).toEqual([
		['land', ['x'], [0]],
		['land', ['y'], [0]],
	]);
	expect(refused).toEqual([
		'land: an argument is not known at build time',
		'land: an argument is not known at build time',
		'land: its arguments can take 32 combinations of values, over the 16 the build stores a result each for',
	]);
});

test('a parameter that is reassigned is not narrowed by an includes check', () => {
	const { refused } = candidates(
		[
			"import { land } from './land.ts';",
			"const LOOKS = ['a', 'b'];",
			"export function open(look: string) {",
			"\tconst picked = LOOKS.includes(look) ? look : 'a';",
			"\tlook = 'z';",
			'\treturn land(picked);',
			'}',
		].join('\n'),
	);
	expect(refused).toEqual(['land: argument `picked` is not known at build time']);
});

test('in a .tsrx module a listable argument is refused for now, with why', () => {
	const { refused } = candidates(
		[
			"import { land } from './land.ts';",
			'export default function Page(props: { wide: number }) @{',
			"\tconst shown = land(props.wide > 3);",
			'\t<p>{String(shown)}</p>',
			'}',
		].join('\n'),
		'/app/page.tsrx',
	);
	expect(refused).toEqual([
		'land: an argument comes from a fixed set of values, which the build stores one result each for in plain modules only',
	]);
});

test('the page reads the stored result for its own values and runs the call for any other', async () => {
	const ran: unknown[][] = [];
	const land = (name: string, look: string, detail: boolean) => {
		ran.push([name, look, detail]);
		return `computed ${look} ${detail}`;
	};
	const picked = storedByValues(
		[1, 2],
		[
			['["a",true]', () => () => 'stored a true', false],
			['["b",false]', () => (compute: () => unknown) => `link ${String(compute())}`, true],
		],
	)(land);
	expect(picked('forest', 'a', true)).toBe('stored a true');
	expect(picked('forest', 'b', false)).toBe('link computed b false');
	expect(picked('forest', 'c', true)).toBe('computed c true');
	expect(ran).toEqual([
		['forest', 'b', false],
		['forest', 'c', true],
	]);
});
