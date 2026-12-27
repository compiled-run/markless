import { expect, test } from 'vitest';
import { PROTOCOL_EVERY_ITEM, valueAlongPaths, valueAlongReads } from '../../src/index.ts';

test('a plain object keeps only the fields the paths reach', () => {
	expect(
		valueAlongPaths({ name: 'ada', email: 'x', meta: { a: 1, b: 2 } }, [
			['name'],
			['meta', 'b'],
		]),
	).toEqual({
		name: 'ada',
		meta: { b: 2 },
	});
});

test('an array read for its length keeps its length, and an empty path keeps the value whole', () => {
	expect(valueAlongPaths(['a', 'b', 'c'], [['length']])).toEqual([null, null, null]);
	const whole = { tags: ['p'] };
	expect(valueAlongPaths(whole, [['tags'], []])).toBe(whole);
});

test('a built-in whose fields are not own data is kept whole', () => {
	const entries = new Map([['k', 1]]);
	const at = new Date(0);
	expect(valueAlongPaths(entries, [['size']])).toBe(entries);
	expect(valueAlongPaths(at, [['getTime']])).toBe(at);
	const nested = valueAlongPaths({ entries, other: 1 }, [['entries', 'size']]) as {
		readonly entries: Map<string, number>;
	};
	expect(nested).toEqual({ entries });
	expect(nested.entries.size).toBe(1);
});

test('the every-item segment keeps each item of an array along the rest of its path', () => {
	const rows = [
		{ id: 1, name: 'ada', secret: 'x' },
		{ id: 2, name: 'bo', secret: 'y' },
	];
	expect(
		valueAlongReads({ rows }, [
			['rows', 'length'],
			['rows', PROTOCOL_EVERY_ITEM, 'name'],
		]),
	).toEqual({
		rows: [{ name: 'ada' }, { name: 'bo' }],
	});
	expect(valueAlongReads(rows, [[PROTOCOL_EVERY_ITEM]])).toEqual(rows);
	expect(valueAlongReads({ rows: [] }, [['rows', PROTOCOL_EVERY_ITEM, 'name']])).toEqual({
		rows: [],
	});
	const nested = [
		{ tags: [{ id: 1, note: 'n' }], note: 'n' },
		{ tags: [], note: 'n' },
	];
	expect(
		valueAlongReads(nested, [[PROTOCOL_EVERY_ITEM, 'tags', PROTOCOL_EVERY_ITEM, 'id']]),
	).toEqual([{ tags: [{ id: 1 }] }, { tags: [] }]);
	expect(
		valueAlongReads(nested, [
			['1', 'tags', PROTOCOL_EVERY_ITEM, 'id'],
			['0', 'note'],
		]),
	).toEqual([{ note: 'n' }, { tags: [] }]);
	expect(
		valueAlongReads(rows, [
			[PROTOCOL_EVERY_ITEM, 'id'],
			['1', 'name'],
		]),
	).toEqual([{ id: 1 }, { id: 2, name: 'bo' }]);
	expect(rows[0]).toEqual({ id: 1, name: 'ada', secret: 'x' });
	expect(nested[0]).toEqual({ tags: [{ id: 1, note: 'n' }], note: 'n' });
	const kinds = new Set(['a']);
	expect(valueAlongReads({ kinds, note: 'n' }, [['kinds', PROTOCOL_EVERY_ITEM]])).toEqual({
		kinds,
	});
});
