import { expect, test } from 'vitest';
import { marklessRowHandsBack } from '../src/fns/row-hands-back.ts';

const COPY = 'shared:part.tsui#part/state:part';
const PROPS = 'r:one:c1:prop:props';
const element = (tagName: string, more: object = {}) => ({ nodeType: 1, tagName, ...more });

function row(values: Record<string, any>) {
	const root: any = element('SECTION', { __marklessRowLocals: () => ({ row: { id: 'one' } }) });
	const field = element('INPUT', { parentElement: root });
	const written: unknown[] = [];
	const graph = {
		read: (id: string, path: string[] = []) => path.reduce((held, name) => held?.[name], values[id]),
		write: ({ graphNodeId, path = [], value }: any) => {
			written.push([graphNodeId, path, value]);
			if (path.length) values[graphNodeId][path[0]] = value;
			else values[graphNodeId] = value;
		},
		changed: () => {},
	};
	const run = () => marklessRowHandsBack({ graph, element: field }, ['state:rows'], [], { itemName: 'row', instance: 'c1:', props: ['value'], copies: [[COPY, 'value']] }).graph as typeof graph;
	return { root, graph, run, written };
}

// The row as its next pass draws it from the item the callback left as it was.
const drawn = (cells: object[], domUpdates: object[] = [], computed: object[] = []): any => ({
	rowSegment: 'r:one:',
	rendered: { state: { cells, computed }, view: { domUpdates, locators: [{ hostNodeId: 'h', index: 0 }] } },
});

test('the row writes the field its prop fills once more, and leaves the rest of that state and other components alone', () => {
	const values = { 'state:rows': 'before', [`r:one:c1:${COPY}`]: { value: 'abcd', open: true }, [`r:one:c2:${COPY}`]: { value: 'draft' } };
	const { root, graph, run, written } = row(values);
	run().write({ graphNodeId: 'state:rows', value: 'after' });
	const cells = ['c1', 'c2'].map((at) => ({ graphNodeId: `r:one:${at}:${COPY}`, directValue: { value: 'abc', open: false } }));
	written.length = 0;
	root.__marklessHandsBack(graph, drawn(cells), [], []);
	expect(written).toEqual([[`r:one:c1:${COPY}`, ['value'], 'abc']]);
});

test('a field that shows the prop itself, or a value worked out from it, takes the drawn text', () => {
	for (const [graphNodeId, path, shown] of [
		[PROPS, ['value'], 'abc'],
		['computed:loud', [], 'abc'],
		[PROPS, ['draft'], 'abcd'],
	] as const) {
		const { root, graph, run } = row({ 'state:rows': 'before' });
		run().write({ graphNodeId: 'state:rows', value: 'after' });
		const live = element('INPUT', { value: 'abcd' }) as any;
		const update = { hostNodeId: 'h', graphNodeId, path, target: { kind: 'property', name: 'value' } };
		const loud = { graphNodeId: 'computed:loud', dependencies: [{ graphNodeId: PROPS, path: ['value'] }] };
		root.__marklessHandsBack(graph, drawn([], [update], [loud]), [element('INPUT', { value: 'abc' })], [live]);
		expect(live.value).toBe(shown);
	}
});

test('a callback that writes another state, or writes after it returned, asks the row for nothing', async () => {
	const { root, run } = row({ 'state:rows': 'before', 'state:note': '' });
	const graph = run();
	graph.write({ graphNodeId: 'state:note', value: 'x' });
	await Promise.resolve();
	graph.write({ graphNodeId: 'state:rows', value: 'late' });
	expect(root.__marklessHandsBack).toBeUndefined();
});
