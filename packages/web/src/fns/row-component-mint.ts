import { markupNodes, type MarkupParent } from '../markup-nodes.ts';
import type { ProtocolStatePayload, ProtocolViewPayload } from '@markless/serializer';
import type { RuntimeGraph } from '@markless/runtime';
import type { SerializedGraphPayload } from '../../../serializer/src/value-decode-client.ts';
import type { PrerenderDataSurface, PrerenderRead, PrerenderRenderData } from '../prerender/evaluator.ts';
import {
	marklessIsThenable,
	marklessThen,
	marklessWalk,
	type Awaitable,
} from '../ssr-data/awaitable.ts';
import type { ArmRegistrationDeps } from '../resume-commit-arm.ts';
import { isUncountedComment, marklessElementAt } from '../resume-anchor-census.ts';
import { spliceCensus } from '../resume-census.ts';
import {
	ownerComposer,
	ownerPlacedBy,
	ownerProp,
	ownerProps,
	ownerReboundSymbolId,
	withOwnerComputeds,
	type OwnerPlacedBy,
} from '../prerender/owner-props.ts';
import { marklessOwningSurface, type OwningSurfaceReach } from '../prerender/owning-surface.ts';
import { marklessSsrRowQualifiedView } from './row-qualified-view.ts';
import {
	marklessDomUpdateSymbolId,
	marklessReboundSymbolId,
} from './bound-symbol.ts';
import { itemCopy, readKeyedRepeatCollection } from '../resume-keyed-repeats.ts';
import type { NestedRecord } from './nested-repeats.ts';
import type { SsrDataRow } from '../ssr-data/renderer.ts';
import {
	focusPath,
	mintRow as mintTemplateRow,
	mintRowNodes,
	nodeAtPath,
	patchRow,
	refocus,
	renderEmptyArm,
	servedEmptyArm,
	shownRowGraph,
	slotValue,
	writeAttribute,
	type RowMintGraph,
	type RowRangeWrap,
} from './row-mint.ts';
import { rowRangeNodes, wrapRowRange } from './served-row-ranges.ts';
import { marklessRowSlotReader, type RowSlotReader } from './row-slot-mint.ts';
import {
	PROTOCOL_PAGE_SPACE_ID_PREFIXES,
	PROTOCOL_PROPS_GRAPH_NODE_ID as PROPS,
	protocolBoundSymbolBase,
} from '../../../serializer/src/protocol/constants.ts';
import { PROTOCOL_PROP_GRAPH_NODE_PREFIX as PROP } from '../../../serializer/src/protocol/prop-prefix.ts';
import type {
	ElementHandleRegistry,
	ResumeArmRegistration,
	ResumeArmBranchRecord,
	ResumeArmRecordSet,
	ResumeAsyncBoundaryRecord,
	ResumeDomComment,
	ResumeDomElement,
	ResumeDomNode,
	PaintSnapshot,
	ResumeKeyedRepeatRecord,
	ResumeRenderDataThunk,
	ResumeRowRoot,
	ResumeRuntimeInput,
} from '../resume-types.ts';

// False when no @for of the app joins its key from fields, so each joined-key branch folds away.
declare const __MARKLESS_CLOSED_ROW_LISTS__: boolean;
declare const __MARKLESS_LATE_SPREADS__: boolean;
declare const __MARKLESS_JOINED_KEYS__: boolean;
declare const __MARKLESS_WIDGETS__: boolean;
declare const __MARKLESS_ROW_PROP_VALUES__: boolean;
const rowProps = typeof __MARKLESS_ROW_PROP_VALUES__ === 'undefined' || __MARKLESS_ROW_PROP_VALUES__;

/**
 * The row a resumed client builds when the row IS a component.
 *
 * A component row has a graph, not a template: one instance per rendered row, so
 * no markup the payload could carry would finish it. The record names the edge
 * and the component instead, and this module runs the same one-edge render the
 * server ran, then registers what came back through the born-late arm registrar.
 *
 * It stands in for `fns/row-mint` on a page that has a component row - same
 * `__marklessRowMint` global, same two node-building entry points, plus the
 * async pair the repeat runtime calls around its apply. That keeps the repeat
 * runtime's own module free of every byte of this, which the shipped-byte budget
 * for a page with no component row measures.
 *
 * The page it renders against arrives per CONTAINER, from the runtime input,
 * never off the global: two page modules in one document write the same loader,
 * so a page named there would be whichever module evaluated last.
 */

/** The runtime's own registrar, handed to the loader positionally by the repeat runtime. */
export type RowComponentMintHost = {
	readonly runtimeInput: {
		readonly loadSymbol: (symbolId: string) => unknown;
		readonly state?: ProtocolStatePayload;
		readonly root?: ResumeDomElement & { __marklessArmRegistering?: Set<ResumeArmRegistration> };
	};
	readonly armRegistrationDeps: (records: ResumeArmRecordSet) => Promise<ArmRegistrationDeps>;
	readonly installArmEventType: (eventType: string) => void;
	/** The page's live host census, read to place the repeat inside a rendered widget. */
	readonly elementsByHostId?: ReadonlyMap<string, ResumeDomElement>;
	/** True once the runtime that owns the container has been disposed. */
	readonly disposed?: () => boolean;
	readonly hostSubscriptionReleases?: Map<string, ReadonlyArray<() => void>>;
	/** Told each host the page subscribes for, once a list of components runs. */
	subscribed?: (hostNodeId: string) => void;
	endInside?: (node: ResumeDomNode) => void;
};

export type MintedRow = {
	readonly rowRoot: ResumeRowRoot;
	readonly nodes: ReadonlyArray<ResumeDomNode>;
	readonly commit: () => Promise<void>;
	/** The nodes of the row this one replaced under the same key. */
	replaced?: ReadonlyArray<ResumeDomNode>;
	/** What the row was rendered from, which a write during the render leaves behind. */
	drawnFrom?: RenderedFrom;
};

/** A row built and not registered yet. */
type WaitingRow = {
	readonly row: MintedRow;
	/** What the live row it replaces shows. */
	readonly from?: RenderedFrom;
	/** Puts it in place of the live row, answering false once that row has left; absent for a row the list places itself. */
	readonly place?: () => boolean;
	/** The live row it replaces was itself never registered. */
	readonly unregistered?: boolean;
};

/** What one list built and has not committed. */
type Uncommitted = {
	/** One a key: a second write before the flush takes the place of the first one's row. */
	readonly rows: Map<unknown, WaitingRow>;
	/** What brings each kept row to its new item, written from the commit so it lands with the flush's other writes. */
	readonly kept: Map<ResumeRowRoot, { readonly from?: RenderedFrom; readonly writes: ReadonlyArray<() => void> }>;
	readonly heldNodes: Set<unknown>;
	release?: (committed: boolean) => void;
};

// Ends the subscriptions inside a node, found by element so a row that leaves looks at no other row's.
function subscriptionEnder(host: RowComponentMintHost): (node: ResumeDomNode) => void {
	const releases = host.hostSubscriptionReleases,
		elements = host.elementsByHostId,
		ids = new WeakMap<object, Set<string>>();
	host.subscribed = (hostNodeId) => {
		const element = elements?.get(hostNodeId);
		if (element) ids.set(element, (ids.get(element) ?? new Set()).add(hostNodeId));
	};
	releases?.forEach((_, hostNodeId) => host.subscribed!(hostNodeId));
	const end = (node: ResumeDomNode): void => {
		for (const hostNodeId of ids.get(node) ?? [])
			if (elements!.get(hostNodeId) === node) {
				releases!.get(hostNodeId)?.forEach((release) => release());
				releases!.delete(hostNodeId);
			}
		for (const child of (node as ResumeDomElement).childNodes ?? []) end(child);
	};
	return end;
}

export type RowComponentMintApi = {
	/** Ends every subscription inside the rows that leave; their handlers and handles stay for a dispatch still running in them. */
	readonly releaseRows: (rows: Iterable<ResumeRowRoot>, staying: ReadonlySet<ResumeRowRoot>) => void;
	readonly renderEmptyArm: typeof renderEmptyArm;
	readonly servedEmptyArm: typeof servedEmptyArm;
	/** Only on a page with a list that text follows, or that stands between two @ifs of a row. */
	readonly firstRowPlace?: ReturnType<typeof import('./text-beside-rows.ts').marklessTextBesideRows>['firstRowPlace'];
	readonly focusPath: typeof focusPath;
	readonly refocus: typeof refocus;
	readonly patchRow: typeof patchRow;
	readonly shownRowGraph: typeof shownRowGraph;
	mintRow(
		parent: ResumeDomElement,
		repeat: ResumeKeyedRepeatRecord,
		item: unknown,
		graph?: RowMintGraph,
		values?: ReadonlyArray<unknown>,
		wrapRange?: RowRangeWrap,
	): ResumeRowRoot | undefined;
	/** Answers a row's expression slots through the owning component's render-data reader. */
	slotReader(
		repeat: ResumeKeyedRepeatRecord,
		graph: RowMintGraph,
	): Awaitable<((source: string, item: unknown, index: number) => unknown) | undefined>;
	/**
	 * Renders every unserved key's row before the apply that places rows runs, and
	 * answers with the registration that has to follow attachment - a row's hosts
	 * resolve only once it is where the page census counts it. A live row whose
	 * item moved under its key is replaced in place when it shows something stale.
	 * `tries` counts the times it looked again for items written while their rows were drawn.
	 */
	rows(
		repeat: ResumeKeyedRepeatRecord,
		parent: ResumeDomElement,
		live: Map<unknown, ResumeRowRoot>,
		servedItems?: Map<unknown, readonly [unknown, number, unknown?]>,
		registerRow?: (rowRoot: ResumeRowRoot, rowKey: unknown, arms?: true, built?: true) => void,
		/** What the served rows' `propSlots` read when those rows were painted. */
		painted?: PaintedReads,
		tries?: number,
	): Awaitable<() => Promise<void>>;
};

type PaintedReads = NonNullable<PaintSnapshot['moved']['values']>;
/** What a row's `propSlots` hold, by source; a value only a closed @if arm of the row shows may not be readable and is left out. */
type RowPropValues = ReadonlyMap<string, unknown>;
/** Those values for an item, now or as `painted` had the page state. */
type RowPropReader = (item: unknown, index: number, painted?: PaintedReads) => RowPropValues;

function rowPropReader(repeat: ResumeKeyedRepeatRecord, graph: RuntimeGraph, read: RowSlotReader): RowPropReader {
	return (item, index, painted) => {
		const from: RowMintGraph = painted
			? {
					read(graphNodeId, path = []) {
						for (const [at, value] of painted)
							if (at.graphNodeId === graphNodeId && (at.path ?? []).every((step, depth) => step === path[depth]))
								return path
									.slice(at.path?.length ?? 0)
									.reduce<unknown>((held, key) => Object(held)[key], value);
						return graph.read(graphNodeId, path);
					},
				}
			: graph;
		const values = new Map<string, unknown>();
		for (const { source } of repeat.rowTemplate!.propSlots!)
			try {
				values.set(source, read(source, item, index, from));
			} catch {}
		return values;
	};
}

