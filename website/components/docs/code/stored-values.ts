// The storage() values a block's own files keep, read from the compiler's payload state and put back as the runtime's storage plane writes them.
import {
	storageAttributeName,
	storageCookieAssignment,
} from '../../../../packages/serializer/src/storage/slot.ts';
import { deserializeGraphValue, type SerializedGraphPayload } from '../../../../packages/serializer/src/value-decode.ts';
import type { ProtocolStatePayload } from '../../../../packages/serializer/src/protocol.ts';
import type { CompiledModule, StoredValue } from './protocol.ts';

/** Each storage() key the block's own payload modules declare, with the value its cell starts at. */
export async function storedValues(
	modules: readonly CompiledModule[],
	load: (id: string) => Promise<{ readonly state?: ProtocolStatePayload }>,
): Promise<StoredValue[]> {
	const values = new Map<string, string>();
	for (const module of modules) {
		if (!module.payload) continue;
		const { state } = await load(module.id);
		for (const record of state?.storage ?? []) {
			const cell = state!.cells.find((entry) => entry.graphNodeId === record.graphNodeId);
			if (!cell || values.has(record.key)) continue;
			values.set(record.key, String(await deserializeGraphValue(cell.value as SerializedGraphPayload)));
		}
	}
	return [...values].map(([key, fallback]) => ({ key, fallback }));
}

/** Saves each key's starting value where the storage plane saves a write: localStorage, its cookie and its `<html>` attribute. */
export function restoreStoredValues(values: Iterable<StoredValue>): void {
	for (const { key, fallback } of values) {
		try {
			localStorage.setItem(key, fallback);
		} catch {}
		try {
			document.cookie = storageCookieAssignment(key, fallback, location.protocol === 'https:');
		} catch {}
		document.documentElement.setAttribute(storageAttributeName(key), fallback);
	}
}

export const TRACKING = 0;
export const OWED = 1;

/** The storage() keys a block's runs have declared, and whether a reset still owes the runs compiled after it a restore. */
export type StorageState =
	| { readonly phase: typeof TRACKING; readonly values: ReadonlyMap<string, StoredValue> }
	| { readonly phase: typeof OWED; readonly from: number; readonly values: ReadonlyMap<string, StoredValue> };

export type StorageEvent =
	| { readonly type: 'reset'; readonly from: number }
	| { readonly type: 'ran'; readonly id: number; readonly values: readonly StoredValue[] };

export const STORAGE_START: StorageState = { phase: TRACKING, values: new Map() };

function withValues(
	values: ReadonlyMap<string, StoredValue>,
	added: readonly StoredValue[],
	override: boolean,
): ReadonlyMap<string, StoredValue> {
	const next = new Map(values);
	for (const value of added) if (override || !next.has(value.key)) next.set(value.key, value);
	return next;
}

export function transitionStorage(state: StorageState, event: StorageEvent): StorageState {
	if (event.type === 'reset') return { phase: OWED, from: event.from, values: new Map() };
	if (state.phase === TRACKING) return { phase: TRACKING, values: withValues(state.values, event.values, false) };
	// The first run compiled after the reset runs the starter, whose starting values win over an older run's.
	if (event.id >= state.from) return { phase: TRACKING, values: withValues(state.values, event.values, true) };
	return { ...state, values: withValues(state.values, event.values, false) };
}

/** Whether the run compiled as `id` puts its own storage() values back before it renders. */
export function restoresBeforeRender(state: StorageState, id: number): boolean {
	return state.phase === OWED && id >= state.from;
}
