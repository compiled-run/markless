import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createClientGraphGate, type RuntimeParts } from '../src/build/runtime-parts.ts';

// Fake clocks: a gate that lets go here did so on what it knows of the graph, not by waiting for quiet.
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const resolve = async (id: string) => ({ id });
const module = (id: string, ...importedIds: string[]) => ({ id, importedIds, dynamicallyImportedIds: [] });
const turn = () => vi.advanceTimersByTimeAsync(0);

async function gateOver(relink: (busy: boolean) => Promise<void> = async () => {}) {
	const log: string[] = [];
	const gate = createClientGraphGate(
		() => (log.push('parts'), {}) as RuntimeParts,
		async (busy) => {
			log.push(busy ? 'relink while busy' : 'relink');
			await relink(busy);
		},
		(error) => log.push(`parts fail: ${error}`),
	);
	gate.enter(['entry'], resolve);
	await turn();
	const wait = (name: string, waiting: Promise<unknown>) =>
		void waiting.then(
			() => log.push(name),
			(error: Error) => log.push(`${name} fails: ${error.message}`),
		);
	return { gate, log, wait };
}

test('components go once every other module is parsed, and the runtime once theirs are', async () => {
	const { gate, log, wait } = await gateOver();
	wait('runtime', gate.hold('runtime', resolve));
	wait('panel', gate.delay('panel', resolve, { compiled: false }));
	gate.parsed(module('entry', 'panel', 'runtime', 'page'), resolve);
	await turn();
	expect(log).toEqual([]);
	gate.parsed(module('page'), resolve);
	await turn();
	expect(log).toEqual(['relink', 'panel']);
	gate.parsed(module('panel', 'icon'), resolve);
	gate.parsed(module('icon'), resolve);
	await turn();
	expect(log).toEqual(['relink', 'panel', 'parts', 'runtime']);
	gate.close();
});

test('a component found behind one that waited gets a round of its own', async () => {
	const { gate, log, wait } = await gateOver();
	wait('panel', gate.delay('panel', resolve, { compiled: false }));
	gate.parsed(module('entry', 'panel'), resolve);
	await turn();
	wait('late', gate.delay('late', resolve, { compiled: false }));
	await turn();
	expect(log).toEqual(['relink', 'panel']);
	gate.parsed(module('panel', 'late'), resolve);
	await turn();
	expect(log).toEqual(['relink', 'panel', 'relink', 'late']);
	gate.close();
});

test('a module that waits for the callers goes after every round of theirs, and holds nothing twice', async () => {
	const { gate, log, wait } = await gateOver();
	wait('form', gate.afterCallers('form', resolve));
	wait('panel', gate.delay('panel', resolve, { compiled: false }));
	wait('runtime', gate.hold('runtime', resolve));
	gate.parsed(module('entry', 'form', 'panel', 'runtime'), resolve);
	await turn();
	expect(log).toEqual(['relink', 'panel']);
	gate.parsed(module('panel', 'icon'), resolve);
	await turn();
	expect(log).toEqual(['relink', 'panel']);
	gate.parsed(module('icon'), resolve);
	await turn();
	expect(log).toEqual(['relink', 'panel', 'form']);
	wait('inner form', gate.afterCallers('inner form', resolve));
	gate.parsed(module('form', 'inner form'), resolve);
	await turn();
	expect(log).toEqual(['relink', 'panel', 'form', 'inner form']);
	gate.parsed(module('inner form'), resolve);
	await turn();
	expect(log).toEqual(['relink', 'panel', 'form', 'inner form', 'parts', 'runtime']);
	gate.close();
});

test('a module nobody reports parsed holds the rest only until the graph is quiet', async () => {
	const { gate, log, wait } = await gateOver();
	wait('panel', gate.delay('panel', resolve, { compiled: false }));
	gate.parsed(module('entry', 'panel', 'never'), resolve);
	await turn();
	expect(log).toEqual([]);
	await vi.advanceTimersByTimeAsync(5_000);
	expect(log).toEqual(['relink', 'panel']);
	gate.close();
});

test('a compile that fails on the second look fails the modules waiting for it', async () => {
	const { gate, log, wait } = await gateOver(() => Promise.reject(new Error('no such prop')));
	wait('panel', gate.delay('panel', resolve, { compiled: false }));
	gate.parsed(module('entry', 'panel'), resolve);
	await turn();
	expect(log).toEqual(['relink', 'panel fails: no such prop']);
	gate.close();
});

test('closing after a failed build lets everything go and leaves no timer', async () => {
	const { gate, log, wait } = await gateOver();
	wait('runtime', gate.hold('runtime', resolve));
	wait('panel', gate.delay('panel', resolve, { compiled: false }));
	expect(vi.getTimerCount()).toBeGreaterThan(0);
	gate.close();
	await turn();
	expect(log.toSorted()).toEqual(['panel', 'parts', 'runtime']);
	expect(vi.getTimerCount()).toBe(0);
});
