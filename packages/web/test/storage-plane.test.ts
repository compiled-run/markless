import { afterEach, expect, test, vi } from 'vitest';
import { createRuntimeGraph } from '@markless/runtime';
import { STORAGE_SLOT_SYMBOL_KEY } from '@markless/serializer';
import { createRuntimeGraphFromStatePayload } from '../src/payload-graph-construct.ts';
import { createStoragePlane, readSavedStorageValue } from '../src/fns/storage-plane.ts';
import { installStoragePlaneLoader } from './storage-plane-loader.ts';

installStoragePlaneLoader();

const storageSlotSymbol = Symbol.for(STORAGE_SLOT_SYMBOL_KEY);

afterEach(() => {
	delete (globalThis as typeof globalThis & Record<symbol, unknown>)[storageSlotSymbol];
	vi.unstubAllGlobals();
});

function storageState(
	records = [
		{
			graphNodeId: 'storage:src/App.tsui#theme-mode',
			key: 'theme-mode',
		},
	],
) {
	return {
		version: 2 as const,
		cells: records.map((record) => ({ graphNodeId: record.graphNodeId, directValue: 'light' })),
		computed: [],
		storage: records,
	};
}

test('wake construction overrides storage fallbacks from the protocol slot', async () => {
	(globalThis as typeof globalThis & Record<symbol, unknown>)[storageSlotSymbol] = {
		'src/App.tsui#theme-mode': 'dark',
	};
	const getItem = vi.fn();
	vi.stubGlobal('localStorage', { getItem });

	const graph = await createRuntimeGraphFromStatePayload(storageState() as never);

	expect(graph.read('storage:src/App.tsui#theme-mode')).toBe('dark');
	expect(getItem).not.toHaveBeenCalled();
});

test('immediate warm mount reconciles a dependent from fallback to the seeded value', async () => {
	// Reproduces the warm/write-remount browser failure at the graph level: the
	// SSR text binding (a dependent subscriber) is created reading the fallback,
	// and the slot-seeded value must reconcile it to 'dark' on the cell's first
	// read after the plane mounts — without an extra driver read.
	(globalThis as typeof globalThis & Record<symbol, unknown>)[storageSlotSymbol] = {
		'src/App.tsui#theme-mode': 'dark',
	};
	const getItem = vi.fn();
	const setItem = vi.fn();
	const setAttribute = vi.fn();
	vi.stubGlobal('localStorage', { getItem, setItem });
	vi.stubGlobal('document', { documentElement: { setAttribute } });

	const state = storageState();
	const graph = await createRuntimeGraphFromStatePayload(state as never);

	// A dependent that mirrors the SSR-rendered text binding: it captured the
	// fallback at render time and updates only when the cell notifies.
	const rendered: string[] = [];
	graph.subscribe({
		id: 'text:theme',
		graphNodeId: 'storage:src/App.tsui#theme-mode',
		run(value) {
			rendered.push(String(value));
		},
	});

	createStoragePlane({ graph, state: state as never });
	graph.read('storage:src/App.tsui#theme-mode');
	await graph.flush();

	expect(rendered).toEqual(['dark']); // reconciled from fallback, exactly once
	expect(graph.read('storage:src/App.tsui#theme-mode')).toBe('dark');
	expect(getItem).not.toHaveBeenCalled(); // adopted from slot, no extra driver read
});

test('an absent slot lazily reads storage once on the first graph read', async () => {
	const getItem = vi.fn(() => 'dark');
	vi.stubGlobal('localStorage', { getItem });
	const graph = await createRuntimeGraphFromStatePayload(storageState() as never);

	expect(getItem).not.toHaveBeenCalled();
	expect(graph.read('storage:src/App.tsui#theme-mode')).toBe('dark');
	expect(graph.read('storage:src/App.tsui#theme-mode')).toBe('dark');
	expect(getItem).toHaveBeenCalledOnce();
});

test('one throwing driver write does not block attributes or later storage subscriptions', async () => {
	const records = [
		{ graphNodeId: 'storage:src/App.tsui#theme-mode', key: 'theme-mode' },
		{ graphNodeId: 'storage:src/App.tsui#contrast', key: 'contrast' },
	];
	const graph = createRuntimeGraph({
		cells: records.map((record) => ({ graphNodeId: record.graphNodeId, value: 'fallback' })),
	});
	const setItem = vi.fn((key: string) => {
		if (key === 'theme-mode') throw new Error('quota exceeded');
	});
	const setAttribute = vi.fn();
	vi.stubGlobal('localStorage', { setItem });
	vi.stubGlobal('document', { documentElement: { setAttribute } });
	const plane = createStoragePlane({ graph, state: storageState(records) as never });

	graph.write({ graphNodeId: records[0]!.graphNodeId, value: 'dark' });
	graph.write({ graphNodeId: records[1]!.graphNodeId, value: 'high' });
	await graph.flush();

	expect(setItem).toHaveBeenCalledWith('theme-mode', 'dark');
	expect(setItem).toHaveBeenCalledWith('contrast', 'high');
	expect(setAttribute).toHaveBeenCalledWith('data-theme-mode', 'dark');
	expect(setAttribute).toHaveBeenCalledWith('data-contrast', 'high');
	plane.dispose();
});

