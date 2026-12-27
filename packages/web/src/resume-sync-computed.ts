import type { RuntimeGraph } from '@markless/runtime';
import { asyncPlanes } from './reconcile-plane-slot.ts';
import type {
	ElementHandleRegistry,
	ResumeDomElement,
	ResumeRuntimeInput,
	ResumeSymbol,
} from './resume-types.ts';

// The node to write and the symbol that derives it: all a refresh needs, and the
// shape both a sync computed and a shared seed's follow record have. A seed also
// says which read each of its routes answers, because its symbol reads the props
// its component was rendered with and the live value moved to the parent's node.
type ResumeSyncComputedRecord = {
	readonly graphNodeId: string;
	readonly deriveSymbolId: string;
	readonly dependencies?: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
		readonly reads?: {
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
		};
	}>;
	readonly hostScope?: string;
	readonly asyncFrom?: unknown;
	readonly deriveOnRead?: true;
};

/**
 * The live-roster reader, loaded through the app's own resume module.
 *
 * The `import()` specifier is NOT written here: every sync computed on every
 * resumed page runs this file, so naming the module - or `fns/instance-scope`
 * behind it - would emit a chunk for all of them. Reached through the global,
 * the roster module imports instance-scope STATICALLY, so it links the chunk
 * the dispatch core already carries instead of forcing a re-export shim.
 */
type RosterResumeModule = typeof import('./fns/roster-resume.ts');
type RosterResumeHost = {
	readonly __marklessRosterResume?: () => Promise<RosterResumeModule>;
};

// One import per loader: every import() of an evaluated module still resolves a task later.
const rosterLoads = new WeakMap<() => Promise<RosterResumeModule>, Promise<RosterResumeModule>>();
const rosters = new WeakMap<() => Promise<RosterResumeModule>, RosterResumeModule>();
// Only an element-binding read gets a roster reader (the compiler's spelling, as fns/roster-resume.ts reads it).
const readsRoster = (record: ResumeSyncComputedRecord) =>
	record.dependencies?.some((dependency) => dependency.graphNodeId.includes('/element:'));

function loadRosterResume(record: ResumeSyncComputedRecord): Promise<RosterResumeModule> | undefined {
	const load = (globalThis as RosterResumeHost).__marklessRosterResume;
	if (!load || !readsRoster(record)) return undefined;
	let pending = rosterLoads.get(load);
	if (!pending) {
		pending = load().then(
			(roster) => (rosters.set(load, roster), roster),
			(error: unknown) => {
				rosterLoads.delete(load);
				throw error;
			},
		);
		rosterLoads.set(load, pending);
	}
	return pending;
}

/** The roster reader a synchronous derive still waits for; `undefined` when none is needed or it is here. */
export function pendingRosterResume(record: ResumeSyncComputedRecord): Promise<unknown> | undefined {
	const load = (globalThis as RosterResumeHost).__marklessRosterResume;
	return load && !rosters.has(load) ? loadRosterResume(record) : undefined;
}

// Only a bound derive inside a keyed row needs its row placed; the loaded module decides exactly.
function loadDerive(
	loadSymbol: ResumeRuntimeInput['loadSymbol'],
	record: ResumeSyncComputedRecord,
): ResumeSymbol | Promise<ResumeSymbol> {
	const symbol = loadSymbol(record.deriveSymbolId);
	if (!record.graphNodeId.includes('r:') || !record.deriveSymbolId.includes('bound:'))
		return symbol;
	return Promise.all([symbol, import('./fns/row-placed-derive.ts')]).then(([derive, placed]) =>
		placed.marklessRowPlacedDerive(derive, record),
	);
}

type RefreshInput = Parameters<typeof refreshSyncComputed>[0];

type RefreshRecord = Omit<ResumeSyncComputedRecord, 'deriveSymbolId'> & {
	readonly async?: boolean;
	readonly deriveSymbolId?: string;
	readonly deriveOnRead?: true;
};

// Every record a node id names, in list order.
export type RecordsByNode = ReadonlyMap<string, ReadonlyArray<RefreshRecord>>;

export function indexRecordsByNode(
	list: ReadonlyArray<RefreshRecord>,
	into = new Map<string, RefreshRecord[]>(),
) {
	for (const record of list) (into.get(record.graphNodeId) ?? into.set(record.graphNodeId, []).get(record.graphNodeId)!).push(record);
	return into;
}

