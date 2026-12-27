/**
 * A fragment arm renders text with no element of its own to bind to. Its refresh
 * writes that text and nothing else: bound to the element around the branch it
 * would set that element's text, erasing both markers and whatever the sibling arm
 * had rendered. These pin that a content read draws the served arm again and takes
 * over only its text, that a drawn arm with other nodes replaces the branch's own
 * range, and that a branch without such reads wires no subscription.
 */
import { createRuntimeGraph } from '@markless/runtime';
import { expect, test } from 'vitest';
import { createResumeRuntime } from '../src/index.ts';

// The branch subscription's run is async, so a write resolves before it lands.
async function settled(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 0));
}

function element(tagName: string, childNodes: unknown[] = []) {
	return {
		nodeType: 1,
		tagName,
		childNodes,
		dispatchedEvents: [] as unknown[],
		listeners: [] as unknown[],
		addEventListener() {},
		removeEventListener() {},
		dispatchEvent: () => true,
	};
}

// The nodes a commit moves know their parent, as a page's do.
function placed<T extends { childNodes: unknown[] }>(root: T): T & { insertBefore(node: object, before: object): void } {
	for (const child of root.childNodes) Object.assign(child as object, { parentNode: root });
	return Object.assign(root, {
		insertBefore(node: object, before: object) {
			root.childNodes.splice(root.childNodes.indexOf(before), 0, Object.assign(node, { parentNode: root }));
		},
	});
}

type GraphRead = { readonly source: string; readonly graphNodeId: string; readonly path: [] };

function countRead(): GraphRead {
	return { source: 'count', graphNodeId: 'state:count', path: [] };
}

function branchRuntime(contentReads: ReadonlyArray<GraphRead>, drawn: 'text' | 'element' = 'text') {
	const start = { nodeType: 8, data: 'markless:branch:branch-site:0' };
	const end = { nodeType: 8, data: '/markless:branch:branch-site:0' };
	const root = placed(element('DIV', [start, { nodeType: 3, textContent: 'Count 1' }, end]));
	const graph = createRuntimeGraph({
		cells: [
			{ graphNodeId: 'state:count', value: 1 },
			{ graphNodeId: 'computed:test', value: true },
		],
	});
	const journal: Array<{ readonly type: string; readonly locator: string }> = [];
	const armCalls: number[] = [];
	const resume = createResumeRuntime({
		root,
		graph,
		view: {
			locators: [{ hostNodeId: 'h0', strategy: 'dom-order', index: 0, tagName: 'div' }],
			events: [],
			domUpdates: [],
			behaviors: [],
			elementHandles: [],
			asyncBoundaries: [],
			branches: [
				{
					id: 'branch-site:0',
					startAnchor: { strategy: 'dom-order-comment', index: 0 },
					endAnchor: { strategy: 'dom-order-comment', index: 1 },
					symbolId: 'symbol:branch',
					testReads: [{ source: 'count > 0', graphNodeId: 'computed:test', path: [] }],
					contentReads,
					declaredEmptyArms: [0, 1],
				},
			],
		},
		loadSymbol: () => (context: { arm: number; graph: { read(id: string): unknown } }) => {
			armCalls.push(context.arm);
			return { arm: context.arm, html: `Count ${context.graph.read('state:count')}` };
		},
		renderBranchHtml: (html: string) =>
			drawn === 'text' ? [{ nodeType: 3, nodeValue: html, textContent: html }] : [{ nodeType: 1, nodeName: 'P' }],
		applyDomJournal(entries: Array<{ readonly type: string; readonly locator: string }>) {
			journal.push(...entries);
		},
	} as never);
	const shown = () => root.childNodes.map((node) => (node as { textContent?: string }).textContent);
	return { resume, graph, journal, armCalls, shown };
}

test('a content read writes the served arm text between its own markers', async () => {
	const { resume, graph, journal, armCalls, shown } = branchRuntime([countRead()]);
	await resume.start();

	await graph.write({ graphNodeId: 'state:count', value: 2 });
	await settled();

	expect(armCalls).toEqual([0]);
	expect(shown()).toEqual([undefined, 'Count 2', undefined]);
	expect(journal).toEqual([]);
});

test('an arm drawn with other nodes than it shows replaces the branch range, never the enclosing element', async () => {
	const { resume, graph, journal } = branchRuntime([countRead()], 'element');
	await resume.start();

	await graph.write({ graphNodeId: 'state:count', value: 3 });
	await settled();

	expect(journal.map((entry) => [entry.type, entry.locator])).toEqual([
		['removeRange', 'branch:branch-site:0'],
		['insertRange', 'branch:branch-site:0:start'],
	]);
});

test('the content read follows the arm the branch has flipped to', async () => {
	const { resume, graph, journal, armCalls, shown } = branchRuntime([countRead()]);
	await resume.start();

	await graph.write({ graphNodeId: 'computed:test', value: false });
	await settled();
	const afterFlip = journal.length;
	await graph.write({ graphNodeId: 'state:count', value: 9 });
	await settled();

	expect(armCalls).toEqual([1, 1]);
	expect(shown()).toContain('Count 9');
	expect(journal.length).toBe(afterFlip);
});

test('a branch with no content reads wires no extra subscription', async () => {
	const { resume, graph, journal, armCalls } = branchRuntime([]);
	await resume.start();

	await graph.write({ graphNodeId: 'state:count', value: 4 });
	await settled();

	expect(armCalls).toEqual([]);
	expect(journal).toEqual([]);
});
