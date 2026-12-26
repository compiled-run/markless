import type { RuntimePayloadType } from '../protocol/client.ts';
import type { ProtocolInstancePaths } from '../protocol.ts';

/**
 * The lists a page may serve as references to the records its components were compiled to. Cells and top-level
 * events are not among them: code that runs before the page's own module reads those from the served text.
 */
export const PROTOCOL_COMPILED_LISTS = {
	'markless/state': ['computed', 'sharedDefinitions'],
	'markless/view': [
		'locators',
		'domUpdates',
		'behaviors',
		'elementHandles',
		'keyedRepeats',
		'branches',
		'asyncBoundaries',
	],
} as const satisfies Record<RuntimePayloadType, ReadonlyArray<string>>;
/** An arm's own record set, which nothing reads before the page's module. */
export const PROTOCOL_COMPILED_ARM_LISTS = [
	...PROTOCOL_COMPILED_LISTS['markless/view'],
	'events',
] as const;

type Record_ = Readonly<Record<string, unknown>>;
export type RecordSet = Readonly<Record<string, unknown>>;

/** A module's compiled records, by the content hash the page names them under. */
export type CompiledRecordSource = {
	readonly key: string;
	readonly sets: ReadonlyArray<RecordSet>;
};

/** Where a record stands: `[records after the last one, host path, graph path, element index or fields that differ]`. */
export type CompiledRecordEntry =
	| number
	| Record_
	| readonly [record: Record_]
	| readonly [step: number, host: number, graph: number, differs?: number | Record_];

export type CompiledRecordRefs = {
	readonly keys: ReadonlyArray<string>;
	readonly lists: Readonly<Record<string, ReadonlyArray<CompiledRecordEntry>>>;
};

const HOST_MARK = '\u0001';
const GRAPH_MARK = '\u0002';

// Made on first use: a page imports this module before it knows whether its payload refers to anything.
let marks: ReadonlyMap<string, string> | undefined;
const idMarks = () =>
	(marks ??= new Map([
		...['hostNodeId', 'parentHostNodeId', 'ownerHostNodeId'].map(
			(key) => [key, HOST_MARK] as const,
		),
		...[
			'id',
			'graphNodeId',
			'graphNodeIds',
			'collectionGraphNodeId',
			'runnerGraphNodeId',
			'handleId',
			'symbolId',
			'symbolIds',
			'deriveSymbolId',
			'updateSymbolId',
			'runnerSymbolId',
		].map((key) => [key, GRAPH_MARK] as const),
	]));

/** A module's records by list, each arm's own beside them, in the one order both sides count them in. */
export function compiledRecordLists(sets: ReadonlyArray<RecordSet>): Record<string, Record_[]> {
	const lists: Record<string, Record_[]> = {};
	const take = (set: RecordSet) => {
		for (const name of [
			...PROTOCOL_COMPILED_LISTS['markless/state'],
			...PROTOCOL_COMPILED_ARM_LISTS,
		])
			for (const record of (set[name] as ReadonlyArray<Record_> | undefined) ?? []) {
				(lists[name] ??= []).push(record);
				for (const arm of [record.armRecords].flat()) if (arm) take(arm as RecordSet);
			}
	};
	for (const set of sets) take(set);
	return lists;
}

/** A compiled record's JSON cut where an instance path goes: text, then a mark and text in turn. */
export function compiledRecordParts(record: Record_): readonly string[] {
	const text = JSON.stringify(record, function (this: Record_, key, value) {
		if (key === 'armRecords') return undefined;
		// A page serves no authored source text for a read, and no strategy for a locator.
		if (key === 'source' && 'graphNodeId' in this && 'path' in this) return undefined;
		if (key === 'strategy' && 'hostNodeId' in this) return undefined;
		const mark = idMarks().get(key);
		if (!mark) return value as unknown;
		if (typeof value === 'string') return mark + value;
		return Array.isArray(value)
			? value.map((id) => (typeof id === 'string' ? mark + id : id))
			: value;
	});
	const parts: string[] = [];
	let from = 0;
	// Every escape is read whole, so an authored backslash before `u0001` starts no mark.
	for (const { 1: mark, index } of text.matchAll(/\\(?:u000([12])|.)/g))
		if (mark) {
			parts.push(text.slice(from, index), mark);
			from = index + 6;
		}
	return [...parts, text.slice(from)];
}

