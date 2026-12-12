import { afterEach, expect, test, vi } from 'vitest';
import { createRuntimeGraph } from '@markless/runtime';
import { installUpdateMoments } from '../src/fns/update-moments.ts';
import { EXIT_EVENT_NAME } from '../src/fns/update-moment-names.ts';
import { wireKeyedRepeats } from '../src/resume-keyed-repeats.ts';
import type { ResumeDomElement, ResumeViewRecord } from '../src/resume-types.ts';

// The page's resume module writes these two loaders; a page with onBeforeRemove wraps the row parts with its leaving part.
const host = globalThis as { __marklessRowMint?: unknown; __marklessRowBranches?: unknown };
host.__marklessRowMint = () => import('../src/fns/row-mint.ts');
host.__marklessRowBranches = () =>
	import('../src/fns/update-moments-exit.ts').then((exits) => exits.marklessExitParts({}));
afterEach(() => vi.unstubAllGlobals());

type Node = {
	nodeType: number;
	label?: string;
	childNodes: Node[];
	parentElement?: Node | null;
	inert?: boolean;
	[key: string]: unknown;
};

const moves: string[] = [];

function el(label: string, children: Node[] = []): Node {
	const node: Node = { nodeType: 1, label, childNodes: [], attributes: {} };
	Object.defineProperty(node, 'parentNode', { get: () => node.parentElement ?? null });
	Object.defineProperty(node, 'nextSibling', {
		get: () => {
			const siblings = node.parentElement?.childNodes ?? [];
			return siblings[siblings.indexOf(node) + 1] ?? null;
		},
	});
	node.getAttribute = () => null;
	node.contains = (other: Node) => {
		for (let at: Node | null | undefined = other; at; at = at.parentElement) if (at === node) return true;
		return false;
	};
	node.insertBefore = (fresh: Node, before: Node | null) => {
		moves.push(fresh.label!);
		const held = node.childNodes.indexOf(fresh);
		if (held >= 0) node.childNodes.splice(held, 1);
		const at = before ? node.childNodes.indexOf(before) : -1;
		node.childNodes.splice(at >= 0 ? at : node.childNodes.length, 0, fresh);
		fresh.parentElement = node;
		return fresh;
	};
	node.removeChild = (gone: Node) => {
		const at = node.childNodes.indexOf(gone);
		if (at >= 0) node.childNodes.splice(at, 1);
		gone.parentElement = null;
		return gone;
	};
	node.remove = () => (node.parentElement?.removeChild as ((gone: Node) => void) | undefined)?.(node);
	for (const child of children) child.parentElement = node;
	node.childNodes = children;
	return node;
}