export function marklessRowComponentMint(
	renderData: ResumeRenderDataThunk | undefined,
	graph?: RuntimeGraph,
	host?: RowComponentMintHost,
	withoutArms?: RowWithoutArms,
): RowComponentMintApi {
	// Keyed by repeat, not by row key alone: two repeats over ONE collection are
	// asked to build in the same tick and hold the same key, and one shared map
	// hands the second repeat's row to the first.
	const prepared = new Map<string, Map<unknown, MintedRow>>();
	// The item, index and enclosing row each live row was last rendered from, per repeat.
	const renderedItems = new Map<string, Map<unknown, RenderedFrom>>();
	// A nested list has one instance per enclosing row, and two of them can hold the same key.
	const listOf = (repeat: ResumeKeyedRepeatRecord) => ((repeat as NestedRecord).rowPath ?? '') + repeat.id;
	const renderedFor = (repeat: ResumeKeyedRepeatRecord) => {
		let items = renderedItems.get(listOf(repeat));
		if (!items) renderedItems.set(listOf(repeat), (items = new Map()));
		return items;
	};
	// Per list, as its rows wait for its own commit: placed by another list's, they would be patched as the rows they replace.
	const uncommitted = new Map<Map<unknown, ResumeRowRoot>, Uncommitted>();
	const uncommittedOf = (live: Map<unknown, ResumeRowRoot>): Uncommitted => {
		let list = uncommitted.get(live);
		if (!list) uncommitted.set(live, (list = { rows: new Map(), kept: new Map(), heldNodes: new Set() }));
		return list;
	};
	// A placed row is clickable before commit registers its events; the container's listener waits on this set.
	const holdRegistering = (list: Uncommitted, rows: Iterable<MintedRow>): void => {
		const root = host?.runtimeInput.root;
		if (!root) return;
		for (const row of rows) for (const node of row.nodes) list.heldNodes.add(node);
		if (list.release) return;
		const registering = (root.__marklessArmRegistering ??= new Set());
		const nodes = list.heldNodes;
		let resolve!: (committed: boolean) => void;
		const held: ResumeArmRegistration = {
			settled: new Promise<boolean>((settle) => (resolve = settle)),
			holds: (node) => {
				for (let at = node as { readonly parentNode?: unknown } | null | undefined; at; at = at.parentNode as typeof at)
					if (nodes.has(at)) return true;
				return false;
			},
		};
		registering.add(held);
		list.release = (committed) => {
			registering.delete(held);
			resolve(committed);
		};
	};
	let surface: Awaitable<PrerenderDataSurface> | undefined;
	// The page is threaded in per container, so a record naming a component with
	// no page behind it cannot be rendered at all - and a half-built list is
	// worse than a loud refusal.
	const pageSurface = (repeat: ResumeKeyedRepeatRecord): Awaitable<PrerenderDataSurface> => {
		if (!renderData)
			throw rowComponentError(
				repeat,
				'MARKLESS_REPEAT_ROW_COMPONENT_SURFACE_MISSING',
				'names a component row, but this container was resumed with no render-data surface to render it against.',
			);
		return (surface ??= marklessThen(renderData(), (loaded) => (surface = loaded)));
	};
	// The page's render data ships in the page's own pack, so the first row build evaluates it, not the mint's load.
	void Promise.resolve(loadEvaluator()).catch(() => undefined);
	void Promise.resolve(loadInstanceScope()).catch(() => undefined);
	// Held once loaded, so a row drawn at the write waits for nothing.
	const propReaders = new WeakMap<ResumeKeyedRepeatRecord, Awaitable<RowPropReader>>();
	const propReader = (repeat: ResumeKeyedRepeatRecord): Awaitable<RowPropReader> | undefined => {
		if (!repeat.rowComponent || !repeat.rowTemplate?.propSlots || !graph || !renderData) return undefined;
		const held = propReaders.get(repeat);
		if (held) return held;
		const loading = marklessThen(marklessRowSlotReader(renderData, repeat, graph), (read) => {
			const values = rowPropReader(repeat, graph, read!);
			propReaders.set(repeat, values);
			return values;
		});
		propReaders.set(repeat, loading);
		return loading;
	};
	if (host) host.endInside ??= subscriptionEnder(host);
	const mint: RowComponentMintApi = {
		releaseRows(rows, staying) {
			for (const row of rows) if (!staying.has(row)) (row.nodeType === 1 ? [row] : rowRangeNodes(row)).forEach((node) => host?.endInside?.(node));
		},
		renderEmptyArm,
		servedEmptyArm,
		focusPath,
		patchRow,
		refocus,
		shownRowGraph,
		mintRow(parent, repeat, item, rowMintGraph, values, wrapRange) {
			if (!repeat.rowComponent)
				return mintTemplateRow(parent, repeat, item, rowMintGraph ?? graph, values, wrapRange);
			const rowKey = rowKeyOf(item, repeat),
				row = prepared.get(listOf(repeat))?.get(rowKey);
			if (row) renderedFor(repeat).set(rowKey, row.drawnFrom!);
			return row?.rowRoot;
		},
		slotReader: (repeat, rowGraph) => marklessRowSlotReader(renderData, repeat, rowGraph),
		rows(repeat, parent, live, servedItems, registerRow, painted, tries = 0) {
			// A refusal answers as a rejection, the shape every caller already has;
			// only a warm build skips the wait.
			try {
				if (rowProps) {
					const reader = propReader(repeat);
					if (marklessIsThenable(reader))
						return (reader as Promise<RowPropReader>).then(() =>
							mint.rows(repeat, parent, live, servedItems, registerRow, painted, tries),
						);
				}
				const valuesOf = rowProps ? (propReaders.get(repeat) as RowPropReader | undefined) : undefined;
				const preparedRows = new Map<unknown, MintedRow>();
				const built = new Map<unknown, WaitingRow | undefined>();
				prepared.set(listOf(repeat), preparedRows);
				const rowGraph = graph,
					rowHost = host,
					rendered = renderedFor(repeat);
				// A container with no page refuses even when nothing is due yet.
				if (repeat.rowComponent && rowGraph && rowHost && !renderData) pageSurface(repeat);
				let wrapperRead: RowSlotReader | undefined;
				const outer = outerRead(repeat);
				// Rows the list took over as it was wired replace what it knew from the last time it was shown.
				for (const [rowKey, [item, rowIndex]] of servedItems ?? []) {
					rendered.set(rowKey, [item, rowIndex, outer && (repeat as NestedRecord).servedOuter]);
					if (rowProps) rendered.get(rowKey)![3] = valuesOf?.(item, rowIndex, painted ?? []);
				}
				servedItems?.clear();
				const sameOuter = (from: RenderedFrom | undefined) => !outer || sameItem(from?.[2], outer);
				// A row that shows its index, or the row around it, is stale once that changes, even under the same item.
				const current = (item: unknown, rowIndex: number) => {
					const rowKey = rowKeyOf(item, repeat),
						from = preparedRows.get(rowKey)?.drawnFrom ?? (live.has(rowKey) ? rendered.get(rowKey) : undefined),
						handed = (live.get(rowKey) as HandedRowRoot | undefined)?.__marklessHandsBack;
					if (handed && from?.[4] !== handed) return false;
					if (rowProps && valuesOf && !sameItem(from?.[3], valuesOf(item, rowIndex))) return false;
					return (
						!!from &&
						sameItem(from[0], item) &&
						(!repeat.indexName || from[1] === rowIndex) &&
						sameOuter(from)
					);
				};
				const building =
					repeat.rowComponent &&
					rowGraph &&
					rowHost &&
					!readKeyedRepeatCollection(rowGraph, repeat).every(current)
						? marklessThen(pageSurface(repeat), (pageSurfaceValue) =>
								marklessThen(
									marklessThen(
										wrapperSlotReader(renderData, repeat, rowGraph),
										(read) => {
											wrapperRead = read;
											return enclosingWidgetsFor(
												rowGraph,
												repeat,
												parent,
												rowHost.elementsByHostId,
												pageSurfaceValue,
											);
										},
									),
									(enclosing) => {
										// The first build waits for the page's render data; a container disposed meanwhile has no rows to build.
										if (rowHost.disposed?.()) return undefined;
										const items = readKeyedRepeatCollection(rowGraph, repeat);
										return marklessWalk(items.length, (rowIndex) => {
											const item = items[rowIndex];
											const rowKey = rowKeyOf(item, repeat);
											if (preparedRows.has(rowKey) || current(item, rowIndex)) return undefined;
											const rowInput = {
												surface: pageSurfaceValue,
												parent,
												repeat,
												item,
												rowKey,
												rowIndex,
												graph: rowGraph,
												enclosing,
												loadSymbol: settledSymbol(rowHost.runtimeInput.loadSymbol),
												registration: rowHost,
												wrapperValues: wrapperSlotValues(
													repeat,
													item,
													rowIndex,
													rowGraph,
													wrapperRead,
												),
											};
											const liveRow = live.get(rowKey);
											const drawnFrom: RenderedFrom = [itemCopy(item), rowIndex, itemCopy(outer)];
											if (rowProps) drawnFrom[3] = valuesOf && (itemCopy(valuesOf(item, rowIndex)) as RowPropValues);
											const handed = (drawnFrom[4] = (liveRow as HandedRowRoot | undefined)?.__marklessHandsBack);
											return marklessThen(renderComponentRow(rowInput), (after) => {
												const wait = (next: WaitingRow | undefined): void => {
													built.set(rowKey, next);
													if (!next) return;
													next.row.drawnFrom = drawnFrom;
													preparedRows.set(rowKey, next.row);
												};
												if (!liveRow) return wait({ row: placeMintedRow(rowInput, after) });
												const earlier = uncommitted.get(live)?.rows.get(rowKey);
												const unregistered = !!earlier && (!earlier.place || earlier.unregistered);
												const from = uncommitted.get(live)?.kept.get(liveRow)?.from ?? (earlier?.place ? earlier.from : rendered.get(rowKey));
												// A row that is one component and only moved changes only the props that read its index: a child with state follows them and keeps it.
												const moved =
													!unregistered &&
													!repeat.rowComponent?.rowChunkId &&
													sameItem(from?.[0], item) &&
													sameOuter(from) &&
													(!rowProps || sameItem(from?.[3], drawnFrom[3])) &&
													!after.rendered.view.branches?.length &&
													keepsState(after);
												return marklessThen(
													moved
														? after
														: renderedIfRenderable({
																...rowInput,
																item: from?.[0],
																rowIndex: from?.[1] ?? rowIndex,
																outer: from?.[2],
																...(rowProps && { propValues: from?.[3] }),
															}),
													(before) => marklessThen(before && from && !moved && withoutArms?.(rowInput, from, liveRow, before, after), (still) => {
														rendered.set(rowKey, drawnFrom);
														const writes =
															!unregistered && before && (moved ? [] : still ? still[1] : rowWrites(rowGraph, parent, repeat, before, after, liveRow));
														if (writes) {
															wait(undefined);
															return marklessThen(followRowItem(rowInput, still ? still[0] : after, from?.[0]), (write) => {
																const all = write ? [...writes, write] : writes;
																if (handed)
																	all.push(() => {
																		delete (liveRow as HandedRowRoot).__marklessHandsBack;
																		handed(rowGraph, after, ...[parseRowNodes(parent, repeat, after.rendered.html), liveChildNodes(parent, repeat, liveRow, Infinity)].map(rowElements));
																	});
																uncommittedOf(live).kept.set(liveRow, { from, writes: all });
															});
														}
														uncommitted.get(live)?.kept.delete(liveRow);
														// A wrapped child is built again inside the row it stands in, so the row's own elements and focus stay.
														const swap =
															before && repeat.rowComponent?.slotPath && liveRow.nodeType === 1
																? placeMintedChild(rowInput, before, after, liveRow)
																: undefined;
														const row = swap?.row ?? placeMintedRow(rowInput, after);
														const place =
															swap?.place ?? (() => replaceRow(parent, liveRow, row, rowKey, live, registerRow));
														wait({
															row,
															from,
															unregistered,
															// A later write may have taken the row off the list.
															place: () => live.get(rowKey) === liveRow && (place(), true),
														});
													}),
												);
											});
										});
									},
								),
							)
						: undefined;
				return marklessThen(building, () => {
					const list = uncommittedOf(live);
					for (const [rowKey, next] of built) {
						if (next) list.rows.set(rowKey, next);
						else list.rows.delete(rowKey);
					}
					// No later pass corrects a row whose item was written while it was drawn.
					if (tries < 3 && marklessIsThenable(building) && prepared.get(listOf(repeat)) === preparedRows) {
						const again = () =>
							readKeyedRepeatCollection(rowGraph!, repeat).every(current)
								? undefined
								: mint.rows(repeat, parent, live, servedItems, registerRow, painted, tries + 1);
						// The pass's view of a value a save holds back ended with its first wait.
						const shown = rowGraph!.paintHold?.();
						const redrawn = shown ? shown.asShown(again) : again();
						if (redrawn) return redrawn;
					}
					if (preparedRows.size > 0) holdRegistering(list, preparedRows.values());
					return async () => {
						prepared.delete(listOf(repeat));
						const { rows, kept, release } = uncommitted.get(live) ?? {};
						uncommitted.delete(live);
						let committed = false;
						try {
							for (const { writes } of kept?.values() ?? []) for (const write of writes) write();
							const placed = [...(rows?.values() ?? [])].filter(({ place }) => !place || place());
							for (const { row } of placed) await row.commit();
							committed = true;
						} finally {
							release?.(committed);
						}
					};
				});
			} catch (error) {
				return Promise.reject(error);
			}
		},
	};
	return mint;
}