/** One record's JSON: later fields win, so what differs follows the compiled text. */
export function compiledRecordText(
	parts: readonly string[],
	host: string,
	graph: string,
	differs?: Record_,
): string {
	let text = parts[0]!;
	for (let at = 1; at < parts.length; at += 2)
		text += (parts[at] === '1' ? host : graph) + parts[at + 1]!;
	const more = differs && JSON.stringify(differs);
	return more && more !== '{}' ? `${text.slice(0, -1)},${more.slice(1)}` : text;
}

/**
 * The full text of a payload script served with references. `find` answers a module's compiled records; without
 * them the page's code belongs to another build, which the thrown error names.
 */
export function fillCompiledRecords(
	text: string,
	find: (key: string) => ReadonlyArray<RecordSet> | undefined,
): string {
	const payload = JSON.parse(text) as Record<string, unknown> & {
		compiled?: CompiledRecordRefs;
		instancePaths?: ProtocolInstancePaths;
	};
	if (!payload?.compiled) return text;
	const { keys } = payload.compiled;
	const served = payload.instancePaths ?? [];
	const modules = keys.map((key) => {
		const sets = find(key);
		if (!sets)
			throw new Error(
				`MARKLESS_COMPILED_RECORDS_MISSING: this page refers to compiled records ${key}, which its code does not hold.`,
			);
		return compiledRecordLists(sets);
	});
	const records: Record<string, Array<readonly [Record_, (readonly string[])?]>> = {};
	const names: string[] = [];
	const name = (at: number): string => {
		const entry = served[at]!;
		return (names[at] ??= typeof entry === 'string' ? entry : name(entry[0]) + entry[1]);
	};
	const path = (at: number) => (at < 0 ? '' : JSON.stringify(name(at)).slice(1, -1));
	const fill = (
		set: RecordSet & { readonly compiled?: CompiledRecordRefs },
		nested = false,
	): string => {
		const { compiled, ...rest } = set;
		const text = JSON.stringify(rest);
		if (!compiled) return text;
		let lists = '';
		for (const [list, entries] of Object.entries(compiled.lists)) {
			const known = (records[list] ??= modules.flatMap((module) =>
				(module[list] ?? []).map((record) => [record] as const),
			)) as Array<[Record_, (readonly string[])?]>;
			let at = -1;
			let host = '';
			let graph = '';
			let shift = 0;
			const out: string[] = [];
			const push = (given?: number | Record_) => {
				const slot = known[at]!;
				const own = slot[0].index as number;
				let differs = typeof given === 'object' ? given : undefined;
				const moved =
					typeof given === 'number' ? given : (given?.index as number | undefined);
				if (typeof own === 'number' && moved !== undefined) shift = moved - own;
				if (typeof own === 'number' && shift) differs = { ...differs, index: own + shift };
				if (list === 'locators' && !nested) differs = { ...differs, strategy: 'dom-order' };
				const { armRecords, ...others } = differs ?? {};
				const text = compiledRecordText(
					(slot[1] ??= compiledRecordParts(slot[0])),
					host,
					graph,
					others,
				);
				const arms = armRecords as RecordSet | ReadonlyArray<RecordSet> | undefined;
				out.push(
					arms
						? `${text.slice(0, -1)},"armRecords":${Array.isArray(arms) ? `[${arms.map((arm) => fill(arm, true)).join()}]` : fill(arms as RecordSet, true)}}`
						: text,
				);
			};
			for (const entry of entries)
				if (typeof entry === 'number')
					for (let left = entry; left > 0; left--) {
						at++;
						push();
					}
				else if (!Array.isArray(entry)) {
					at++;
					push(entry as Record_);
				} else if (entry.length === 1) out.push(JSON.stringify(entry[0]));
				else {
					at += entry[0] as number;
					host = path(entry[1] as number);
					graph = path(entry[2] as number);
					push(entry[3] as number | Record_ | undefined);
				}
			lists += `${text.length + lists.length > 2 ? ',' : ''}${JSON.stringify(list)}:[${out.join()}]`;
		}
		return `${text.slice(0, -1)}${lists}}`;
	};
	// The filled text goes back into a script element.
	return fill(payload).replace(/<(?=[/!])/g, '\\u003C');
}
