import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createClientGraphGate, NO_RUNTIME_PARTS, type RuntimeParts } from '../src/build/runtime-parts.ts';

// A module the gate holds stops the whole build, so whatever happens around it, it has to let go.
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const ALL_PARTS = Object.fromEntries(Object.keys(NO_RUNTIME_PARTS).map((part) => [part, true])) as RuntimeParts;
const resolve = async (id: string) => ({ id });
const never = () => new Promise<never>(() => {});
const module = (id: string, ...importedIds: string[]) => ({ id, importedIds, dynamicallyImportedIds: [] });

// What a held module gets, or 'still held' after a minute in which nothing else happens.
async function letsGo(held: Promise<RuntimeParts>) {
	let parts: RuntimeParts | 'still held' = 'still held';
	void held.then((decided) => (parts = decided));
	await vi.advanceTimersByTimeAsync(60_000);
	return parts;
}
const broken = () => {
	throw new Error('no facts');
};

test('a decision that fails as the last module is parsed lets the runtime go without parts, and says so', async () => {
	const failed = vi.fn();
	const gate = createClientGraphGate(broken, async () => {}, failed);
	gate.enter(['entry'], resolve);
	const held = gate.hold('runtime', resolve);
	await vi.advanceTimersByTimeAsync(0);
	// An error in this hook does not end the build while a module is held, so throwing is not enough.
	try {
		gate.parsed(module('entry', 'runtime'), resolve);
	} catch {}
	expect(await letsGo(held)).toEqual(NO_RUNTIME_PARTS);
	expect(failed).toHaveBeenCalledExactlyOnceWith(new Error('no facts'));
	expect(gate.decided()).toEqual(NO_RUNTIME_PARTS);
});

test('a decision that fails once the graph went quiet does too', async () => {
	const failed = vi.fn();
	const gate = createClientGraphGate(broken, async () => {}, failed);
	expect(await letsGo(gate.hold('runtime', resolve))).toEqual(NO_RUNTIME_PARTS);
	expect(failed).toHaveBeenCalledOnce();
});

test.each<[string, (gate: ReturnType<typeof createClientGraphGate>) => void]>([
	['an entry that never resolves', (gate) => gate.enter(['entry'], never)],
	[
		'a module that is never parsed, nor told to be external',
		(gate) => {
			gate.enter([], resolve);
			gate.parsed(module('entry', 'lost'), never);
		},
	],
	['a compile that never ends', (gate) => void gate.compile(never)],
])('%s holds the runtime and a waiting render data form for a while, not for good', async (_what, happens) => {
	const gate = createClientGraphGate(() => ALL_PARTS, async () => {}, () => {});
	happens(gate);
	const form = vi.fn();
	void gate.afterCallers('form', resolve).then(form);
	expect(await letsGo(gate.hold('runtime', resolve))).toEqual(ALL_PARTS);
	expect(form).toHaveBeenCalledOnce();
});

test('a module held after the decision gets it at once', async () => {
	const gate = createClientGraphGate(() => ALL_PARTS, async () => {}, () => {});
	gate.settle();
	expect(await gate.hold('runtime', resolve)).toEqual(ALL_PARTS);
});

test('a form asked for after the others were let go, or after the build is over, does not wait', async () => {
	const gate = createClientGraphGate(() => ALL_PARTS, async () => {}, () => {});
	void gate.afterCallers('form', resolve);
	await vi.advanceTimersByTimeAsync(60_000);
	await gate.afterCallers('late form', resolve);
	const over = createClientGraphGate(() => ALL_PARTS, async () => {}, () => {});
	const waiting = over.afterCallers('form', never);
	over.close();
	await waiting;
	await over.afterCallers('late form', never);
});

test('a compile that fails lets every waiting module go at once, and decides nothing from half an app', async () => {
	const decide = vi.fn(() => ALL_PARTS);
	const relink = vi.fn(async () => {});
	const gate = createClientGraphGate(decide, relink, () => {});
	const held = gate.hold('runtime', never);
	const waiting = [
		gate.delay('component', never, { compiled: false }),
		gate.afterCallers('form', never),
	];
	const failure = new Error('does not compile');
	await expect(gate.compile(() => Promise.reject(failure))).rejects.toBe(failure);
	await Promise.all(waiting);
	expect(await held).toEqual(NO_RUNTIME_PARTS);
	expect(vi.getTimerCount()).toBe(0);
	await gate.delay('late component', never, { compiled: false });
	await gate.afterCallers('late form', never);
	expect(await gate.hold('late runtime', never)).toEqual(NO_RUNTIME_PARTS);
	expect(vi.getTimerCount()).toBe(0);
	expect(decide).not.toHaveBeenCalled();
	expect(relink).not.toHaveBeenCalled();
});