/**
 * The page's symbol loader, holding what it has already answered.
 *
 * The app's emitted loader hands back a promise per call, so a symbol this
 * document fetched long ago still costs the row a statement. Holding the settled
 * value means only the FIRST row that needs a symbol waits for it; the rows and
 * the gestures behind it read it where they stand. Per loader, because two page
 * modules in one document each resolve their own symbol ids.
 */
const settledSymbols = new WeakMap<object, Map<string, unknown>>();
export function settledSymbol(load: (symbolId: string) => unknown): (symbolId: string) => unknown {
	let held = settledSymbols.get(load);
	if (!held) settledSymbols.set(load, (held = new Map()));
	const settled = held;
	return (symbolId) => {
		if (settled.has(symbolId)) return settled.get(symbolId);
		return marklessThen(load(symbolId), (symbol) => {
			settled.set(symbolId, symbol);
			return symbol;
		});
	};
}

type EvaluatorModule = typeof import('../prerender/row-component-render.ts');
export type InstanceScopeModule = typeof import('./instance-scope.ts');
// Held once loaded: a settled dynamic import still yields the statement a row
// built at the write does not have.
let evaluatorModule: EvaluatorModule | undefined;
let evaluatorLoad: Promise<EvaluatorModule> | undefined;
let instanceScopeModule: InstanceScopeModule | undefined;
let instanceScopeLoad: Promise<InstanceScopeModule> | undefined;

// Loaded here, not named at the top: this module is the demand gate, and a
// static edge would put the evaluator's closure inside every page that has one.
function loadEvaluator(): Awaitable<EvaluatorModule> {
	return (
		evaluatorModule ??
		(evaluatorLoad ??= import('../prerender/row-component-render.ts').then(
			(module) => (evaluatorModule = module),
		))
	);
}

function loadInstanceScope(): Awaitable<InstanceScopeModule> {
	return (
		instanceScopeModule ??
		(instanceScopeLoad ??= import('./instance-scope.ts').then(
			(module) => (instanceScopeModule = module),
		))
	);
}

// What places a derive in its row, otherwise asked for only when that derive first runs.
const loadPlacedDerive = settledSymbol(() => import('./row-placed-derive.ts'));

export function rowKeyOf(item: unknown, repeat: ResumeKeyedRepeatRecord): unknown {
	if ((typeof __MARKLESS_JOINED_KEYS__ === 'undefined' || __MARKLESS_JOINED_KEYS__) && repeat.keyParts)
		return repeat.keyParts
			.map((p) => (typeof p == 'string' ? p : `${rowKeyOf(item, { keyPath: p } as ResumeKeyedRepeatRecord)}`))
			.join('');
	let cursor = item as Record<string, unknown> | null | undefined;
	for (const key of repeat.keyPath) {
		if (cursor == null) return undefined;
		cursor = cursor[key] as Record<string, unknown> | null | undefined;
	}
	return cursor;
}

type RowRegistration = RowComponentMintHost;

/**
 * One row render at a time.
 *
 * The widget roots a row resolves its parts against are installed in ONE
 * module-level scope for the length of that row's render, and a render is
 * async whenever a symbol has to be fetched. Two repeats minting at once - two
 * family roots over one collection, one row appended to each - therefore
 * overlap their windows: the second install wins, the first row reads roots
 * that are not its own, and whichever settles first restores the scope out from
 * under the other. Queueing keeps each row's window its own. A page whose row
 * render is already warm never queues.
 */
let rowRenderQueue: Promise<unknown> | undefined;

function oneRowRenderAtATime<T>(render: () => Awaitable<T>): Awaitable<T> {
	const answered = marklessThen(rowRenderQueue, render);
	if (!marklessIsThenable(answered)) return answered;
	const release = () => {
		if (rowRenderQueue === queued) rowRenderQueue = undefined;
	};
	const queued: Promise<unknown> = (rowRenderQueue = answered.then(release, release));
	return answered;
}

/** What a live row was last drawn from. */
export type RenderedFrom = [item: unknown, rowIndex: number, outer?: unknown, propValues?: RowPropValues, handed?: RowHandsBack];

/** On a live row whose component's callback may have refused a change: what the row's next pass writes once more. */
export type HandedRowRoot = ResumeRowRoot & { __marklessHandsBack?: RowHandsBack };
export type RowHandsBack = (
	graph: RuntimeGraph,
	after: RenderedComponentRow,
	...elements: ReadonlyArray<ReadonlyArray<ResumeDomElement>>
) => void;

// The enclosing row, for a list whose rows are drawn again when it changes.
function outerRead(repeat: ResumeKeyedRepeatRecord): unknown {
	return repeat.readsOuterRow && (repeat as NestedRecord).rowOuter?.();
}

function rowPlaceOf({ repeat, outer }: ComponentRowInput) {
	const { authoredId, rowOuter } = repeat as NestedRecord;
	return rowOuter && { repeatId: authoredId ?? repeat.id, repeatOuter: (outer as SsrDataRow) ?? rowOuter() };
}

export type ComponentRowInput = {
	readonly surface: PrerenderDataSurface;
	readonly parent: ResumeDomElement;
	readonly repeat: ResumeKeyedRepeatRecord;
	readonly item: unknown;
	readonly rowKey: unknown;
	readonly rowIndex: number;
	/** The enclosing row to render against; absent, the one the row stands in now. */
	readonly outer?: unknown;
	/** Its `propSlots` values to render with, by source; absent, each is worked out now. */
	readonly propValues?: ReadonlyMap<string, unknown>;
	readonly graph: RuntimeGraph;
	readonly enclosing: EnclosingWidgets;
	readonly loadSymbol: (symbolId: string) => unknown;
	readonly registration: RowRegistration;
	/** The wrapper's slot values, text slots first, as the repeat runtime reads them. */
	readonly wrapperValues?: ReadonlyArray<unknown>;
	/** What to render in place of the owner's own surface. */
	readonly renders?: (owner: PrerenderDataSurface) => PrerenderDataSurface;
};

/** A row's new render without the @if content that changes by itself, and what brings the rest of the row to it, if anything does. */
export type RowWithoutArms = (
	input: ComponentRowInput,
	from: RenderedFrom,
	live: ResumeRowRoot,
	before: RenderedComponentRow,
	after: RenderedComponentRow,
) => Awaitable<readonly [after: RenderedComponentRow, writes: ReturnType<typeof rowWrites>] | undefined>;

// A wrapper slot that reads page state is answered by the owning component's reader, as a template row's is.
function wrapperSlotReader(
	renderData: ResumeRenderDataThunk | undefined,
	repeat: ResumeKeyedRepeatRecord,
	graph: RuntimeGraph,
): Awaitable<RowSlotReader | undefined> {
	return repeat.rowComponent?.slotPath && repeat.rowTemplate?.componentName
		? marklessRowSlotReader(renderData, repeat, graph)
		: undefined;
}

function wrapperSlotValues(
	repeat: ResumeKeyedRepeatRecord,
	item: unknown,
	index: number,
	graph: RuntimeGraph,
	read: RowSlotReader | undefined,
): ReadonlyArray<unknown> | undefined {
	if (!read) return undefined;
	const template = repeat.rowTemplate!;
	return [...(template.textSlots ?? []), ...(template.attributeSlots ?? [])].map((slot) =>
		'source' in slot ? read(slot.source, item, index) : slotValue(slot, item, graph),
	);
}

type RenderedComponentRow = {
	/** The markup already parsed, without what the comparison leaves out. */
	readonly nodes?: ReadonlyArray<ResumeDomNode>;
	readonly rowSegment: string;
	readonly rendered: {
		readonly html: string;
		readonly state: ProtocolStatePayload;
		readonly view: ProtocolViewPayload;
	};
};

export function renderComponentRow(input: ComponentRowInput): Awaitable<RenderedComponentRow> {
	const rowComponent = input.repeat.rowComponent!;
	return marklessThen(
		loadEvaluator(),
		({ renderRepeatRowComponent, rowSegmentOf }) => {
			// A composed page declares no child's components itself: the owner sits
			// an import down, under the prefix its symbols must be spelled in.
			const segmentsOf = instanceScopeModule?.marklessInstanceSegments;
			const placedAt = (path: string | undefined) =>
				path && segmentsOf && ownerPlacedBy(input.surface, rowComponent.componentName, segmentsOf(path), segmentsOf);
			// A module placed twice is told apart only by the instance the list itself stands in.
			const standing = placedAt(input.repeat.instancePath);
			const found: OwningSurfaceReach = (standing ? reachOf(standing, instanceScopeModule!.marklessRowFreeSymbolId) : undefined) ??
				marklessOwningSurface(
					input.surface,
					rowComponent.componentName,
					input.repeat.ownerHostNodeId ?? input.repeat.parentHostNodeId,
				) ?? {
					surface: input.surface,
					hostPrefix: '',
					symbolPrefix: '',
				};
			const { ownerPrefix, rowInstancePath } = standing
				? { ownerPrefix: standing.path, rowInstancePath: '' }
				: rowOwnerPaths(
						found.symbolPrefix,
						input.repeat,
						input.enclosing,
						instanceScopeModule?.marklessRowFreeSymbolId,
					);
			const owner = {
				...found,
				symbolPrefix: ownerPrefix,
				placed:
					standing ||
					(placedAt(ownerPrefix) ||
						(found.edge && {
							edge: found.edge,
							holder: found.edgePrefix ?? '',
							path: ownerPrefix,
							surface: found.surface,
							holderRoot: found.edgePrefix ?? '',
							root: found.symbolPrefix,
						})),
			};
			const composerOver = (graphRead: PrerenderRead) =>
				ownerComposer(owner.placed, ownerPrefix, (path, placed) =>
					ownerSpaceRead(input.graph, graphRead, { symbolPrefix: path, placed }, instanceScopeModule, path === ownerPrefix ? input.repeat.propRoutes : undefined),
				);
			const rowSegment = rowSegmentOf({
					rowKey: input.rowKey,
					enclosingInstancePath: rowInstancePath,
					rowPath: (input.repeat as NestedRecord).rowPath,
				}),
				hostPrefix = ownerIdPrefix(owner.surface, rowComponent.componentName, input.repeat);
			const roots =
				((typeof __MARKLESS_WIDGETS__ === 'undefined' || __MARKLESS_WIDGETS__) &&
					instanceScopeModule &&
					owner.surface.components[rowComponent.componentName]?.rootsWithin?.(input, ownerPrefix + rowSegment, instanceScopeModule)) ||
				input.enclosing.roots;
			return marklessThen(
				oneRowRenderAtATime(() =>
					withOwnerComputeds(input.graph, input.registration.runtimeInput.state?.computed ?? [], deriveUnsent(input), (graphRead) => {
						const composer = composerOver(graphRead);
						return renderRepeatRowComponent({
						projectedView: (view, chunks, chunkId, structure, idPrefix) => {
							const hosts = projectionHostIds(chunks, chunkId, rowComponent.rowChunkId);
							return hosts.size
								? marklessSsrRowQualifiedView(structure, ownerProjectionView(view, hosts), idPrefix)
								: undefined;
						},
						surface: input.renders?.(owner.surface) ?? owner.surface,
						ownerComponentName: rowComponent.componentName,
						...(rowComponent.rowChunkId
							? { rowChunkId: rowComponent.rowChunkId }
							: { componentEdgeId: rowComponent.componentEdgeId }),
						itemPropName: rowComponent.itemPropName,
						item: input.item,
						rowKey: input.rowKey,
						rowIndex: input.rowIndex,
						...((typeof __MARKLESS_ROW_PROP_VALUES__ === 'undefined' || __MARKLESS_ROW_PROP_VALUES__) &&
							input.propValues && { propValues: input.propValues }),
						rowPlace: rowPlaceOf(input),
						rowPath: (input.repeat as NestedRecord).rowPath,
						loadSymbol: input.loadSymbol,
						read: composer.read,
						...(owner.placed && { composer }),
						idPrefix: hostPrefix,
						...(input.surface.elementIdScope
							? { elementIdScope: input.surface.elementIdScope }
							: {}),
						symbolPrefix: owner.symbolPrefix,
						enclosingWidgetRoots: roots,
						enclosingInstancePath: rowInstancePath,
						});
					}),
				),
				(rendered) => ({
					// Page space, like the widget ids the row files: an island prefix belongs in front.
					rowSegment: owner.symbolPrefix + rowSegment,
					rendered: ownerRecordsInPageSpace(rendered, owner, owner.placed?.root ?? found.symbolPrefix, hostPrefix, instanceScopeModule, input.graph),
				}),
			);
		},
	);
}

