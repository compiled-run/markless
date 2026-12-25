import type { RuntimePayloadType } from './protocol-client.ts';
import { protocolInstancePath } from './protocol-instance-path.ts';
import type { InstancePathTable } from './protocol-record-templates-encode.ts';
import {
	compiledRecordLists,
	compiledRecordParts,
	PROTOCOL_COMPILED_ARM_LISTS,
	PROTOCOL_COMPILED_LISTS,
	type CompiledRecordEntry,
	type CompiledRecordRefs,
	type CompiledRecordSource,
	type RecordSet,
} from './protocol-compiled-records.ts';

type Fields = Readonly<Record<string, unknown>>;
type Known = {
	readonly module: number;
	readonly at: number;
	readonly index?: number;
	readonly fields: ReadonlyArray<readonly [name: string, parts: readonly string[]]>;
	readonly ids: ReadonlyArray<readonly [name: string, host: boolean, local: string]>;
};
type Match = {
	readonly known: Known;
	readonly host: string;
	readonly graph: string;
	readonly differs: Record<string, unknown>;
	readonly size: number;
};

/** The compiled records a route's browser code holds. */
export type CompiledRecordTable = {
	/** The payload with every record held here served as a reference to it, its paths added to `paths`. */
	encode<T extends object>(type: RuntimePayloadType, payload: T, paths: InstancePathTable): T;
};

// Looked up by what they are called without an instance path.
type KnownRecords = {
	readonly keys: ReadonlyArray<string>;
	readonly counts: ReadonlyArray<Readonly<Record<string, number>>>;
	readonly known: Readonly<Record<string, ReadonlyMap<string, ReadonlyArray<Known>>>>;
};

const NAMES = ['id', 'hostNodeId', 'graphNodeId', 'eventName', 'handleId'];
const nameOf = (record: Fields) =>
	NAMES.map((field) => {
		const value = record[field];
		return typeof value === 'string' ? value.slice(protocolInstancePath(value).length) : '';
	}).join('\n');

/** What a build keeps of a component's records for pages to refer to: the listed ones, without the text only dev tooling reads. */
export function compiledRecordSet(set: RecordSet): RecordSet {
	const lists: ReadonlySet<string> = new Set([
		...PROTOCOL_COMPILED_LISTS['markless/state'],
		...PROTOCOL_COMPILED_ARM_LISTS,
	]);
	const listed = (from: RecordSet): RecordSet =>
		Object.fromEntries(
			Object.entries(from).filter(
				([name, value]) => lists.has(name) && Array.isArray(value) && value.length > 0,
			),
		);
	return JSON.parse(
		JSON.stringify(listed(set), function (this: Fields, key, value: unknown) {
			if (key === 'source' && 'graphNodeId' in this && 'path' in this) return undefined;
			if (key === 'strategy' && 'hostNodeId' in this) return undefined;
			if (key !== 'armRecords' || !value) return value;
			return Array.isArray(value) ? value.map(listed) : listed(value as RecordSet);
		}),
	) as RecordSet;
}

export function createCompiledRecordTable(
	sources: ReadonlyArray<CompiledRecordSource>,
): CompiledRecordTable {
	const known: Record<string, Map<string, Known[]>> = {};
	const counts = sources.map(({ sets }, module) =>
		Object.fromEntries(
			Object.entries(compiledRecordLists(sets)).map(([list, records]) => {
				const names = (known[list] ??= new Map());
				records.forEach((record, at) => {
					const parts = compiledRecordParts(record);
					const shape = JSON.parse(parts.join('')) as Fields;
					const name = nameOf(record);
					let same = names.get(name);
					if (!same) names.set(name, (same = []));
					same.push({
						module,
						at,
						...(typeof record.index === 'number' ? { index: record.index } : {}),
						fields: Object.keys(shape).map((field) => [
							field,
							compiledRecordParts({ [field]: record[field] }),
						]),
						ids: compiledIds(record),
					});
				});
				return [list, records.length];
			}),
		),
	);
	const table: KnownRecords = { keys: sources.map(({ key }) => key), counts, known };
	return { encode: (type, payload, paths) => encodeCompiledRecords(type, payload, table, paths) };
}