const HELD = Symbol('held');

// `painted` turns the read into one that answers what the page shows.
function derive(
	input: RefreshInput,
	symbol: ResumeSymbol,
	roster: RosterResumeModule | undefined,
	painted?: (read: RuntimeGraph['read']) => RuntimeGraph['read'],
) {
	// A closing arm's value never derives with the value that closed it.
	if (input.graph.armShown?.(input.computed.graphNodeId) === false) return HELD;
	const shown = input.graph.asyncPlane?.()?.shownRead(input.computed.dependencies ?? []);
	if (shown === false) return HELD;
	const read = painted ? painted(shown || input.graph.read) : shown;
	const graph = seedSourceGraph(read ? { ...input.graph, read } : input.graph, input.computed, input.graph);
	return symbol({
		graph,
		read: graph.read,
		element: input.root,
		getElementHandle: input.elementHandles.get,
		rosterPosition: roster?.createRosterPositionReader(input),
		rosterCount: roster?.createRosterCountReader(input),
	});
}

// A paint hold also derives what the page paints, written in the same turn.
function writeDerived(
	input: RefreshInput,
	symbol: ResumeSymbol,
	roster: RosterResumeModule | undefined,
	value: unknown,
): void | Promise<void> {
	const { graph, computed } = input;
	const hold = graph.paintHold?.();
	if (!hold) return void graph.write({ graphNodeId: computed.graphNodeId, value, derived: true });
	return hold.derived(graph, computed.graphNodeId, value, (painted) => derive(input, symbol, roster, painted), HELD);
}

/**
 * Derives the computed at once and writes it, or once its value settles when the
 * symbol answers a promise; false when its roster reader or an async ancestor is
 * not ready.
 */
export function deriveSyncComputedNow(
	input: RefreshInput,
	symbol: ResumeSymbol,
): boolean | typeof HELD | Promise<unknown> {
	const load = (globalThis as RosterResumeHost).__marklessRosterResume;
	const roster = load && rosters.get(load);
	if (
		(load && !roster && readsRoster(input.computed)) ||
		(input.byNode && asyncPlanes.awaitsAncestor?.(input.computed, input.byNode, input.graph))
	)
		return false;
	const write = (value: unknown): boolean | typeof HELD | Promise<unknown> =>
		value === HELD ? HELD : (writeDerived(input, symbol, roster || undefined, value) ?? true);
	const value = derive(input, symbol, roster || undefined);
	if (typeof (value as PromiseLike<unknown> | null)?.then === 'function')
		return Promise.resolve(value as unknown).then(write);
	return write(value);
}

export async function refreshSyncComputed(
	input: {
		readonly computed: ResumeSyncComputedRecord;
		readonly graph: RuntimeGraph;
		readonly root: ResumeDomElement;
		readonly loadSymbol: ResumeRuntimeInput['loadSymbol'];
		readonly elementHandles: ElementHandleRegistry;
		readonly derive?: ResumeSymbol;
		readonly records?: ReadonlyArray<RefreshRecord>;
		// The records by node, built once by whoever holds the list; a lone refresh builds its own.
		readonly byNode?: RecordsByNode;
	},
	deriving = new Set<string>(),
): Promise<unknown> {
	const byNode = input.byNode ?? indexRecordsByNode(input.records ?? []);
	// No value is served for a computed only other computeds read: derive it before its reader.
	deriving.add(input.computed.graphNodeId);
	for (const { graphNodeId } of input.computed.dependencies ?? []) {
		const record = byNode.get(graphNodeId)?.find((r) => r.async === false && r.deriveSymbolId);
		if (record && !deriving.has(graphNodeId) && input.graph.read(graphNodeId, []) === undefined)
			await refreshSyncComputed(
				{ ...input, computed: record as ResumeSyncComputedRecord, derive: undefined, byNode },
				deriving,
			);
	}
	// Spec 03: a sync computed over an unsettled async ancestor stays pending instead of running.
	if (asyncPlanes.awaitsAncestor?.(input.computed, byNode, input.graph)) return;
	const roster = await loadRosterResume(input.computed);
	const symbol = input.derive ?? (await loadDerive(input.loadSymbol, input.computed));
	const result = await derive(input, symbol, roster);
	if (result === HELD) return HELD;
	const written = writeDerived(input, symbol, roster, result);
	if (written) await written;
}