test('a write updates the protocol slot, so a page woken later on the same document adopts it', async () => {
	(globalThis as typeof globalThis & Record<symbol, unknown>)[storageSlotSymbol] = {
		'src/App.tsui#theme-mode': 'light',
	};
	vi.stubGlobal('localStorage', { getItem: vi.fn(), setItem: vi.fn() });
	vi.stubGlobal('document', { documentElement: { setAttribute: vi.fn() } });
	vi.stubGlobal('location', { protocol: 'http:' });

	const state = storageState();
	const first = await createRuntimeGraphFromStatePayload(state as never);
	const plane = createStoragePlane({ graph: first, state: state as never });
	first.read('storage:src/App.tsui#theme-mode');
	first.write({ graphNodeId: 'storage:src/App.tsui#theme-mode', value: 'dark' });
	await first.flush();
	plane.dispose();

	const next = await createRuntimeGraphFromStatePayload(state as never);
	expect(next.read('storage:src/App.tsui#theme-mode')).toBe('dark');
});

// A browser's cookie jar and localStorage; each can be told to refuse writes.
function stubBrowserStorage(saved: Record<string, string> = {}, cookies: Record<string, string> = {}) {
	const jar = new Map(Object.entries(cookies));
	const kept = new Map(Object.entries(saved));
	const refuses = { localStorage: false };
	vi.stubGlobal('document', {
		get cookie() {
			return [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
		},
		set cookie(assignment: string) {
			const [pair = '', ...attributes] = assignment.split(';');
			const name = pair.slice(0, pair.indexOf('='));
			if (attributes.includes('max-age=0')) jar.delete(name);
			else if (pair.length <= 4096) jar.set(name, pair.slice(name.length + 1));
		},
		documentElement: { setAttribute: vi.fn() },
	});
	vi.stubGlobal('location', { protocol: 'http:' });
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => kept.get(key) ?? null,
		setItem(key: string, value: string) {
			if (refuses.localStorage) throw new Error('quota exceeded');
			kept.set(key, value);
		},
		removeItem: (key: string) => kept.delete(key),
	});
	return { jar, kept, refuses };
}

function planeFor(...keys: string[]) {
	const records = keys.map((key) => ({ graphNodeId: `storage:src/App.tsui#${key}`, key }));
	const graph = createRuntimeGraph({
		cells: records.map((record) => ({ graphNodeId: record.graphNodeId, value: 'fallback' })),
	});
	createStoragePlane({ graph, state: storageState(records) as never });
	return async (key: string, value: string) => {
		graph.write({ graphNodeId: `storage:src/App.tsui#${key}`, value });
		await graph.flush();
	};
}

const headerLength = (jar: ReadonlyMap<string, string>) =>
	[...jar].reduce((sum, [name, value]) => sum + name.length + value.length + 3, 0);

test('the encoded length decides whether a value goes in a cookie', async () => {
	const { jar, kept } = stubBrowserStorage();
	const write = planeFor('note');
	await write('note', 'e'.repeat(1500));
	expect(jar.get('markless-note')).toHaveLength(1500);
	await write('note', 'é'.repeat(1500));
	expect(jar.has('markless-note')).toBe(false);
	expect(kept.get('note')).toBe('é'.repeat(1500));
	await write('note', 'short');
	expect(jar.get('markless-note')).toBe('short');
});

test('the largest value leaves the cookies first, and only when localStorage holds it', async () => {
	const { jar } = stubBrowserStorage({}, { 'markless-of-the-app': 'a'.repeat(1500), session: 's'.repeat(3000) });
	const write = planeFor('theme', 'big', 'middle');
	await write('theme', 'dark');
	await write('big', 'b'.repeat(2000));
	expect([...jar.keys()].sort()).toEqual(['markless-big', 'markless-of-the-app', 'markless-theme', 'session']);
	await write('middle', 'm'.repeat(1000));
	expect([...jar.keys()].sort()).toEqual(['markless-middle', 'markless-of-the-app', 'markless-theme', 'session']);
	jar.delete('session');
	expect(headerLength(jar)).toBeLessThanOrEqual(4000);
});

test('without localStorage the cookies keep what fits and never pass the limit', async () => {
	const { jar, refuses } = stubBrowserStorage();
	refuses.localStorage = true;
	const write = planeFor('one', 'two', 'three');
	await write('one', '1'.repeat(1900));
	await write('two', '2'.repeat(1900));
	await write('three', '3'.repeat(1900));
	expect(jar.get('markless-one')).toHaveLength(1900);
	expect(jar.has('markless-three')).toBe(false);
	await write('one', '1');
	await write('three', '3'.repeat(1899));
	expect(jar.get('markless-three')).toHaveLength(1899);
	expect(headerLength(jar)).toBeLessThanOrEqual(4000);
});

test('a value only the cookie could keep is the one read back', async () => {
	const { jar, kept, refuses } = stubBrowserStorage();
	const write = planeFor('note');
	await write('note', 'first');
	refuses.localStorage = true;
	await write('note', 'second');
	expect(jar.get('markless-note')).toBe('second');
	expect(readSavedStorageValue('note')).toBe('second');
	await write('note', 'x'.repeat(9000));
	expect(readSavedStorageValue('note')).toBe('second');
	refuses.localStorage = false;
	await write('note', 'third');
	expect(kept.get('note')).toBe('third');
	expect(readSavedStorageValue('note')).toBe('third');
});

test('a value no cookie can encode leaves no older cookie behind', async () => {
	const { jar } = stubBrowserStorage();
	const write = planeFor('note');
	await write('note', 'first');
	await write('note', '\ud800');
	expect(jar.has('markless-note')).toBe(false);
	expect(readSavedStorageValue('note')).toBe('\ud800');
});

test('a page woken after a client navigation reads a key its slot does not have from storage', async () => {
	(globalThis as typeof globalThis & Record<symbol, unknown>)[storageSlotSymbol] = {};
	stubBrowserStorage({ 'theme-mode': 'dark' });
	const graph = await createRuntimeGraphFromStatePayload(storageState() as never);
	expect(graph.read('storage:src/App.tsui#theme-mode')).toBe('dark');
});
