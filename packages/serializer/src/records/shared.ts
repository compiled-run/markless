import type { SerializedRecord, SerializedSlot } from '../value/value.ts';
import type { SharedRecord } from '../protocol.ts';

type Envelope = { readonly root: SerializedSlot; records: ReadonlyArray<SerializedRecord> };

type SharedRecordsState = {
	readonly cells?: ReadonlyArray<{ readonly value?: unknown }>;
	readonly computed?: ReadonlyArray<{
		readonly value?: unknown;
		readonly snapshot?: { readonly key?: unknown; readonly value?: unknown; readonly error?: unknown };
	}>;
	readonly sharedRecords?: ReadonlyArray<SharedRecord>;
};

function isEnvelope(value: unknown): value is Envelope {
	return (
		typeof value === 'object' &&
		value !== null &&
		'root' in value &&
		Array.isArray((value as { readonly records?: unknown }).records)
	);
}

type Snapshot = Readonly<Record<'key' | 'value' | 'error', unknown>>;

const SNAPSHOT_ENVELOPES = ['key', 'value', 'error'] as const;

// Every value envelope a state payload carries: cell values, served computed values and async snapshots.
function envelopesOf(state: SharedRecordsState): Envelope[] {
	const found: Envelope[] = [];
	const take = (value: unknown) => {
		if (isEnvelope(value) && value.records.length > 0) found.push(value);
	};
	for (const cell of state.cells ?? []) take(cell.value);
	for (const computed of state.computed ?? []) {
		take(computed.value);
		for (const key of SNAPSHOT_ENVELOPES) take((computed.snapshot as Snapshot | undefined)?.[key]);
	}
	return found;
}

function withEnvelopes<T extends object>(state: T, next: ReadonlyMap<Envelope, Envelope>): T {
	const swap = <R extends object>(holder: R, key: string): R => {
		const value = (holder as Record<string, unknown>)[key] as Envelope;
		return next.has(value) ? { ...holder, [key]: next.get(value) } : holder;
	};
	const { cells, computed } = state as SharedRecordsState;
	return {
		...state,
		...(cells ? { cells: cells.map((cell) => swap(cell, 'value')) } : {}),
		...(computed
			? {
					computed: computed.map((entry) => {
						const swapped = swap(entry, 'value');
						if (!entry.snapshot) return swapped;
						const snapshot = SNAPSHOT_ENVELOPES.reduce<object>(swap, entry.snapshot);
						return snapshot === entry.snapshot ? swapped : { ...swapped, snapshot };
					}),
				}
			: {}),
	};
}

function mapSlot(slot: SerializedSlot, ref: (id: number) => number): SerializedSlot {
	return typeof slot === 'object' && slot !== null && '$ref' in slot ? { $ref: ref(slot.$ref) } : slot;
}

function mapRecordSlots(record: SerializedRecord, ref: (id: number) => number): SerializedRecord {
	const map = (slot: SerializedSlot) => mapSlot(slot, ref);
	switch (record.type) {
		case 'object':
			return { ...record, fields: record.fields.map(([key, slot]) => [key, map(slot)] as const) };
		case 'array':
			return { ...record, items: record.items.map(map) };
		case 'map':
			return { ...record, entries: record.entries.map(([key, value]) => [map(key), map(value)] as const) };
		case 'set':
			return { ...record, values: record.values.map(map) };
		case 'typed-array':
		case 'data-view':
			return { ...record, buffer: map(record.buffer) };
		default:
			return record;
	}
}

function forEachRef(record: SerializedRecord, visit: (id: number) => void): void {
	const slot = (value: SerializedSlot) => {
		if (typeof value === 'object' && value !== null && '$ref' in value) visit(value.$ref);
	};
	if (record.type === 'object') for (const [, value] of record.fields) slot(value);
	else if (record.type === 'array') record.items.forEach(slot);
	else if (record.type === 'map')
		for (const [key, value] of record.entries) {
			slot(key);
			slot(value);
		}
	else if (record.type === 'set') record.values.forEach(slot);
	else if (record.type === 'typed-array' || record.type === 'data-view') slot(record.buffer);
}

