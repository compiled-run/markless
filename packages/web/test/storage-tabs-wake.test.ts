import { afterEach, expect, test, vi } from 'vitest';
import { createRuntimeGraph } from '@markless/runtime';
import { STORAGE_SLOT_SYMBOL_KEY } from '@markless/serializer';
import { applyStorageReadInitializers, createStoragePlane } from '../src/fns/storage-plane.ts';
import { authoredInlineWakeSources } from '../src/inline/resumer.ts';

// A change another tab saves reaches every place on this page that shows the key, whatever woke it.
const slotSymbol = Symbol.for(STORAGE_SLOT_SYMBOL_KEY);
type Listener = (event: Record<string, unknown>) => void;

afterEach(() => {
	delete (globalThis as Record<symbol, unknown>)[slotSymbol];
	vi.unstubAllGlobals();
});

function browser(saved: Record<string, string>) {
	const listeners = new Map<string, Listener[]>();
	const listen = (type: string, listener: Listener) => listeners.set(type, [...(listeners.get(type) ?? []), listener]);
	const document = {
		hidden: false,
		currentScript: null as unknown,
		focused: false,
		hasFocus() {
			return this.focused;
		},
		activeElement: null as { matches(selector: string): boolean } | null,
		addEventListener: listen,
		removeEventListener: () => {},
		documentElement: { setAttribute: () => {} },
		cookie: '',
	};
	vi.stubGlobal('document', document);
	vi.stubGlobal('location', { protocol: 'http:' });
	const setItem = vi.fn((key: string, value: string) => {
		saved[key] = value;
	});
	vi.stubGlobal('localStorage', { getItem: (key: string) => saved[key] ?? null, setItem });
	vi.stubGlobal('addEventListener', listen);
	vi.stubGlobal('removeEventListener', () => {});
	const fire = (type: string, event: Record<string, unknown>) => {
		for (const listener of listeners.get(type) ?? []) listener({ type, ...event });
	};
	return { document, fire, setItem };
}

test('two dormant containers that show one key both start when another tab changes it', async () => {
	const saved: Record<string, string> = { theme: 'light' };
	const { document, fire } = browser(saved);
	(globalThis as Record<symbol, unknown>)[slotSymbol] = { 'page#theme': 'light' };
	const wake = new Function(`return ${authoredInlineWakeSources().storageWake}`)() as (
		...args: unknown[]
	) => void;
	const woken: string[] = [];
	const roots = ['left', 'right'].map((name) => ({ name }) as Record<string, unknown>);
	for (const root of roots) {
		document.currentScript = { closest: () => root, getAttribute: () => null };
		wake(STORAGE_SLOT_SYMBOL_KEY, [['page#theme', null, 'theme']], '/resume.js', async () => {
			woken.push(root.name as string);
			return { resumeContainerEvent: () => {} };
		});
	}
	saved.theme = 'dark';
	fire('storage', { key: 'theme' });
	await Promise.resolve();
	expect(woken.sort()).toEqual(['left', 'right']);
});

test('a running page whose cells were decoded without the saved-value pass still follows other tabs', async () => {
	const saved: Record<string, string> = { theme: 'light' };
	const { fire, setItem } = browser(saved);
	const graph = createRuntimeGraph({ cells: [{ graphNodeId: 'storage:theme', value: 'light' }] });
	createStoragePlane({
		graph,
		state: { version: 2, cells: [], computed: [], storage: [{ graphNodeId: 'storage:theme', key: 'theme' }] } as never,
	});
	saved.theme = 'dark';
	fire('storage', { key: 'theme' });
	await graph.flush();
	await graph.flush();
	expect(graph.read('storage:theme')).toBe('dark');
	// Adopting saves nothing back, so it can never undo a newer write from another tab.
	expect(setItem).not.toHaveBeenCalled();
});

test("a change to one key does not replace this tab's own unsaved write to another", async () => {
	const saved: Record<string, string> = { theme: 'light', size: 'small' };
	const { fire } = browser(saved);
	const graph = createRuntimeGraph({
		cells: [
			{ graphNodeId: 'storage:theme', value: 'light' },
			{ graphNodeId: 'storage:size', value: 'small' },
		],
	});
	createStoragePlane({
		graph,
		state: {
			version: 2,
			cells: [],
			computed: [],
			storage: [
				{ graphNodeId: 'storage:theme', key: 'theme' },
				{ graphNodeId: 'storage:size', key: 'size' },
			],
		} as never,
	});
	graph.write({ graphNodeId: 'storage:theme', value: 'dark' });
	saved.size = 'large';
	fire('storage', { key: 'size' });
	await graph.flush();
	await graph.flush();
	expect(graph.read('storage:theme')).toBe('dark');
	expect(saved.theme).toBe('dark');
	expect(graph.read('storage:size')).toBe('large');
});

test('a starting value that equals the served one leaves no adoption behind to swallow a later write', async () => {
	const saved: Record<string, string> = { theme: 'old' };
	const { setItem } = browser(saved);
	(globalThis as Record<symbol, unknown>)[slotSymbol] = { theme: 'light' };
	const storage = [{ graphNodeId: 'storage:theme', key: 'theme' }];
	const [cell] = applyStorageReadInitializers([{ graphNodeId: 'storage:theme', value: 'light' }], storage);
	const graph = createRuntimeGraph({ cells: [cell!] as never });
	createStoragePlane({ graph, state: { version: 2, cells: [], computed: [], storage } as never });
	expect(graph.read('storage:theme')).toBe('light');
	await graph.flush();
	graph.write({ graphNodeId: 'storage:theme', value: 'dark' });
	await graph.flush();
	graph.write({ graphNodeId: 'storage:theme', value: 'light' });
	await graph.flush();
	expect(setItem.mock.calls.map(([, value]) => value)).toEqual(['dark', 'light']);
	expect(saved.theme).toBe('light');
});

test('a dormant tab takes no change while its user types in a field, and takes it once focus leaves', async () => {
	const saved: Record<string, string> = { theme: 'light' };
	const { document, fire } = browser(saved);
	const slot = { 'page#theme': 'light' };
	(globalThis as Record<symbol, unknown>)[slotSymbol] = slot;
	const wake = new Function(`return ${authoredInlineWakeSources().storageWake}`)() as (...args: unknown[]) => void;
	const woken: string[] = [];
	document.currentScript = { closest: () => ({}), getAttribute: () => null };
	wake(STORAGE_SLOT_SYMBOL_KEY, [['page#theme', null, 'theme']], '/resume.js', async () => {
		woken.push('page');
		return { resumeContainerEvent: () => {} };
	});
	document.focused = true;
	document.activeElement = { matches: (selector) => selector === ':read-write' };
	saved.theme = 'dark';
	fire('storage', { key: 'theme' });
	await Promise.resolve();
	expect(slot['page#theme']).toBe('light');
	expect(woken).toEqual([]);
	document.activeElement = { matches: () => false };
	fire('focusout', {});
	await Promise.resolve();
	expect(slot['page#theme']).toBe('dark');
	expect(woken).toEqual(['page']);
});
