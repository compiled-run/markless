import { afterEach, beforeEach, expect, test } from 'vitest';
import { createRuntimeGraph } from '../src/index.ts';

// In development a write's readers after the first ask for their code before the first runs; a load that fails
// is still reported by the reader's own run, once, and never as an unhandled rejection.

const macrotask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

let unhandled: unknown[] = [];
const recordUnhandled = (reason: unknown) => void unhandled.push(reason);
beforeEach(() => {
	unhandled = [];
	process.on('unhandledRejection', recordUnhandled);
});
afterEach(() => {
	process.off('unhandledRejection', recordUnhandled);
});

// Holds each module's load, as the page's symbol loader does, so an early ask and the run's ask share one load.
function heldLoader(loads: Record<string, () => Promise<() => string>>) {
	const asked: string[] = [];
	const held = new Map<string, Promise<() => string>>();
	const load = (name: string) => {
		let pending = held.get(name);
		if (!pending) {
			asked.push(name);
			pending = loads[name]!();
			held.set(name, pending);
		}
		return pending;
	};
	return { asked, load };
}

function reader(id: string, load: (name: string) => Promise<() => string>, ran: string[]) {
	return {
		id,
		graphNodeId: 'state:points',
		code: () => load(id),
		async run(value: unknown) {
			const render = await load(id);
			ran.push(id);
			return { type: 'setText' as const, locator: id, value: `${render()}${String(value)}` };
		},
	};
}

test('a later reader asks for its code before the first reader has loaded', async () => {
	let finishScore!: (render: () => string) => void;
	const { asked, load } = heldLoader({
		score: () => new Promise((resolve) => (finishScore = resolve)),
		meter: async () => () => 'meter:',
	});
	const ran: string[] = [];
	const graph = createRuntimeGraph({ cells: [{ graphNodeId: 'state:points', value: 0 }] });
	graph.subscribe(reader('score', load, ran));
	graph.subscribe(reader('meter', load, ran));

	graph.write({ graphNodeId: 'state:points', value: 1 });
	const pass = graph.flush();
	await macrotask();
	expect([...asked].sort()).toEqual(['meter', 'score']);

	finishScore(() => 'score:');
	await pass;
	expect(ran).toEqual(['score', 'meter']);
});

test("a reader whose code fails to load is reported once, by that reader's run", async () => {
	const failure = new Error('meter module failed to load');
	const { asked, load } = heldLoader({
		score: () => new Promise((resolve) => setTimeout(() => resolve(() => 'score:'), 0)),
		meter: () => Promise.reject(failure),
	});
	const ran: string[] = [];
	const graph = createRuntimeGraph({ cells: [{ graphNodeId: 'state:points', value: 0 }] });
	graph.subscribe(reader('score', load, ran));
	graph.subscribe(reader('meter', load, ran));

	graph.write({ graphNodeId: 'state:points', value: 1 });
	await expect(graph.flush()).rejects.toBe(failure);
	await macrotask();

	expect([...asked].sort()).toEqual(['meter', 'score']);
	expect(ran).toEqual(['score']);
	expect(graph.takeJournal()).toEqual([{ type: 'setText', locator: 'score', value: 'score:1' }]);
	expect(unhandled).toEqual([]);
});