/**
 * Serves each subtree of records that two or more value envelopes hold once, in `sharedRecords`.
 * A component that hands its rows their own subtrees as props holds every subtree again at each
 * level above it. A subtree is shared when nothing outside it refers into it. A record it reaches
 * more than once is listed in `once` on the record every way to it goes through, so
 * `expandSharedRecords` rebuilds one fresh copy per reference and every decoded value keeps exactly
 * the object identities it was served with. An envelope's root record stays its own.
 */
export function shareStateRecords<T extends object>(state: T): T {
	const envelopes = envelopesOf(state as SharedRecordsState);
	if (envelopes.length < 2) return state;
	const texts = new Map<string, number>();
	const holders = new Map<string, { count: number; last: number }>();
	const partsByEnvelope = envelopes.map((envelope, holder) => {
		const parts = partsOf(envelope, texts);
		for (const { name } of parts.values()) {
			const known = holders.get(name);
			if (!known) holders.set(name, { count: 1, last: holder });
			else if (known.last !== holder) {
				known.last = holder;
				known.count++;
			}
		}
		return parts;
	});
	let base = 0;
	for (const envelope of envelopes)
		for (const record of envelope.records) base = Math.max(base, record.id + 1);
	const sharedIds = new Map<string, number>();
	const sharedRecords: SharedRecord[] = [];
	const sharedId = (part: Part, parts: ReadonlyMap<number, Part>): number => {
		let id = sharedIds.get(part.name);
		if (id !== undefined) return id;
		id = base + sharedIds.size;
		sharedIds.set(part.name, id);
		const child = (of: number) => sharedId(parts.get(of)!, parts);
		const at = sharedRecords.push(part.record) - 1;
		sharedRecords[at] = {
			...mapRecordSlots(part.record, child),
			...(part.once.length > 0 ? { once: part.once.map(child) } : {}),
			id,
		};
		return id;
	};
	const rewritten = new Map<Envelope, Envelope>();
	envelopes.forEach((envelope, holder) => {
		const parts = partsByEnvelope[holder]!;
		const root = rootRecordId(envelope);
		const shared = (id: number) => {
			const part = parts.get(id);
			return id !== root && part?.whole && holders.get(part.name)!.count >= 2 ? part : undefined;
		};
		// Inside a shared subtree every record is served there, whatever holds it elsewhere.
		const served = new Set<number>();
		const byId = new Map(envelope.records.map((record) => [record.id, record]));
		const serve = (id: number) => {
			if (served.has(id)) return;
			served.add(id);
			forEachRef(byId.get(id)!, serve);
		};
		for (const record of envelope.records) if (shared(record.id)) serve(record.id);
		if (served.size === 0) return;
		rewritten.set(envelope, {
			...envelope,
			records: envelope.records.flatMap((record) =>
				served.has(record.id)
					? []
					: [
							mapRecordSlots(record, (id) =>
								served.has(id) ? sharedId(parts.get(id)!, parts) : id,
							),
						],
			),
		});
	});
	// First in the text, so what is shared stands within gzip's 32 KB of the page's markup.
	return rewritten.size > 0 ? { sharedRecords, ...withEnvelopes(state, rewritten) } : state;
}

/** One record with what it reaches: equal names stand for equal subtrees. */
type Part = {
	readonly record: SerializedRecord;
	readonly name: string;
	/** The records reached more than once, every way to them through this one. */
	readonly once: ReadonlyArray<number>;
	/** Referred to once, and nothing outside refers into what it reaches. */
	readonly whole: boolean;
};

