import type { RuntimeGraph } from '@markless/runtime';
import { marklessElementAt, pageNodes } from '../resume-anchor-census.ts';
import { protocolRowSegment } from '../../../serializer/src/protocol/instance-path.ts';
import {
	findRepeatItemByKey,
	itemCopy,
	readKeyedRepeatCollection,
	type RowScopedRepeat,
	wireKeyedRepeats,
} from '../resume-keyed-repeats.ts';
import type {
	ResumeDomElement,
	ResumeDomNode,
	ResumeKeyedRepeatRecord,
	ResumeRepeatRowHook,
} from '../resume-types.ts';
import type { SsrDataRow } from '../ssr-data/renderer.ts';

// `rowCollection` reads a nested list written as an expression, once its module and reader have loaded.
type WireInput = Parameters<typeof wireKeyedRepeats>[0] & {
	readonly rowCollection?: Awaited<ReturnType<RowCollections>>;
};
// `locals` answers the items of the rows enclosing an instance, for its row handlers;
// `rowOuter` the enclosing row, by its authored repeat id, for what its rows show;
// `servedOuter` that row as the instance's first rows show it.
export type NestedRecord = RowScopedRepeat & {
	readonly locals?: () => object;
	readonly authoredId?: string;
	readonly rowOuter?: () => SsrDataRow;
	readonly servedOuter?: unknown;
};
type Scoped = { readonly graphNodeId: string; readonly path?: ReadonlyArray<string> };
type RowCollections = typeof import('./nested-row-collection.ts').nestedRowCollections;
// False in a client build no module of which reads a nested list from an expression, so this module ships as it did before them.
declare const __MARKLESS_ROW_COLLECTIONS__: boolean;

/**
 * Keyed repeats written inside another repeat's rows. Every enclosing row wires its
 * own instance of a nested record: the record, reading its collection through that
 * row's item wherever the enclosing collection has moved it. An instance subscribes
 * at the outermost collection, since a reorder moves the path its rows live at, and
 * stands still while its enclosing item is out of the collection.
 */
export function wireNestedRepeats(
	input: WireInput,
	rowComponentHost?: Parameters<typeof wireKeyedRepeats>[1],
): void | Promise<void> {
	const repeats = input.view.keyedRepeats ?? [],
		nested = new Map<string, ResumeKeyedRepeatRecord[]>();
	// A nested list worked out from an expression per enclosing row loads its reader before any row wires.
	if (
		(typeof __MARKLESS_ROW_COLLECTIONS__ === 'undefined' || __MARKLESS_ROW_COLLECTIONS__) &&
		!input.rowCollection &&
		[...(input.pageRepeats ?? []), ...repeats].some((repeat) => repeat.enclosingRow?.collection)
	)
		return (globalThis as unknown as { readonly __marklessNestedRowCollections: RowCollections })
			.__marklessNestedRowCollections(input, rowComponentHost)
			.then((rowCollection) => wireNestedRepeats({ ...input, rowCollection }, rowComponentHost));
	// An arm wires its lists one at a time: the lists nested in their rows are found among the page's.
	for (const repeat of new Map([...(input.pageRepeats ?? []), ...repeats].map((each) => [each.id, each])).values()) {
		const at = repeat.enclosingRow;
		if (!at) continue;
		const enclosingId = (at.prefix ?? '') + at.repeatId;
		nested.set(enclosingId, [...(nested.get(enclosingId) ?? []), repeat]);
	}
	const wired = new WeakMap<ResumeKeyedRepeatRecord, Map<unknown, () => void>>(),
		// Instances whose parent sits in an arm of the row's @if, rewired whenever the row's arms change.
		armWired = new WeakMap<ResumeKeyedRepeatRecord, Map<unknown, () => void>>(),
		roots = new WeakMap<ResumeKeyedRepeatRecord, Scoped>(),
		// Instances wired with the page whose @if arm events wait for row code; the first gesture waits with them.
		settling: Array<Promise<unknown>> = [];
	let serial = 0;
	const rowsOf = (
		byEnclosing: WeakMap<ResumeKeyedRepeatRecord, Map<unknown, () => void>>,
		enclosing: ResumeKeyedRepeatRecord,
	) => {
		let rows = byEnclosing.get(enclosing);
		if (!rows) {
			const own = (rows = new Map());
			byEnclosing.set(enclosing, own);
			input.storeContainerSubscription(() => {
				for (const release of own.values()) release();
			});
		}
		return rows;
	};
	const onRow: ResumeRepeatRowHook = (enclosing, rowRoot, rowKey, armHost, armsOnly, built) => {
		const records = nested.get(enclosing.id);
		if (!records) return;
		const wireRows = (
			rows: Map<unknown, () => void>,
			parentOf: (record: ResumeKeyedRepeatRecord) => ResumeDomElement | undefined,
		) => {
			// A rebuilt row's new root, or a flipped arm, replaces the instances it carried.
			rows.get(rowKey)?.();
			const releases: Array<() => void> = [];
			for (const record of records) {
				const parent = parentOf(record);
				if (!parent) continue;
				const item = () => findRepeatItemByKey(input.graph, enclosing, rowKey);
				const instance = nestedInstance(
					input.graph,
					record,
					enclosing,
					rowKey,
					item,
					standsBare(rowRoot, record) ? offsetsIn(parent, rowRoot.childNodes, record) : undefined,
				);
				const root = record.enclosingRow!.itemPath
					? (roots.get(enclosing) ?? {
							graphNodeId: enclosing.collectionGraphNodeId ?? '',
							path: enclosing.collectionPath,
						})
					: undefined;
				if (root) roots.set(instance, root);
				const wiring = wireKeyedRepeats(
					{
						...input,
						graph:
							(typeof __MARKLESS_ROW_COLLECTIONS__ === 'undefined' || __MARKLESS_ROW_COLLECTIONS__) &&
							input.rowCollection &&
							record.enclosingRow!.collection
								? input.rowCollection(enclosing, record, item)
								: instanceGraph(input.graph, root, () => item() === undefined, ++serial),
						view: { ...input.view, keyedRepeats: [instance] },
						elementsByHostId: new Map([[instance.parentHostNodeId, parent]]),
						storeContainerSubscription: (release) => releases.push(release),
						...(built && { built }),
					},
					rowComponentHost,
					onRow,
				);
				if (wiring) settling.push(wiring.catch(() => undefined));
			}
			rows.set(rowKey, () => {
				for (const release of releases.splice(0)) release();
			});
		};
		if (!armsOnly)
			wireRows(rowsOf(wired, enclosing), (record) =>
				record.enclosingRow!.arm
					? undefined
					: standsBare(rowRoot, record)
						? (rowRoot.childNodes[0] as ResumeDomElement | undefined)?.parentElement ?? undefined
						: marklessElementAt(rowRoot, record.enclosingRow!.parentHostPath),
			);
		wireRows(rowsOf(armWired, enclosing), (record) =>
			record.enclosingRow!.arm
				? armHost?.({
						hostPath: record.enclosingRow!.parentHostPath,
						arm: record.enclosingRow!.arm,
						eventName: '',
						symbolIds: [],
					})
				: undefined,
		);
	};
	const topLevel = repeats.filter((repeat) => !repeat.enclosingRow);
	const settled = () =>
		settling.length ? Promise.all(settling.splice(0)).then(() => undefined) : undefined;
	const top = wireKeyedRepeats(
		{ ...input, view: { ...input.view, keyedRepeats: topLevel } },
		rowComponentHost,
		onRow,
	);
	return top ? top.then(settled) : settled();
}