// Where the module declaring a placed owner is reached, which its bound symbols are spelled from.
function reachOf(owner: OwnerPlacedBy, rowFree: (path: string, instancePath: string) => string): OwningSurfaceReach {
	let module: OwnerPlacedBy | undefined = owner;
	while (module && module.path !== owner.root) module = module.parent;
	return {
		surface: owner.surface,
		hostPrefix: '',
		symbolPrefix: rowFree(owner.root, owner.root),
		...(module && { edge: module.edge, edgePrefix: rowFree(module.holderRoot, module.holderRoot) }),
	};
}

// The server spells rows under the instance that authored the @for, whatever node the collection reads, so a rebuilt row lands on its served cells.
export function rowOwnerPaths(
	foundPrefix: string,
	repeat: Pick<ResumeKeyedRepeatRecord, 'instancePath'>,
	enclosing: Pick<EnclosingWidgets, 'instancePath'>,
	rowFreeSymbolId?: (id: string, instancePath: string) => string,
): { readonly ownerPrefix: string; readonly rowInstancePath: string } {
	const instancePath = repeat.instancePath,
		keyPath = rowKeyInstancePath(repeat, enclosing);
	const ownerPrefix =
		instancePath !== undefined &&
		instancePath.length > foundPrefix.length &&
		(instancePath.startsWith(foundPrefix) ||
			// An owner a row placed: its instance holds the row segments the edge walk cannot spell.
			rowFreeSymbolId?.(instancePath, instancePath) === foundPrefix)
			? instancePath
			: foundPrefix;
	// The owner's prefix already names its own instance; the key carries only what it does not.
	return {
		ownerPrefix,
		rowInstancePath: keyPath.startsWith(ownerPrefix) ? keyPath.slice(ownerPrefix.length) : keyPath,
	};
}

// A kept row's child reads its props through its own prop cell. The code its sites run loads first, so the write lands with the page's other changes.
function followRowItem(
	{ graph, item, loadSymbol }: ComponentRowInput,
	render: RenderedComponentRow,
	earlierItem: unknown,
): Awaitable<(() => void) | undefined> {
	const cell = rowPropCell(graph, render);
	if (cell === undefined) return undefined;
	const cellId = cell.graphNodeId;
	const direct = (cell as { readonly directValue?: unknown }).directValue;
	const write = (props: unknown): void => {
		if (!props || typeof props !== 'object') return;
		for (const [name, value] of Object.entries(props))
			if (!sameItem(graph.read(cellId, [name]), value))
				graph.write({ graphNodeId: cellId, path: [name], value });
			// The cell may hold the item itself, which a field write changed in place.
			else if (value && typeof value === 'object' && !sameItem(earlierItem, item))
				graph.changed({ graphNodeId: cellId, path: [name] });
	};
	const sites = [
		...render.rendered.view.domUpdates,
		...(render.rendered.view.branches ?? []).flatMap(({ symbolId, testReads }) =>
			(testReads ?? []).map(({ graphNodeId }) => ({ graphNodeId, symbolId })),
		),
	].filter(({ graphNodeId, symbolId }) => symbolId && graphNodeId.startsWith(cellId.slice(0, -PROPS.length)));
	return marklessThen(
		marklessWalk(sites.length, (at) =>
			marklessThen(loadSymbol?.(sites[at]!.symbolId!), () =>
				sites[at]!.graphNodeId.includes('computed:')
					? marklessThen(loadPlacedDerive(''), () => undefined)
					: undefined,
			),
		),
		() =>
			direct !== undefined || cell.value === undefined
				? () => write(direct)
				: marklessThen(
						deserializeGraphValue(cell.value as SerializedGraphPayload),
						(props) => () => write(props),
					),
	);
}

// A stateless row child is served presentational, with no live sites to follow its props.
function keepsState(render: RenderedComponentRow): boolean {
	return render.rendered.state.cells.some(
		(cell) => cell.graphNodeId.startsWith(render.rowSegment) && !cell.graphNodeId.endsWith(PROPS),
	);
}

// The row child's own prop cell, as its render names it.
function renderedPropCell(render: RenderedComponentRow): ProtocolStatePayload['cells'][number] | undefined {
	let cell: ProtocolStatePayload['cells'][number] | undefined;
	for (const candidate of render.rendered.state.cells)
		if (
			candidate.graphNodeId.startsWith(render.rowSegment) &&
			candidate.graphNodeId.endsWith(PROPS) &&
			(cell === undefined || candidate.graphNodeId.length < cell.graphNodeId.length)
		)
			cell = candidate;
	return cell;
}

// The live row child's prop cell, which its sites read; absent for a child that was served keeping nothing.
export function rowPropCell(
	graph: RuntimeGraph,
	render: RenderedComponentRow,
): ProtocolStatePayload['cells'][number] | undefined {
	// Only cells the page holds under this name belong to the live row; a write to any other reaches nothing.
	return render.rendered.state.cells.some(({ graphNodeId }) => graphNodeId.startsWith(render.rowSegment) && graph.read(graphNodeId, []) !== undefined)
		? renderedPropCell(render)
		: undefined;
}

// A render of the item a live row was built from, or nothing when that item no longer renders.
function renderedIfRenderable(input: ComponentRowInput): Awaitable<RenderedComponentRow | undefined> {
	try {
		const rendered = renderComponentRow(input);
		return marklessIsThenable(rendered)
			? (rendered as Promise<RenderedComponentRow>).catch(() => undefined)
			: rendered;
	} catch {
		return undefined;
	}
}

// The new row takes the old one's place, census slot, events and focus at once.
function replaceRow(
	parent: ResumeDomElement,
	liveRow: ResumeRowRoot,
	row: MintedRow,
	rowKey: unknown,
	live: Map<unknown, ResumeRowRoot>,
	registerRow: ((rowRoot: ResumeRowRoot, rowKey: unknown, arms?: true, built?: true) => void) | undefined,
): void {
	const path = liveRow.nodeType === 1 && focusPath(liveRow);
	const outgoing = liveRow.nodeType === 1 ? [liveRow] : rowRangeNodes(liveRow);
	const incoming = row.rowRoot.nodeType === 1 ? [row.rowRoot] : row.nodes;
	(outgoing[0] as ReplaceableNode).replaceWith?.(...incoming);
	for (const node of outgoing.slice(1)) (node as ReplaceableNode).replaceWith?.();
	for (let node: ResumeDomElement | null | undefined = parent; node; node = node.parentElement)
		if (node.__marklessCensus) {
			spliceCensus(node.__marklessCensus, outgoing, incoming);
			break;
		}
	// A departed row keeps its parent for a dispatch still in flight from it.
	(liveRow as { __marklessRowParent?: ResumeDomElement }).__marklessRowParent = parent;
	row.replaced = outgoing;
	live.set(rowKey, row.rowRoot);
	registerRow?.(row.rowRoot, rowKey, undefined, true);
	if (path && path.length && row.rowRoot.nodeType === 1) refocus(parent, [[row.rowRoot, path]]);
}

export function sameItem(left: unknown, right: unknown, depth = 0): boolean {
	if (Object.is(left, right)) return true;
	if (!left || !right || typeof left !== 'object' || typeof right !== 'object' || depth > 32)
		return false;
	if (Object.getPrototypeOf(left) !== Object.getPrototypeOf(right)) return false;
	if (left instanceof Date) return left.getTime() === (right as Date).getTime();
	if (left instanceof Map || left instanceof Set)
		return sameItem([...left], [...(right as Iterable<unknown>)], depth + 1);
	const keys = Object.keys(left);
	return (
		keys.length === Object.keys(right).length &&
		keys.every(
			(key) =>
				Object.hasOwn(right, key) &&
				sameItem(
					(left as Record<string, unknown>)[key],
					(right as Record<string, unknown>)[key],
					depth + 1,
				),
		)
	);
}

// What brings a live row to its new item in place, or nothing when it has to be built again. Where the two renders disagree, a site needs no write if the row already shows the new one or its child writes it itself.
function rowWrites(
	graph: RuntimeGraph,
	parent: ResumeDomElement,
	repeat: ResumeKeyedRepeatRecord,
	before: RenderedComponentRow,
	after: RenderedComponentRow,
	live: ResumeRowRoot,
): Array<() => void> | undefined {
	if (before.rendered.html === after.rendered.html) return [];
	const old = parsedRow(parent, repeat, before),
		next = parsedRow(parent, repeat, after),
		propCell = rowPropCell(graph, after);
	// An @if the child flips itself draws its new arm from the new item.
	const flipped = new Set<ResumeDomNode>();
	if (propCell)
		for (const branch of next.branches) {
			const was = old.branches.find(({ id }) => id === branch.id);
			if (!was || was.takenArm === branch.takenArm || !branch.testReads.some((read) => read.graphNodeId === propCell.graphNodeId)) continue;
			for (const node of [...armNodes(was), ...armNodes(branch)]) flipped.add(node);
		}
	return comparedWrites(parent, repeat, live, old, next, followedSites(propCell, next), flipped, wholeTextsDiffer);
}

export type ParsedRow = ReturnType<typeof parsedRow>;

export function parsedRow(parent: ResumeDomElement, repeat: ResumeKeyedRepeatRecord, render: RenderedComponentRow) {
	const nodes = render.nodes ?? parseRowNodes(parent, repeat, render.rendered.html),
		elements = rowElements(nodes);
	return {
		render,
		nodes,
		elements,
		repeatParents: nestedRepeatParents(elements, render.rendered.view),
		branches: resolveRowBranches(repeat, rowComments(nodes), render.rendered.view),
	};
}

// The writes that turn what the row shows from one render into the other, but for the sites its child writes itself; nothing when it has to be built again.
export function comparedWrites(
	parent: ResumeDomElement,
	repeat: ResumeKeyedRepeatRecord,
	live: ResumeRowRoot,
	old: ParsedRow,
	next: ParsedRow,
	own: FollowedSites,
	flipped: ReadonlySet<ResumeDomNode>,
	textsDiffer: TextsDiffer,
): Array<() => void> | undefined {
	const writes: Array<() => void> = [];
	const listed = (element: ResumeDomElement) => old.repeatParents.has(element) || next.repeatParents.has(element);
	const elementsIn = (element: ResumeDomElement | undefined) =>
		Array.from(element?.childNodes ?? []).filter((node): node is ResumeDomElement => node.nodeType === 1 && !flipped.has(node));
	const differs = (before: ResumeDomElement, after: ResumeDomElement, live: ResumeDomElement | undefined): boolean => {
		const written = own.get(after);
		if (before.tagName !== after.tagName) return true;
		for (const { name } of [...Array.from(before.attributes ?? []), ...Array.from(after.attributes ?? [])]) {
			const value = after.getAttribute?.(name) ?? null,
				was = before.getAttribute?.(name) ?? null;
			if (was === value || written?.has(name)) continue;
			if (live?.tagName !== after.tagName) return true;
			const shown = live.getAttribute?.(name) ?? null;
			if (shown === value) continue;
			// Something else wrote this attribute since the row was drawn, or will.
			if (shown !== was) return true;
			writes.push(() => writeAttribute(live, name, value, null));
		}
		const holdsList = listed(before) || listed(after);
		if (textsDiffer([before, after, live], written, flipped, writes, holdsList)) return true;
		if (holdsList) return false;
		const [olds, news, shown] = [before, after, live].map(elementsIn) as [ResumeDomElement[], ResumeDomElement[], ResumeDomElement[]];
		return (
			olds.length !== news.length ||
			olds.some((child, at) => differs(child, news[at]!, shown.length === news.length ? shown[at] : undefined))
		);
	};
	// Only its children are compared: a row's nodes have no element of their own around them.
	const around = (childNodes: Iterable<ResumeDomNode>) =>
		({ childNodes: childNodes as NodeListOf<ResumeDomNode> }) as ResumeDomElement;
	const rebuilds = differs(around(old.nodes), around(next.nodes), around(liveChildNodes(parent, repeat, live, old.nodes.length)));
	return rebuilds || (writes.length > 0 && !sameRecords(old.render, next.render)) ? undefined : writes;
}

