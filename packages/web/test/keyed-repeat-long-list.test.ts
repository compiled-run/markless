import { expect, test } from 'vitest';
import { createRuntimeGraph } from '@markless/runtime';
import { wireKeyedRepeats } from '../src/resume-keyed-repeats.ts';
import type { ResumeDomElement, ResumeViewRecord } from '../src/resume-types.ts';

// The page's elements in document order, kept beside a list, must follow the list without a cost for every row that stays.

class Node {
	childNodes: Node[] = [];
	parentElement: Node | null = null;
	__marklessCensus?: Node[];
	constructor(
		readonly nodeType: number,
		readonly name: string,
		children: Node[] = [],
	) {
		for (const child of children) this.insertBefore(child, null);
	}
	get nextSibling(): Node | null {
		const siblings = this.parentElement?.childNodes ?? [];
		return siblings[siblings.indexOf(this) + 1] ?? null;
	}
	insertBefore(node: Node, before: Node | null) {
		node.parentElement?.removeChild(node);
		this.childNodes.splice(before ? this.childNodes.indexOf(before) : this.childNodes.length, 0, node);
		node.parentElement = this;
		return node;
	}
	removeChild(node: Node) {
		this.childNodes.splice(this.childNodes.indexOf(node), 1);
		node.parentElement = null;
		return node;
	}
}
const el = (name: string, ...children: Node[]) => new Node(1, name, children);
const elementsUnder = (node: Node): Node[] =>
	node.nodeType === 1 ? [node, ...node.childNodes.flatMap(elementsUnder)] : [];

function longList(count: number) {
	const ids = Array.from({ length: count }, (_, index) => index);
	const list = el(
		'ul',
		el('header'),
		...ids.map((id) => el(`row ${id}`, el(`label ${id}`, new Node(3, 'text')), el(`button ${id}`))),
	);
	const root = el('main', el('before'), list, el('after'));
	const census = (root.__marklessCensus = elementsUnder(root));
	const cuts = { count: 0 };
	census.splice = (...args: Parameters<Node[]['splice']>) => {
		cuts.count++;
		return Array.prototype.splice.apply(census, args) as Node[];
	};
	const graph = createRuntimeGraph({
		cells: [{ graphNodeId: 'state:tasks', value: ids.map((id) => ({ id })) }],
	});
	void wireKeyedRepeats({
		graph,
		view: {
			locators: [],
			events: [],
			domUpdates: [],
			behaviors: [],
			elementHandles: [],
			asyncBoundaries: [],
			keyedRepeats: [
				{
					id: 'repeat:0',
					parentHostNodeId: 'h0',
					collectionGraphNodeId: 'state:tasks',
					collectionPath: [],
					keyPath: ['id'],
					itemName: 'task',
					rowElementCount: 1,
					rowStartOffset: 1,
					rowEvents: [],
				},
			],
		} as unknown as ResumeViewRecord,
		elementsByHostId: new Map([['h0', list as unknown as ResumeDomElement]]),
		events: { addRowEvent() {} } as never,
		storeContainerSubscription() {},
	});
	return {
		cuts,
		async show(next: ReadonlyArray<number>) {
			graph.write({ graphNodeId: 'state:tasks', value: next.map((id) => ({ id })) });
			await graph.flush();
			expect(list.childNodes.slice(1).map((row) => row.name)).toEqual(next.map((id) => `row ${id}`));
			expect(census.map((node) => node.name)).toEqual(elementsUnder(root).map((node) => node.name));
		},
	};
}

test('the kept order of elements follows a list that loses, moves and swaps rows', async () => {
	const { show } = longList(40);
	let ids = Array.from({ length: 40 }, (_, index) => index);
	let seed = 7;
	const random = (limit: number) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % limit;
	for (let step = 0; ids.length > 0; step++) {
		if (step % 3 === 0) ids = ids.toSpliced(random(ids.length), 1 + random(3));
		else if (step % 3 === 1) ids = [...ids.slice(random(ids.length)), ...ids].filter((id, at, all) => all.indexOf(id) === at);
		else ids = ids.toReversed().filter((_, at) => at !== 2);
		await show(ids);
	}
});

test('the work on the kept order does not grow with the rows that stay', async () => {
	const { cuts, show } = longList(500);
	const ids = Array.from({ length: 500 }, (_, index) => index);
	await show(ids.toSpliced(250, 1));
	expect(cuts.count).toBe(0);
	await show(ids.toSpliced(250, 1).toReversed());
	expect(cuts.count).toBe(1);
});
