import { expect, test } from 'vitest';
import { protocolInstanceSegment } from '../../serializer/src/protocol.ts';
import {
	marklessSsrPrefixArmRecord,
	marklessSsrPrefixBoundaryArmRecords,
} from '../src/fns/ssr.ts';

// An arm event's sync policy reads the graph by id exactly as a normal child
// event's does. Composition must route it the same way, or resume evaluates the
// policy against a node id that belongs to no cell in the page graph.
const child = {
	hostPrefix: 'c0:',
	symbolPrefix: protocolInstanceSegment(0),
	graphProps: [],
	externalSymbolIds: new Set<string>(),
};
const policy = { type: 'graph-truthy', graphNodeId: 'state:armed', path: [] };
const armed = `${protocolInstanceSegment(0)}state:armed`;

const event = (hostNodeId: string) => ({
	hostNodeId,
	eventName: 'click',
	symbolIds: ['symbol:0'],
	syncPolicy: policy,
});

test('an arm record qualifies the graph ids its event policies read', () => {
	const prefixed = marklessSsrPrefixArmRecord({ events: [event('h0')] } as never, child as never);

	expect(prefixed.events[0]?.syncPolicy).toMatchObject({ graphNodeId: armed });
});

test('a boundary arm record set qualifies event and keyed-repeat row policies', () => {
	const prefixed = marklessSsrPrefixBoundaryArmRecords(
		{
			events: [event('h0')],
			keyedRepeats: [
				{
					id: 'repeat:0',
					parentHostNodeId: 'h1',
					collectionGraphNodeId: 'state:rows',
					collectionPath: [],
					rowEvents: [event('h2')],
				},
			],
		} as never,
		child as never,
	);

	expect(prefixed.events[0]?.syncPolicy).toMatchObject({ graphNodeId: armed });
	expect(prefixed.keyedRepeats[0]?.rowEvents[0]?.syncPolicy).toMatchObject({
		graphNodeId: armed,
	});
});

const guardOf = (graphProps: ReadonlyArray<object>, when: object) => {
	const guarded = { ...event('h0'), syncPolicy: { when, actions: ['preventDefault'] } };
	const prefixed = marklessSsrPrefixArmRecord({ events: [guarded] } as never, { ...child, graphProps } as never);
	return (prefixed.events[0]?.syncPolicy as { readonly when: unknown } | undefined)?.when;
};
const on = { type: 'graph-truthy', graphNodeId: 'prop:props', path: ['on'] };

test('a guard on a prop with no live source reads the props stored for that copy of the component', () => {
	const stored = { ...on, graphNodeId: `${protocolInstanceSegment(0)}prop:props` };
	expect(guardOf([], on)).toEqual(stored);
	expect(guardOf([{ name: 'on', kind: 'static' }], { type: 'not', condition: on })).toEqual({
		type: 'not',
		condition: stored,
	});
});

test('a guard on a prop with a live source reads that source', () => {
	expect(guardOf([{ name: 'on', graphNodeId: 'state:live', path: ['open'] }], on)).toEqual({
		...on,
		graphNodeId: 'state:live',
		path: ['open'],
	});
});

test('a guard on a handler the parent wrote is settled when the page is served', () => {
	const given = [{ name: 'on', kind: 'callback', symbolId: 'symbol:1' }];
	expect(guardOf(given, on)).toEqual({ type: 'constant-truthy', value: true });
	expect(guardOf(given, { ...on, equals: null })).toEqual({ type: 'constant-truthy', value: false });
});
