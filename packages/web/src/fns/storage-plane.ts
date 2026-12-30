import {
	STORAGE_RENDER_CONTEXT_READER,
	STORAGE_SLOT_SYMBOL_KEY,
	storageAttributeName,
	storageCookieAssignment,
	storageCookieName,
	storageSlotEntryKeyFromGraphNodeId,
} from '../../../serializer/src/storage/slot.ts';
import { STORAGE_COOKIES_LIMIT } from './storage-cookie-limit.ts';
import type { ProtocolStatePayload } from '@markless/serializer/protocol';
import type { RuntimeGraph } from '@markless/runtime';
import type { PrerenderDataDefinition, PrerenderDataSurface } from '../prerender/evaluator.ts';

declare const __MARKLESS_DEV_ENABLED__: boolean;

export type StoragePlane = {
	readonly dispose: () => void;
};

// Following other tabs: a read lands in current, or waits until the tab is shown or typing in a field ends; anything
// moves to disposed, which nothing leaves.
const CURRENT = 0,
	UNTIL_SHOWN = 1,
	UNTIL_TYPING_ENDS = 2,
	DISPOSED = 3;

type StorageRecords = NonNullable<ProtocolStatePayload['storage']>;
type DecodedStateCell = {
	readonly graphNodeId: string;
	readonly value: unknown;
	readonly readInitializer?: () => unknown;
};

// Per page and cell: absent until its first read commits it, then the value it just took from storage (whose write
// saves nothing, so adopting never undoes a newer write) or null once that write has run. A page decoded without the
// saved-value pass has no entry, and its cells count as committed.
const adoptedByPage = new WeakMap<StorageRecords, Map<string, string | null>>();

// Loaded only through the loader a compiled module that reaches a storage() cell installs.
export function createStoragePlane(input: {
	readonly graph: RuntimeGraph;
	readonly state?: ProtocolStatePayload;
}): StoragePlane {
	const records = input.state?.storage ?? [];
	const adopted =
		adoptedByPage.get(records) ?? new Map(records.map((record) => [record.graphNodeId, null] as const));
	let phase =
		records.length > 0 && typeof globalThis.document?.addEventListener === 'function' ? CURRENT : DISPOSED;
	// Saved inside the write: a request the handler starts next carries the cookie, before the page paints the value.
	const { graph } = input;
	const { write, update } = graph;
	const recordOf = new Map(records.map((record) => [record.graphNodeId, record]));
	// What code holds, even while the page shows an earlier value; a prerendered page's graph commits the saved value to answer, so never ask at start.
	const held = (graphNodeId: string) =>
		String(update({ graphNodeId, update: (value) => value, returnValue: 'previous' }));
	const saved = new Map<string, string>();
	const save = ({ graphNodeId, key }: StorageRecords[number]) => {
		const value = held(graphNodeId);
		const pending = adopted.get(graphNodeId);
		if (pending == null && value === saved.get(graphNodeId)) return;
		if (pending != null) adopted.set(graphNodeId, null);
		saved.set(graphNodeId, value);
		saveStorageValue(key, value, pending === value);
		// A client navigation wakes the next page from this slot, so it must hold the live value.
		const slot = storageSlot();
		if (slot) slot[storageSlotEntryKeyFromGraphNodeId(graphNodeId)] = value;
	};
	const saving =
		<Operation extends { readonly graphNodeId: string }>(run: (operation: Operation) => unknown) =>
		(operation: Operation) => {
			const record = recordOf.get(operation.graphNodeId);
			if (record && !saved.has(record.graphNodeId)) saved.set(record.graphNodeId, held(record.graphNodeId));
			const result = run(operation);
			if (record) save(record);
			return result;
		};
	if (records.length > 0) Object.assign(graph, { write: saving(write), update: saving(update) });
	const releases = records.map((record) =>
		input.graph.subscribe({
			id: `storage:${record.graphNodeId}`,
			graphNodeId: record.graphNodeId,
			run(value) {
				save(record);
				setStorageAttribute(record.key, value);
			},
		}),
	);

	// The saved value is what localStorage holds, read once this tab's own pending writes are saved; null reads every key.
	const read = async (key: string | null) => {
		await input.graph.flush();
		if (phase === DISPOSED) return;
		if (globalThis.document.hidden) return void (phase = UNTIL_SHOWN);
		if (typingInField()) return void (phase = UNTIL_TYPING_ENDS);
		phase = CURRENT;
		const slot = storageSlot();
		for (const record of records) {
			if (key !== null && record.key !== key) continue;
			let value: string | null = null;
			try {
				value = globalThis.localStorage.getItem(record.key);
			} catch {}
			if (value === null) continue;
			if (!adopted.has(record.graphNodeId)) {
				if (slot) slot[storageSlotEntryKeyFromGraphNodeId(record.graphNodeId)] = value;
				continue;
			}
			if (input.graph.read(record.graphNodeId) === value) continue;
			adopted.set(record.graphNodeId, value);
			input.graph.write({ graphNodeId: record.graphNodeId, value });
		}
	};
	// A tab that waits reads every key once it may, so until then a change adds nothing to do.
	const changed = (event: StorageEvent) => {
		if (phase === CURRENT) void read(event.key);
	};
	const shown = () => {
		if (phase === UNTIL_SHOWN) void read(null);
	};
	const typed = () => {
		if (phase === UNTIL_TYPING_ENDS) void read(null);
	};
	const restored = (event: PageTransitionEvent) => {
		if (event.persisted && phase !== DISPOSED) void read(null);
	};
	const listening = new AbortController();
	if (phase !== DISPOSED) {
		const options = { signal: listening.signal };
		globalThis.addEventListener('storage', changed, options);
		globalThis.addEventListener('pageshow', restored, options);
		globalThis.document.addEventListener('visibilitychange', shown, options);
		globalThis.document.addEventListener('focusout', typed, options);
	}

	return {
		dispose() {
			for (const release of releases.splice(0)) release();
			// A handler still running on the page that was left holds a copy of the graph; it saves nothing over the next page.
			recordOf.clear();
			phase = DISPOSED;
			listening.abort();
		},
	};
}