// Whether everything the row registers beside its markup is the same for both items, but for the prop cell: a kept row follows it, or holds none.
function sameRecords(before: RenderedComponentRow, after: RenderedComponentRow): boolean {
	const records = (render: RenderedComponentRow) => [
		render.rendered.state.cells.filter((cell) => cell !== renderedPropCell(render)),
		// Its locators name the hosts of the arm it shows, so two arms of one shape still differ.
		render.rendered.view,
	];
	return sameItem(records(before), records(after));
}

// The nodes a rendered @if shows, between its comments.
export function armNodes({ startAnchor, endAnchor }: ResumeArmBranchRecord): ResumeDomNode[] {
	const siblings = Array.from((startAnchor as ResumeDomComment).parentNode?.childNodes ?? []);
	return siblings.slice(siblings.indexOf(startAnchor as ResumeDomNode) + 1, siblings.indexOf(endAnchor as ResumeDomNode));
}

export type FollowedSites = ReadonlyMap<ResumeDomNode, ReadonlySet<string | number>>;
const WHOLE_TEXT = '#text';

// Every update the row's own code makes, with the element it writes.
export function rowUpdates({ render, elements, branches }: ParsedRow) {
	type Update = Pick<ProtocolViewPayload['domUpdates'][number], 'hostNodeId' | 'graphNodeId' | 'target'>;
	const hosted = (
		within: ReadonlyArray<ResumeDomElement>,
		{ locators, domUpdates }: { readonly locators?: ProtocolViewPayload['locators']; readonly domUpdates?: ReadonlyArray<Update> },
	) => {
		const hosts = new Map((locators ?? []).map((locator) => [locator.hostNodeId, within[locator.index]]));
		return (domUpdates ?? []).map((update) => [hosts.get(update.hostNodeId), update] as const);
	};
	return [
		...hosted(elements, render.rendered.view),
		...branches.flatMap((branch) => {
			const shown = armNodes(branch);
			const planned = (branch.armRecords?.[branch.takenArm!]?.domUpdates ?? []) as ReadonlyArray<
				Update & { readonly hostPath: ReadonlyArray<number> }
			>;
			return [
				...planned.map((update) => [marklessElementAt({ childNodes: shown }, update.hostPath), update] as const),
				...hosted(rowElements(shown), (branch.servedArmRecords ?? {}) as Parameters<typeof hosted>[1]),
			];
		}),
	];
}

// The attributes and texts, by element, a row child writes itself once its prop cell holds the new item.
function followedSites(
	cell: ReturnType<typeof rowPropCell>,
	row: ParsedRow,
): FollowedSites {
	const sites = new Map<ResumeDomNode, Set<string | number>>();
	if (!cell) return sites;
	const computed = new Map(row.render.rendered.state.computed.map((node) => [node.graphNodeId, node]));
	// Shared state only seeded from a prop does not follow it, so a site counts when what it reads derives from the cell.
	const follows = (graphNodeId: string): boolean =>
		graphNodeId === cell.graphNodeId ||
		!!computed.get(graphNodeId)?.dependencies?.some((dependency) => follows(dependency.graphNodeId));
	for (const [element, { graphNodeId, target }] of rowUpdates(row)) {
		if (!element || !target || !follows(graphNodeId)) continue;
		if (target.kind === 'text' && (target.sibling || target.mark)) continue;
		const written = sites.get(element) ?? new Set();
		sites.set(
			element,
			written.add(
				target.kind === 'text'
					? (target.textNode ?? WHOLE_TEXT)
					: 'name' in target
						? target.name.toLowerCase()
						: target.kind,
			),
		);
	}
	return sites;
}

// Whether every text that differs belongs to a node the child writes.
function followsText(
	before: ResumeDomElement,
	after: ResumeDomElement,
	written: ReadonlySet<string | number> | undefined,
): boolean {
	if (!written || written.has(WHOLE_TEXT)) return !!written;
	const old = Array.from(before.childNodes ?? []),
		next = Array.from(after.childNodes ?? []);
	return (
		old.length === next.length &&
		next.every(
			(node, at) =>
				node.nodeType !== 3 ||
				(node as { readonly data?: string }).data === (old[at] as { readonly data?: string }).data ||
				written.has(at) ||
				written.has(at - next.length),
		)
	);
}

// The child's nodes stand where the wrapper's marker stood; text before it is one served node, or none when empty.
function wrappedChildPlace(
	parent: ResumeDomElement,
	repeat: ResumeKeyedRepeatRecord,
	live: ResumeDomElement,
): readonly [ArrayLike<ResumeDomNode>, number] {
	const [root, ...steps] = repeat.rowComponent!.slotPath!;
	let markup: ResumeDomNode | undefined = parseRowNodes(parent, repeat, repeat.rowTemplate!.html)[root!],
		node: ResumeDomNode | undefined = live,
		kids: ArrayLike<ResumeDomNode> = [],
		at = 0;
	for (const step of steps) {
		kids = node?.childNodes ?? [];
		at = 0;
		for (const kid of Array.from(markup?.childNodes ?? []).slice(0, step))
			if (kid.nodeType === 1 || kids[at]?.nodeType === 3) at++;
		markup = markup?.childNodes?.[step];
		node = kids[at];
	}
	return [kids, at];
}

// What the live row's component rendered, `count` nodes of it when a wrapper holds them.
function liveChildNodes(
	parent: ResumeDomElement,
	repeat: ResumeKeyedRepeatRecord,
	live: ResumeRowRoot,
	count: number,
): ReadonlyArray<ResumeDomNode> {
	if (live.nodeType !== 1) return rowRangeNodes(live).slice(1, -1);
	if (!repeat.rowComponent?.slotPath) return [live];
	const [kids, at] = wrappedChildPlace(parent, repeat, live as ResumeDomElement);
	return Array.from(kids).slice(at, at + count);
}

// Every element of a parsed row, in document order.
export function rowElements(nodes: ReadonlyArray<ResumeDomNode>): ResumeDomElement[] {
	return nodes.flatMap((node) => [
		...(node.nodeType === 1 ? [node as ResumeDomElement] : []),
		...rowElements(Array.from(node.childNodes ?? [])),
	]);
}

// A nested @for keeps its own rows current, so the row's own render never decides they are stale.
export function nestedRepeatParents(
	elements: ReadonlyArray<ResumeDomNode>,
	view: ProtocolViewPayload,
): ReadonlySet<ResumeDomNode> {
	const parentHostIds = new Set((view.keyedRepeats ?? []).map((nested) => nested.parentHostNodeId));
	if (parentHostIds.size === 0) return new Set();
	return new Set(
		view.locators.flatMap((locator) =>
			parentHostIds.has(locator.hostNodeId) && elements[locator.index]
				? [elements[locator.index]!]
				: [],
		),
	);
}

// Whether the texts of an element need the row built again; a write that brings them about is added instead.
export type TextsDiffer = (
	sites: readonly [before: ResumeDomElement, after: ResumeDomElement, live: ResumeDomElement | undefined],
	written: ReadonlySet<string | number> | undefined,
	flipped: ReadonlySet<ResumeDomNode>,
	writes: Array<() => void>,
	listed: boolean,
) => boolean;

const wholeTextsDiffer: TextsDiffer = (sites, written, flipped, writes) => {
	const [was, text, shown] = sites.map((element) => element && ownText(element, flipped)),
		[before, after] = sites;
	if (was === text || shown === text || followsText(before, after, written)) return false;
	const texts = shown === was && !written?.size && textWrites(sites, flipped);
	if (!texts) return true;
	writes.push(...texts);
	return false;
};

// The texts that differ, written where they stand; nothing when the live nodes are not the ones the earlier render drew.
function textWrites(sites: Parameters<TextsDiffer>[0], flipped: ReadonlySet<ResumeDomNode>): Array<() => void> | undefined {
	type Node = ResumeDomNode & { data?: string };
	const [old, next, live] = sites.map((element) => (element?.nodeType === 1 ? Array.from(element.childNodes ?? []) : [])) as [Node[], Node[], Node[]];
	if (!next.length || old.length !== next.length || live.length !== next.length) return undefined;
	const writes: Array<() => void> = [];
	for (const [at, node] of next.entries()) {
		const shown = live[at]!;
		if (old[at]!.nodeType !== node.nodeType || shown.nodeType !== node.nodeType) return undefined;
		if (node.nodeType !== 3 || flipped.has(node) || old[at]!.data === node.data) continue;
		if (shown.data !== old[at]!.data) return undefined;
		writes.push(() => (shown.data = node.data));
	}
	return writes;
}

function ownText(element: ResumeDomElement, without: ReadonlySet<ResumeDomNode>): string {
	let text = '';
	for (const node of element.childNodes ?? [])
		if (node.nodeType === 3 && !without.has(node)) text += (node as { readonly data?: string }).data ?? '';
	return text;
}

// The owner's own elements a row projects, down through the parts it projects into; the row's own are wired as row events.
function projectionHostIds(
	chunks: ReadonlyArray<PrerenderRenderData['chunks'][number]>,
	fromChunkId: string | undefined,
	rowChunkId: string | undefined,
): ReadonlySet<string> {
	const hosts = new Set<string>();
	const visit = (chunkId: string | undefined): void => {
		const chunk = chunks.find((candidate) => candidate.id === chunkId);
		if (!chunk) return;
		if (chunkId !== rowChunkId) for (const host of chunk.hosts) hosts.add(host.hostNodeId);
		for (const slot of chunk.slots)
			if (slot.kind === 'child-component' && slot.projectionChunkId) visit(slot.projectionChunkId);
	};
	visit(fromChunkId);
	return hosts;
}

// The owner's records for those elements; composition files one copy per row that rendered them.
function ownerProjectionView(
	view: ProtocolViewPayload,
	hosts: ReadonlySet<string>,
): ProtocolViewPayload {
	const own = <R extends { readonly hostNodeId: string }>(records: ReadonlyArray<R>): R[] =>
		records.flatMap((record) => (hosts.has(record.hostNodeId) ? [{ ...record }] : []));
	return {
		...view,
		locators: own(view.locators),
		events: own(view.events),
		domUpdates: own(view.domUpdates),
		behaviors: own(view.behaviors),
		elementHandles: own(view.elementHandles),
		asyncBoundaries: [],
		keyedRepeats: [],
		branches: [],
	};
}

type OwnerRecords = Pick<ProtocolViewPayload, 'events' | 'behaviors' | 'elementHandles' | 'keyedRepeats' | 'branches'> & {
	readonly locators: ReadonlyArray<{ readonly hostNodeId: string; readonly index: number; readonly tagName: string }>;
	readonly domUpdates?: ProtocolViewPayload['domUpdates'];
	readonly asyncBoundaries?: ReadonlyArray<Omit<ProtocolViewPayload['asyncBoundaries'][number], 'armRecords'>>;
};

