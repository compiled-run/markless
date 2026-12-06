import type { RuntimeGraph } from '@markless/runtime';
import { marklessElementAt } from '../resume-anchor-census.ts';
import { protocolRowSegment } from '../../../serializer/src/protocol-instance-path.ts';
import {
	findRepeatItemByKey,
	readKeyedRepeatCollection,
	type RowScopedRepeat,
	wireKeyedRepeats,
} from '../resume-keyed-repeats.ts';
import type {
	ResumeDomElement,
	ResumeKeyedRepeatRecord,
	ResumeRepeatRowHook,
} from '../resume-types.ts';

type WireInput = Parameters<typeof wireKeyedRepeats>[0];
type RowMintLoader = (
	...load: unknown[]
) => Promise<{ readonly slotReader?: (repeat: ResumeKeyedRepeatRecord, graph: RuntimeGraph) => unknown }>;
// `locals` answers the items of the rows enclosing an instance, for its row handlers;
// `rowOuter` the enclosing row, by its authored repeat id, for its row slots.
type NestedRecord = RowScopedRepeat & {
	readonly locals?: () => object;
	readonly authoredId?: string;
	readonly rowOuter?: () => RowOuter;
};
type RowOuter = {
	readonly repeatId: string;
	readonly repeatItem: unknown;
	readonly repeatIndex: number;
	readonly repeatOuter: RowOuter | undefined;
};
type Scoped = { readonly graphNodeId: string; readonly path?: ReadonlyArray<string> };
type RowCollectionReader = (source: string, item: unknown, index: number) => unknown;
// A collection the reader answers per enclosing row, read as one graph node the instance alone knows.
type DerivedCollection = {
	readonly graphNodeId: string;
	readonly value: () => unknown;
	readonly sources: ReadonlyArray<Scoped>;
};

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
			let live = true;
			for (const record of records) {
				const parent = parentOf(record);
				if (!parent) continue;
				const item = () => findRepeatItemByKey(input.graph, enclosing, rowKey);
				const outer: Scoped = roots.get(enclosing) ?? {
					graphNodeId: enclosing.collectionGraphNodeId ?? '',
					path: enclosing.collectionPath,
				};
				const collection = record.enclosingRow!.collection;
				const wire = (read?: RowCollectionReader) => {
					if (!live) return;
					const derived: DerivedCollection | undefined =
						read && collection
							? {
									graphNodeId: `${record.id}@row:${++serial}`,
									value: () =>
										read(
											collection.source,
											item(),
											readKeyedRepeatCollection(input.graph, enclosing).indexOf(item()),
										),
									sources: [outer, ...(collection.reads ?? [])],
								}
							: undefined;
					const instance = nestedInstance(input.graph, record, enclosing, rowKey, item, derived);
					const root = record.enclosingRow!.itemPath ? outer : undefined;
					if (root) roots.set(instance, root);
					const wiring = wireKeyedRepeats(
						{
							...input,
							graph: instanceGraph(input.graph, root, () => item() === undefined, ++serial, derived),
							view: { ...input.view, keyedRepeats: [instance] },
							elementsByHostId: new Map([[instance.parentHostNodeId, parent]]),
							storeContainerSubscription: (release) => releases.push(release),
							...(built && { built }),
						},
						rowComponentHost,
						onRow,
					);
					if (wiring) settling.push(wiring.catch(() => undefined));
				};
				if (collection)
					settling.push(collectionReader(enclosing, collection.componentName).then(wire).catch(() => undefined));
				else wire();
			}
			rows.set(rowKey, () => {
				live = false;
				for (const release of releases.splice(0)) release();
			});
		};
		if (!armsOnly)
			wireRows(rowsOf(wired, enclosing), (record) =>
				record.enclosingRow!.arm
					? undefined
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
	// The owning component's render-data reader answers a collection written as an expression, in the enclosing row's scope.
	const collectionReader = (enclosing: NestedRecord, componentName: string) =>
		(globalThis as unknown as { readonly __marklessRowMint: RowMintLoader })
			.__marklessRowMint(input.renderData, input.graph, rowComponentHost)
			.then(async ({ slotReader }) => {
				if (!slotReader) throw new Error(`MARKLESS_REPEAT_ROW_SLOT_READER_MISSING: ${enclosing.id}`);
				return (await slotReader({ ...enclosing, rowTemplate: { html: '', componentName } }, input.graph)) as RowCollectionReader;
			});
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

function nestedInstance(
	graph: RuntimeGraph,
	record: ResumeKeyedRepeatRecord,
	enclosing: NestedRecord,
	rowKey: unknown,
	item: () => unknown,
	derived?: DerivedCollection,
): NestedRecord {
	const { enclosingRow, ...own } = record;
	const enclosingId = enclosingRow?.repeatId ?? enclosing.id,
		prefix = enclosingRow?.prefix ?? '';
	const instance: NestedRecord = {
		...own,
		rowPath: (enclosing.rowPath ?? '') + protocolRowSegment(rowKey),
		locals: () => ({ ...enclosing.locals?.(), [enclosing.itemName]: item() }),
		authoredId: record.id.slice(prefix.length),
		rowOuter: () => ({
			repeatId: enclosingId,
			repeatItem: item(),
			repeatIndex: readKeyedRepeatCollection(graph, enclosing).indexOf(item()),
			repeatOuter: enclosing.rowOuter?.(),
		}),
	};
	if (derived) return { ...instance, collectionGraphNodeId: derived.graphNodeId, collectionPath: [] };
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
	derived?: DerivedCollection,
): RuntimeGraph {
	const own = (entry: Scoped) => root !== undefined && entry.graphNodeId === root.graphNodeId;
	if (derived) return derivedGraph(graph, derived, gone, serial);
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

// The derived collection moves when the enclosing item, or any node its expression reads, is written.
function derivedGraph(
	graph: RuntimeGraph,
	derived: DerivedCollection,
	gone: () => boolean,
	serial: number,
): RuntimeGraph {
	const mine = (entry: Scoped) => entry.graphNodeId === derived.graphNodeId;
	const eachSource = (subscribe: (source: Scoped, at: number) => () => void) => {
		const releases = derived.sources.map(subscribe);
		return () => {
			for (const release of releases) release();
		};
	};
	return {
		...graph,
		read: (graphNodeId, path = []) => {
			if (graphNodeId !== derived.graphNodeId) return graph.read(graphNodeId, path);
			let value = derived.value();
			for (const key of path) value = (value as Record<string, unknown> | null | undefined)?.[key];
			return value;
		},
		subscribe: (subscription) =>
			mine(subscription)
				? eachSource((source, at) =>
						graph.subscribe({
							...subscription,
							id: `${subscription.id}@${serial}:${at}`,
							graphNodeId: source.graphNodeId,
							...(source.path ? { path: source.path } : {}),
							run: () => (gone() ? undefined : subscription.run(derived.value())),
						}),
					)
				: graph.subscribe({ ...subscription, id: `${subscription.id}@${serial}` }),
		...(graph.subscribeWrite
			? {
					subscribeWrite: (observer) =>
						mine(observer)
							? eachSource((source) =>
									graph.subscribeWrite!({
										...observer,
										graphNodeId: source.graphNodeId,
										...(source.path ? { path: source.path } : {}),
										run: () => gone() || observer.run(),
									}),
								)
							: graph.subscribeWrite!(observer),
				}
			: {}),
	};
}
