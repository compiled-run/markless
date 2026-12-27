import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../../src/index.ts';
import Aviary from './rs-list-in-arm.tsui';
import Finder from './rs-inline-rows.tsui';
import Toolbox from './rs-shown-rows.tsui';

// A @try that settles over and over must not leave the wiring of rows it replaced behind.

afterEach(cleanup);

const errors: string[] = [];
const onError = (event: ErrorEvent | PromiseRejectionEvent) =>
	errors.push(String('reason' in event ? event.reason : event.message));
window.addEventListener('error', onError);
window.addEventListener('unhandledrejection', onError);
afterEach(() => void errors.splice(0));

type ArmHost = Element & { __marklessBranchArms?: Map<string, { readonly listeners: Set<unknown> }> };
type Graph = {
	subscribe: (subscription: { readonly id: string; readonly graphNodeId: string }) => () => void;
	readonly subscriptionCount: (graphNodeId: string) => number;
};

// Rows written straight into an arm listen for that arm's commits.
function armListeners(): number {
	let count = 0;
	for (let node = document.querySelector('[data-list]') as ArmHost | null; node; node = node.parentElement as ArmHost | null)
		for (const entry of node.__marklessBranchArms?.values() ?? []) count += entry.listeners.size;
	return count;
}

// Every subscription on the nodes a row list follows, old and new; `held` names nodes the list already follows at render.
function collectionSubscriptions(graph: Graph, held: ReadonlyArray<string> = []): () => number {
	const nodes = new Set<string>(held);
	const subscribe = graph.subscribe;
	graph.subscribe = (subscription) => {
		if (subscription.id.startsWith('keyed-repeat:')) nodes.add(subscription.graphNodeId);
		return subscribe(subscription);
	};
	return () => [...nodes].reduce((total, node) => total + graph.subscriptionCount(node), 0);
}

// The first event demand-loads its handler from the dev server in up to three rounds of fetches (measured:
// symbol:4 and symbol:0, then symbol:5, then symbol:2); a starved CI runner took past the 1 s default.
const firstWake = { timeout: 5_000 };

const names = () => [...document.querySelectorAll('[data-result]')].map((node) => node.textContent?.trim());
const type = (value: string) => {
	const query = document.querySelector<HTMLInputElement>('[data-query]')!;
	query.value = value;
	query.dispatchEvent(new Event('input', { bubbles: true }));
};
const open = () => document.querySelector<HTMLElement>('[data-open]')?.click();

type Peek = Graph & {
	readonly read: (graphNodeId: string) => unknown;
	readonly peekAsyncSnapshot?: (graphNodeId: string) => unknown;
};

// Failed once in 100 CI runs with the handler run and the rows never narrowed (run 48023653624); the message says where the write stopped.
async function typeFirst(graph: () => Peek, query: string, expected: string[]) {
	// The CSR graph exists only once the first event demands it; a value it cannot give is named by its error.
	const read = (f: () => unknown) => {
		try {
			return f() ?? 'undefined';
		} catch (error) {
			return `unread: ${String(error)}`;
		}
	};
	let listChanges = 0;
	const watch = new MutationObserver((records) => void (listChanges += records.length));
	watch.observe(document.querySelector('[data-list]')!, { childList: true, subtree: true, characterData: true });
	type(query);
	try {
		await expect.poll(names, firstWake).toEqual(expected);
	} catch (error) {
		const where = {
			input: document.querySelector<HTMLInputElement>('[data-query]')?.value,
			start: read(() => graph().read('state:start')),
			fruit: read(() => graph().peekAsyncSnapshot?.('computed:fruit') ?? 'no async snapshot in this build'),
			listChangesSinceTheWrite: listChanges,
		};
		throw new Error(`the first write's rows never showed: ${JSON.stringify(where)}`, { cause: error });
	} finally {
		watch.disconnect();
	}
}

async function resettle(expected: Record<string, string[]>, rounds: number) {
	for (let round = 0; round < rounds; round++)
		for (const query of Object.keys(expected)) {
			type(query);
			if (query === 'x') await expect.poll(() => document.querySelector('[data-failed]')).not.toBeNull();
			else await expect.poll(names).toEqual(expected[query]);
		}
}

// What one pass over every query leaves wired is what each later pass must leave.
async function staysBounded(expected: Record<string, string[]>, live?: () => number) {
	await resettle(expected, 1);
	const after = { listeners: armListeners(), subscriptions: live?.() ?? 0 };
	if (live) expect(after.subscriptions + after.listeners).toBeGreaterThan(0);
	await resettle(expected, 6);
	expect({ listeners: armListeners(), subscriptions: live?.() ?? 0 }).toEqual(after);
	expect(errors).toEqual([]);
}

const BIRDS = {
	c: ['Crow', 'Crane'],
	x: [],
	cr: ['Crow', 'Crane'],
	d: ['Dove'],
	f: ['Finch'],
	'': ['Crow', 'Crane', 'Dove', 'Finch', 'Heron', 'Wren'],
	h: ['Heron'],
};
const FRUIT = {
	f: ['Fig'],
	x: [],
	g: ['Grape', 'Guava'],
	gu: ['Guava'],
	k: ['Kiwi'],
	'': ['Fig', 'Grape', 'Guava', 'Kiwi', 'Lime', 'Mango'],
	m: ['Mango'],
};
const TOOLS = {
	f: ['File'],
	x: [],
	l: ['Awl', 'Chisel', 'Clamp', 'Drill', 'File'],
	m: ['Clamp'],
	'': ['Awl', 'Axe', 'Chisel', 'Clamp', 'Drill', 'File'],
	a: ['Awl', 'Axe', 'Clamp'],
};

test('CSR: a @try whose row list settles over and over keeps its wiring bounded', async () => {
	const { runtime } = await render(Aviary);
	open();
	await expect.poll(names, firstWake).toEqual(BIRDS['']);
	await staysBounded(BIRDS, collectionSubscriptions(runtime.graph as never, ['computed:birds']));
});

test('SSR: a @try that rewires its row list at every settle keeps its rows and wiring steady', async () => {
	await renderSSR(Aviary);
	open();
	await expect.poll(names, firstWake).toEqual(BIRDS['']);
	await staysBounded(BIRDS);
});

test('CSR: rows written straight into a @try keep one wiring across re-settles', async () => {
	const { runtime } = await render(Finder);
	await typeFirst(() => runtime.graph as never, 'f', FRUIT.f);
	await staysBounded(FRUIT, collectionSubscriptions(runtime.graph as never));
});

test('SSR: rows written straight into a @try keep one wiring across re-settles', async () => {
	await renderSSR(Finder);
	type('f');
	await expect.poll(names, firstWake).toEqual(FRUIT.f);
	await staysBounded(FRUIT);
});

test('CSR: rows written straight into a @try an @if rendered keep one wiring across re-settles', async () => {
	const { runtime } = await render(Toolbox);
	open();
	type('f');
	await expect.poll(names, firstWake).toEqual(TOOLS.f);
	await staysBounded(TOOLS, collectionSubscriptions(runtime.graph as never));
});

test('SSR: rows written straight into a @try an @if rendered keep one wiring across re-settles', async () => {
	await renderSSR(Toolbox);
	open();
	type('f');
	await expect.poll(names, firstWake).toEqual(TOOLS.f);
	await staysBounded(TOOLS);
});
