/**
 * An arm whose expression evaluates to empty text is a normal render — a toast
 * with no description, say — and the resume runtime must paint it, keep its
 * markers, and refresh it when the value becomes text again. The loud
 * MARKLESS_BRANCH_ARM_EMPTY error is reserved for an arm the update module could
 * not resolve at all, which the module reports structurally: `resolved` is true
 * only when its arm table held parts for the arm it was asked for.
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

type Journal = Array<{ readonly type: string; readonly locator: string; readonly fragment?: unknown }>;

/**
 * A branch whose arm 1 is `<>{description}</>`: one read part, so the arm always
 * resolves, and its HTML is whatever the read holds.
 */
function descriptionRuntime(options: { readonly resolves: boolean }) {
	const start = { nodeType: 8, data: 'markless:branch:branch-site:0' };
	const end = { nodeType: 8, data: '/markless:branch:branch-site:0' };
	const root = placed(element('DIV', [start, { nodeType: 3, textContent: 'Saved to drafts' }, end]));
	const graph = createRuntimeGraph({
		cells: [
			{ graphNodeId: 'state:description', value: 'Saved to drafts' },
			// The `@if (children)` test: no children, so the site sits on arm 1.
			{ graphNodeId: 'computed:children', value: false },
		],
	});
	const journal: Journal = [];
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
					testReads: [{ source: 'children', graphNodeId: 'computed:children', path: [] }],
					takenArm: 1,
					contentReads: [
						{ source: 'description', graphNodeId: 'state:description', path: [] },
					],
				},
			],
		},
		loadSymbol: () => (context: { arm: number; graph: { read: (id: string) => unknown } }) => ({
			arm: context.arm,
			html: String(context.graph.read('state:description') ?? ''),
			...(options.resolves ? { resolved: true } : {}),
		}),
		renderBranchHtml: (html: string) => (html ? [{ nodeType: 3, nodeValue: html, textContent: html }] : []),
		applyDomJournal(entries: Journal) {
			journal.push(...entries);
		},
	} as never);
	const shown = () => root.childNodes.flatMap((node) => (node as { textContent?: string }).textContent ?? []);
	return { resume, graph, journal, shown };
}

test('an arm that resolves to empty text renders empty instead of throwing', async () => {
	const { resume, graph, journal, shown } = descriptionRuntime({ resolves: true });
	await resume.start();

	await graph.write({ graphNodeId: 'state:description', value: '' });
	await settled();

	expect(shown()).toEqual(['']);
	expect(journal).toEqual([]);
});

test('an arm that resolved empty refreshes to text and back to empty', async () => {
	const { resume, graph, journal, shown } = descriptionRuntime({ resolves: true });
	await resume.start();

	await graph.write({ graphNodeId: 'state:description', value: '' });
	await settled();
	await graph.write({ graphNodeId: 'state:description', value: 'Undo available' });
	await settled();
	expect(shown()).toEqual(['Undo available']);

	await graph.write({ graphNodeId: 'state:description', value: '' });
	await settled();
	expect(shown()).toEqual(['']);
	expect(journal).toEqual([]);
});

test('an arm the update could not resolve still fails loudly', async () => {
	const { resume, graph, journal } = descriptionRuntime({ resolves: false });
	await resume.start();

	graph.write({ graphNodeId: 'state:description', value: '' });

	// The flush the write scheduled carries the throw; awaiting it here is what
	// keeps this rejection from landing as an unhandled one.
	await expect(graph.flush()).rejects.toMatchObject({
		code: 'MARKLESS_BRANCH_ARM_EMPTY',
		branchId: 'branch-site:0',
		arm: 1,
	});
	expect(journal).toEqual([]);
});