// A minted row has no render above it to qualify ids spelled in its owner's module, so they take its prefix here.
function ownerRecordsInPageSpace<R extends { readonly state: ProtocolStatePayload; readonly view: ProtocolViewPayload }>(
	rendered: R,
	owner: RowOwner,
	modulePrefix: string,
	ownerHostPrefix: string,
	instanceScope: InstanceScopeModule | undefined,
	graph: RuntimeGraph,
): R {
	const ownerSymbolPrefix = owner.symbolPrefix;
	if (!ownerSymbolPrefix || !instanceScope) return rendered;
	const { view, state } = rendered;
	const host = <H extends { readonly hostNodeId: string }>(record: H): H =>
		ownerHostPrefix ? { ...record, hostNodeId: ownerHostPrefix + record.hostNodeId } : record;
	const registry = instanceScope.marklessGraphWidgetRegistry(graph);
	const own = (id: string) => !instanceScope.marklessInstancePath(id);
	// A symbol the owner's own edge binds is the composer's, exactly as composition spells it for a served row.
	const edge = {
		symbolPrefix: ownerSymbolPrefix,
		boundSymbols: owner.edge?.boundSymbols,
		boundSymbolPrefix: owner.edgePrefix ?? '',
	};
	// A bound id is spelled from its module's root, so it takes that module's place, not the owner's instance inside it.
	const moduleBound = (symbolId: string) =>
		!!protocolBoundSymbolBase(symbolId) && !marklessReboundSymbolId(edge.boundSymbols, symbolId);
	const symbol = (symbolId: string) =>
		!own(symbolId)
			? symbolId
			: (ownerReboundSymbolId(owner.placed, symbolId) ??
				(moduleBound(symbolId) ? modulePrefix : ownerSymbolPrefix) + symbolId);
	const updateSymbol = (symbolId: string) =>
		!own(symbolId)
			? symbolId
			: moduleBound(symbolId)
				? modulePrefix + symbolId
				: marklessDomUpdateSymbolId(edge, symbolId);
	const pageNode = (graphNodeId: string, prefix: string) =>
		own(graphNodeId) ? instanceScope.marklessComposedGraphNodeId(graphNodeId, prefix, registry) : graphNodeId;
	type Read = { readonly graphNodeId: string; readonly path?: ReadonlyArray<string> };
	const propOrigin = (read: Read) => {
		const [name, ...rest] =
			read.graphNodeId === PROPS ? (read.path ?? []) : [read.graphNodeId.slice(PROP.length), ...(read.path ?? [])];
		return ownerProp(owner.placed, ownerSymbolPrefix, name, rest, pageNode);
	};
	const readsWrittenOutProp = (read: Read) => read.graphNodeId.startsWith(PROP) && 'value' in propOrigin(read);
	// The row forwards an owner's prop: it lives where the owner's own edge took it from.
	const route = <T extends Read>(read: T): T => {
		if (!own(read.graphNodeId)) return read;
		if (!read.graphNodeId.startsWith(PROP)) return { ...read, graphNodeId: pageNode(read.graphNodeId, ownerSymbolPrefix) };
		const from = propOrigin(read);
		return 'graphNodeId' in from ? { ...read, ...from } : { ...read, graphNodeId: ownerSymbolPrefix + read.graphNodeId };
	};
	// The arm an @if in the row drew ships its records as the row's view does, so both are spelled here.
	const ownRecords = <S extends OwnerRecords>(set: S): S => ({
		...set,
		locators: set.locators.map(host),
		elementHandles: set.elementHandles.map(host),
		events: set.events.map((event) => ({ ...host(event), symbolIds: event.symbolIds.map(symbol) })),
		...(set.domUpdates && {
			domUpdates: set.domUpdates.flatMap((update) =>
				readsWrittenOutProp(update)
					? []
					: [
							{
								...route(host(update)),
								...(update.symbolId ? { symbolId: updateSymbol(update.symbolId) } : {}),
							},
						],
			),
		}),
		behaviors: set.behaviors.map((behavior) => ({
			...host(behavior),
			...(behavior.symbolId ? { symbolId: symbol(behavior.symbolId) } : {}),
			...(behavior.inputGraphReads
				? {
						inputGraphReads: behavior.inputGraphReads.map(route),
					}
				: {}),
		})),
		// The settle path qualifies a boundary's arm records from its id, so the id names the owner too.
		...(set.asyncBoundaries && {
			asyncBoundaries: set.asyncBoundaries.map((boundary) => {
				const id = ownerHostPrefix + boundary.id;
				const symbols = instanceScope.marklessInstancePath(boundary.updateSymbolId);
				const { composedGraphProps } = boundary;
				return {
					...boundary,
					id,
					asyncReads: boundary.asyncReads.map((read) =>
						read.runnerSymbolId ? { ...read, runnerSymbolId: symbol(read.runnerSymbolId) } : read,
					),
					...(composedGraphProps && { composedGraphProps: composedGraphProps.map(route) }),
					...(symbols && symbols !== instanceScope.marklessInstancePath(id) && { composedSymbolPrefix: symbols }),
				};
			}),
		}),
		...(set.keyedRepeats
			? {
					keyedRepeats: set.keyedRepeats.map((repeat) => ({
						...repeat,
						...instanceScope.marklessPrefixedRepeatId(repeat, ownerHostPrefix),
						parentHostNodeId: ownerHostPrefix + repeat.parentHostNodeId,
						...instanceScope.marklessRoutedListReads(repeat, route),
						...(repeat.propRoutes && { propRoutes: repeat.propRoutes.map(route) }),
						rowEvents: repeat.rowEvents.map((event) => ({
							...event,
							symbolIds: event.symbolIds.map(symbol),
						})),
					})),
				}
			: {}),
		...(set.branches && {
			branches: set.branches.map((branch) => ({
				...branch,
				id: ownerHostPrefix + branch.id,
				...(branch.symbolId && { symbolId: symbol(branch.symbolId) }),
				testReads: branch.testReads?.map(route),
				...(branch.contentReads && { contentReads: branch.contentReads.map(route) }),
				...(branch.composedGraphProps && { composedGraphProps: branch.composedGraphProps.map(route) }),
				...(branch.servedArmRecords && { servedArmRecords: ownRecords(branch.servedArmRecords as OwnerRecords) as typeof branch.servedArmRecords }),
				...(branch.armRecords && {
					armRecords: branch.armRecords.map((arm) => ({
						...arm,
						...instanceScope.marklessPrefixedRepeatParents(arm, ownerHostPrefix),
						...(arm.events && {
							events: arm.events.map((event) => ({ ...event, symbolIds: (event.symbolIds ?? []).map(symbol) })),
						}),
						...(arm.domUpdates && {
							domUpdates: arm.domUpdates.map((update) => ({
								...(update.graphNodeId ? route(update as { readonly graphNodeId: string }) : update),
								...(update.symbolId ? { symbolId: updateSymbol(String(update.symbolId)) } : {}),
							})),
						}),
						...(arm.behaviors && {
							behaviors: arm.behaviors.map((behavior) => ({
								...behavior,
								...(behavior.symbolId ? { symbolId: symbol(String(behavior.symbolId)) } : {}),
								...(behavior.inputGraphReads ? { inputGraphReads: (behavior.inputGraphReads as { readonly graphNodeId: string }[]).map(route) } : {}),
							})),
						}),
					})),
				}),
			})),
		}),
	});
	const derive = <T extends Partial<Pick<(typeof state.computed)[number], 'dependencies' | 'deriveSymbolId'>>>(record: T): T => ({
		...record,
		...(record.dependencies && { dependencies: record.dependencies.map(route) }),
		...(record.deriveSymbolId && { deriveSymbolId: symbol(record.deriveSymbolId) }),
	});
	return {
		...rendered,
		state: {
			...state,
			computed: state.computed.map(derive),
			...(state.sharedSeeds && { sharedSeeds: state.sharedSeeds.map(derive) }),
		},
		view: { ...view, ...ownRecords(view) },
	};
}

// An owner composed under a prefix reads its own nodes, and the props its edge passed, in page space.
function ownerSpaceRead(
	graph: RuntimeGraph,
	graphRead: PrerenderRead,
	owner: Pick<RowOwner, 'symbolPrefix' | 'placed'>,
	instanceScope: InstanceScopeModule | undefined,
	/** Where the list's own record says its props are: a list the browser drew has no edge that says it. */
	routes?: ResumeKeyedRepeatRecord['propRoutes'],
): PrerenderRead {
	if (!owner.symbolPrefix || !instanceScope) return graphRead;
	const registry = instanceScope.marklessGraphWidgetRegistry(graph);
	const pageNode = (graphNodeId: string, prefix: string) =>
		instanceScope.marklessInstancePath(graphNodeId)
			? graphNodeId
			: instanceScope.marklessComposedGraphNodeId(graphNodeId, prefix, registry);
	return (graphNodeId, path = []) => {
		if (!graphNodeId.startsWith('prop:')) return graphRead(pageNode(graphNodeId, owner.symbolPrefix), path);
		const [name, ...rest] = graphNodeId === 'prop:props' ? path : [graphNodeId.slice(5), ...path];
		if ((typeof __MARKLESS_LATE_SPREADS__ === 'undefined' || __MARKLESS_LATE_SPREADS__) && name === undefined) {
			const props = ownerProps(owner.placed, owner.symbolPrefix, graphRead, pageNode);
			for (const route of routes ?? []) Object.assign(props, { [route.name]: graphRead(route.graphNodeId, route.path) });
			return props;
		}
		const route = routes?.find((entry) => entry.name === name);
		if (route) return graphRead(route.graphNodeId, [...route.path, ...rest]);
		const from = ownerProp(owner.placed, owner.symbolPrefix, name, rest, pageNode);
		return 'graphNodeId' in from ? graphRead(from.graphNodeId, from.path) : from.value;
	};
}

// A sync computed read only through a prop sends no value; the row reading it needs one before any write.
function deriveUnsent(input: ComponentRowInput): Parameters<typeof withOwnerComputeds>[2] {
	return async (computed) => {
		const { runtimeInput, armRegistrationDeps } = input.registration;
		const [{ refreshSyncComputed }, { getElementHandle }] = await Promise.all([
			import('../resume-sync-computed.ts'),
			armRegistrationDeps({ locators: [], elementHandles: [], events: [], behaviors: [] }),
		]);
		await refreshSyncComputed({
			computed,
			records: runtimeInput.state!.computed,
			graph: input.graph,
			root: runtimeInput.root!,
			loadSymbol: runtimeInput.loadSymbol as ResumeRuntimeInput['loadSymbol'],
			elementHandles: { get: getElementHandle } as ElementHandleRegistry,
		});
	};
}

type RowOwner = {
	readonly symbolPrefix: string;
	readonly edge?: OwnerPlacedBy['edge'];
	readonly edgePrefix?: string;
	readonly placed?: OwnerPlacedBy;
};

function placeMintedRow(input: ComponentRowInput, render: RenderedComponentRow): MintedRow {
	const rowComponent = input.repeat.rowComponent!;
	const { rendered, rowSegment } = render;
	assertRowWidgetsResolved(input.repeat, rendered.state, input.enclosing);
	const childNodes = parseRowNodes(input.parent, input.repeat, rendered.html);
	// The child's locators and branch anchors index its OWN fragment, so they
	// resolve against the child's nodes whether or not a wrapper holds them.
	const elementsByHostId = resolveRowHosts(input.repeat, childNodes, rendered.view);
	const comments = rowComments(childNodes);
	const branches = resolveRowBranches(input.repeat, comments, rendered.view);
	const ranged = input.repeat.rowRange && wrapRowRange(input.parent, childNodes);
	const placed = rowComponent.slotPath
		? placeInWrapper(input, childNodes, rowComponent.slotPath)
		: ranged
			? { nodes: ranged, rowRoot: ranged[0] as ResumeRowRoot }
			: { nodes: childNodes, rowRoot: childNodes.find((node) => node.nodeType === 1) };
	const rowRoot = placed.rowRoot as ResumeRowRoot | undefined;
	if (!rowRoot)
		throw rowComponentError(
			input.repeat,
			'MARKLESS_REPEAT_ROW_COMPONENT_EMPTY',
			'built no row from its component, and half a row is worse than none.',
		);
	const row: MintedRow = {
		rowRoot,
		nodes: placed.nodes,
		commit: () =>
			commitMintedRow(input.registration, rendered, elementsByHostId, input.repeat, {
				branches,
				comments,
				rowKey: input.rowKey,
				rowSegment,
				...(row.replaced ? { replaced: row.replaced } : {}),
			}),
	};
	return row;
}