// Only while this document has focus can its user be typing in an editable field; a change waits rather than replace it.
function typingInField(): boolean {
	return (
		globalThis.document.hasFocus() &&
		globalThis.document.activeElement?.matches(':read-write') === true
	);
}

export function applyStorageReadInitializers(
	cells: ReadonlyArray<DecodedStateCell>,
	storage: StorageRecords,
): DecodedStateCell[] {
	const slot = storageSlot();
	const adopted = new Map<string, string | null>();
	adoptedByPage.set(storage, adopted);
	return cells.map((cell) => {
		const record = storage.find((entry) => entry.graphNodeId === cell.graphNodeId);
		if (!record) return cell;
		const slotKey = storageSlotEntryKeyFromGraphNodeId(record.graphNodeId);
		const adopt = (value: unknown) => {
			adopted.set(cell.graphNodeId, String(value));
			return value;
		};
		// Through a read initializer, not cell.value: an equal-looking write would never reconcile the served text.
		// Read at commit, so a value another tab saved while this runtime loaded is the one it starts from.
		if (slot)
			return {
				...cell,
				readInitializer: () =>
					adopt(
						Object.hasOwn(slot, slotKey)
							? slot[slotKey]
							: (readSavedStorageValue(record.key) ?? cell.value),
					),
			};
		const fallback = cell.value;
		return {
			...cell,
			readInitializer: () => adopt(readSavedStorageValue(record.key) ?? fallback),
		};
	});
}

// A value too big for the cookies stays in localStorage alone; one localStorage refuses stays in its cookie alone.
function saveStorageValue(key: string, value: string, alreadyHeld: boolean): void {
	let refused = false;
	if (!alreadyHeld)
		try {
			globalThis.localStorage.setItem(key, value);
		} catch {
			refused = true;
		}
	let inCookie = false;
	try {
		inCookie = writeStorageCookie(key, value, refused);
	} catch {}
	if (!refused) return;
	if (inCookie)
		try {
			// The older value here would be read before the cookie.
			globalThis.localStorage.removeItem(key);
		} catch {}
	if (typeof __MARKLESS_DEV_ENABLED__ === 'undefined' || __MARKLESS_DEV_ENABLED__)
		warnRefused(key, inCookie);
}

function isInLocalStorage(key: string): boolean {
	try {
		return globalThis.localStorage.getItem(key) !== null;
	} catch {
		return false;
	}
}