// The record's own ids that carry an instance path once a page serves it, each marked host or graph.
function compiledIds(record: Fields): Known['ids'] {
	return Object.keys(record).flatMap((field) => {
		const value = [record[field]].flat()[0];
		if (typeof value !== 'string') return [];
		const mark = compiledRecordParts({ [field]: value })[1];
		return mark ? [[field, mark === '1', value] as const] : [];
	});
}

const prefixOf = (served: unknown, local: string): string | undefined => {
	const value: unknown = Array.isArray(served) ? served[0] : served;
	return typeof value === 'string' && value.endsWith(local)
		? value.slice(0, value.length - local.length)
		: undefined;
};

const escaped = (path: string) =>
	/^[\w:.%=;[\]()-]*$/.test(path) ? path : JSON.stringify(path).slice(1, -1);

/** A served record with each field's JSON kept, since one record is held against several compiled ones. */
type Served = {
	readonly record: Fields;
	readonly names: readonly string[];
	readonly texts: Record<string, string>;
};

const textOf = ({ record, texts }: Served, field: string) =>
	(texts[field] ??= JSON.stringify({ [field]: record[field] }));

/** The record as this compiled one plus what differs, or nothing when that takes `limit` characters or more. */
function matchKnown(served: Served, known: Known, limit: number): Match | undefined {
	const { record, names } = served;
	let host = '';
	const graphs = new Set<string>();
	let hosted = false;
	for (const [field, isHost, local] of known.ids) {
		const prefix = prefixOf(record[field], local);
		if (prefix === undefined) continue;
		if (!isHost) graphs.add(prefix);
		else if (!hosted) {
			host = prefix;
			hosted = true;
		}
	}
	if (graphs.size === 0) graphs.add('');
	let best: Match | undefined;
	for (const graph of graphs) {
		const differs: Record<string, unknown> = {};
		const own = new Set<string>();
		const hostText = escaped(host);
		const graphText = escaped(graph);
		const most = best?.size ?? limit;
		let size = 0;
		for (const [field, parts] of known.fields) {
			own.add(field);
			const value = textOf(served, field);
			if (value === '{}') {
				size = most;
				break;
			}
			let text = parts[0]!;
			for (let at = 1; at < parts.length; at += 2)
				text += (parts[at] === '1' ? hostText : graphText) + parts[at + 1]!;
			if (text === value) continue;
			differs[field] = record[field];
			size += field === 'index' ? 1 : value.length;
			if (size >= most) break;
		}
		if (size >= most) continue;
		for (const field of names)
			if (!own.has(field) && record[field] !== undefined) {
				differs[field] = record[field];
				if (field !== 'armRecords') size += textOf(served, field).length;
			}
		if (size < most) best = { known, host, graph, differs, size };
	}
	return best;
}

/**
 * The payload with every record its route's browser code holds served as a reference to it: `fillCompiledRecords`
 * gives the text back, reading the paths the payload's `instancePaths` lists. A record no compiled one fits is served as it is, so what comes back is always what went in.
 */
