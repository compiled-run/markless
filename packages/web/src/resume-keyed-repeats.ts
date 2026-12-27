import type { RuntimeGraph } from '@markless/runtime';
import type {
	ElementHandleRegistry,
	PaintSnapshot,
	ResumeDomElement,
	ResumeDomNode,
	ResumeKeyedRepeatRecord,
	ResumeNestedRepeatsHost,
	ResumeRenderDataThunk,
	ResumeRepeatRowHook,
	ResumeRowRoot,
	ResumeRuntimeInput,
	ResumeViewRecord,
	RowBehaviorsLoader,
	SlotRead,
} from './resume-types.ts';
import type { DisposedRepeatRow, ResumeEventWiring } from './resume-events.ts';
import { asyncPlanes } from './reconcile-plane-slot.ts';
import { PROTOCOL_PROP_GRAPH_NODE_PREFIX } from '../../serializer/src/protocol/prop-prefix.ts';
import { elementsOf, marklessElementAt, pageNodes } from './resume-anchor-census.ts';
declare const __MARKLESS_JOINED_KEYS__: boolean;
declare const __MARKLESS_UNBUILT_ROWS__: boolean;
declare const __MARKLESS_DEV_ENABLED__: boolean;

// Nothing has moved yet, so deriving a computed collection reproduces the served rows.
export async function primeKeyedRepeatCollections(input: {
	readonly graph: RuntimeGraph;
	readonly repeats: ReadonlyArray<ResumeKeyedRepeatRecord>;
	readonly computed: NonNullable<ResumeRuntimeInput['state']>['computed'];
	readonly root: ResumeDomElement;
	readonly loadSymbol: ResumeRuntimeInput['loadSymbol'];
	readonly elementHandles: ElementHandleRegistry;
	// An arm's own computeds derive again: a closed instance may have left its value at the node.
	readonly arm?: ReadonlySet<string>;
}): Promise<void> {
	const backing = new Set(
		input.repeats.flatMap((repeat) =>
			repeat.collectionGraphNodeId ? [repeat.collectionGraphNodeId] : [],
		),
	);
	if (backing.size === 0) return;
	for (const record of input.computed ?? []) {
		if (!backing.has(record.graphNodeId)) continue;
		const { deriveSymbolId } = record;
		if (record.async !== false || typeof deriveSymbolId !== 'string') continue;
		if (!input.arm?.has(record.graphNodeId) && input.graph.read(record.graphNodeId, []) !== undefined) continue;
		await (
			await import('./resume-sync-computed.ts')
		).refreshSyncComputed({
			computed: { ...record, deriveSymbolId },
			records: input.computed,
			graph: input.graph,
			root: input.root,
			loadSymbol: input.loadSymbol,
			elementHandles: input.elementHandles,
		});
	}
}

type RepeatReadableGraph = Pick<RuntimeGraph, 'read'>;
// A nested repeat's instance carries the segments of the rows it stands in, outermost first.
export type RowScopedRepeat = ResumeKeyedRepeatRecord & { readonly rowPath?: string };
let armRows: typeof import('./resume-repeat-branch-arm.ts') | undefined;
// Loaded only on a page with a list whose rows are not one element each.
let rowRanges: typeof import('./fns/served-row-ranges.ts') | undefined;
declare const __MARKLESS_ROW_BEHAVIORS__: boolean;
// False when no component in a @for row is handed a value that also reads page state.
declare const __MARKLESS_ROW_PROP_VALUES__: boolean;
let rowBehaviors: typeof import('./fns/row-behaviors.ts') | undefined;
const rowNodes = (row: ResumeRowRoot): ResumeDomNode[] =>
	row.nodeType === 1 ? [row] : rowRanges!.rowRangeNodes(row);

// The mint loader is written into `__marklessRowMint` by the app's resume module only when a repeat can build; naming it here would ship it to every app.
type RowMint = typeof import('./fns/row-mint.ts') &
	Partial<import('./fns/row-component-mint.ts').RowComponentMintApi> &
	Partial<ReturnType<typeof import('./fns/row-branch-mint.ts').marklessRowBranches>> &
	Partial<ReturnType<typeof import('./fns/update-moments-exit.ts').marklessExitPart>>;
type RowComponentHost = import('./fns/row-component-mint.ts').RowComponentMintHost;
type RowMintHost = {
	readonly __marklessRowMint?: (
		renderData?: ResumeRenderDataThunk,
		graph?: RuntimeGraph,
		host?: RowComponentHost,
	) => Promise<RowMint>;
	// Row parts by name (a row's @if, a live @empty arm, leaving rows); each page adds its own.
	readonly __marklessRowParts?: Readonly<Record<string, () => Promise<Partial<RowMint>>>>;
};
type RowMintCell = { mint?: RowMint; load?: Promise<RowMint>; hosted?: boolean };
const rowMintCells = new WeakMap<object, RowMintCell>();
const noGraphKey = {};
function rowMintCell(graph?: RuntimeGraph): RowMintCell {
	const key = graph ?? noGraphKey;
	let cell = rowMintCells.get(key);
	if (!cell) rowMintCells.set(key, (cell = {}));
	return cell;
}
function loadRowMint(
	renderData?: ResumeRenderDataThunk,
	graph?: RuntimeGraph,
	host?: RowComponentHost,
): Promise<RowMint> | undefined {
	const { __marklessRowMint: load, __marklessRowParts: parts = {} } = globalThis as RowMintHost;
	if (!load) return undefined;
	const cell = rowMintCell(graph);
	// A @try's repeat may load it hostless.
	if (host && !cell.hosted) cell.load = undefined;
	cell.hosted ||= !!host;
	return (cell.load ||= Promise.all([load(renderData, graph, host), ...Object.values(parts).map((part) => part())]).then(
		(loaded) => (cell.mint = Object.assign({}, ...loaded)),
	));
}

