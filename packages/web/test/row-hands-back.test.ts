import { afterEach, expect, test } from 'vitest';
import { handedRows } from '../src/fns/handed-rows.ts';
import { marklessHandAgain, marklessRowHandedMint } from '../src/fns/row-handed-mint.ts';
import { marklessRowHandsBack } from '../src/fns/row-hands-back.ts';

const COPY = 'shared:part.tsui#part/state:part';
const PROPS = 'r:one:c1:prop:props';
const element = (tagName: string, more: object = {}) => ({ nodeType: 1, tagName, childNodes: [], hasAttribute: () => false, matches: () => false, ...more });

afterEach(() => handedRows.clear());

function row(values: Record<string, any>, instance = '') {
	const field: any = element('INPUT', { value: 'abcd' });
	const written: unknown[] = [];
	const told: string[] = [];
	const graph: any = {
		read: (id: string, path: string[] = []) => path.reduce((held, name) => held?.[name], values[id]),
		write: ({ graphNodeId, path = [], value }: any) => {
			written.push([graphNodeId, path, value]);
			if (path.length) values[graphNodeId][path[0]] = value;
			else values[graphNodeId] = value;
		},
		changed: ({ graphNodeId, path = [] }: any) => void told.push([graphNodeId, ...path].join(' ')),
		subscribe: () => () => undefined,
	};
	const handed = { itemName: 'row', instance: 'c1:', props: ['value'], copies: [{ instance, field: [COPY, 'value'] }] };
	const run = () => marklessRowHandsBack({ graph, element: field }, ['state:rows'], [], handed).graph;
	return { field, graph, handed, run, written, told };
}

// The row as it is drawn now, from the item the callback left as it was.
const drawn = (cells: object[], computed: object[] = []): any => ({ rowSegment: 'r:one:', rendered: { state: { cells, computed } } });
const nodes = (live: object[] = [], elements: object[] = [], domUpdates: object[] = []) => (): any =>
	[{ elements, branches: [], render: { rendered: { view: { domUpdates, locators: elements.map((_, index) => ({ hostNodeId: `h${index}`, index })) } } } }, live];

test.each([
	['its own', '', 'r:one:c1:'],
	['one further down', 'c2:', 'r:one:c1:c2:'],
	['one it shares with the component around it', 'c2:c3:', 'r:one:c1:c2:'],
])('the field a prop fills is written once more, %s, and the rest of that state and other components are left alone', (_, instance, at) => {
	const places = [...new Set(['r:one:c1:', 'r:one:c1:c2:', 'r:one:c2:'])];
	const values: Record<string, any> = {};
	for (const place of places) values[place + COPY] = { value: 'abcd', open: true };
	const { field, graph, handed, written } = row(values, instance);
	const cells = places.map((place) => ({ graphNodeId: place + COPY, directValue: { value: 'abc', open: false } }));
	marklessHandAgain(handed, graph, drawn(cells), nodes(), field);
	expect(written).toEqual([[at + COPY, ['value'], 'abc']]);
});

test('a component with state is told that the prop changed, and then what it works out from it, so it shows them with that state', async () => {
	const { field, graph, handed, told } = row({ [PROPS]: { value: 'abc' } });
	const computed = [
		{ graphNodeId: 'r:one:c1:computed:loud', dependencies: [{ graphNodeId: PROPS, path: ['value'] }] },
		{ graphNodeId: 'r:one:c1:computed:hint', dependencies: [{ graphNodeId: PROPS, path: ['hint'] }] },
	];
	marklessHandAgain(handed, graph, drawn([], computed), nodes(), field);
	expect(told).toEqual([`${PROPS} value`]);
	await new Promise((resolve) => setTimeout(resolve));
	expect(told).toEqual([`${PROPS} value`, 'r:one:c1:computed:loud']);
	expect(field.value).toBe('abcd');
});

test.each([
	['takes the drawn text when it shows the prop', ['value'], 'abc'],
	['keeps its own when it shows another', ['draft'], 'abcd'],
])('in a component without state, the edited field %s, and a field beside it is left alone', (_, path, shown) => {
	const { field, graph, handed } = row({});
	const beside: any = element('INPUT', { value: 'mine' });
	const updates = ['h0', 'h1'].map((hostNodeId) => ({ hostNodeId, graphNodeId: PROPS, path, target: { kind: 'property', name: 'value' } }));
	marklessHandAgain(handed, graph, drawn([]), nodes([beside, field], [element('INPUT', { value: '' }), element('INPUT', { value: 'abc' })], updates), field);
	expect([beside.value, field.value]).toEqual(['mine', shown]);
});