// A shared seed re-runs its own authored expression, so its prop reads have to
// reach the value the enclosing instance now holds rather than the props its
// component was rendered with once. The symbol runs instance-scoped, so the ids
// reaching here are already qualified and the record's read matches exactly.
function seedSourceGraph(graph: RuntimeGraph, record: ResumeSyncComputedRecord, page: RuntimeGraph): RuntimeGraph {
	const routes = record.dependencies;
	if (!routes?.some((route) => route.reads)) return graph;
	const read: RuntimeGraph['read'] = (graphNodeId, path = []) => {
		const route = routes.find(
			(candidate) =>
				candidate.reads?.graphNodeId === graphNodeId &&
				candidate.reads.path.join(' ') === path.join(' '),
		);
		return route ? graph.read(route.graphNodeId, route.path) : graph.read(graphNodeId, path);
	};
	// A copy names the graph that knows the widgets drawn since the page started (fns/instance-scope.ts).
	return { marklessWidgetHostGraph: page, ...graph, read } as RuntimeGraph;
}

type OnReadRecord = ResumeSyncComputedRecord & {
	readonly dependencies?: ReadonlyArray<{ readonly graphNodeId: string }>;
};

type OnReadNode = {
	readonly record: OnReadRecord;
	stale: boolean;
	version: number;
	derive?: ResumeSymbol;
	loading?: Promise<void>;
	pending?: Promise<void>;
};

type OnReadGraph = {
	readonly nodes: Map<string, OnReadNode>;
	readonly readers: Map<string, Set<string>>;
	// The demand subscriptions on each node, which read nothing themselves.
	readonly own: Map<string, number>;
	// Read by an async computed, which the graph re-runs from the value itself.
	readonly asyncRead: Set<string>;
	readonly byNode: Map<string, RefreshRecord[]>;
	scanned: number;
};

const onReadGraphs = new WeakMap<RuntimeGraph, OnReadGraph>();

/**
 * Spec 03 for a computed only markup reads: a dependency write marks it stale,
 * and it re-derives in that pass only while something shown subscribes to it,
 * otherwise at its next read.
 */