// Writes the value's cookie and says whether the browser holds it. Over the limit the largest cookies go first, never
// one that is the only copy of its value.
function writeStorageCookie(key: string, value: string, refused: boolean): boolean {
	const { document } = globalThis;
	const prefix = storageCookieName('');
	const name = storageCookieName(key);
	const secure = globalThis.location.protocol === 'https:';
	let assignment: string | undefined;
	try {
		assignment = storageCookieAssignment(key, value, secure);
	} catch {}
	const pair = assignment?.slice(0, assignment.indexOf(';'));
	const size = pair === undefined ? Infinity : pair.length + 2;
	const isCopy = (cookieName: string) =>
		cookieName === name ? !refused && isInLocalStorage(key) : isStorageCookieCopy(cookieName, prefix);
	if (size > STORAGE_COOKIES_LIMIT && !isCopy(name)) return false;
	let before = 0;
	const others: { readonly name: string; readonly size: number }[] = [];
	for (const cookie of document.cookie.split('; ')) {
		const other = cookie.slice(0, cookie.indexOf('='));
		if (other === name) before = cookie.length + 2;
		else if (other.startsWith(prefix)) others.push({ name: other, size: cookie.length + 2 });
	}
	const cookies = [...others, { name, size }].sort((a, b) => b.size - a.size);
	let total = cookies.reduce((sum, cookie) => sum + cookie.size, 0);
	for (const cookie of cookies) {
		if (total <= STORAGE_COOKIES_LIMIT) break;
		if (!isCopy(cookie.name)) continue;
		document.cookie = `${cookie.name}=;path=/;max-age=0`;
		if (cookie.name === name) return false;
		total -= cookie.size;
	}
	if (assignment === undefined || pair === undefined || (total > STORAGE_COOKIES_LIMIT && size > before))
		return false;
	document.cookie = assignment;
	return document.cookie.split('; ').includes(pair);
}

function isStorageCookieCopy(cookieName: string, prefix: string): boolean {
	try {
		return isInLocalStorage(decodeURIComponent(cookieName.slice(prefix.length)));
	} catch {
		return false;
	}
}

const warnedKeys = new Set<string>();

function warnRefused(key: string, inCookie: boolean): void {
	const warning = `Markless: localStorage refused the value of storage('${key}'), so ${
		inCookie
			? 'only its cookie holds it and other open tabs do not follow it.'
			: 'it is on screen but not saved: it is too big for a cookie, and a reload shows the last value that was saved.'
	}`;
	if (warnedKeys.has(warning)) return;
	warnedKeys.add(warning);
	console.warn(warning);
}

function storageSlot(): Record<string, unknown> | undefined {
	return (globalThis as typeof globalThis & Record<symbol, Record<string, unknown> | undefined>)[
		Symbol.for(STORAGE_SLOT_SYMBOL_KEY)
	];
}

function setStorageAttribute(key: string, value: unknown): void {
	try {
		globalThis.document.documentElement.setAttribute(storageAttributeName(key), String(value));
	} catch {}
}

/**
 * The value a visitor saved under a storage() key, read the way the page head script reads it:
 * `localStorage` first, then the cookie. A saved value also goes on the `<html>` data attribute.
 */
export function readSavedStorageValue(key: string): string | undefined {
	let value: string | null | undefined;
	try {
		value = globalThis.localStorage.getItem(key);
	} catch {}
	if (value == null)
		try {
			const name = `${storageCookieName(key)}=`;
			const cookie = globalThis.document.cookie.split('; ').find((part) => part.startsWith(name));
			if (cookie) value = decodeURIComponent(cookie.slice(name.length));
		} catch {}
	if (value == null) return undefined;
	setStorageAttribute(key, value);
	return value;
}

/** What a client render hands a compiled render body, so each storage() cell renders its saved value. */
export const savedStorageRenderContext = { [STORAGE_RENDER_CONTEXT_READER]: readSavedStorageValue };

/** The surface with each storage() cell starting from its saved value, in this module and the ones it imports. */
export function withSavedStorageValues(
	surface: PrerenderDataSurface,
	seeded = new Map<PrerenderDataSurface, PrerenderDataSurface>(),
): PrerenderDataSurface {
	const known = seeded.get(surface);
	if (known) return known;
	const copy: { -readonly [K in keyof PrerenderDataSurface]: PrerenderDataSurface[K] } = { ...surface };
	seeded.set(surface, copy);
	copy.components = Object.fromEntries(
		Object.entries(surface.components).map(([name, definition]) => [name, withSavedCells(definition)]),
	);
	copy.imports = Object.fromEntries(
		Object.entries(surface.imports).map(([source, imported]) => [
			source,
			withSavedStorageValues(imported, seeded),
		]),
	);
	return copy;
}

function withSavedCells(definition: PrerenderDataDefinition): PrerenderDataDefinition {
	const saved = new Map<string, string>();
	for (const record of definition.state.storage ?? []) {
		const value = readSavedStorageValue(record.key);
		if (value !== undefined) saved.set(record.graphNodeId, value);
	}
	if (saved.size === 0) return definition;
	return {
		...definition,
		initialValues: definition.initialValues?.map((initial) =>
			saved.has(initial.graphNodeId)
				? { graphNodeId: initial.graphNodeId, value: { kind: 'constant', value: saved.get(initial.graphNodeId) } }
				: initial,
		),
	};
}
