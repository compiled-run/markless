import { expect, test } from 'vitest';
import { setupCalls, type ImportedConstants } from '../src/build-time-setup/candidates.ts';

// An argument may name a plain-data `const` another module exports; the build asks for that module's constants once.

function candidates(source: string, imported?: ImportedConstants) {
	const { calls, refused, importedConstants } = setupCalls(source, '/app/page.ts', imported);
	return {
		calls: calls.map((call) => ['exportName' in call ? call.exportName : call.local.name, call.args]),
		refused: refused.map((found) => `${found.callee}: ${found.reason}`),
		asked: importedConstants,
	};
}

const page = [
	"import { land } from './land.ts';",
	"import { MAP, SIZE as size } from './layout.ts';",
	"import tiles from './tiles.ts';",
	'export const opened = land(MAP, size, tiles);',
].join('\n');

test('an imported constant is asked for, then read as the value its module exports', () => {
	expect(candidates(page)).toEqual({
		calls: [],
		refused: ['land: argument `MAP` is imported from ./layout.ts, which does not export it as plain data'],
		asked: ['./layout.ts'],
	});
	expect(candidates(page, { './layout.ts': { MAP: 'valley', SIZE: 32 } }).asked).toEqual(['./tiles.ts']);
	expect(
		candidates(page, { './layout.ts': { MAP: 'valley', SIZE: 32 }, './tiles.ts': { default: [1, 2] } }),
	).toEqual({ calls: [['land', ['valley', 32, [1, 2]]]], refused: [], asked: [] });
});

test('an imported constant list narrows a value the page reads to the values it lists', () => {
	const source = [
		"import { land } from './land.ts';",
		"import { LOOK_IDS } from './looks.ts';",
		'export function open(query: URLSearchParams) {',
		"\tconst asked = query.get('look');",
		"\tconst look = LOOK_IDS.includes(asked) ? asked : 'a';",
		'\treturn land(look);',
		'}',
	].join('\n');
	expect(candidates(source, { './looks.ts': { LOOK_IDS: ['a', 'b'] } }).calls).toEqual([
		['land', ['a']],
		['land', ['b']],
	]);
});

test('an export that is not plain data, a namespace import and a type import stay unknown', () => {
	const source = [
		"import { land } from './land.ts';",
		"import { clock } from './clock.ts';",
		"import * as layout from './layout.ts';",
		"import type { Map } from './types.ts';",
		'export const a = land(clock);',
		'export const b = land(layout.MAP);',
		'export const c = land(Map);',
	].join('\n');
	const { calls, refused, asked } = candidates(source, { './clock.ts': {} });
	expect(calls).toEqual([]);
	expect(refused).toHaveLength(3);
	expect(asked).toEqual([]);
});