// The old child's nodes are the run the marker's place starts, as many as its render made.
function placeMintedChild(
	input: ComponentRowInput,
	before: RenderedComponentRow,
	after: RenderedComponentRow,
	liveRow: ResumeDomElement,
): { readonly row: MintedRow; readonly place: () => void } | undefined {
	const [kids, from] = wrappedChildPlace(input.parent, input.repeat, liveRow),
		count = parseRowNodes(input.parent, input.repeat, before.rendered.html).length,
		outgoing = Array.from(kids).slice(from, from + count);
	if (count === 0 || outgoing.length !== count) return undefined;
	const { rendered, rowSegment } = after;
	assertRowWidgetsResolved(input.repeat, rendered.state, input.enclosing);
	const childNodes = parseRowNodes(input.parent, input.repeat, rendered.html);
	const elementsByHostId = resolveRowHosts(input.repeat, childNodes, rendered.view);
	const comments = rowComments(childNodes);
	const branches = resolveRowBranches(input.repeat, comments, rendered.view);
	const row: MintedRow = {
		rowRoot: liveRow,
		nodes: [liveRow],
		commit: () =>
			commitMintedRow(input.registration, rendered, elementsByHostId, input.repeat, {
				branches,
				comments,
				rowKey: input.rowKey,
				rowSegment,
				outgoing,
			}),
	};
	const place = () => {
		(outgoing[0] as ReplaceableNode).replaceWith?.(...childNodes);
		for (const node of outgoing.slice(1)) (node as ReplaceableNode).replaceWith?.();
		for (
			let node: ResumeDomElement | null | undefined = input.parent;
			node;
			node = node.parentElement
		)
			if (node.__marklessCensus) {
				spliceCensus(node.__marklessCensus, outgoing, childNodes);
				break;
			}
	};
	return { row, place };
}

/**
 * The row element the author wrapped the component in, minted and filled.
 *
 * The wrapper is markup the record already carries, so it goes through the
 * template mint; the child's nodes then replace the marker `slotPath` names,
 * leaving one row whose root is the wrapper and whose events the repeat wires
 * off row-relative paths exactly as a served row's.
 */
function placeInWrapper(
	input: {
		readonly parent: ResumeDomElement;
		readonly repeat: ResumeKeyedRepeatRecord;
		readonly item: unknown;
		readonly graph: RuntimeGraph;
		readonly wrapperValues?: ReadonlyArray<unknown>;
	},
	childNodes: ReadonlyArray<ResumeDomNode>,
	slotPath: ReadonlyArray<number>,
): { readonly nodes: ReadonlyArray<ResumeDomNode>; readonly rowRoot: ResumeDomElement } {
	const wrapper = mintRowNodes(
		input.parent,
		input.repeat,
		input.item,
		input.graph,
		input.wrapperValues,
	);
	const marker = nodeAtPath(wrapper.nodes, slotPath) as ReplaceableNode | undefined;
	if (!marker?.replaceWith || childNodes.length === 0)
		throw rowComponentError(
			input.repeat,
			'MARKLESS_REPEAT_ROW_COMPONENT_SLOT_MISSING',
			`built no place for its component at row path ${slotPath.join('.')}.`,
		);
	marker.replaceWith(...childNodes);
	return wrapper;
}

type ReplaceableNode = ResumeDomNode & {
	readonly replaceWith?: (...nodes: ReadonlyArray<ResumeDomNode>) => void;
};

type MintedState = Omit<ProtocolStatePayload, 'version'>;
/** What a row's commit reads of its render; an arm that closed to nothing has no more than this. */
export type MintedRecords = {
	readonly html?: string;
	readonly state: MintedState;
	readonly view: Omit<ProtocolViewPayload, 'version' | 'locators'>;
};

// Registration reads the same seven record kinds a settled arm does, so it goes
// through the one registrar rather than a second spelling of it.
export async function commitMintedRow(
	registration: RowRegistration,
	rendered: MintedRecords,
	elementsByHostId: ReadonlyMap<string, ResumeDomElement>,
	repeat: ResumeKeyedRepeatRecord,
	row: {
		readonly branches: ReadonlyArray<ResumeArmBranchRecord>;
		readonly comments: ReadonlyArray<ResumeDomComment>;
		readonly rowKey: unknown;
		readonly rowSegment: string;
		readonly replaced?: ReadonlyArray<ResumeDomNode>;
		/** A wrapped child built again: the nodes of the one it replaced. */
		readonly outgoing?: ReadonlyArray<ResumeDomNode>;
	},
): Promise<void> {
	const { branches } = row;
	let lists = rendered.view.keyedRepeats ?? [];
	if (
		(typeof __MARKLESS_CLOSED_ROW_LISTS__ === 'undefined' || __MARKLESS_CLOSED_ROW_LISTS__) &&
		branches.some((branch) => branch.escalates)
	) {
		const { marklessInstancePath: at } = await loadInstanceScope();
		// A list in an @if that has to run comes with that @if's own render, once it shows.
		lists = lists.filter(
			(list) =>
				elementsByHostId.has(list.parentHostNodeId) ||
				!branches.some((branch) => branch.escalates && at(branch.id) === at(list.id)),
		);
	}
	const armRecords: ResumeArmRecordSet = {
		...((typeof __MARKLESS_LATE_SPREADS__ === 'undefined' || __MARKLESS_LATE_SPREADS__) &&
			rendered.view.lateSpreads && { lateSpreads: rendered.view.lateSpreads }),
		locators: [],
		events: rendered.view.events,
		domUpdates: rendered.view.domUpdates,
		behaviors: rendered.view.behaviors,
		elementHandles: rendered.view.elementHandles,
		keyedRepeats: lists,
		branches,
		asyncBoundaries: rendered.view.asyncBoundaries as ResumeArmRecordSet['asyncBoundaries'],
	};
	const deps = await registration.armRegistrationDeps(armRecords);
	// A row built again under its key releases every host its old row registered.
	const gone = row.outgoing ?? row.replaced ?? [];
	for (const [hostNodeId, element] of deps.elementsByHostId)
		// Content an author moved out of its row outlives it, still under the names this row takes.
		if (
			(elementsByHostId.get(hostNodeId) ?? element) !== element ||
			gone.some((node) => node === element || (node as ResumeDomElement).contains?.(element))
		)
			deps.disposeHost(hostNodeId);
	const returning = rendered.state.computed.filter((node) => !node.async && deps.graph?.holds?.(node.graphNodeId));
	await seedMintedGraphNodes(deps, rendered.state);
	if (deps.graph) evaluatorModule?.marklessNoteMintedRow(deps.graph, row.rowSegment);
	await mergeMintedWidgetRoots(deps, rendered.state, repeat, row.rowSegment);
	const { registerArmRecordSet } = await import('../resume-commit-arm.ts');
	await registerArmRecordSet(
		deps,
		registration.installArmEventType,
		mintedRowBoundary(repeat, row.rowKey),
		{
			armRecords,
			elementsByHostId,
			computed: rendered.state.computed,
			...(rendered.state.sharedSeeds && { sharedSeeds: rendered.state.sharedSeeds }),
			comments: row.comments,
		},
	);
	// Until the row's own @if was registered, the one it had before it left held these back.
	for (const node of returning) deps.graph!.read(node.graphNodeId);
}

type EnclosingWidgets = {
	readonly instancePath: string;
	readonly roots: ReadonlyMap<string, string>;
	/** Live widgets exist, but nothing on the page says where this repeat stands among them. */
	readonly unplaced?: boolean;
};

/**
 * The path a minted row's key is spelled against.
 *
 * A row key is unique only WITHIN one rendered repeat, so the segment carries a
 * path that tells two renderings of one `@for` apart. The record's own
 * `instancePath` is that path - composition writes it per rendered repeat - and
 * it answers where the collection cannot: two family roots over ONE page-level
 * collection read a node in page space, so a key taken from the collection is
 * spelled identically by both and the second row collides with the first. A
 * repeat the root module authored ships no path and falls back to the
 * collection's, which is the same answer it always gave.
 */
function rowKeyInstancePath(
	repeat: Pick<ResumeKeyedRepeatRecord, 'instancePath'>,
	enclosing: Pick<EnclosingWidgets, 'instancePath'>,
): string {
	return repeat.instancePath ?? enclosing.instancePath;
}

/**
 * The rendered widgets the repeat host stands inside, off the LIVE graph.
 *
 * Two questions, because a repeat reaches a widget two ways. The collection node
 * answers when the widget OWNS the collection: its instance path is a live
 * position at or above the repeat host, and walking the registry from there
 * reaches the instances an ancestor widget really rendered. A consumer's `@for`
 * projected into a family root owns its collection itself, so that path is page
 * space and answers nothing - while the rows still stand inside the rendered
 * family. Where they stand is the second question, and the live host census
 * answers it: a host id names its instance, and a host holding the repeat's
 * parent names an instance the repeat is inside.
 *
 * What the rows are KEYED by is a third question, answered by the record's own
 * `instancePath` rather than by anything here - see `rowKeyInstancePath`.
 */
export function enclosingWidgetsFor(
	graph: RuntimeGraph,
	repeat: ResumeKeyedRepeatRecord,
	parent: ResumeDomElement,
	hosts: ReadonlyMap<string, ResumeDomElement> | undefined,
	surface: PrerenderDataSurface,
): Awaitable<EnclosingWidgets> {
	return marklessThen(loadInstanceScope(), (instanceScope) => {
		const instancePath = instanceScope.marklessInstancePath(repeat.collectionGraphNodeId);
		const registry = instanceScope.marklessGraphWidgetRegistry(graph);
		if (registry.rootPaths.size === 0) return { instancePath, roots: new Map() };
		const roots = new Map(instanceScope.marklessEnclosingWidgetRoots(instancePath, registry));
		const rowPath = rowEdgeInstancePath(surface, repeat);
		const unplaced = rowPath === undefined && !hosts?.size;
		for (const [definitionId, rootPath] of instanceScope.marklessWidgetRootsAroundPaths(
			registry,
			rowPath === undefined
				? hostInstancePathsAround(parent, hosts, instanceScope.marklessInstancePath)
				: new Set([rowPath]),
		))
			if (!roots.has(definitionId)) roots.set(definitionId, rootPath);
		// A widget the page itself roots is spelled bare, which is already its live instance.
		for (const [id, rootPath] of registry.rootPaths) if (rootPath === '' && !roots.has(id)) roots.set(id, '');
		return { instancePath, roots, ...(unplaced && { unplaced }) };
	});
}

// Host ids number a child among its parent's children and widget roots by its module edge, so only the row edge's symbol prefix is in the roots' space.
function rowEdgeInstancePath(
	surface: PrerenderDataSurface,
	repeat: ResumeKeyedRepeatRecord,
): string | undefined {
	const row = repeat.rowComponent!;
	if (!row.componentEdgeId) return undefined;
	const found = marklessOwningSurface(
		surface,
		row.componentName,
		repeat.ownerHostNodeId ?? repeat.parentHostNodeId,
	);
	const edge = (found?.surface ?? surface).components[row.componentName]?.edges?.find(
		(candidate) => candidate.id === row.componentEdgeId,
	);
	return edge && (repeat.instancePath ?? found?.symbolPrefix ?? '') + edge.symbolPrefix;
}

// The instance paths of the live hosts the repeat's rows sit inside, walked up
// through the census rather than looked up: a host id names its instance.
function hostInstancePathsAround(
	parent: ResumeDomElement,
	hosts: ReadonlyMap<string, ResumeDomElement> | undefined,
	instancePathOf: (id: string) => string,
): ReadonlySet<string> {
	const paths = new Set<string>();
	if (!hosts?.size) return paths;
	const ancestors = new Set<ResumeDomElement>();
	for (let node: ResumeDomElement | null | undefined = parent; node; node = node.parentElement)
		ancestors.add(node);
	for (const [hostNodeId, element] of hosts)
		if (ancestors.has(element)) paths.add(instancePathOf(hostNodeId));
	return paths;
}