function listPage(beforeRemove: (row: Node) => unknown, after?: () => void, before?: () => void) {
	const served = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
	const list = el(
		'list',
		served.map(({ id }) => el(id)),
	);
	const root = el('root', [list]);
	// Builds the row for a key the server never sent: one fresh element, labelled `new`.
	const document = {
		createElement: () => {
			let content = { childNodes: [] as Node[] };
			return {
				set innerHTML(_html: string) {
					content = { childNodes: [el('new')] };
				},
				get content() {
					return content;
				},
			};
		},
		createTextNode: () => el('text'),
	};
	for (const node of [root, list, ...list.childNodes]) node.ownerDocument = document;
	const view = {
		locators: [],
		events: [
			...(after ? [{ hostNodeId: 'h0', eventName: 'afterupdate', symbolIds: ['symbol:after'] }] : []),
			...(before ? [{ hostNodeId: 'h0', eventName: 'beforeupdate', symbolIds: ['symbol:before'] }] : []),
		],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		asyncBoundaries: [],
		keyedRepeats: [
			{
				id: 'repeat:0',
				parentHostNodeId: 'h0',
				collectionGraphNodeId: 'state:rows',
				collectionPath: [],
				keyPath: ['id'],
				itemName: 'row',
				rowElementCount: 4,
				rowStartOffset: 0,
				rowTemplate: { html: '<li></li>', textSlots: [] },
				rowEvents: [{ hostPath: [], eventName: EXIT_EVENT_NAME, symbolIds: ['symbol:exit'] }],
			},
		],
	} as unknown as ResumeViewRecord;
	const graph = createRuntimeGraph({ cells: [{ graphNodeId: 'state:rows', value: served }] });
	wireKeyedRepeats({
		graph,
		view,
		elementsByHostId: new Map([['h0', list as unknown as ResumeDomElement]]),
		events: { addRowEvent: () => undefined } as never,
		storeContainerSubscription: () => undefined,
	});
	installUpdateMoments({
		graph,
		view: view as never,
		root: root as never,
		loadSymbol: (symbolId: string) =>
			symbolId === 'symbol:after'
				? () => after?.()
				: symbolId === 'symbol:before'
					? () => before?.()
					: (context: { args: unknown[] }) => beforeRemove(context.args[0] as Node),
		runtime: { getElement: (id: string) => (id === 'h0' ? list : undefined) as never },
	});
	const order = () => list.childNodes.map((row) => `${row.label}${row.inert ? ' (leaving)' : ''}`);
	const write = async (ids: string[]) => {
		graph.write({ graphNodeId: 'state:rows', value: ids.map((id) => ({ id })) });
		await graph.flush();
	};
	return { order, write };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

test('a leaving row keeps its own place in the page order, and the rows that stay are not moved', async () => {
	let settle!: () => void;
	const { order, write } = listPage(() => new Promise<void>((resolve) => (settle = resolve)));
	await settled();
	moves.length = 0;
	await write(['a', 'c', 'd']);
	expect(order()).toEqual(['a', 'b (leaving)', 'c', 'd']);
	expect(moves.filter((label) => label !== 'b')).toEqual([]);
	settle();
	await settled();
	expect(order()).toEqual(['a', 'c', 'd']);
});

test('a change landing while a row is still leaving keeps that row in its place and moves no staying row', async () => {
	const { order, write } = listPage(() => new Promise<void>(() => {}));
	await settled();
	await write(['a', 'c', 'd']);
	moves.length = 0;
	await write(['e', 'a', 'c', 'd']);
	expect(order()).toEqual(['new', 'a', 'b (leaving)', 'c', 'd']);
	expect(moves.filter((label) => label !== 'b' && label !== 'new')).toEqual([]);
	await write(['e', 'a', 'c']);
	expect(order()).toEqual(['new', 'a', 'b (leaving)', 'c', 'd (leaving)']);
});

test("a page's before moment still sees a leaving row in its place when a later change lands", async () => {
	const seen: string[][] = [];
	const { order, write } = listPage(
		() => new Promise<void>(() => {}),
		undefined,
		() => seen.push(order()),
	);
	await settled();
	await write(['a', 'c', 'd']);
	await write(['c', 'a', 'd']);
	expect(seen.at(-1)).toEqual(['a', 'b (leaving)', 'c', 'd']);
});

test("a page's after moment sees a still-leaving row back in its place when a later change lands", async () => {
	const seen: string[][] = [];
	const { order, write } = listPage(
		() => new Promise<void>(() => {}),
		() => seen.push(order()),
	);
	await settled();
	await write(['a', 'c', 'd']);
	// A reorder drops no row, so only the pass landing puts the held row back.
	await write(['c', 'a', 'd']);
	expect(seen.at(-1)).toEqual(['b (leaving)', 'c', 'a', 'd']);
});

test('a row whose onBeforeRemove answers nothing, or throws, is gone once the list has changed', async () => {
	vi.stubGlobal('reportError', () => {});
	for (const beforeRemove of [
		() => undefined,
		() => {
			throw new Error('no');
		},
	]) {
		const { order, write } = listPage(beforeRemove);
		await settled();
		await write(['a', 'c', 'd']);
		expect(order()).toEqual(['a', 'c', 'd']);
	}
});
