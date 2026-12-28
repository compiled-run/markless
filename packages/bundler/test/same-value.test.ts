import { isDeepStrictEqual } from 'node:util';
import { expect, test } from 'vitest';
import { sameValue } from '../src/same-value.ts';

const values: readonly unknown[] = [
	undefined,
	null,
	0,
	'',
	[],
	[undefined],
	{},
	{ a: undefined },
	{ a: 1, b: [{ c: 'x' }] },
	{ b: [{ c: 'x' }], a: 1 },
	{ a: 1, b: [{ c: 'y' }] },
	{ 0: 'x' },
	['x'],
	['x', 'y'],
	['y', 'x'],
	new Map([['a', { b: ['c'] }]]),
	new Map([['a', { b: ['d'] }]]),
	new Map([['b', { b: ['c'] }]]),
	new Map(),
	new Set(['a', 'b']),
	new Set(['b', 'a']),
	new Set(['a', 'c']),
];

test('two values are the same exactly when Node calls them deeply equal', () => {
	for (const left of values)
		for (const right of values)
			expect(sameValue(left, structuredClone(right)), JSON.stringify([left, right])).toBe(
				isDeepStrictEqual(left, right),
			);
});
