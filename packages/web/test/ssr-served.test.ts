import { PROTOCOL_EVERY_ITEM } from '@markless/serializer';
import { expect, test } from 'vitest';
import { marklessSsrServedSnapshots, valueAlongReads } from '../src/fns/ssr-served.ts';

test('a served snapshot keeps the value along its read paths, and an error message only where it is read', () => {
	const served = (
		snapshot: { status: string; value?: unknown; error?: unknown },
		errorRead: 0 | 1,
		paths = [[]] as string[][],
	) =>
		marklessSsrServedSnapshots(
			[{ graphNodeId: 'user', snapshot }],
			[['user', paths, errorRead]],
		)[0]!.snapshot;
	const fulfilled = {
		status: 'fulfilled',
		version: 1,
		key: null,
		value: { name: 'ada', hash: 'x' },
	};
	expect(served(fulfilled, 0, [['name']])).toEqual({ ...fulfilled, value: { name: 'ada' } });
	const rejected = { status: 'rejected', version: 1, key: null, error: new TypeError('pw=x') };
	expect(served(rejected, 0).error).toEqual({ $type: 'error', name: 'TypeError' });
	expect(served(rejected, 1)).toBe(rejected);
	expect(served({ ...rejected, error: { pw: 'x' } }, 0).error).toBeUndefined();
});

test('a value the build lists no reads for is served as it is', () => {
	const entry = { graphNodeId: 'other', snapshot: { status: 'fulfilled', value: { secret: 1 } } };
	expect(marklessSsrServedSnapshots([entry], [['user', [], 0]])[0]).toBe(entry);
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
	expect(
		valueAlongReads(rows, [
			[PROTOCOL_EVERY_ITEM, 'id'],
			['1', 'name'],
		]),
	).toEqual([{ id: 1 }, { id: 2, name: 'bo' }]);
	expect(rows[0]).toEqual({ id: 1, name: 'ada', secret: 'x' });
});

test('a list inside a list is read along both, and what is no array is read whole', () => {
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
	expect(nested[0]).toEqual({ tags: [{ id: 1, note: 'n' }], note: 'n' });
	const kinds = new Set(['a']);
	expect(valueAlongReads({ kinds, note: 'n' }, [['kinds', PROTOCOL_EVERY_ITEM]])).toEqual({
		kinds,
	});
});