function encodeCompiledRecords<T extends object>(
	type: RuntimePayloadType,
	payload: T,
	table: KnownRecords,
	paths: InstancePathTable,
): T {
	const used = new Set<number>();
	const pathIndex = (path: string) => {
		if (!path) return -1;
		let at = paths.get(path);
		if (at === undefined) paths.set(path, (at = paths.size));
		return at;
	};
	// Entries keep the module and place apart until every module the page uses is known.
	const streams: Array<{
		readonly list: string;
		readonly entries: Array<CompiledRecordEntry | Match>;
	}> = [];
	const refer = (set: RecordSet, names: ReadonlyArray<string>, nested: boolean): RecordSet => {
		const lists: Record<string, ReadonlyArray<CompiledRecordEntry>> = {};
		const rest: Record<string, unknown> = { ...set };
		for (const list of names) {
			const records = set[list] as ReadonlyArray<Fields> | undefined;
			const known = table.known[list];
			if (!Array.isArray(records) || records.length === 0 || !known) continue;
			let last: Known | undefined;
			let found = false;
			const entries = records.map((served): CompiledRecordEntry | Match => {
				const { strategy, ...unnamed } = served as Fields & { readonly strategy?: unknown };
				const record =
					list === 'locators' && !nested && strategy === 'dom-order' ? unnamed : served;
				const held = { record, names: Object.keys(record), texts: {} };
				const candidates = known.get(nameOf(record)) ?? [];
				const next =
					last &&
					candidates.find(
						({ module, at }) => module === last!.module && at === last!.at + 1,
					);
				let best = next && matchKnown(held, next, Infinity);
				for (const candidate of candidates) {
					if (best?.size === 0) break;
					if (candidate !== next)
						best = matchKnown(held, candidate, best?.size ?? Infinity) ?? best;
				}
				const arms = served.armRecords as RecordSet | ReadonlyArray<RecordSet> | undefined;
				if (!best || (best.size > 40 && best.size >= JSON.stringify(record).length))
					return [served];
				if (arms)
					best.differs.armRecords = Array.isArray(arms)
						? arms.map((arm: RecordSet) =>
								refer(arm, PROTOCOL_COMPILED_ARM_LISTS, true),
							)
						: refer(arms as RecordSet, PROTOCOL_COMPILED_ARM_LISTS, true);
				last = best.known;
				used.add(last.module);
				found = true;
				return best;
			});
			if (!found) continue;
			streams.push({ list, entries });
			lists[list] = entries as ReadonlyArray<CompiledRecordEntry>;
			delete rest[list];
		}
		return Object.keys(lists).length ? { ...rest, compiled: { lists } } : set;
	};
	const encoded = refer(
		payload as RecordSet,
		PROTOCOL_COMPILED_LISTS[type],
		false,
	) as RecordSet & {
		compiled?: CompiledRecordRefs;
	};
	if (streams.length === 0) return payload;
	const modules = [...used].sort((left, right) => left - right);
	const starts = new Map<string, number>();
	for (const list of new Set(streams.map((stream) => stream.list))) {
		let start = 0;
		for (const module of modules) {
			starts.set(`${module} ${list}`, start);
			start += table.counts[module]![list] ?? 0;
		}
	}
	for (const { list, entries } of streams) placed(list, entries, starts, pathIndex);
	return {
		...encoded,
		compiled: {
			keys: modules.map((module) => table.keys[module]!),
			lists: encoded.compiled!.lists,
		},
	} as T;
}

// Rewrites one list's matches, in place, as the steps from each record to the next.
function placed(
	list: string,
	entries: Array<CompiledRecordEntry | Match>,
	starts: ReadonlyMap<string, number>,
	pathIndex: (path: string) => number,
): void {
	const out: CompiledRecordEntry[] = [];
	let at = -1;
	let [host, graph] = ['', ''];
	let shift = 0;
	for (const entry of entries) {
		if (Array.isArray(entry)) {
			out.push(entry as CompiledRecordEntry);
			continue;
		}
		const { known, differs, ...paths } = entry as Match;
		const next = starts.get(`${known.module} ${list}`)! + known.at;
		if (known.index !== undefined) {
			const index = (differs.index as number | undefined) ?? known.index;
			if (index - known.index === shift) delete differs.index;
			else {
				shift = index - known.index;
				differs.index = index;
			}
		}
		const fields = Object.keys(differs);
		const more =
			fields.length === 0
				? undefined
				: fields.length === 1 && 'index' in differs
					? (differs.index as number)
					: differs;
		if (
			next === at + 1 &&
			paths.host === host &&
			paths.graph === graph &&
			typeof more !== 'number'
		) {
			if (more) out.push(more);
			else if (typeof out.at(-1) === 'number') (out[out.length - 1] as number)++;
			else out.push(1);
		} else
			out.push([
				next - at,
				pathIndex(paths.host),
				pathIndex(paths.graph),
				...((more === undefined ? [] : [more]) as [] | [NonNullable<typeof more>]),
			]);
		at = next;
		({ host, graph } = paths);
	}
	entries.splice(0, entries.length, ...out);
}