export async function refreshWhenShown(
	input: RefreshInput,
	batches: ReadonlyArray<NonNullable<RefreshInput['records']>>,
	// Nothing wrote it: every value the page does not carry, this one included, derives at its first read.
	unwritten?: true,
	built?: true,
): Promise<void> {
	const { graph } = input;
	let state = onReadGraphs.get(graph);
	if (!state) {
		onReadGraphs.set(
			graph,
			(state = {
				nodes: new Map(),
				readers: new Map(),
				own: new Map(),
				asyncRead: new Set(),
				byNode: new Map(),
				scanned: 0,
			}),
		);
		// A gesture, and a flip, wait for the derives already loading or settling.
		graph.subscribeWrite?.({
			graphNodeId: input.computed.graphNodeId,
			settle() {
				const waits = [...state!.nodes.values()].flatMap((node) =>
					[node.loading, node.pending].filter((wait) => wait !== undefined),
				);
				return waits.length ? Promise.all(waits).then(() => undefined) : undefined;
			},
			run() {},
		});
	}
	const { nodes, readers, own, asyncRead, byNode } = state;
	const base = { ...input, byNode };
	const at = (record: OnReadRecord, derive?: ResumeSymbol) => ({
		...base,
		computed: record,
		derive,
	});
	const track = (node: OnReadNode, loading: Promise<unknown>) =>
		(node.loading = loading.then(
			() => void (node.loading = undefined),
			() => void (node.loading = undefined),
		));
	// Loads the derive symbol without running it.
	const prepare = (node: OnReadNode): Promise<void> | undefined => {
		if (node.loading) return node.loading;
		if (!node.derive) {
			const symbol = loadDerive(input.loadSymbol, node.record);
			if (typeof symbol !== 'function')
				return track(
					node,
					symbol.then((derive) => ((node.derive = derive), pendingRosterResume(node.record))),
				);
			node.derive = symbol;
		}
		const roster = pendingRosterResume(node.record);
		return roster && track(node, roster);
	};
	const shown = (graphNodeId: string, seen = new Set<string>()): boolean => {
		if (seen.has(graphNodeId)) return false;
		seen.add(graphNodeId);
		if (graph.subscriptionCount!(graphNodeId) > (own.get(graphNodeId) ?? 0)) return true;
		if (asyncRead.has(graphNodeId)) return true;
		for (const reader of readers.get(graphNodeId) ?? []) if (shown(reader, seen)) return true;
		return false;
	};
	const refresh = async (node: OnReadNode) => {
		const version = node.version;
		await prepare(node);
		// Held back, it wrote nothing: the next read derives it.
		const held = (await refreshSyncComputed(at(node.record, node.derive))) === HELD;
		if (!held && node.version === version) node.stale = false;
	};
	const pull = (node: OnReadNode) => {
		if (!node.stale) return;
		const id = node.record.graphNodeId;
		// A read while the derive settles still answers the held value; the next one derives.
		if (node.pending) return graph.pullBeforeRead!(id, () => pull(node));
		const waits = [prepare(node)];
		// Reading a stale source starts its own derive, which this one waits for.
		for (const { graphNodeId } of node.record.dependencies ?? []) {
			const source = nodes.get(graphNodeId);
			if (source?.stale) waits.push((graph.read(graphNodeId), source.pending));
		}
		// A derive the page already loaded answers this read.
		const derived = !waits.some(Boolean) && deriveSyncComputedNow(at(node.record), node.derive!);
		if (derived === true) node.stale = false;
		// Held back, it wrote nothing: the next read derives it.
		else if (derived === HELD) graph.pullBeforeRead!(id, () => pull(node));
		else if (derived) {
			const version = node.version;
			// A rejected derive wrote nothing, so the node stays stale for its next read.
			const settled = (fulfilled: boolean) => {
				node.pending = undefined;
				if (fulfilled && node.version === version) node.stale = false;
				else graph.pullBeforeRead!(id, () => pull(node));
			};
			node.pending = derived.then(
				(value) => settled(value !== HELD),
				() => settled(false),
			);
		} else {
			// Read before its symbol arrived: once it has, a stale reader derives.
			graph.pullBeforeRead!(id, () => pull(node));
			const cleared = () => void (node.pending = undefined);
			// Held in pending, so a flip settling the write observers waits for this derive too.
			node.pending = Promise.all(waits)
				.then(() => (node.stale ? refresh(node) : undefined))
				.then(cleared, cleared);
		}
	};
	const markStale = (graphNodeId: string, seen = new Set<string>()) => {
		if (seen.has(graphNodeId)) return;
		seen.add(graphNodeId);
		const node = nodes.get(graphNodeId);
		if (node) {
			node.version++;
			graph.pullBeforeRead!(graphNodeId, () => pull(node));
			node.stale = true;
		}
		for (const reader of readers.get(graphNodeId) ?? []) markStale(reader, seen);
	};
	const fresh: OnReadRecord[] = [];
	for (const batch of batches.slice(state.scanned)) {
		indexRecordsByNode(batch, byNode);
		for (const record of batch) {
			if (record.async === true)
				for (const { graphNodeId } of record.dependencies ?? []) asyncRead.add(graphNodeId);
			else if (
				record.deriveSymbolId &&
				!nodes.has(record.graphNodeId) &&
				(record.deriveOnRead || graph.read(record.graphNodeId, []) === undefined)
			) {
				fresh.push(record as OnReadRecord);
				nodes.set(record.graphNodeId, { record: record as OnReadRecord, stale: false, version: 0 });
				for (const { graphNodeId } of record.dependencies ?? []) {
					readers.set(
						graphNodeId,
						(readers.get(graphNodeId) ?? new Set()).add(record.graphNodeId),
					);
					own.set(graphNodeId, (own.get(graphNodeId) ?? 0) + 1);
				}
			}
		}
	}
	state.scanned = batches.length;
	// No value is served for a computed only other computeds read: it derives at its first read.
	for (const record of fresh.filter(
		({ graphNodeId }) =>
			graphNodeId !== input.computed.graphNodeId && graph.read(graphNodeId, []) === undefined,
	))
		markStale(record.graphNodeId);
	markStale(input.computed.graphNodeId);
	// Markup the browser just built reads them next: their derives load now, so its first read derives each.
	for (const r of built ? fresh : []) {
		const n = nodes.get(r.graphNodeId)!;
		if (n.stale) await prepare(n);
	}
	if (!unwritten && shown(input.computed.graphNodeId))
		await refresh(nodes.get(input.computed.graphNodeId)!);
}