// The envelope's records but those on or above a cycle.
function partsOf(envelope: Envelope, texts: Map<string, number>): ReadonlyMap<number, Part> {
	const parts = new Map<number, Part>();
	const root = rootRecordId(envelope);
	if (root === undefined) return parts;
	const byId = new Map(envelope.records.map((record) => [record.id, record]));
	const { again, onceOf, heights } = repeatsOf(root, byId);
	const outside = new Map<number, ReadonlySet<number>>();
	const names = new Map<number, string>();
	const visiting = new Set<number>();
	const visit = (id: number): Part | undefined => {
		if (parts.has(id)) return parts.get(id);
		const record = byId.get(id);
		if (!record || visiting.has(id)) return undefined;
		visiting.add(id);
		const reaches = new Set<number>();
		let cyclic = false;
		const nameOf = (child: number): string => {
			const part = visit(child);
			if (!part) cyclic = true;
			else {
				for (const open of outside.get(child)!) reaches.add(open);
				if (again.has(child)) reaches.add(child);
			}
			return part?.name ?? '';
		};
		// Names stand in for the ids: this copy is only written out as text to compare.
		const { id: _id, ...shape } = mapRecordSlots(record, (child) => nameOf(child) as never);
		if (cyclic) return undefined;
		const once = onceOf.get(id) ?? [];
		for (const child of once) reaches.delete(child);
		const text = JSON.stringify([shape, once.map((child) => names.get(child))]);
		let key = texts.get(text);
		if (key === undefined) texts.set(text, (key = texts.size));
		// Among equal records reached more than once, which one: the holder nearest the leaves first, then its order there.
		const place = again.get(id);
		const name =
			place === undefined
				? String(key)
				: `${key}.${heights.get(place)}.${onceOf.get(place)!.indexOf(id)}`;
		names.set(id, name);
		outside.set(id, reaches);
		const part = { record, name, once, whole: place === undefined && reaches.size === 0 };
		parts.set(id, part);
		return part;
	};
	visit(root);
	return parts;
}

type Repeats = {
	/** Each record referred to more than once, with the nearest record every way to it goes through. */
	readonly again: ReadonlyMap<number, number>;
	readonly onceOf: ReadonlyMap<number, ReadonlyArray<number>>;
	/** The most records with a `once` list on one way down from this one, itself counted. */
	readonly heights: ReadonlyMap<number, number>;
};

const NO_REPEATS: Repeats = { again: new Map(), onceOf: new Map(), heights: new Map() };

function repeatsOf(root: number, byId: ReadonlyMap<number, SerializedRecord>): Repeats {
	const from = new Map<number, number[]>([[root, []]]);
	const finished: number[] = [];
	const visit = (id: number) => {
		const record = byId.get(id);
		if (record)
			forEachRef(record, (child) => {
				const known = from.get(child);
				if (known) known.push(id);
				else {
					from.set(child, [id]);
					visit(child);
				}
			});
		finished.push(id);
	};
	visit(root);
	const twice = [...from].filter(([, parents]) => parents.length > 1).map(([id]) => id);
	if (twice.length === 0) return NO_REPEATS;
	const place = new Map(finished.map((id, at) => [id, at]));
	const above = new Map([[root, root]]);
	const meet = (left: number, right: number): number => {
		while (left !== right)
			if (place.get(left)! < place.get(right)!) left = above.get(left)!;
			else right = above.get(right)!;
		return left;
	};
	for (let moved = true; moved;) {
		moved = false;
		for (let at = finished.length - 2; at >= 0; at--) {
			const id = finished[at]!;
			const next = from
				.get(id)!
				.filter((parent) => above.has(parent))
				.reduce(meet);
			if (above.get(id) === next) continue;
			above.set(id, next);
			moved = true;
		}
	}
	const again = new Map<number, number>();
	const onceOf = new Map<number, number[]>();
	for (const id of twice) {
		if (id === root) continue;
		const holder = above.get(id)!;
		again.set(id, holder);
		onceOf.set(holder, [...(onceOf.get(holder) ?? []), id]);
	}
	// Over all it reaches: a holder that reaches another one, by whatever way, never shares its height.
	const heights = new Map<number, number>();
	for (const id of finished) {
		let height = 0;
		const record = byId.get(id);
		if (record) forEachRef(record, (child) => (height = Math.max(height, heights.get(child) ?? 0)));
		heights.set(id, height + (onceOf.has(id) ? 1 : 0));
	}
	return { again, onceOf, heights };
}

function rootRecordId(envelope: Envelope): number | undefined {
	const root = envelope.root;
	return typeof root === 'object' && root !== null && '$ref' in root ? root.$ref : undefined;
}
