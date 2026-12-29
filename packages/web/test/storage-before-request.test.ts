import { beforeEach, expect, test, vi } from 'vitest';
import { createRuntimeGraph } from '@markless/runtime';
import { createStoragePlane } from '../src/fns/storage-plane.ts';

// The server renders a page from its request's cookies, so what a handler wrote is in them before the request leaves.
const log: string[] = [];
let cookies = new Map<string, string>();

vi.stubGlobal(
	'fetch',
	async (url: string) => void log.push(`asks ${url} with ${[...cookies.values()].join()}`),
);
vi.stubGlobal('location', { protocol: 'http:' });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
vi.stubGlobal('document', {
	get cookie() {
		return [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
	},
	set cookie(assignment: string) {
		const pair = assignment.slice(0, assignment.indexOf(';'));
		const at = pair.indexOf('=');
		cookies.set(pair.slice(0, at), pair.slice(at + 1));
		log.push(`cookie ${pair.slice(at + 1)}`);
	},
	documentElement: { setAttribute: () => {} },
});

beforeEach(() => {
	log.length = 0;
	cookies = new Map([['markless-list', 'old']]);
});

function page() {
	const graphNodeId = 'storage:page.tsui#list';
	const graph = createRuntimeGraph({ cells: [{ graphNodeId, value: 'old' }] });
	const plane = createStoragePlane({
		graph,
		state: {
			version: 2,
			cells: [],
			computed: [],
			storage: [{ graphNodeId, key: 'list' }],
		} as never,
	});
	return { graph, plane, write: (value: string) => graph.write({ graphNodeId, value }) };
}

test('a page asked for in the statement after a write is asked for with that write', async () => {
	const { graph, plane, write } = page();
	write('new');
	void fetch('/made/1');
	expect(log).toEqual(['cookie new', 'asks /made/1 with new']);
	await graph.flush();
	expect(log).toHaveLength(2);
	plane.dispose();
});

test('a write whose drawing code is still loading, or that the page does not show yet, is in the request', () => {
	const { graph, plane, write } = page();
	graph.subscribe({
		id: 'text',
		graphNodeId: 'storage:page.tsui#list',
		code: () => new Promise(() => {}),
		run() {},
	});
	graph.holdPaint!(
		() =>
			({
				before: () => true,
				after() {},
				shown: () => ({ value: 'old' }),
				end() {},
				pressing: () => true,
			}) as never,
	);
	write('new');
	void fetch('/made/1');
	expect(log).toEqual(['cookie new', 'asks /made/1 with new']);
	plane.dispose();
});

test('a request with nothing written before it writes no cookie', () => {
	const { plane } = page();
	void fetch('/other');
	expect(log).toEqual(['asks /other with old']);
	plane.dispose();
});

test('a copy of the graph, as a component further down gets one, saves inside its writes too', () => {
	const { graph, plane } = page();
	const copy = { ...graph };
	copy.update({
		graphNodeId: 'storage:page.tsui#list',
		update: (value) => `${value as string}-more`,
	});
	void fetch('/made/1');
	expect(log).toEqual(['cookie old-more', 'asks /made/1 with old-more']);
	plane.dispose();
});

test('a value written again unchanged writes no second cookie', async () => {
	const { graph, plane, write } = page();
	write('new');
	write('new');
	await graph.flush();
	expect(log).toEqual(['cookie new']);
	plane.dispose();
});

test('a handler still running after its page was left saves nothing over the next page', () => {
	const { graph, plane, write } = page();
	const copy = { ...graph };
	plane.dispose();
	const next = page();
	next.write('of the next page');
	copy.write({ graphNodeId: 'storage:page.tsui#list', value: 'late' });
	write('late');
	expect(log).toEqual(['cookie of%20the%20next%20page']);
	next.plane.dispose();
});
