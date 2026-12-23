import { afterEach, expect, test, vi } from 'vitest';
import { createRuntimeGraph } from '@markless/runtime';
import { wireKeyedRepeats } from '../src/resume-keyed-repeats.ts';
import type { ResumeDomElement, ResumeViewRecord } from '../src/resume-types.ts';

// A list whose record ships no row markup: the browser can place, move and drop served rows, never build one.

type Node = {
	nodeType: number;
	tagName?: string;
	childNodes: Node[];
	parentElement?: Node | null;
	textContent?: string;
	insertBefore?: (node: Node, before: Node | null) => unknown;
	removeChild?: (node: Node) => unknown;
	ownerDocument?: unknown;
	__marklessCensus?: Node[];
};

function el(tagName: string, children: Node[] = [], textContent = ''): Node {
	const node: Node = { nodeType: 1, tagName, childNodes: children, textContent };
	for (const child of children) child.parentElement = node;
	node.insertBefore = (fresh, before) => {
		const held = node.childNodes.indexOf(fresh);
		if (held >= 0) node.childNodes.splice(held, 1);
		const at = before ? node.childNodes.indexOf(before) : -1;
		if (at >= 0) node.childNodes.splice(at, 0, fresh);
		else node.childNodes.push(fresh);
		fresh.parentElement = node;
		return fresh;
	};
	node.removeChild = (gone) => {
		const at = node.childNodes.indexOf(gone);
		if (at >= 0) node.childNodes.splice(at, 1);
		gone.parentElement = null;
		return gone;
	};
	return node;
}

const ARM_HTML = '<li data-empty>nothing</li>';

function fixture(options: { readonly emptyArm?: boolean } = {}) {
	if (options.emptyArm)
		(globalThis as { __marklessRowMint?: () => Promise<unknown> }).__marklessRowMint = () =>
			import('../src/fns/row-mint.ts');
	const header = el('LI', [], 'header');
	const list = el('UL', [header, el('LI', [], 'a'), el('LI', [], 'b')]);
	const tail = el('P', [], 'tail');
	const root = el('SECTION', [list, tail]);
	root.ownerDocument = {
		createElement: () => {
			let content: { childNodes: Node[] } = { childNodes: [] };
			return {
				set innerHTML(html: string) {
					content = { childNodes: html === ARM_HTML ? [el('LI', [], 'nothing')] : [] };
				},
				get content() {
					return content;
				},
			};
		},
	};
	list.ownerDocument = root.ownerDocument;
	root.__marklessCensus = [root, list, ...list.childNodes, tail];
	const view = {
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
				...(options.emptyArm ? { emptyArm: { html: ARM_HTML } } : {}),
				rowEvents: [],
			},
		],
	} as unknown as ResumeViewRecord;
	const graph = createRuntimeGraph({
		cells: [{ graphNodeId: 'state:tasks', value: [{ id: 'a' }, { id: 'b' }] }],
	});
	wireKeyedRepeats({
		graph,
		view,
		elementsByHostId: new Map<string, ResumeDomElement>([['h0', list as unknown as ResumeDomElement]]),
		events: { addRowEvent: () => undefined } as never,
		storeContainerSubscription: () => undefined,
	});
	const write = async (ids: string[]): Promise<void> => {
		graph.write({ graphNodeId: 'state:tasks', value: ids.map((id) => ({ id })) });
		await graph.flush();
	};
	return {
		write,
		rows: () => list.childNodes.map((child) => child.textContent),
		census: () => root.__marklessCensus!.map((node) => node.textContent),
	};
}

afterEach(async () => {
	await vi.dynamicImportSettled();
	vi.restoreAllMocks();
	delete (globalThis as { __marklessRowMint?: unknown }).__marklessRowMint;
});

test('a key the list cannot build is skipped, and the rows after it still drop and reorder', async () => {
	vi.spyOn(console, 'error').mockImplementation(() => undefined);
	const { write, rows, census } = fixture();

	await write(['a', 'b', 'n']);
	expect(rows()).toEqual(['header', 'a', 'b']);
	await write(['n', 'b', 'a']);
	expect(rows()).toEqual(['header', 'b', 'a']);
	await write(['n', 'a']);
	expect(rows()).toEqual(['header', 'a']);
	expect(census()).toEqual(['', '', 'header', 'a', 'tail']);
	// A served key that comes back takes its own row again.
	await write(['b', 'n', 'a']);
	expect(rows()).toEqual(['header', 'b', 'a']);
});

test('development reports each key it cannot build once, naming the list', async () => {
	const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	const { write } = fixture();

	await write(['a', 'b', 'n']);
	await write(['n', 'b', 'a']);
	await write(['m', 'n', 'b']);

	await vi.dynamicImportSettled();
	expect(errors).toHaveBeenCalledTimes(2);
	const messages = errors.mock.calls.map((call) => String(call[0]));
	expect(messages[0]).toContain('"n"');
	expect(messages[0]).toContain('tasks');
	expect(messages[1]).toContain('"m"');
});

test('a list left with only keys it cannot build shows its @empty arm until a served row returns', async () => {
	vi.spyOn(console, 'error').mockImplementation(() => undefined);
	const { write, rows } = fixture({ emptyArm: true });

	await write(['n']);
	expect(rows()).toEqual(['header', 'nothing']);
	await write(['n', 'b']);
	expect(rows()).toEqual(['header', 'b']);
});