type Row = Parameters<ResumeRepeatRowHook>[1];
type Offsets = Pick<ResumeKeyedRepeatRecord, 'rowStartOffset' | 'rowEndOffset'>;

// The list stands straight in a row that has no element, so it shares its parent with the other rows' lists.
const standsBare = (row: Row, record: ResumeKeyedRepeatRecord): row is Exclude<Row, ResumeDomElement> =>
	!('nodeType' in row) && !record.enclosingRow!.arm && record.enclosingRow!.parentHostPath.length === 0;

// The record counts the elements beside the list inside its row; the parent holds the other rows' too.
function offsetsIn(
	parent: ResumeDomElement,
	row: ReadonlyArray<ResumeDomNode>,
	record: ResumeKeyedRepeatRecord,
): Offsets {
	const nodes = pageNodes<ResumeDomNode>(parent),
		start = nodes.indexOf(row[0]!);
	const elements = (from: number, to?: number) =>
		nodes.slice(from, to).filter((node) => node.nodeType === 1).length;
	return record.rowEndOffset === undefined
		? { rowStartOffset: elements(0, start) + (record.rowStartOffset ?? 0) }
		: { rowEndOffset: elements(start + row.length) + record.rowEndOffset };
}

function nestedInstance(
	graph: RuntimeGraph,
	record: ResumeKeyedRepeatRecord,
	enclosing: NestedRecord,
	rowKey: unknown,
	item: () => unknown,
	offsets?: Offsets,
): NestedRecord {
	const { enclosingRow, ...own } = record;
	const enclosingId = enclosingRow?.repeatId ?? enclosing.id,
		prefix = enclosingRow?.prefix ?? '';
	const rowOuter = (): SsrDataRow => ({
		repeatId: enclosingId,
		repeatKey: rowKey,
		repeatItem: item(),
		repeatIndex: readKeyedRepeatCollection(graph, enclosing).indexOf(item()),
		repeatOuter: enclosing.rowOuter?.(),
	});
	const instance: NestedRecord = {
		...own,
		...offsets,
		rowPath: (enclosing.rowPath ?? '') + protocolRowSegment(rowKey),
		locals: () => ({ ...enclosing.locals?.(), [enclosing.itemName]: item() }),
		authoredId: record.id.slice(prefix.length),
		rowOuter,
		...(record.readsOuterRow && { servedOuter: itemCopy(rowOuter()) }),
	};
	const itemPath = enclosingRow?.itemPath;
	if (!itemPath) return instance;
	return Object.defineProperties(instance, {
		collectionGraphNodeId: { value: enclosing.collectionGraphNodeId, enumerable: true },
		collectionPath: {
			enumerable: true,
			get: () => [
				...enclosing.collectionPath,
				String(readKeyedRepeatCollection(graph, enclosing).indexOf(item())),
				...itemPath,
			],
		},
	});
}

// The instance's own collection reads subscribe at the outermost collection and hold
// while its enclosing item is gone; its ids stay apart from its sibling instances'.
function instanceGraph(
	graph: RuntimeGraph,
	root: Scoped | undefined,
	gone: () => boolean,
	serial: number,
): RuntimeGraph {
	const own = (entry: Scoped) => root !== undefined && entry.graphNodeId === root.graphNodeId;
	return {
		...graph,
		subscribe: (subscription) =>
			graph.subscribe({
				...subscription,
				id: `${subscription.id}@${serial}`,
				...(own(subscription)
					? { path: root!.path, run: (value) => (gone() ? undefined : subscription.run(value)) }
					: {}),
			}),
		...(graph.subscribeWrite
			? {
					subscribeWrite: (observer) =>
						graph.subscribeWrite!(
							own(observer)
								? { ...observer, path: root!.path, run: () => gone() || observer.run() }
								: observer,
						),
				}
			: {}),
	};
}