// A part outside every root of its family reads the page-space node, as the server draws it; only a row
// whose place among the live widgets is unknown could be standing inside one it missed.
export function assertRowWidgetsResolved(
	repeat: ResumeKeyedRepeatRecord,
	state: ProtocolStatePayload,
	enclosing: EnclosingWidgets,
): void {
	if (!enclosing.unplaced) return;
	for (const definition of state.sharedDefinitions ?? []) {
		if (definition.scope !== 'subtree') continue;
		if (definition.id.startsWith('shared:') && enclosing.roots.get(definition.id) !== '')
			throw rowComponentError(
				repeat,
				'MARKLESS_REPEAT_ROW_COMPONENT_WIDGET_UNRESOLVED',
				`built a row reading ${definition.id}, which neither the row nor any live widget the repeat stands inside owns.`,
			);
	}
}

/**
 * The row's own cells, written into the live graph before anything reads them.
 *
 * Node ids are already instance-qualified by composition, so a second row of the
 * same component writes different nodes - which is what keeps two minted rows
 * independent without any declare() on the graph.
 */
async function seedMintedGraphNodes(
	deps: ArmRegistrationDeps,
	state: MintedState,
): Promise<void> {
	const graph = deps.graph;
	if (!graph) throw new Error('Markless minted row registration has no graph to write into.');
	for (const cell of state.cells) {
		// A held state the row read was rendered from its shown value; the graph already holds the written one.
		if (graph.paintHold?.()?.shows(cell.graphNodeId)) continue;
		// A page-wide cell has one value for every row: written back, it would undo what changed since this row was drawn.
		if (
			PROTOCOL_PAGE_SPACE_ID_PREFIXES.some((prefix) => cell.graphNodeId.startsWith(prefix)) &&
			graph.read(cell.graphNodeId, []) !== undefined
		) {
			deps.graphNodeIds?.add?.(cell.graphNodeId);
			continue;
		}
		const direct = (cell as { readonly directValue?: unknown }).directValue;
		graph.write({
			graphNodeId: cell.graphNodeId,
			value:
				direct !== undefined
					? direct
					: cell.value === undefined
						? undefined
						: await deserializeGraphValue(cell.value as SerializedGraphPayload),
		});
		// Debug builds refuse a DOM update against a graph node the registration
		// census never heard of, and a minted row's nodes are born after it.
		deps.graphNodeIds?.add?.(cell.graphNodeId);
	}
	for (const computed of state.computed) {
		deps.graphNodeIds?.add?.(computed.graphNodeId);
		// A served-style value, which a keyed @for in the row reads before any dependency moves.
		if (computed.async || (computed.directValue === undefined && computed.value === undefined)) {
			// A row that was here before drew this anew; what the graph kept from then would hide the next change.
			if (!computed.async && graph.holds?.(computed.graphNodeId)) graph.read(computed.graphNodeId, []);
			continue;
		}
		graph.write({
			graphNodeId: computed.graphNodeId,
			value:
				computed.directValue !== undefined
					? computed.directValue
					: await deserializeGraphValue(computed.value as SerializedGraphPayload),
		});
	}
	// A subtree-scoped definition owns nodes the row's cells never list - the ones
	// its parts reach only through the definition - and the census counts those too.
	for (const definition of state.sharedDefinitions ?? [])
		for (const graphNodeId of definition.graphNodeIds) deps.graphNodeIds?.add?.(graphNodeId);
}

/**
 * The row's own rendered widgets, filed against the live page graph.
 *
 * A graph's widget registry is minted once, from the definitions the payload
 * served, and a row born after that carries roots no served definition names.
 * Its parts would otherwise resolve their subtree-scoped ids against another
 * row's root, or against none at all, so the row's registry is merged in before
 * any record that reads it is registered.
 */
async function mergeMintedWidgetRoots(
	deps: ArmRegistrationDeps,
	state: MintedState,
	repeat: ResumeKeyedRepeatRecord,
	rowSegment: string,
): Promise<void> {
	const definitions = (state.sharedDefinitions ?? []).filter(
		(definition) => definition.scope === 'subtree',
	);
	const [{ marklessComposedWidgetRegistry }, instanceScope] = await Promise.all([
		import('./composition.ts'),
		import('./instance-scope.ts'),
	]);
	const composed = marklessComposedWidgetRegistry(state);
	if (!composed && definitions.length === 0) return;
	const registry = instanceScope.marklessGraphWidgetRegistry(deps.graph);
	const note = (id: string, rootPath: string): void => {
		const held = registry.rootPaths.get(id);
		if (held !== undefined && held !== rootPath)
			throw rowComponentError(
				repeat,
				'MARKLESS_REPEAT_ROW_COMPONENT_WIDGET_COLLISION',
				`built a widget root for ${id} at "${rootPath}" that a live root already claims at "${held}".`,
			);
		instanceScope.marklessNoteWidgetRoot(registry, id, rootPath);
	};
	// The composition also holds the shorter paths it passed through, which name nothing on the page.
	for (const [id, rootPath] of composed?.rootPaths ?? []) if (id.startsWith(rowSegment)) note(id, rootPath);
	// Composition answers for the roots it merged; a definition the row serves
	// outright - a root the row IS - is filed the way the graph files its own.
	for (const definition of definitions) {
		const rootPath = instanceScope.marklessInstancePath(definition.id);
		note(definition.id, rootPath);
		for (const projectionId of definition.projectionIds ?? []) note(projectionId, rootPath);
		// A root OUTSIDE the row is filed again under the row's own path: the row's
		// symbols run there, and the registry walk only ever chops segments off the
		// right, so from inside the row it could never reach an ancestor otherwise.
		if (!rootPath.startsWith(rowSegment))
			note(rowSegment + definition.id.slice(rootPath.length), rootPath);
	}
}

let valueDecoderPromise:
	| Promise<typeof import('../../../serializer/src/value-decode-client.ts')>
	| undefined;
async function deserializeGraphValue(payload: SerializedGraphPayload): Promise<unknown> {
	valueDecoderPromise ??= import('../../../serializer/src/value/decode-client-lazy.ts');
	return (await valueDecoderPromise).deserializeGraphValueForClient(payload);
}

/**
 * The owner's own id prefix, recovered from the parent host the record names.
 *
 * A repeat whose owner is the page root has none; one owned by a composed child
 * carries that child's prefix on every host it declares, and the record's
 * `parentHostNodeId` is the same host spelled in page space. A projected repeat
 * is the exception: its parent host belongs to the CHILD it renders into, and
 * `ownerHostNodeId` is the owner-space host that question has to be asked of. An
 * owner whose root is that child has no host at all; the repeat's id still names it.
 */
function ownerIdPrefix(
	surface: PrerenderDataSurface,
	componentName: string,
	repeat: ResumeKeyedRepeatRecord,
): string {
	const ownerHost = repeat.ownerHostNodeId ?? repeat.parentHostNodeId;
	let longest = '';
	for (const hostNodeId of surface.components[componentName]?.hostNodeIds ?? []) {
		if (hostNodeId.length <= longest.length) continue;
		if (ownerHost.endsWith(hostNodeId)) longest = hostNodeId;
	}
	return longest ? ownerHost.slice(0, -longest.length) : (instanceScopeModule?.marklessInstancePath(repeat.id) ?? '');
}

export function parseRowNodes(
	parent: ResumeDomElement,
	repeat: ResumeKeyedRepeatRecord,
	html: string,
): ReadonlyArray<ResumeDomNode> {
	const template = parent.ownerDocument?.createElement?.('template');
	if (!template)
		throw rowComponentError(
			repeat,
			'MARKLESS_REPEAT_ROW_COMPONENT_RENDERER_MISSING',
			'has no document to build a component row with.',
		);
	return markupNodes<ResumeDomNode>(template, html, parent as MarkupParent);
}

/**
 * The minted row's hosts, by the dom-order index each locator was rendered at.
 *
 * The row's records come out of the row's OWN render, so the indexes count the
 * row's elements from its root - not the page's, which the row has not joined
 * yet when this runs.
 */
export function resolveRowHosts(
	repeat: ResumeKeyedRepeatRecord,
	nodes: ReadonlyArray<ResumeDomNode>,
	view: ProtocolViewPayload,
): ReadonlyMap<string, ResumeDomElement> {
	const elements: ResumeDomElement[] = [];
	(function visit(list: Iterable<ResumeDomNode>): void {
		for (const node of list) {
			if (node.nodeType === 1) elements.push(node as ResumeDomElement);
			visit(node.childNodes ?? []);
		}
	})(nodes);
	const byHostId = new Map<string, ResumeDomElement>();
	for (const locator of view.locators) {
		const element = elements[locator.index];
		if (!element)
			throw rowComponentError(
				repeat,
				'MARKLESS_REPEAT_ROW_COMPONENT_LOCATOR_MISSING',
				`built a row with no element at dom-order index ${locator.index} for host ${locator.hostNodeId}.`,
			);
		const expected = locator.tagName.toLowerCase();
		if (expected !== '*' && (element.tagName ?? '').toLowerCase() !== expected)
			throw rowComponentError(
				repeat,
				'MARKLESS_REPEAT_ROW_COMPONENT_LOCATOR_MISMATCH',
				`expected <${expected}> at dom-order index ${locator.index} and built <${(element.tagName ?? '').toLowerCase()}>.`,
			);
		byHostId.set(locator.hostNodeId, element);
	}
	return byHostId;
}

/**
 * The minted row's branch anchors, by the comment order each was rendered at.
 *
 * Same reading as the row's element locators, one node kind over: the record's
 * indexes count the row's OWN comments, because the row was rendered alone and
 * the page census never counted a comment it had not served. Resolving them here
 * hands the registrar live nodes, which is the one form it accepts from a caller
 * that owns its own census.
 */
export function resolveRowBranches(
	repeat: ResumeKeyedRepeatRecord,
	comments: ReadonlyArray<ResumeDomComment>,
	view: ProtocolViewPayload,
): ReadonlyArray<ResumeArmBranchRecord> {
	const records = view.branches ?? [];
	if (!records.length) return [];
	const anchorAt = (index: number, name: string, id: string): ResumeDomComment => {
		const comment = comments[index];
		if (!comment)
			throw rowComponentError(
				repeat,
				'MARKLESS_REPEAT_ROW_COMPONENT_ANCHOR_MISSING',
				`built a row with no comment at row-relative index ${index} for the ${name} of branch ${id}.`,
			);
		return comment;
	};
	return records.map(
		(record) =>
			({
				...record,
				startAnchor: anchorAt(record.startAnchor.index, 'start anchor', record.id),
				endAnchor: anchorAt(record.endAnchor.index, 'end anchor', record.id),
			}) as ResumeArmBranchRecord,
	);
}

// The row's comment census, which its branch and @try records count their anchors in.
export function rowComments(nodes: ReadonlyArray<ResumeDomNode>): ReadonlyArray<ResumeDomComment> {
	const comments: ResumeDomComment[] = [];
	(function visit(list: Iterable<ResumeDomNode>): void {
		for (const node of list) {
			if (node.nodeType === 8 && !isUncountedComment(node as ResumeDomComment))
				comments.push(node as ResumeDomComment);
			visit(node.childNodes ?? []);
		}
	})(nodes);
	return comments;
}

// A minted row is not an arm; it borrows the registrar's boundary slot to name
// the flip subscriptions it owns. Per ROW, because that slot is what the branch
// runtime releases before it rewires - one shared name and a second row would
// tear down the first row's flips.
function mintedRowBoundary(
	repeat: ResumeKeyedRepeatRecord,
	rowKey: unknown,
): ResumeAsyncBoundaryRecord {
	return {
		id: `markless-row-component-mint:${repeat.id}:${String(rowKey)}`,
	} as ResumeAsyncBoundaryRecord;
}

function rowComponentError(repeat: ResumeKeyedRepeatRecord, code: string, detail: string): Error {
	const error = new Error(`${code}: ${repeat.id} ${detail}`) as Error & Record<string, unknown>;
	error.name = 'KeyedRepeatRuntimeError';
	error.code = code;
	error.severity = 'error';
	error.phase = 'runtime';
	error.repeatId = repeat.id;
	error.docsUrl = `https://markless.dev/errors/${code}`;
	return error;
}
