import { expect, test } from 'vitest';
import { marklessRowSlotReader } from '../src/fns/row-slot-mint.ts';
import type { ResumeKeyedRepeatRecord, ResumeRenderDataThunk } from '../src/resume-types.ts';

// A row slot reads an async computed by its authored path; the graph keeps that value under the snapshot's `value`.
test('a row slot reading an async computed gets its value, not its snapshot', async () => {
	const snapshot = { status: 'fulfilled', version: 1, value: { owner: { username: 'kody' } } };
	const reads: Array<[string, ReadonlyArray<string>]> = [];
	const graph = {
		read(graphNodeId: string, path: ReadonlyArray<string> = []) {
			reads.push([graphNodeId, path]);
			let value: unknown = graphNodeId === 'computed:data' ? snapshot : undefined;
			for (const key of path) value = (value as Record<string, unknown> | undefined)?.[key];
			return value;
		},
	};
	const surface = {
		components: {
			Side: {
				state: { computed: [{ graphNodeId: 'computed:data', async: true }] },
				readResidue: (_residue: unknown, context: { read: (id: string) => unknown }) =>
					(context.read('computed:data') as { owner: { username: string } }).owner
						.username,
			},
		},
		imports: {},
	};
	const repeat = {
		id: 'repeat:0',
		parentHostNodeId: 'h1',
		collectionGraphNodeId: 'computed:data',
		collectionPath: ['items'],
		keyPath: ['id'],
		itemName: 'item',
		rowElementCount: 1,
		rowEvents: [],
		rowTemplate: { html: '<li></li>', componentName: 'Side', textSlots: [] },
	} as unknown as ResumeKeyedRepeatRecord;
	const reader = await marklessRowSlotReader(
		(() => surface) as unknown as ResumeRenderDataThunk,
		repeat,
		graph as never,
	);
	expect(reader!('data.owner.username', { id: 'a' }, 0)).toBe('kody');
	expect(reads).toEqual([['computed:data', ['value']]]);
});
