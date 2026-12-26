import { expect, test } from 'vitest';
import { rowOwnerPaths } from '../src/fns/row-component-mint.ts';
import { rowSegmentOf } from '../src/prerender/row-component-render.ts';

// Where a row built again in the browser spells its ids; the server spelled the served row at the same place.
const segment = (repeatPath: string | undefined, collectionPath: string, rowKey: unknown) => {
	const { ownerPrefix, rowInstancePath } = rowOwnerPaths(
		'',
		{ instancePath: repeatPath },
		{ instancePath: collectionPath },
	);
	return ownerPrefix + rowSegmentOf({ rowKey, enclosingInstancePath: rowInstancePath });
};

test("a child's @for over a list its parent passes spells a row under that child", () => {
	expect(segment('c1:', '', 1)).toBe('c1:r:1:');
});

test("a child's @for over its own state spells a row under that child", () => {
	expect(segment('c1:', 'c1:', 'a')).toBe('c1:r:a:');
});

test('two children over one list spell two different rows', () => {
	expect(segment('c1:', '', 1)).not.toBe(segment('c2:', '', 1));
});

test("a page's own @for spells its rows bare", () => {
	expect(segment(undefined, '', 1)).toBe('r:1:');
});