test.each([
	['takes what it is drawn with', true, 'abc'],
	['keeps what was typed when it is drawn with nothing', false, 'abcd'],
])('a field in a block of such a component %s', (_, bound, shown) => {
	const { field, graph, handed } = row({});
	const fresh = element('INPUT', { value: bound ? 'abc' : '', hasAttribute: (name: string) => bound && name === 'value' });
	marklessHandAgain(handed, graph, drawn([]), nodes([field], [fresh]), field);
	expect(field.value).toBe(shown);
});

test('a callback that writes another state, or writes after it returned, asks its list for nothing', async () => {
	const { field, run } = row({ 'state:rows': 'before', 'state:note': '' });
	const graph = run();
	graph.write({ graphNodeId: 'state:note', value: 'x' });
	await Promise.resolve();
	graph.write({ graphNodeId: 'state:rows', value: 'late' });
	expect(handedRows.has(field)).toBe(false);
	run().write({ graphNodeId: 'state:rows', value: 'after' });
	expect(handedRows.has(field)).toBe(true);
});

test("a list writes what it drew first, and leaves another list's field to that list", async () => {
	const { field, graph, handed } = row({});
	Object.assign(field, { isConnected: true });
	const written: string[] = [];
	const mint: any = marklessRowHandedMint({ rows: () => async () => void written.push('pass') }, () => undefined as never, graph, { runtimeInput: {} } as never);
	const pass = (itemName: string) => mint.rows({ itemName, rowComponent: {} }, {}, new Map());
	handedRows.set(field, handed);
	const dropped = pass('row');
	expect(typeof dropped).toBe('function');
	expect(written).toEqual([]);
	for (const itemName of ['other', 'row']) await pass(itemName)();
	expect(written).toEqual(['pass', 'pass']);
	expect(handedRows.has(field)).toBe(true);
	Object.assign(field, { isConnected: false });
	await pass('row')();
	expect(handedRows.size).toBe(0);
});

test('a component with state whose block draws a field without an update shows it as it is drawn', () => {
	const { field, graph, handed } = row({ [PROPS]: { value: 'abc' } });
	const fresh = element('INPUT', { value: 'abc', hasAttribute: (name: string) => name === 'value' });
	marklessHandAgain(handed, graph, drawn([]), nodes([field], [fresh]), field);
	expect(field.value).toBe('abc');
});

const valueUpdate = (hostNodeId: string, graphNodeId: string, path: string[] = []) => ({ hostNodeId, graphNodeId, path, target: { kind: 'property', name: 'value' } });

// A served page holds the component's own paint until its queue has let go of the event, and an open block moves the field.
test.each([
	['shows what its component works out with its own state, though a block in front of it is open', {}, 'ABC'],
	['keeps what was typed since the callback ran', { typed: { value: 'abc' } }, 'abcd'],
])('the edited field %s', async (_, more, shown) => {
	const LOUD = 'r:one:c1:computed:loud';
	const { field, graph, handed } = row({ [PROPS]: { value: 'abc' }, [LOUD]: 'ABC' });
	const draft: any = element('INPUT', { value: 'mine' });
	const computed = [{ graphNodeId: LOUD, dependencies: [{ graphNodeId: PROPS, path: ['value'] }] }];
	const page = nodes([draft, field], [element('INPUT', { value: 'abc' })], [valueUpdate('h0', LOUD)]);
	marklessHandAgain({ ...handed, ...more }, graph, drawn([], computed), page, field, new Map([['h0', field]]));
	await new Promise((resolve) => setTimeout(resolve));
	expect([draft.value, field.value]).toEqual(['mine', shown]);
});

test('a field the drawn row has no twin for takes nothing from the field drawn in its place', () => {
	const { field, graph, handed } = row({});
	const other = element('INPUT', { value: 'other', hasAttribute: () => true });
	marklessHandAgain(handed, graph, drawn([]), nodes([field], [other, element('INPUT')], [valueUpdate('h0', PROPS, ['value'])]), field, new Map());
	expect(field.value).toBe('abcd');
});

test('the note says what the field held when the callback ran', () => {
	const { field, run } = row({ 'state:rows': 'before' });
	run().write({ graphNodeId: 'state:rows', value: 'after' });
	expect(handedRows.get(field)?.typed?.value).toBe('abcd');
});