export function validateOneRepeat(
	graph: RepeatReadableGraph,
	repeat: ResumeKeyedRepeatRecord,
): void {
	const duplicate = firstDuplicateRepeatKey(repeat, readKeyedRepeatCollection(graph, repeat));
	if (duplicate) throw duplicateRepeatKeyError(repeat, duplicate.key);
}
export function findRepeatItemByKey(
	graph: RepeatReadableGraph,
	repeat: ResumeKeyedRepeatRecord,
	key: unknown,
): unknown {
	for (const [index, item] of readKeyedRepeatCollection(graph, repeat).entries())
		if (Object.is(repeatItemKey(item, repeat, index), key)) return item;
}
export function rowLocals(
	graph: RepeatReadableGraph,
	repeat: ResumeKeyedRepeatRecord,
	key: unknown,
): Record<string, unknown> {
	const items = readKeyedRepeatCollection(graph, repeat),
		index = items.findIndex((item, at) => Object.is(repeatItemKey(item, repeat, at), key));
	return { [repeat.itemName]: items[index], ...(repeat.indexName && { [repeat.indexName]: index }) };
}
export function findKeyedRepeatRowEventMatch(input: {
	readonly graph: RepeatReadableGraph;
	readonly view: Pick<ResumeViewRecord, 'keyedRepeats'>;
	readonly elementsByHostId: Map<string, ResumeDomElement>;
	readonly target: ResumeDomElement | null | undefined;
	readonly eventName: string;
	readonly materializeHost: (hostNodeId: string) => ResumeDomElement | undefined;
}):
	| {
			readonly element: ResumeDomElement;
			readonly match: import('./resume-events.ts').ResumeRowEventMatch;
	  }
	| undefined {
	for (let element = input.target; element; element = element.parentElement ?? null) {
		for (const repeat of input.view.keyedRepeats ?? []) {
			const rowEvents = repeat.rowEvents.filter(
				(rowEvent) => rowEvent.eventName === input.eventName,
			);
			if (rowEvents.length === 0) continue;
			if (element === input.target) validateOneRepeat(input.graph, repeat);
			const parent =
				input.elementsByHostId.get(repeat.parentHostNodeId) ??
				input.materializeHost(repeat.parentHostNodeId);
			if (!parent) continue;
			if (repeat.branchArm && armRows?.hiddenBranchArm(parent, repeat)) continue;
			let rowRoot: ResumeDomElement | null | undefined = element;
			while (rowRoot && rowRoot.parentElement !== parent) rowRoot = rowRoot.parentElement;
			for (const rowEvent of rowRoot ? rowEvents : [])
				if (marklessElementAt(rowRoot, rowEvent.hostPath) === element) {
					const items = readKeyedRepeatCollection(input.graph, repeat);
					const rowIndex = repeatRowElements(parent, repeat, items.length).indexOf(rowRoot!);
					if (rowIndex < 0) break;
					const rowKey = repeatItemKey(items[rowIndex], repeat, rowIndex);
					return { element, match: { repeat, parent, rowRoot: rowRoot!, rowKey, rowEvent } };
				}
		}
	}
}
export function wireKeyedRepeats(
	input: {
		readonly graph: RuntimeGraph;
		readonly view: ResumeViewRecord;
		readonly elementsByHostId: Map<string, ResumeDomElement>;
		readonly events: ResumeEventWiring;
		readonly storeContainerSubscription: (release: () => void) => void;
		readonly renderData?: ResumeRenderDataThunk;
		readonly root?: ResumeDomElement;
		readonly pageRepeats?: ReadonlyArray<ResumeKeyedRepeatRecord>;
		readonly painted?: PaintSnapshot;
		readonly built?: true;
	},
	rowComponentHost?: RowComponentHost,
	onRow?: ResumeRepeatRowHook,
): void | Promise<void> {
	const repeats = input.view.keyedRepeats ?? [],
		pageRepeats = input.pageRepeats ?? repeats;
	// A list in a row built since the page loaded is in no page record, so its own reads are noted too.
	const painted = input.painted ?? { moved: movedSincePaint(input.graph, repeats.concat(pageRepeats)) };
	// Only a changeable component row rewrites a prop node composition left in place; with none, every such list is fixed.
	const rowsChange = pageRepeats.some(
		(each) =>
			each.rowComponent &&
			!each.fixed &&
			!!each.collectionGraphNodeId &&
			!isProp(each.collectionGraphNodeId),
	);
	// An onIdle or onVisible handler started this runtime and no reader has acted yet: only a row it built needs its lists drawn.
	const deferredStart = !input.built && typeof input.root?.__marklessDelegatedDispatch === 'string';
	const nested = !onRow && (globalThis as ResumeNestedRepeatsHost).__marklessNestedRepeats;
	if (nested) return nested({ ...input, pageRepeats, painted }, rowComponentHost);
	if (!armRows && repeats.some((repeat) => repeat.branchArm))
		return import('./resume-repeat-branch-arm.ts').then((module) => {
			armRows = module;
			return wireKeyedRepeats({ ...input, painted }, rowComponentHost, onRow);
		});
	if (!rowRanges && repeats.some((repeat) => repeat.rowRange))
		return import('./fns/served-row-ranges.ts').then((module) => {
			rowRanges = module;
			return wireKeyedRepeats({ ...input, painted }, rowComponentHost, onRow);
		});
	if (
		(typeof __MARKLESS_ROW_BEHAVIORS__ === 'undefined' || __MARKLESS_ROW_BEHAVIORS__) &&
		!rowBehaviors &&
		(globalThis as RowBehaviorsLoader).__marklessRowBehaviors &&
		repeats.some((repeat) => repeat.rowBehaviors)
	)
		return (globalThis as RowBehaviorsLoader).__marklessRowBehaviors!().then((module) => {
			rowBehaviors = module;
			return wireKeyedRepeats({ ...input, painted }, rowComponentHost, onRow);
		});
	for (const repeat of repeats) validateOneRepeat(input.graph, repeat);
	const armsWired: Array<Promise<unknown>> = [];
	for (const repeat of repeats) {
		const parent = input.elementsByHostId.get(repeat.parentHostNodeId);
		if (!parent) continue;
		const items = painted.collections?.get(repeat.id) ?? readKeyedRepeatCollection(input.graph, repeat),
			rowRootsByKey = new Map<unknown, ResumeRowRoot>(),
			served = new Map<unknown, [unknown, number, unknown]>(),
			slots: RowSlots = {
				values: new Map(),
				ready: !repeat.rowTemplate?.componentName && !repeat.rowTemplate?.branchSlots,
			};
		painted.collections?.delete(repeat.id);
		const registerRowEvents = (rowRoot: ResumeRowRoot, rowKey: unknown, arms?: true, built?: true): void => {
			rowRoot.__marklessRowLocals = () => rowLocals(input.graph, repeat, rowKey);
			const armHost = (at: Parameters<NonNullable<RowMint['armEventHost']>>[2]) =>
				cell?.mint?.armEventHost?.(rowRoot as ResumeDomElement, repeat, at, slots.values.get(rowKey));
			if (typeof __MARKLESS_ROW_BEHAVIORS__ === 'undefined' || __MARKLESS_ROW_BEHAVIORS__)
				rowBehaviors?.row(input, repeat, rowRoot, rowKey, arms, built, armHost);
			// A ranged row's addresses start at the nodes between its comments.
			const content = rowRoot.nodeType === 1 ? rowRoot : rowRanges!.rowRangeContent(rowRoot);
			for (const rowEvent of repeat.rowEvents) {
				if (arms && !rowEvent.arm) continue;
				const host = rowEvent.arm
					? armHost(rowEvent)
					: marklessElementAt(content, rowEvent.hostPath);
				if (!host) continue;
				input.events.addRowEvent(host, { repeat, parent, rowRoot, rowKey, rowEvent });
			}
			onRow?.(repeat, content, rowKey, armHost, arms, built);
		};
		// A server-painted `@empty` arm is not this runtime's to remove.
		const arm: MountedEmptyArm = { mounted: false, nodes: [] };
		const builds = repeat.rowTemplate ?? repeat.emptyArm ?? repeat.rowComponent,
			cell = builds ? rowMintCell(input.graph) : undefined;
		const stale = () => slotReadGroups(repeat).map((reads) => reads.some(painted.moved));
		let paint: PaintSnapshot['moved'] | undefined;
		const adopt = (rows: ReadonlyArray<ResumeDomNode>, from: ReadonlyArray<unknown>): void => {
			// Rows taken over again show the page as it is now.
			if ((typeof __MARKLESS_ROW_PROP_VALUES__ === 'undefined' || __MARKLESS_ROW_PROP_VALUES__) && repeat.rowTemplate?.propSlots)
				paint = paint ? movedSincePaint(input.graph, [repeat]) : painted.moved;
			const moved = slots.ready ? stale() : [];
			rowRootsByKey.clear();
			slots.values.clear();
			served.clear();
			for (const [rowIndex, rowRoot] of (
				repeat.rowRange ? (rows as ReadonlyArray<ResumeRowRoot>) : elementsOf(rows)
			).entries()) {
				const item = from[rowIndex],
					rowKey = repeatItemKey(item, repeat, rowIndex);
				rowRootsByKey.set(rowKey, rowRoot);
				served.set(rowKey, [repeat.rowComponent || !slots.ready ? itemCopy(item) : item, rowIndex, item]);
				if (slots.ready)
					slots.values.set(rowKey, servedSlotValues(repeat, item, rowIndex, input.graph, slots, moved));
				registerRowEvents(rowRoot, rowKey);
			}
			if (typeof __MARKLESS_ROW_BEHAVIORS__ === 'undefined' || __MARKLESS_ROW_BEHAVIORS__)
				rowBehaviors?.sync(input, repeat, rowRootsByKey);
		};
		const follow = repeat.branchArm
			? armRows!.followBranchArm(
					parent,
					repeat,
					input,
					arm,
					adopt,
					() => readKeyedRepeatCollection(input.graph, repeat),
					() => void readyMint()?.then(apply),
				)
			: undefined;
		if (!follow) {
			arm.mounted = !input.built && items.length === 0;
			adopt(
				input.built
					? []
					: repeat.rowRange
					? rowRanges!.servedRowRanges(parent, repeat, items.length)
					: repeatRowElements(parent, repeat, items.length),
				items,
			);
		}
		if (typeof __MARKLESS_ROW_BEHAVIORS__ === 'undefined' || __MARKLESS_ROW_BEHAVIORS__) rowBehaviors?.sealed(input, repeat);
		// A DOM property, as __marklessRowLocals: the handle registry's closure stays lean.
		const onScreen = () => (follow && !follow.showing(rowRootsByKey) ? [] : [...rowRootsByKey.values()]);
		const shown = (parent.__marklessRepeatRows ??= new Map()).set(repeat.id, onScreen);
		input.storeContainerSubscription(() => shown.get(repeat.id) === onScreen && shown.delete(repeat.id));
		if (!repeat.collectionGraphNodeId || repeat.fixed) continue;
		const apply = (mint: RowMint | undefined): void => {
			if (follow && !follow.showing(rowRootsByKey)) return;
			const graph = mint?.shownRowGraph?.(input.graph, repeat, rowSlotReads(repeat)) ?? input.graph;
			if (!graph) return;
			applyKeyedRepeatRowOrder(
				graph,
				repeat,
				parent,
				rowRootsByKey,
				arm,
				mint,
				registerRowEvents,
				slots,
				follow?.end(),
			);
			if (typeof __MARKLESS_ROW_BEHAVIORS__ === 'undefined' || __MARKLESS_ROW_BEHAVIORS__)
				rowBehaviors?.sync(input, repeat, rowRootsByKey);
		};
		const readyMint = (): Promise<RowMint> | undefined =>
			loadRowMint(input.renderData, input.graph, rowComponentHost)?.then(async (mint) => {
				if (!slots.ready && repeat.rowTemplate?.componentName) {
					if (!mint.slotReader)
						throw new Error(`MARKLESS_REPEAT_ROW_SLOT_READER_MISSING: ${repeat.id}`);
					slots.read ??= await mint.slotReader(repeat, input.graph);
				}
				slots.branches ??= repeat.rowTemplate?.branchSlots && mint.branchValues;
				if ((slots.read || slots.branches) && !slots.ready) {
					const moved = stale();
					// `rows.indexOf(copy)` is -1.
					for (const [rowKey, [copy, index, item]] of served)
						slots.values.set(rowKey, servedSlotValues(repeat, textOf(copy) === textOf(item) ? item : copy, index, input.graph, slots, moved));
					slots.ready = true;
					if (slots.branches)
						for (const [rowKey, rowRoot] of rowRootsByKey) registerRowEvents(rowRoot, rowKey, true);
				}
				slots.settled = true;
				return mint;
			});
		let loading: Promise<RowMint> | undefined;
		const startLoading = (): void => {
			if (!builds || repeat.lazy) return;
			loading = readyMint();
			// Rows adopted from these very items: a reconcile would only undo the browser's own edit, as in a contenteditable.
			const applied = loading?.then(
				(mint) =>
					(!slots.moved &&
						items.length &&
						served.size === items.length &&
						readKeyedRepeatCollection(input.graph, repeat) === items) ||
					apply(mint),
			);
			void (typeof __MARKLESS_ROW_PROP_VALUES__ === 'undefined' || __MARKLESS_ROW_PROP_VALUES__
				? applied?.then(async () => {
						if (rowPropReads(repeat).some(painted.moved)) (await redraw())?.();
					})
				: applied
			)?.catch(() => {});
		};
		// No gesture changes a fixed prop list, so its row code loads when idle.
		const propCollection = !rowsChange && isProp(repeat.collectionGraphNodeId);
		// Row code wires the events inside a row's @if arm, so those wait for nothing.
		if (repeat.rowEvents.some((each) => each.arm) || !(deferredStart || propCollection)) startLoading();
		else (deferredStart ? afterReaderInput : (globalThis.requestIdleCallback ?? setTimeout))(startLoading);
		if (repeat.rowTemplate?.branchSlots && loading) armsWired.push(loading.catch(() => undefined));
		let pending: ReturnType<NonNullable<RowMint['rows']>> | undefined;
		const drawRows = (mint: RowMint) =>
			mint.rows?.(
				repeat,
				parent,
				rowRootsByKey,
				served,
				registerRowEvents,
				typeof __MARKLESS_ROW_PROP_VALUES__ === 'undefined' || __MARKLESS_ROW_PROP_VALUES__ ? paint?.values : undefined,
			);
		const settledMint = (): { mint?: RowMint } | undefined => {
			if (!builds) return {};
			if (!cell?.mint || !(slots.ready || slots.settled)) return;
			if (repeat.rowComponent && typeof pending !== 'object') pending = drawRows(cell.mint);
			if (!repeat.rowComponent || typeof pending === 'function') return cell;
		};
		// Placed as the pass's commit, so the rows land with the journal beside them.
		const redraw = () => {
			const settled = settledMint(),
				held = pending;
			pending = undefined;
			if (settled) return () => (apply(settled.mint), (held as (() => Promise<void>) | undefined)?.());
			return readyMint()?.then(async (mint) => {
				const commit = await (held ?? drawRows(mint));
				return () => (apply(mint), commit?.());
			});
		};
		// Rows mint AT the write, so the handler's next statement sees them through an element() handle.
		const observeWrites = input.graph.subscribeWrite?.({
			graphNodeId: repeat.collectionGraphNodeId,
			path: repeat.collectionPath,
			settle: () =>
				(builds && !propCollection && (!cell?.mint || !(slots.ready || slots.settled))
					? loading
					: (pending as Promise<unknown> | undefined)
				)?.then?.(() => undefined),
			run(): void {
				try {
					// Rows still being drawn hold an earlier write.
					if (typeof pending === 'object') pending = pending.then(() => drawRows(cell!.mint!)!);
					const settled = settledMint();
					if (settled && uniqueRepeatKeys(repeat, readKeyedRepeatCollection(input.graph, repeat)))
						apply(settled.mint);
				} catch {}
			},
		});
		if (observeWrites) input.storeContainerSubscription(observeWrites);
		if (builds)
			for (const [at, read] of rowSlotReads(repeat).entries())
				input.storeContainerSubscription(
					input.graph.subscribe({
						id: `keyed-repeat:${repeat.id}:read:${at}`,
						graphNodeId: read.graphNodeId,
						path: read.path,
						run: redraw,
					}),
				);
		input.storeContainerSubscription(
			input.graph.subscribe({
				id: `keyed-repeat:${repeat.id}:${repeat.collectionGraphNodeId}:${repeat.collectionPath.join('.')}`,
				graphNodeId: repeat.collectionGraphNodeId,
				path: repeat.collectionPath,
				run() {
					validateOneRepeat(input.graph, repeat);
					return redraw() ?? apply(undefined);
				},
			}),
		);
	}
	if (armsWired.length) return Promise.all(armsWired).then(() => undefined);
}
// Window capture runs before the container's dispatch, so a gesture's handler still waits for the rows it writes.
function afterReaderInput(run: () => void): void {
	const types = ['pointerover', 'pointerdown', 'focusin', 'keydown', 'click'];
	const arrive = (): void => {
		for (const type of types) removeEventListener(type, arrive, true);
		run();
	};
	for (const type of types) addEventListener(type, arrive, true);
}
// Instance segments end in ':', so a prop node's local id starts the id or follows one.
function isProp(id: string): boolean {
	return `:${id}`.includes(`:${PROTOCOL_PROP_GRAPH_NODE_PREFIX}`);
}
function applyKeyedRepeatRowOrder(
	graph: RuntimeGraph,
	repeat: ResumeKeyedRepeatRecord,
	parent: ResumeDomElement,
	rowRootsByKey: Map<unknown, ResumeRowRoot>,
	arm: MountedEmptyArm,
	mint: RowMint | undefined,
	registerRowEvents: (rowRoot: ResumeRowRoot, rowKey: unknown, arms?: true, built?: true) => void,
	slots: RowSlots,
	rangeEnd?: ResumeDomNode,
): void {
	const nextRows: ResumeRowRoot[] = [],
		focused: Array<[ResumeDomElement, number[]]> = [];
	// Every row this repeat owns, not a prefix: a row dropped off the end was stranded.
	const knownRows = new Set(rowRootsByKey.values());
	for (const [index, item] of readKeyedRepeatCollection(graph, repeat).entries()) {
		const rowKey = repeatItemKey(item, repeat, index),
			values = slots.ready ? rowSlotValues(repeat, item, index, graph, slots) : undefined,
			seen = slots.values.get(rowKey);
		// Set before the row's arm events register: they read which arm it now shows.
		if (values) slots.values.set(rowKey, values);
		let rowRoot = rowRootsByKey.get(rowKey);
		// A ranged row is never patched in place: a moved value rebuilds it.
		const focus =
			rowRoot &&
			mint &&
			(!repeat.rowComponent || repeat.rowTemplate) &&
			seen?.some((value, at) => !Object.is(value, values![at])) &&
			(rowRoot.nodeType !== 1 ||
				!mint.patchRow?.(rowRoot, repeat, seen, values!, () =>
					registerRowEvents(rowRoot!, rowKey, true),
				)) &&
			!repeat.rowComponent
				? (rowRoot.nodeType === 1 && mint.focusPath?.(rowRoot)) || []
				: undefined;
		if (focus) rowRoot = undefined;
		if (!rowRoot) {
			if (
				(typeof __MARKLESS_UNBUILT_ROWS__ === 'undefined' || __MARKLESS_UNBUILT_ROWS__) &&
				!(repeat.rowTemplate ?? repeat.rowComponent)
			) {
				if (typeof __MARKLESS_DEV_ENABLED__ === 'undefined' || __MARKLESS_DEV_ENABLED__)
					void import('./fns/unbuilt-row.ts').then((m) => m.marklessReportUnbuiltRow(repeat, rowKey));
				continue;
			}
			if (!(repeat.rowTemplate ?? repeat.rowComponent) || !mint || !values) return;
			if (repeat.emptyArm && arm.mounted && arm.nodes.length === 0)
				arm.nodes = mint.servedEmptyArm(parent, repeat, rangeEnd);
			rowRoot = mint.mintRow(parent, repeat, item, graph, values, rowRanges?.wrapRowRange);
			if (!rowRoot) return;
			if (focus?.length && rowRoot.nodeType === 1) focused.push([rowRoot, focus]);
			rowRootsByKey.set(rowKey, rowRoot);
			// Known before the anchor walk, which puts rows in front of anything unknown.
			knownRows.add(rowRoot);
			registerRowEvents(rowRoot, rowKey, undefined, true);
		}
		nextRows.push(rowRoot);
	}
	const mutableParent = parent as MutableRepeatParent;
	const currentRows = pageNodes(parent).filter((child) =>
		knownRows.has(child as ResumeRowRoot),
	) as ResumeRowRoot[];
	// Taken while every row is attached: a detached row comment no longer reaches its end.
	const currentNodes = currentRows.flatMap(rowNodes);
	if (
		currentRows.length === nextRows.length &&
		currentRows.every((row, index) => row === nextRows[index]) &&
		// Nothing-to-nothing still raises the `@empty` arm.
		(nextRows.length > 0 || arm.mounted || !repeat.emptyArm)
	)
		return;
	// Every attach and detach is reported to the pinned census, or later indexes shift.
	const census = censusRoot(parent);
	if (arm.mounted && nextRows.length > 0 && arm.nodes.length > 0) {
		for (const node of arm.nodes) mutableParent.removeChild?.(node);
		if (census) spliceDomOrderCensus(census, arm.nodes, []);
		arm.mounted = false;
		arm.nodes = [];
	}
	// A key that left returns as a fresh row where one can be built; the old row keeps its parent for an in-flight dispatch.
	const staying = new Set(nextRows),
		leaving = asyncPlanes.dropRows && new Set(currentRows.filter((rowRoot) => !staying.has(rowRoot)));
	if (leaving?.size)
		asyncPlanes.dropRows!(
			graph,
			repeat.id,
			(repeat as RowScopedRepeat).rowPath ?? '',
			[...rowRootsByKey].flatMap(([rowKey, rowRoot]) => (leaving.has(rowRoot) ? [rowKey] : [])),
		);
	if (mint && (repeat.rowTemplate ?? repeat.rowComponent))
		for (const [rowKey, rowRoot] of rowRootsByKey)
			if (!staying.has(rowRoot)) {
				rowRootsByKey.delete(rowKey);
				slots.values.delete(rowKey);
			}
	const left = currentRows.filter((rowRoot) => !staying.has(rowRoot)).flatMap(rowNodes);
	for (const rowRoot of currentRows)
		if (staying.has(rowRoot)) continue;
		else if (rowRoot.nodeType !== 1)
			for (const node of rowNodes(rowRoot)) mutableParent.removeChild?.(node);
		else {
			mint?.dropRow?.(rowRoot, repeat);
			mint?.leaveRow?.(rowRoot);
			mutableParent.removeChild?.(rowRoot);
			(rowRoot as DisposedRepeatRow).__marklessRowParent = parent;
		}
	const lastStaying = currentRows.findLast((row) => staying.has(row));
	const anchor =
		rangeEnd ??
		rowsAnchor(parent, repeat, lastStaying && rowNodes(lastStaying).at(-1)) ??
		// Counted from the start, the elements past the offset are a ranged row's own.
		(repeat.rowRange && repeat.rowEndOffset === undefined
			? undefined
			: elementChildren(parent)
					.slice(rowsFrom(parent, repeat))
					.find((child) => !knownRows.has(child))) ??
		// Past the page's last node: before the page-end comment when an author's element is the container.
		(pageNodes(parent).at(-1) as Sibling | undefined)?.nextSibling ??
		undefined;
	// A row already in place stays attached: re-inserting a focused row drops its focus.
	let after = anchor,
		placed = false;
	for (let at = nextRows.length; at--; after = nextRows[at]) {
		const nodes = rowNodes(nextRows[at]!);
		let next = (nodes.at(-1) as Sibling).nextSibling;
		while (next && next !== after && next.nodeType !== 1) next = next.nextSibling;
		if ((nextRows[at] as ResumeDomElement).parentElement !== parent || next != after) {
			placed = true;
			for (const node of nodes) insertRepeatNode(mutableParent, node, after);
		}
	}
	mint?.refocus?.(parent, focused);
	// Rows that only left take their own elements along; the rows that stayed keep their places.
	if (census)
		spliceDomOrderCensus(census, placed ? currentNodes : left, placed ? nextRows.flatMap(rowNodes) : []);
	if (nextRows.length > 0 || arm.mounted || !repeat.emptyArm || !mint) return;
	const nodes = mint.renderEmptyArm(parent, repeat, graph, arm);
	const armAnchor =
		rangeEnd ?? rowsAnchor(parent, repeat) ?? elementChildren(parent).slice(rowsFrom(parent, repeat))[0];
	for (const node of nodes) insertRepeatNode(mutableParent, node, armAnchor);
	arm.mounted = true;
	arm.nodes = nodes;
	if (census) spliceDomOrderCensus(census, [], nodes);
}
// Rows counted from the start go right after the last row or the elements before them, ahead of an @if after them.
function rowsAnchor(parent: ResumeDomElement, repeat: ResumeKeyedRepeatRecord, last?: ResumeDomNode) {
	if (repeat.rowEndOffset !== undefined) return;
	const offset = rowsFrom(parent, repeat);
	let node = (last ?? elementChildren(parent)[offset - 1]) as Sibling | null | undefined;
	node = node ? node.nextSibling : (pageNodes(parent)[0] as Sibling | undefined);
	while (!last && node?.nodeType === 3) node = node.nextSibling;
	return node ?? undefined;
}
type MountedEmptyArm = { mounted: boolean; nodes: ReadonlyArray<ResumeDomNode> };
type MutableRepeatParent = ResumeDomElement & {
	readonly appendChild?: (node: ResumeDomNode) => unknown;
	readonly insertBefore?: (node: ResumeDomNode, before: unknown) => unknown;
	readonly removeChild?: (node: ResumeDomNode) => unknown;
};
type Sibling = ResumeDomNode & { readonly nextSibling?: Sibling | null };
function insertRepeatNode(
	parent: MutableRepeatParent,
	node: ResumeDomNode,
	anchor: ResumeDomNode | undefined,
): void {
	if (anchor) parent.insertBefore?.(node, anchor);
	else if (parent.appendChild) parent.appendChild(node);
	else parent.insertBefore?.(node, null);
}
// A local copy of resume-locators' census splice: importing it breaks this closure's source wall.
function spliceDomOrderCensus(
	{ __marklessCensus: census = [] }: ResumeDomElement,
	removed: ReadonlyArray<ResumeDomNode>,
	inserted: ReadonlyArray<ResumeDomNode>,
): void {
	// One pass however many leave: a cut for each would move the rest of a long page every time.
	const gone = new Set(censusElements(removed));
	let kept = 0;
	for (const element of census) if (!gone.has(element)) census[kept++] = element;
	census.length = kept;
	if (inserted.length)
		census.splice(censusInsertionSlot(census, inserted[0]!), 0, ...censusElements(inserted));
}
function censusInsertionSlot(census: ResumeDomElement[], first: ResumeDomNode): number {
	const parent = (first as ResumeRowRoot).parentElement;
	if (!parent) return census.length;
	const nodes = Array.from(parent.childNodes ?? []);
	for (let index = nodes.indexOf(first); index-- > 0; ) {
		let at = census.indexOf(nodes[index] as ResumeDomElement);
		if (at < 0) continue;
		const inside = new Set(censusElements([nodes[index]!]));
		do at++;
		while (inside.has(census[at]!));
		return at;
	}
	const at = census.indexOf(parent);
	return at >= 0 ? at + 1 : census.length;
}
function censusElements(nodes: Iterable<ResumeDomNode>): ResumeDomElement[] {
	const elements: ResumeDomElement[] = [];
	for (const node of nodes) {
		if (node.nodeType === 1) elements.push(node as ResumeDomElement);
		if (node.childNodes) elements.push(...censusElements(node.childNodes));
	}
	return elements;
}
function censusRoot(element: ResumeDomElement): ResumeDomElement | undefined {
	for (
		let node: ResumeDomElement | null | undefined = element;
		node;
		node = node.parentElement ?? null
	)
		if (node.__marklessCensus) return node;
	return undefined;
}
export function readKeyedRepeatCollection(
	graph: Pick<RuntimeGraph, 'read'>,
	repeat: ResumeKeyedRepeatRecord,
): ReadonlyArray<unknown> {
	if (!repeat.collectionGraphNodeId) return [];
	const value = graph.read(repeat.collectionGraphNodeId, repeat.collectionPath);
	return Array.isArray(value) ? value : Array.from((value ?? []) as Iterable<unknown>);
}
function repeatItemKey(item: unknown, repeat: ResumeKeyedRepeatRecord, index: number): unknown {
	return repeat.indexKey
		? index
		: (typeof __MARKLESS_JOINED_KEYS__ === 'undefined' || __MARKLESS_JOINED_KEYS__) && repeat.keyParts
			? repeat.keyParts.map((p) => (typeof p == 'string' ? p : `${readItemPath(item, p)}`)).join('')
			: readItemPath(item, repeat.keyPath);
}
function readItemPath(item: unknown, path: ReadonlyArray<string>): unknown {
	let cursor = item as Record<string, unknown> | null | undefined;
	for (const key of path) {
		if (cursor == null) return undefined;
		cursor = cursor[key] as Record<string, unknown> | null | undefined;
	}
	return cursor;
}
type RowSlotReader = (source: string, item: unknown, index: number, graph?: RepeatReadableGraph) => unknown;
type RowSlots = {
	readonly values: Map<unknown, unknown[]>;
	ready: boolean;
	settled?: boolean;
	read?: RowSlotReader | undefined;
	branches?: RowMint['branchValues'];
	moved?: boolean;
};
const UNPAINTED = Symbol();
function servedSlotValues(
	repeat: ResumeKeyedRepeatRecord,
	item: unknown,
	index: number,
	graph: Pick<RuntimeGraph, 'read'>,
	slots: RowSlots,
	moved: ReadonlyArray<boolean>,
): unknown[] {
	const values = rowSlotValues(repeat, item, index, graph, slots);
	if (!moved.includes(true)) return values;
	slots.moved = true;
	return values.map((value, at) => (moved[Math.min(at, moved.length - 1)] ? UNPAINTED : value));
}
// So a write in place still reads as a moved item.
export function itemCopy(item: unknown): unknown {
	try {
		return structuredClone(item);
	} catch {
		return item;
	}
}
// Text slots first, then one entry per @if; compared by value, since a mutation in place keeps the item's identity.
function rowSlotValues(
	repeat: ResumeKeyedRepeatRecord,
	item: unknown,
	index: number,
	graph: Pick<RuntimeGraph, 'read'>,
	slots: RowSlots,
): unknown[] {
	const read = slots.read;
	const values = templateSlots(repeat).map((slot) =>
		'itemPath' in slot
			? readItemPath(item, slot.itemPath)
			: 'source' in slot
				? read?.(slot.source, item, index, graph)
				: graph.read(slot.graphNodeId, slot.graphPath),
	);
	return slots.branches ? [...values, ...slots.branches(repeat, item, index, graph, read)] : values;
}
function firstDuplicateRepeatKey(
	repeat: ResumeKeyedRepeatRecord,
	items: ReadonlyArray<unknown>,
): { readonly key: unknown } | undefined {
	const seen = new Set<unknown>();
	for (const [index, item] of items.entries()) {
		const key = repeatItemKey(item, repeat, index);
		if (seen.has(key)) return { key };
		seen.add(key);
	}
}
function uniqueRepeatKeys(repeat: ResumeKeyedRepeatRecord, items: ReadonlyArray<unknown>): boolean {
	return !firstDuplicateRepeatKey(repeat, items);
}
function duplicateRepeatKeyError(repeat: ResumeKeyedRepeatRecord, key: unknown): Error {
	const error = new Error(
		`MARKLESS_REPEAT_KEY_DUPLICATE: Duplicate @for key ${JSON.stringify(key)} from ${repeat.itemName}.${repeat.keyPath.join('.')}.`,
	) as Error & Record<string, unknown>;
	error.name = 'KeyedRepeatRuntimeError';
	error.code = 'MARKLESS_REPEAT_KEY_DUPLICATE';
	error.severity = 'error';
	error.phase = 'runtime';
	error.repeatId = repeat.id;
	error.keyPath = repeat.keyPath;
	error.collidingValue = key;
	error.docsUrl = 'https://markless.dev/errors/MARKLESS_REPEAT_KEY_DUPLICATE';
	return error;
}
function repeatRowElements(
	parent: ResumeDomElement,
	repeat: ResumeKeyedRepeatRecord,
	count: number,
): ReadonlyArray<ResumeDomElement> {
	const offset = rowsFrom(parent, repeat, count);
	return elementChildren(parent).slice(offset, offset + count);
}
function rowsFrom(parent: ResumeDomElement, repeat: ResumeKeyedRepeatRecord, count = 0): number {
	return repeat.rowEndOffset === undefined
		? (repeat.rowStartOffset ?? 0)
		: Math.max(0, elementChildren(parent).length - repeat.rowEndOffset - count);
}
function elementChildren(element: ResumeDomElement): ResumeDomElement[] {
	return elementsOf(pageNodes(element));
}
// An unserializable value compares by identity.
function textOf(value: unknown) {
	try {
		return JSON.stringify(value, (_, v) => (typeof v === 'bigint' ? `${v}n` : v instanceof Map || v instanceof Set ? [...v] : v));
	} catch {
		return value;
	}
}
// Row code can arrive after a gesture's write, so a slot read is compared with the state its row was painted from.
export function movedSincePaint(graph: Pick<RuntimeGraph, 'read'>, repeats: ReadonlyArray<ResumeKeyedRepeatRecord>) {
	const values: Array<readonly [SlotRead, unknown]> = [];
	const kept = typeof __MARKLESS_ROW_PROP_VALUES__ === 'undefined' || __MARKLESS_ROW_PROP_VALUES__ ? new Set(repeats.flatMap(rowPropReads)) : undefined;
	const text = (from: SlotRead) => {
		try {
			const value = graph.read(from.graphNodeId, from.path);
			if ((typeof __MARKLESS_ROW_PROP_VALUES__ === 'undefined' || __MARKLESS_ROW_PROP_VALUES__) && kept!.delete(from))
				values.push([from, itemCopy(value)]);
			return textOf(value);
		} catch {}
	};
	const served = new Map(repeats.flatMap(rowSlotReads).map((read) => [JSON.stringify(read), text(read)]));
	const moved: PaintSnapshot['moved'] = (read) => served.has(JSON.stringify(read)) && served.get(JSON.stringify(read)) !== text(read);
	if (typeof __MARKLESS_ROW_PROP_VALUES__ === 'undefined' || __MARKLESS_ROW_PROP_VALUES__) moved.values = values;
	return moved;
}
type SlotOwner = Pick<NonNullable<ResumeKeyedRepeatRecord['rowTemplate']>, 'textSlots' | 'attributeSlots'>;
function templateSlots(repeat: ResumeKeyedRepeatRecord) {
	return slotsOf(repeat.rowTemplate ?? {});
}
function slotsOf(owner: SlotOwner) {
	return [...(owner.textSlots ?? []), ...(owner.attributeSlots ?? [])];
}
function slotReadGroups(repeat: ResumeKeyedRepeatRecord): SlotRead[][] {
	const branches = (repeat.rowTemplate?.branchSlots ?? []).flatMap((branch) => [branch, ...branch.arms.flatMap(slotsOf)]);
	return [...templateSlots(repeat).map((slot) => [slot]), branches].map((group: ReadonlyArray<(typeof branches)[number]>) =>
		group.flatMap((slot) =>
			'source' in slot
				? (slot.reads ?? [])
				: 'graphNodeId' in slot
					? [{ graphNodeId: slot.graphNodeId, path: slot.graphPath }]
					: [],
		),
	);
}
function rowSlotReads(repeat: ResumeKeyedRepeatRecord): SlotRead[] {
	return typeof __MARKLESS_ROW_PROP_VALUES__ === 'undefined' || __MARKLESS_ROW_PROP_VALUES__
		? [...slotReadGroups(repeat).flat(), ...rowPropReads(repeat)]
		: slotReadGroups(repeat).flat();
}
function rowPropReads(repeat: ResumeKeyedRepeatRecord): ReadonlyArray<SlotRead> {
	return repeat.rowTemplate?.propSlots?.flatMap((slot) => slot.reads) ?? [];
}
