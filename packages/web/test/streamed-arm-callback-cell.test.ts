import {
	ASYNC_BOUNDARY_ARM,
	ASYNC_PROTOCOL_VERSION,
	encodeProtocolPayloadLists,
	serializeGraphValue,
} from '@markless/serializer';
import { afterEach, expect, test } from 'vitest';
import { marklessStreamedArms } from '../src/fns/streamed-arms.ts';

// A streamed arm's state patch carries a callback slot (a function prop a shared() family keeps) with no value,
// as the shell's state does; the runtime adopting that arm reads it as undefined instead of decoding nothing.

type FakeElement = {
	readonly textContent?: string;
	readonly innerHTML?: string;
	readonly nextElementSibling?: FakeElement;
	remove(): void;
};

function fakePage(scripts: Record<string, FakeElement>) {
	const document = {
		readyState: 'complete',
		querySelector: (selector: string) => scripts[selector] ?? null,
		querySelectorAll: (selector: string) =>
			Object.entries(scripts)
				.filter(([key]) => key.startsWith(selector))
				.map(([, element]) => element),
		addEventListener() {},
	};
	const root = {
		ownerDocument: document,
		querySelector: (selector: string) => scripts[selector] ?? null,
	};
	return root;
}

const payload = (value: unknown) => {
	const result = serializeGraphValue(value);
	if (!result.ok) throw new Error('unserializable test value');
	return result.payload;
};

const savedCss = (globalThis as { CSS?: unknown }).CSS;
afterEach(() => {
	(globalThis as { CSS?: unknown }).CSS = savedCss;
});

test('a streamed arm whose state patch holds a callback slot is adopted, the slot read as undefined', async () => {
	(globalThis as { CSS?: unknown }).CSS = { escape: (value: string) => value };
	const view = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		asyncBoundaries: [
			{
				id: 'filters:0',
				runnerGraphNodeId: 'computed:orders',
				updateSymbolId: 'symbol:filters-update',
				initiallyServedArm: ASYNC_BOUNDARY_ARM.pending,
				startAnchor: { strategy: 'dom-order-comment', index: 0 },
				endAnchor: { strategy: 'dom-order-comment', index: 1 },
				asyncReads: [
					{ source: 'orders', graphNodeId: 'computed:orders', path: [], runnerSymbolId: 'symbol:orders' },
				],
				armRecords: { locators: [], events: [], behaviors: [], elementHandles: [] },
			},
		],
	};
	const patch = encodeProtocolPayloadLists('markless/state', {
		cells: [
			{ graphNodeId: 'cell:picked', name: 'picked', valueKind: 'scalar', value: payload('open') },
			{ graphNodeId: 'cell:onOpenChange', name: 'onOpenChange', valueKind: 'unknown' },
		],
		computed: [
			{
				graphNodeId: 'computed:orders',
				name: 'orders',
				async: true,
				snapshot: { status: 'fulfilled', version: 1, key: payload(null), value: payload(['WO-7']) },
			},
		],
	} as never);
	const statePatch = { textContent: JSON.stringify(patch), remove() {} };
	const root = fakePage({
		'script[type="markless/view"]': { textContent: JSON.stringify(view), remove() {} },
		'template[m\\:arm="filters:0"]': { innerHTML: '<ul><li>WO-7</li></ul>', remove() {} },
		'script[type="markless/arm"][data-boundary="filters:0"]': {
			textContent: JSON.stringify([ASYNC_BOUNDARY_ARM.try, { locators: [], events: [], behaviors: [], elementHandles: [] }]),
			// The server sends an arm's state patch right after its records.
			nextElementSibling: statePatch,
			remove() {},
		},
		'script[type="markless/state-patch"][data-graph-node="computed:orders"]': statePatch,
	});
	const streamed = marklessStreamedArms(root as never, (() => () => undefined) as never);
	const runner = streamed.loadSymbol('symbol:orders') as (context: unknown) => Promise<unknown>;
	const orders = await runner({});
	const update = streamed.loadSymbol('symbol:filters-update') as (context: unknown) => Promise<{
		readonly cells: ReadonlyArray<{ readonly graphNodeId: string; readonly value: unknown }>;
	}>;
	const adopted = await update({ status: 'fulfilled', graph: { read: () => orders } });
	expect(adopted.cells).toEqual([
		{ graphNodeId: 'cell:picked', value: 'open' },
		{ graphNodeId: 'cell:onOpenChange', value: undefined },
	]);
});
