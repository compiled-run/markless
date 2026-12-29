import { expect, test } from 'vitest';
import { marklessCsrRemapChildKeyedRepeat } from '../src/fns/composition.ts';

// A row slot showing a prop the caller never changes reads the child's own prop cell, so the
// list keeps the markup it builds new rows from.

const repeat = {
	id: 'repeat:0',
	collectionGraphNodeId: 'prop:props',
	collectionPath: ['items'],
	rowTemplate: {
		html: '<li><!--markless-slot:0--> <!--markless-slot:1--></li>',
		textSlots: [
			{ path: [0, 0], graphNodeId: 'prop:props', graphPath: ['tag'] },
			{ path: [0, 2], itemPath: ['name'] },
		],
	},
};
const items = { name: 'items', graphNodeId: 'state:items', path: [] };

const tagSlot = (props: ReadonlyArray<Record<string, unknown>>) =>
	marklessCsrRemapChildKeyedRepeat(repeat, [items, ...props] as never, 'c0:', 'c0:')?.rowTemplate
		?.textSlots?.[0];

test('a constant or unpassed prop is read from the child itself', () => {
	const own = { path: [0, 0], graphNodeId: 'c0:prop:props', graphPath: ['tag'] };
	expect(tagSlot([{ name: 'tag', kind: 'compiler-known-constant' }])).toEqual(own);
	expect(tagSlot([])).toEqual(own);
});

test('a live prop is read from the node its caller passed', () => {
	expect(tagSlot([{ name: 'tag', graphNodeId: 'state:word', path: [] }])).toEqual({
		path: [0, 0],
		graphNodeId: 'state:word',
		graphPath: [],
	});
});

test('a prop whose value may change with no node to follow still drops the markup', () => {
	expect(tagSlot([{ name: 'tag', kind: 'opaque' }])).toBeUndefined();
});

test('projected children are never read as a value', () => {
	const shown = {
		...repeat,
		rowTemplate: {
			...repeat.rowTemplate,
			textSlots: [{ path: [0, 0], graphNodeId: 'prop:props', graphPath: ['children'] }],
		},
	};
	const mapped = marklessCsrRemapChildKeyedRepeat(shown, [items, { name: 'children', kind: 'projection' }] as never, 'c0:', 'c0:');
	expect(mapped?.rowTemplate).toBeUndefined();
});

test('a prop passed on through a second component stops following it where the first caller fixed it', () => {
	const read = {
		...repeat,
		rowTemplate: {
			html: '<li></li>',
			componentName: 'Names',
			textSlots: [
				{ path: [0], source: 'tag + item.name', reads: [{ graphNodeId: 'prop:props', path: ['tag'] }] },
			],
		},
	};
	const inner = marklessCsrRemapChildKeyedRepeat(
		read,
		[items, { name: 'tag', graphNodeId: 'prop:props', path: ['label'] }] as never,
		'c0:',
		'c0:',
	)!;
	expect(inner.propRoutes).toEqual([{ name: 'tag', graphNodeId: 'prop:props', path: ['label'] }]);
	const outer = marklessCsrRemapChildKeyedRepeat(
		{ ...read, ...inner, collectionGraphNodeId: inner.graphNodeId, collectionPath: inner.path } as never,
		[{ name: 'label', kind: 'compiler-known-constant' }],
		'c1:',
		'c1:',
	)!;
	expect(outer.propRoutes).toEqual([]);
});

test('an @empty arm always stands, reading a prop with no live route from the child itself', () => {
	const emptyArm = {
		html: '<li>No <!--markless-slot:0--></li>',
		textSlots: [{ path: [0, 1], graphNodeId: 'prop:props', graphPath: ['tag'] }],
	};
	const mapped = marklessCsrRemapChildKeyedRepeat(
		{ ...repeat, emptyArm } as never,
		[items, { name: 'tag', kind: 'opaque', rowItem: true }] as never,
		'c0:',
		'c0:',
	);
	expect(mapped?.emptyArm?.textSlots).toEqual([{ path: [0, 1], graphNodeId: 'c0:prop:props', graphPath: ['tag'] }]);
});

test('a row that reads one member of a prop still routes the prop itself, since its reader adds the member', () => {
	const mapped = (reads: ReadonlyArray<object>, prop: object) =>
		marklessCsrRemapChildKeyedRepeat(
			{ ...repeat, rowTemplate: { html: '<li></li>', componentName: 'Names', textSlots: [{ path: [0], source: 'label + item.name', reads }] } } as never,
			[items, prop] as never,
			'c0:',
			'c0:',
		)?.propRoutes;
	const whole = [{ graphNodeId: 'prop:props', path: ['card', 'label'] }];
	const named = [{ graphNodeId: 'prop:card', path: ['label'] }];
	const live = { name: 'card', graphNodeId: 'state:cards', path: ['first'] };
	const item = { name: 'card', kind: 'opaque', rowItem: true };
	expect(mapped(whole, live)).toEqual([{ name: 'card', graphNodeId: 'state:cards', path: ['first'] }]);
	expect(mapped(named, live)).toEqual([{ name: 'card', graphNodeId: 'state:cards', path: ['first'] }]);
	expect(mapped(whole, item)).toEqual([{ name: 'card', graphNodeId: 'c0:prop:props', path: ['card'] }]);
	expect(mapped(named, item)).toEqual([{ name: 'card', graphNodeId: 'c0:prop:card', path: [] }]);
});
