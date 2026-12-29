import type { RuntimeGraph } from '@markless/runtime';
import {
	installComposedArmRecordQualifier,
	installElementHandleQualifier,
} from '../resume-handle-qualifier.ts';
import { marklessCodedError } from '../coded-error.ts';
import {
	PROTOCOL_PROP_GRAPH_NODE_PREFIX as PROP,
	PROTOCOL_PROPS_GRAPH_NODE_ID as PROPS,
	protocolBoundSymbolBase,
} from '../../../serializer/src/protocol/constants.ts';
import { marklessSettled, marklessThen, type Awaitable } from '../ssr-data/awaitable.ts';

declare const __MARKLESS_ROW_BEHAVIORS__: boolean;
declare const __MARKLESS_LATE_SPREADS__: boolean;
declare const __MARKLESS_ROW_PROP_VALUES__: boolean;
import type {
	ComposedArmRecordQualifier,
	ResumeAsyncBoundaryRecord,
	ResumeArmBranchRecord,
	ResumeArmRecordSet,
	ResumeKeyedRepeatRecord,
	ResumeSymbol,
	ResumeSymbolContext,
} from '../resume-types.ts';

type BranchContentReads = NonNullable<ResumeArmBranchRecord['contentReads']>;
export type MarklessRowTemplate = NonNullable<ResumeKeyedRepeatRecord['rowTemplate']>;
type RowTemplate = MarklessRowTemplate;
type RowTemplateSlot =
	| NonNullable<RowTemplate['textSlots']>[number]
	| NonNullable<RowTemplate['attributeSlots']>[number]
	| NonNullable<RowTemplate['propSlots']>[number]
	| NonNullable<RowTemplate['branchSlots']>[number];

// A composed child's compiled symbols spell the child module's own graph node
// ids, but composition merged that child's nodes into the page graph under its
// instance path. The symbol id carries the same path, so every loader — the
// bundler's symbol route, the dev harness, a test's own loadSymbol — recovers
// the instance from the id it was asked for. INSTANCE_PATH restates the
// serializer's grammar; composed-page-space.test.ts keeps the two in step.
const INSTANCE_PATH = /^(?:[cpm]\d+:|r:[^:]*:)+/;

// The one reading of a prefix as an instance path. `m<n>:` is an island the page
// host mounted: two islands of one component spell identical `c`/`p` paths, so
// without that outermost segment their widget cells and rosters are one.
export function marklessInstancePath(prefix: string | undefined): string {
	return (prefix && INSTANCE_PATH.exec(prefix)?.[0]) || '';
}

const ROW_SEGMENT = /r:[^:]*:/g;
const LAST_ROW = /r:[^:]*:((?:[cpm]\d+:)*)$/;

// Restates protocolRowSegment for the reason INSTANCE_PATH restates the grammar.
export function marklessRowSegment(key: unknown): string {
	return `r:${encodeURIComponent(String(key))}:`;
}

type RowContext = {
	readonly repeatId?: string;
	readonly repeatKey?: unknown;
	readonly repeatOuter?: RowContext;
};

/** The segments of every row a render sits in, outermost first; undefined when one of those rows has no key to name it. */
export function marklessRowPath(context: RowContext | undefined): string | undefined {
	let path = '';
	for (
		let row = context;
		row && (row.repeatId !== undefined || row.repeatKey !== undefined);
		row = row.repeatOuter
	) {
		if (row.repeatKey === undefined) return undefined;
		path = marklessRowSegment(row.repeatKey) + path;
	}
	return path;
}

// Row segments are runtime identity, so no route literal or symbol table holds one.
export function marklessRowFreeSymbolId(symbolId: string, instancePath?: string): string {
	const path = instancePath ?? INSTANCE_PATH.exec(symbolId)?.[0] ?? '';
	if (!path.includes('r:')) return symbolId;
	return path.replace(ROW_SEGMENT, '') + symbolId.slice(path.length);
}

const INSTANCE_SEGMENT = /[cpm]\d+:|r:[^:]*:/g;

export function marklessInstanceSegments(path: string): string[] {
	return path.match(INSTANCE_SEGMENT) ?? [];
}

/**
 * What a rendered row's record knows that a bound symbol's id cannot.
 *
 * A bound symbol is minted per component EDGE, so its id carries the build-time
 * branch/repeat scope and never a row value; the record that matched the
 * dispatch carries the value, as the `r:<key>:` segment of its host id. Each
 * pair here says: an id spelled against this row-free instance prefix belongs to
 * that rendered row, and reaches it under this with-rows prefix. Longest prefix
 * first, and every node-qualifying `rowFree` is non-empty, so an id carrying no
 * instance path at all - the parent's own page-space nodes, which a capture slot
 * reads - matches nothing and is left exactly as spelled.
 *
 * `rowBoundary` pairs are the exception, and only widget-root resolution reads
 * them. They stand at a row segment rather than after an edge segment, so their
 * `rowFree` may be empty; qualifying an ordinary node against one would drag the
 * parent's own page-space cells into the row.
 */
export type MarklessRowScope = ReadonlyArray<{
	readonly rowFree: string;
	readonly withRows: string;
	readonly rowBoundary?: boolean;
}>;

// A dispatch with no row still needs the widget-projection reading below; the
// empty pair list is what says "no row named, resolve the projection anyway".
const EMPTY_ROW_SCOPE: MarklessRowScope = [];

export function marklessRecordRowScope(
	hostNodeId: string,
	graph?: RuntimeGraph,
	forwarded?: boolean,
): MarklessRowScope | undefined {
	// An @if arm's host is `branch:<branch id>:arm:…`, and the branch id carries the instance.
	const hostPath = marklessInstancePath(hostNodeId.replace(/^branch:/, ''));
	// A forwarded record's host ends in the edge segment of the child its component spread onto.
	const path = forwarded ? marklessInstanceSegments(hostPath).slice(0, -1).join('') : hostPath;
	// No row to thread, but a bound symbol still spells widget ids against its
	// projection site rather than the root that owns them, so a page carrying any
	// widget root gets the adapter with no pairs: widget resolution, nothing else.
	if (!path.includes('r:'))
		return marklessGraphWidgetRegistry(graph).rootPaths.size > 0 ? EMPTY_ROW_SCOPE : undefined;
	const pairs: Array<{ rowFree: string; withRows: string; rowBoundary?: boolean }> = [];
	let rowFree = '';
	let withRows = '';
	for (const segment of path.match(INSTANCE_SEGMENT) ?? []) {
		withRows += segment;
		// The boundary pair comes second at the same `rowFree`, so reversing puts
		// the row-carrying answer ahead of the plain one the edge segment pushed.
		if (segment.startsWith('r:')) {
			pairs.push({ rowFree, withRows, rowBoundary: true });
			continue;
		}
		rowFree += segment;
		pairs.push({ rowFree, withRows });
	}
	return pairs.length > 0 ? pairs.reverse() : undefined;
}

/**
 * Which instance authored the symbol a widget root parked in its slot.
 *
 * The root path names where the root RENDERED. The authoring position is that
 * path less the component edge that placed the root — and less the projection
 * and row segments trailing it, which the same module spells: a root written
 * inside another component's tag is still the enclosing module's own JSX, so its
 * callback closure is that module's, not the component it was projected into.
 * A row segment left trailing is the composer's own `@for` row, which the callback reads through its locals, not graph scope.
 */
export function marklessComposerInstancePath(rootPath: string): string {
	const segments = rootPath.match(INSTANCE_SEGMENT) ?? [];
	let end = segments.length;
	while (end > 0 && !segments[end - 1]!.startsWith('c')) end -= 1;
	end = Math.max(end - 1, 0);
	while (end > 0 && segments[end - 1]!.startsWith('r:')) end -= 1;
	return segments.slice(0, end).join('');
}

export function marklessRowScopedGraphNodeId(
	graphNodeId: string,
	scope: MarklessRowScope,
	registry: MarklessWidgetRegistry,
): string {
	const pageSpace = PAGE_SPACE_ID.exec(graphNodeId);
	// A prefix already carrying a row is either resolved or a re-entrant pass
	// over an id this same adapter wrote; the graph tag catches the common case.
	if (pageSpace && pageSpace[2] === 'shared' && pageSpace[1] && !pageSpace[1].includes('r:')) {
		const edgePath = pageSpace[1];
		const sharedId = graphNodeId.slice(edgePath.length);
		const widget = marklessRowWidgetGraphNodeId(sharedId, edgePath, scope, registry);
		if (widget !== undefined) return widget;
		assertWidgetReadResolved(graphNodeId, sharedId, registry);
	}
	for (const { rowFree, withRows, rowBoundary } of scope)
		if (!rowBoundary && graphNodeId.startsWith(rowFree))
			return withRows + graphNodeId.slice(rowFree.length);
	return graphNodeId;
}

/**
 * Refuse a subtree-scoped read that reached no rendered widget.
 *
 * Left alone the id stays in page space, the graph answers `undefined`, and the
 * handler runs to completion writing nothing - a dismiss that matches no message.
 * Only an id whose prefix names the edge a part was compiled at, for a definition
 * this page files as a widget, is that: app-scoped `shared()` and storage ids
 * are page space on purpose, and a bare widget id claims no instance.
 */
function assertWidgetReadResolved(
	graphNodeId: string,
	sharedId: string,
	registry: MarklessWidgetRegistry,
): void {
	const slash = sharedId.lastIndexOf('/');
	const definitionId = slash > 0 ? sharedId.slice(0, slash) : sharedId;
	// The registry files every subtree-scoped definition the graph lists, rendered
	// or not, so membership here is what says "subtree-scoped" rather than a guess.
	if (!registry.rootPaths.has(definitionId) && !registry.rowRooted.has(definitionId)) return;
	throw marklessCodedError(
		'WidgetInstanceRuntimeError',
		'MARKLESS_WIDGET_INSTANCE_UNRESOLVED',
		`${graphNodeId} was read at dispatch from a part whose widget instance no rendered widget owns, so the read would answer for no instance at all.`,
		{ severity: 'error', phase: 'runtime', graphNodeId, definitionId },
	);
}

/**
 * A subtree-scoped `shared:` id as a bound symbol spells it: `c1:p2:shared:…`.
 *
 * The prefix is the component EDGE the widget's part was compiled at, so it
 * names no row - while the widget-root registry holds one root per RENDERED
 * widget, filed under the row the root was rendered in. Asking it with the edge
 * path finds nothing, `marklessComposedGraphNodeId` leaves the id in page space,
 * and the write lands on an id no rendered widget owns: the record matches, the
 * symbol runs, and nothing moves. Threading the dispatched record's row through
 * the edge path first is what makes the lookup reach this row's own root.
 *
 * `undefined` means "no rendered widget owns this id", and every such id - a
 * storage slot, an app-scoped `shared()` graph - falls through to the caller and
 * resolves exactly as it does today. A widget rooted OUTSIDE every row is not
 * one of them: no row can answer it, so the projection site answers it below.
 */
function marklessRowWidgetGraphNodeId(
	sharedId: string,
	edgePath: string,
	scope: MarklessRowScope,
	registry: MarklessWidgetRegistry,
): string | undefined {
	// A row's reading answers only with a root inside that row; an island segment ahead of the row would otherwise let the walk chop past it.
	for (const { rowFree, withRows } of scope) {
		if (!withRows.includes('r:') || !edgePath.startsWith(rowFree)) continue;
		const rootPath = widgetRootPathFor(
			sharedId,
			withRows + edgePath.slice(rowFree.length),
			registry,
		);
		if (rootPath?.startsWith(withRows)) return rootPath + sharedId;
	}
	// The prefix walk above can only CHOP segments, so it never crosses a root
	// that stands deeper than the reading edge path; a widget rooted inside this
	// dispatch's row is exactly that shape.
	const rowRooted = marklessRowRootedGraphNodeId(sharedId, edgePath, scope, registry);
	if (rowRooted) return rowRooted;
	// No row answered - either none was named, or the widget is rooted outside
	// every row the dispatch is in. The projection site itself is then the whole
	// question the registry was built to answer, and an id whose prefix already
	// names its own root resolves back to itself.
	const rootPath = marklessWidgetRootPathThroughRows(sharedId, edgePath, registry);
	return rootPath ? rootPath + sharedId : undefined;
}

/**
 * The rendered root this dispatch's ROW holds for the definition being read.
 *
 * The two spellings of one containment differ by more than the row. A part
 * authored inside a repeat is compiled once, at the projection edge the repeat
 * itself sits at (`c0:`), while the renderer files one root per rendered row and
 * files it under the row's own projection slot as well (`r:banana:c0:p1:`). The
 * prefix walk in `widgetRootPathFor` only ever chops segments off the right, so
 * from `c0:` it can reach `c0:` and nothing longer: the row's root is invisible
 * to it, the projection site answers with the template definition no row ever
 * rendered into, and the read comes back undefined. That is what makes a keyed
 * option's click write `undefined` into its group.
 *
 * Asked from the other end it is exact: the dispatched record names the row, the
 * registry holds one root per rendered row, and only one of them both stands
 * inside that row and extends the edge path the reader spelled. Rows are tried
 * longest first, so a nested repeat answers with its innermost row. Anything
 * less than a single answer is left to the caller - two roots matching means the
 * question was ambiguous, and an ambiguous id must resolve exactly as it does
 * today rather than pick one.
 */
function marklessRowRootedGraphNodeId(
	sharedId: string,
	edgePath: string,
	scope: MarklessRowScope,
	registry: MarklessWidgetRegistry,
): string | undefined {
	const definitionId = byDefinition(sharedId, (key) =>
		registry.rowRooted.has(key) ? key : undefined,
	);
	if (definitionId === undefined) return undefined;
	for (const { rowFree, withRows } of scope) {
		if (!withRows.includes('r:') || !edgePath.startsWith(rowFree)) continue;
		// Both spellings relative to the row: the edge path keeps whatever stands ahead of it.
		const edgeBeyondRow = edgePath.slice(rowFree.length);
		let answer: string | undefined;
		for (const [id, rootPath] of registry.rootPaths) {
			if (!rootPath.startsWith(withRows) || id !== rootPath + definitionId) continue;
			const beyondRow = rootPath.slice(withRows.length);
			// One containment, two spellings: whichever is shorter must be a prefix
			// of the other, or these are different places that share a row.
			if (!beyondRow.startsWith(edgeBeyondRow) && !edgeBeyondRow.startsWith(beyondRow))
				continue;
			if (answer !== undefined && answer !== rootPath) return undefined;
			answer = rootPath;
		}
		if (answer !== undefined) return answer + sharedId;
	}
	return undefined;
}

// A dispatched bound symbol reaches this graph twice over: the capture adapter
// reads the parent's nodes as the parent spells them, and the bound base reads
// its own instance's nodes already carrying the build-time edge prefix. Only the
// second kind is a row's, which is what the prefix match above decides. The tag
// keeps a re-entrant dispatch - a bound handler invoking a parent callback that
// runs through this same path - from inserting the row a second time.
type MarklessRowScopedGraph = MarklessScopedGraph & {
	readonly marklessRowScope?: string;
	// The dispatching record's instance path, which a resolver row bound inside a keyed repeat reads its row from.
	readonly marklessRowHostPath?: string;
	readonly marklessWidgetHostGraph?: object;
};

export function marklessRowScopedGraph(graph: RuntimeGraph, scope: MarklessRowScope): RuntimeGraph {
	const tag = scope.map((pair) => pair.withRows).join('|');
	if ((graph as MarklessRowScopedGraph).marklessRowScope === tag) return graph;
	const registry = marklessGraphWidgetRegistry(graph);
	const scoped = qualifyingGraph(
		{
			...graph,
			marklessRowScope: tag,
			marklessRowHostPath: scope[0]?.withRows,
			// An own field, not the WeakMap alone: this graph is spread again on its way
			// to the symbol (the imported-capture adapter builds its own reader over it),
			// and a copy the map has never seen mints a registry of its own - one that
			// never heard of a row minted after boot, so the row's parts resolve to
			// nothing.
			marklessWidgetHostGraph: marklessRegistryHolder(graph),
		} as MarklessRowScopedGraph,
		graph,
		(graphNodeId) => marklessRowScopedGraphNodeId(graphNodeId, scope, registry),
	);
	// A wrapper is a new object, so it would otherwise mint a registry of its own
	// and re-read every definition. File it against the one its base already has.
	marklessShareWidgetRegistry(scoped, registry);
	return scoped;
}

function qualifyingGraph<T extends MarklessScopedGraph>(
	scoped: T,
	graph: RuntimeGraph,
	qualify: (graphNodeId: string) => string,
): T {
	const outerQualify = (graph as MarklessScopedGraph).marklessQualifyGraphNodeId;
	const qualified =
		<K extends 'write' | 'update' | 'call' | 'delete' | 'changed' | 'subscribe'>(method: K) =>
		(operation: { readonly graphNodeId: string }) =>
			(graph[method] as (operation: object) => unknown).call(graph, {
				...operation,
				graphNodeId: qualify(operation.graphNodeId),
			});
	return Object.assign(scoped, {
		marklessQualifyGraphNodeId: (graphNodeId: string) =>
			outerQualify ? outerQualify(qualify(graphNodeId)) : qualify(graphNodeId),
		read: (graphNodeId: string, path?: ReadonlyArray<string>) =>
			graph.read(qualify(graphNodeId), path),
		write: qualified('write'),
		update: qualified('update'),
		call: qualified('call'),
		delete: qualified('delete'),
		changed: qualified('changed'),
		subscribe: qualified('subscribe'),
	}) as T;
}

// A symbol loaded through the child's own composed loader already answers in
// page space, so resume must not scope it a second time.
const composedSymbols = new WeakSet<object>();

export function marklessMarkComposedSymbol<T extends object>(symbol: T): T {
	composedSymbols.add(symbol);
	return symbol;
}

const ISLAND_SEGMENT = /^m\d+:/;

/**
 * An island's symbol invokes callbacks by ids spelled in the island's own module
 * space, but the page loader that answers them only knows page-space ids, so an
 * id without an island segment is sent back with this island's.
 */
export function marklessIslandSpacedSymbol(
	symbol: ResumeSymbol,
	symbolPrefix: string,
): ResumeSymbol {
	const island = ISLAND_SEGMENT.exec(symbolPrefix)?.[0];
	if (!island) return symbol;
	const onIsland = (symbolId: string) =>
		ISLAND_SEGMENT.test(symbolId) ? symbolId : island + symbolId;
	const spaced: ResumeSymbol = (context: ResumeSymbolContext) => {
		const { invokeSymbol, loadSymbol } = context;
		return symbol({
			...context,
			...(invokeSymbol && {
				invokeSymbol: (symbolId, invokeContext) => invokeSymbol(onIsland(symbolId), invokeContext),
			}),
			...(loadSymbol && { loadSymbol: (symbolId) => loadSymbol(onIsland(symbolId)) }),
		});
	};
	if (composedSymbols.has(symbol)) composedSymbols.add(spaced);
	return Object.assign(spaced, { marklessCalls: symbol.marklessCalls });
}

export function marklessInstanceScopedLoadSymbol(
	loadSymbol: (symbolId: string) => ResumeSymbol | Promise<ResumeSymbol>,
): (symbolId: string) => ResumeSymbol | Promise<ResumeSymbol> {
	return (symbolId: string) => {
		const instancePath = INSTANCE_PATH.exec(symbolId)?.[0];
		if (!instancePath) return loadSymbol(symbolId);
		// The row is consumed here and re-applied below as graph scope.
		const loaded = loadSymbol(marklessRowFreeSymbolId(symbolId, instancePath));
		return marklessThen(loaded, (symbol) => scopeSymbol(symbol, instancePath));
	};
}

type ScopedSymbol = ResumeSymbol & {
	readonly marklessScopedBase?: ResumeSymbol;
	readonly marklessScopedPath?: string;
};

/** A symbol that places itself under the path that asked for it; see `fns/rebound-symbol`. */
export type MarklessRescopingSymbol = ResumeSymbol & {
	readonly marklessRescope?: (
		instancePath: string,
		scope: (symbol: ResumeSymbol, instancePath: string) => ResumeSymbol,
	) => ResumeSymbol;
};

function scopeSymbol(symbol: ResumeSymbol, instancePath: string): ResumeSymbol {
	if (composedSymbols.has(symbol)) return symbol;
	const rescope = (symbol as MarklessRescopingSymbol).marklessRescope;
	if (rescope) return rescope(instancePath, scopeSymbol);
	// A loader beneath resume's scoped the row-free id at the row-free path: one instance, so the row path replaces it rather than stacking.
	const { marklessScopedBase, marklessScopedPath } = symbol as ScopedSymbol;
	if (
		marklessScopedBase &&
		(marklessScopedPath === instancePath ||
			marklessScopedPath === instancePath.replace(ROW_SEGMENT, ''))
	)
		return scopeSymbol(marklessScopedBase, instancePath);
	const scoped: ScopedSymbol = (context: ResumeSymbolContext) => {
		const graph = context.graph;
		return symbol({
			...context,
			// A CSR container activates its authored behaviors BEFORE it demand-loads
			// the runtime graph, so a behavior on an element inside a component
			// arrives with no graph at all. There is nothing to scope, and the
			// behavior still has to run: it gets the absent graph its caller handed
			// over, exactly as a behavior on the root component's own element
			// already does. Only the element handles carry a scope a graph-less
			// context can honour.
			...(graph ? { graph: marklessInstanceScopedGraph(graph, instancePath) } : {}),
			getElementHandle: marklessInstanceScopedElementHandle(
				context.getElementHandle,
				instancePath,
				graph,
			),
			...(context.read && graph
				? {
						read: (graphNodeId: string, path?: ReadonlyArray<string>) =>
							graph.read(
								marklessComposedGraphNodeId(
									graphNodeId,
									instancePath,
									marklessGraphWidgetRegistry(graph),
								),
								path,
							),
					}
				: {}),
		});
	};
	return Object.assign(scoped, {
		marklessScopedBase: symbol,
		marklessScopedPath: instancePath,
		marklessCalls: symbol.marklessCalls,
	});
}

/**
 * A subtree-scoped `element()` handle names one element PER RENDERED WIDGET, and
 * its compiled id is one module-level string every instance of that widget
 * spells. Qualifying it exactly as the widget's graph nodes are qualified is
 * what turns it back into a key: the registration and the reading handler both
 * land on the rendered widget's own root path, so a page carrying two instances
 * answers each handler with its own element instead of the last registration.
 *
 * A handle that is not subtree-scoped is returned untouched. A component-local
 * handle is already one element per key, and an app-scoped `shared()` graph is
 * page space by design.
 */
export function marklessWidgetHandleId(
	handleId: string,
	instancePath: string,
	registry: MarklessWidgetRegistry = marklessWidgetScope.active,
): string {
	if (!instancePath) return handleId;
	const pageSpace = PAGE_SPACE_ID.exec(handleId);
	if (!pageSpace || pageSpace[2] !== 'shared') return handleId;
	return marklessComposedGraphNodeId(handleId, instancePath, registry);
}

// Host space drops a segment a projection collapses: symbol `c0:p1:` is host `c1:`.
export function marklessHostScopePath(instancePath: string): string {
	const segments = instancePath.match(INSTANCE_SEGMENT) ?? [];
	let scope = '';
	for (let at = 0; at < segments.length; at++) {
		const segment = segments[at]!;
		if (!segment.startsWith('m') && segments[at + 1]?.startsWith('p')) continue;
		scope += segment.startsWith('p') ? 'c' + segment.slice(1) : segment;
	}
	return scope;
}

type ScopedHandleReader = ResumeSymbolContext['getElementHandle'] & {
	marklessHandleScope?: string;
};

/**
 * The reading half of the same key.
 *
 * The compiled symbol asks for the module-level id, so the instance it is
 * running in is what has to be added here. Every registration a rendered widget
 * makes is qualified the same way - the page-level ones at composition, the
 * ones an `@if` arm files at resume - so a reader whose instance is named asks
 * the qualified key and nothing else.
 */
export function marklessInstanceScopedElementHandle(
	getElementHandle: ResumeSymbolContext['getElementHandle'],
	instancePath: string,
	graph?: RuntimeGraph,
): ResumeSymbolContext['getElementHandle'] {
	// Several context builders cast an object literal into the symbol context, so
	// a context that never carried a handle reader reaches here as undefined.
	if (typeof getElementHandle !== 'function') return getElementHandle;
	// One instance, one wrapper: a second at the same path re-qualifies a key the
	// first already resolved onto its root, which no registration is filed under.
	if ((getElementHandle as ScopedHandleReader).marklessHandleScope === instancePath)
		return getElementHandle;
	const hostScope = marklessHostScopePath(instancePath);
	const scopedReader = (handleIdOrName: string, ownScope?: string) => {
		// Resolved per read, not per symbol: the widget registry is filled by the
		// scoped graph this same context builds, so the answer exists only once the
		// symbol body runs.
		const scoped = marklessWidgetHandleId(
			handleIdOrName,
			instancePath,
			graph ? marklessGraphWidgetRegistry(graph) : marklessWidgetScope.active,
		);
		// The qualified key alone: the compiled id names every instance on the page,
		// and `scoped === handleIdOrName` is exactly the id no rendered widget owns.
		// `/` marks a whole scope: a layer above, which knows its own whole path too, adds nothing.
		return getElementHandle(scoped, ownScope?.[0] === '/' ? ownScope : `/${hostScope}${ownScope ?? ''}`);
	};
	(scopedReader as ScopedHandleReader).marklessHandleScope = instancePath;
	return scopedReader;
}

// Only ids the symbol itself spells are child-local. Shared definitions and the
// graph's own bookkeeping (journal, flush, subscriptions by record id) stay in
// page space.
/**
 * The scope adapter's own reading of where the symbol it wraps is running.
 * A symbol that dispatches to ANOTHER instance's symbol needs both: the
 * unscoped page graph to hand it (its own path already rides its symbol id),
 * and this path to say which rendered widget it dispatched from.
 */
export type MarklessScopedGraph = RuntimeGraph & {
	readonly marklessPageGraph?: RuntimeGraph;
	readonly marklessInstancePath?: string;
	// Reads chain adapter into adapter, so only the composed answer says which id a
	// read really lands on; one adapter's own path is a partial answer.
	readonly marklessQualifyGraphNodeId?: (graphNodeId: string) => string;
	// This adapter's rendered widgets, re-spelled in the local space its symbol
	// reads in. An own field, not the WeakMap alone, for the reason
	// `marklessWidgetHostGraph` is one: the graph is spread again on its way to the
	// symbol, and a copy the map never saw falls back to the page's own spelling.
	readonly marklessComposedWidgets?: MarklessWidgetRegistry | undefined;
};

export function marklessInstanceScopedGraph(
	graph: RuntimeGraph,
	instancePath: string,
): MarklessScopedGraph {
	if (!instancePath) return graph;
	// One instance, one adapter: stacking a second at the same path qualifies every
	// id twice, so an already-resolved widget id takes its root path again.
	if ((graph as MarklessScopedGraph).marklessInstancePath === instancePath)
		return graph as MarklessScopedGraph;
	// Resume loads a widget piece's symbol by its instance path alone; the widget
	// roots it must map onto are the qualified definition ids the payload carries,
	// along with the projection sites composition registered them under. Re-read
	// per adapter, not once per registry: a settled arm can add definitions after
	// this graph's registry was first asked for.
	const registry = marklessGraphWidgetRegistry(graph);
	// Only a graph's OWN registry is spelled in the same space as its definitions; a
	// composed view files roots in a descendant's local space, where a page-space
	// definition id names a different place.
	if (!composedRegistryViews.has(registry)) marklessNoteGraphWidgetRoots(registry, graph);
	// A registry that is ALREADY a composed view is spelled in the very local space
	// this adapter's parts read in; deriving a second view from it asks for its
	// keys under a page-space prefix they never carry and answers nothing.
	const takeWidgetView = (): MarklessWidgetRegistry | undefined =>
		composedRegistryViews.has(registry)
			? registry
			: composedWidgetRegistryView(registry, instancePath);
	let widgetView = takeWidgetView();
	const scoped = qualifyingGraph(
		{
			...graph,
			marklessPageGraph: (graph as MarklessScopedGraph).marklessPageGraph ?? graph,
			marklessInstancePath: instancePath,
			// Written unconditionally: the spread above would otherwise hand a nested
			// scope the enclosing one's view, which is a different local space. Re-taken
			// while empty because the page registry fills from the payload AFTER this
			// adapter is built, and cached emptiness reads as "owns no widget" forever.
			get marklessComposedWidgets() {
				return (widgetView ??= takeWidgetView());
			},
		} as MarklessScopedGraph,
		graph,
		// Page-space families (shared, storage) keep their page ids through every adapter.
		(graphNodeId) => marklessComposedGraphNodeId(graphNodeId, instancePath, registry),
	);
	if (widgetView) marklessShareWidgetRegistry(scoped, widgetView);
	if (!liveRoute) return scoped;
	const read = scoped.read;
	const page = scoped.marklessPageGraph!;
	// A routed prop is read where it lives, never from the copy this instance's own cell was served with.
	return Object.assign(scoped, {
		read(graphNodeId: string, path: ReadonlyArray<string> = []) {
			const route = liveRoute!(page, instancePath, graphNodeId, path);
			return route ? page.read(route.graphNodeId, route.path) : read(graphNodeId, path);
		},
	});
}

// Installed with the composed arm records, which only a composing page loads.
let liveRoute: ((page: RuntimeGraph, instancePath: string, graphNodeId: string, path: ReadonlyArray<string>) => ReturnType<typeof marklessPropRoute>) | undefined;

// The live routes of each instance whose arm the browser rendered, by page graph and instance path, with an anchor that lives as long as the instance.
const liveProps = new WeakMap<
	RuntimeGraph,
	Map<string, { readonly routes: NonNullable<ResumeAsyncBoundaryRecord['composedGraphProps']>; readonly anchor?: object }>
>();

/** The instance paths whose live prop routes a page graph keeps. */
export function __marklessLivePropPathsForTest(graph: RuntimeGraph): string[] {
	return [...(liveProps.get(graph)?.keys() ?? [])];
}

// What the arm's symbols read of their owner's props, they find on the owner's routes.
function noteLiveProps(
	graph: RuntimeGraph | undefined,
	symbolPrefix: string,
	routes: ResumeAsyncBoundaryRecord['composedGraphProps'],
	anchor: object | undefined,
): void {
	const instancePath = marklessInstancePath(symbolPrefix);
	if (!graph || !instancePath || !routes?.length) return;
	let byPath = liveProps.get(graph);
	if (!byPath) liveProps.set(graph, (byPath = new Map()));
	// A removed row or closed arm sends no teardown here; an instance whose anchor left the document is gone.
	for (const [path, live] of byPath)
		if ((live.anchor as { readonly isConnected?: boolean } | undefined)?.isConnected === false) byPath.delete(path);
	byPath.set(instancePath, { routes, anchor });
}

/**
 * The rendered widgets a part reading in THIS scope's LOCAL space can name.
 *
 * A component's compiled parts spell every id against that module's own edges.
 * When the component is itself composed one wrapper deep - its markup projected
 * through another component's children - the family root it composes is filed in
 * the registry at its PAGE path (`c0:p1:c0:`) while the part reads with the
 * module-local path (`c0:p1:p2:p3:`). Neither is a prefix of the other and
 * `widgetRootPathFor` can only chop segments off the right, so every lookup
 * misses, the id stays bare, and the write lands on a node no rendered widget
 * owns. Re-spelling the roots that stand under this adapter's path without it
 * puts reader and registry in one space; the adapter's own rule for an
 * already-prefixed `shared:` id then carries the answer back to page space.
 *
 * Roots OUTSIDE the path are dropped rather than carried through unstripped,
 * because a local path and a page path can spell the same segments: an
 * unstripped entry would answer a local reader with a page root and this adapter
 * would prefix it a second time. An id no root here claims is left bare, which
 * is exactly what hands it back to this adapter, which resolves it as before.
 */
function composedWidgetRegistryView(
	registry: MarklessWidgetRegistry,
	instancePath: string,
): MarklessWidgetRegistry | undefined {
	let view: MarklessWidgetRegistry | undefined;
	for (const [id, rootPath] of registry.rootPaths) {
		if (!id.startsWith(instancePath) || !rootPath.startsWith(instancePath)) continue;
		view ??= { rootPaths: new Map(), rowRooted: new Set() };
		marklessNoteWidgetRoot(
			view,
			id.slice(instancePath.length),
			rootPath.slice(instancePath.length),
		);
	}
	if (view) composedRegistryViews.add(view);
	return view;
}

// Mirrors PROTOCOL_PAGE_SPACE_ID_PREFIXES, past any instance path a nested
// compose already applied; composed-page-space.test.ts keeps the two in step so
// the browser never imports the serializer's protocol module.
const PAGE_SPACE_ID = /^((?:[cpm]\d+:|r:[^:]*:)*)(shared|storage):/;

export function marklessPageSpaceId(graphNodeId: string): boolean {
	return PAGE_SPACE_ID.test(graphNodeId);
}

/**
 * One render's answer to "which rendered widget owns this id".
 *
 * Subtree-scoped shared() definitions are the one page-space family that is NOT
 * page-wide: one graph per rendered widget. `rootPaths` answers, for an id a
 * part spells, WHICH rendered widget's instance path holds its nodes.
 * Composition fills it as it merges children; resume fills it from the payload.
 * A page with no subtree-scoped definition never fills it and never pays for the
 * lookup.
 *
 * `rowRooted` names the definitions at least one of whose rendered roots stands
 * inside a repeat. Such a widget has one graph per ROW, so which graph an id
 * names is runtime identity - and the reading instance path of a dispatched
 * bound symbol carries no row, because a bound symbol is minted per component
 * EDGE. That set is what tells the two failures apart below: an id no widget
 * claims at all, and an id whose widget is real but whose row has yet to arrive.
 */
export type MarklessWidgetRegistry = {
	readonly rootPaths: Map<string, string>;
	readonly rowRooted: Set<string>;
};

/**
 * One registry per RUNTIME GRAPH, and a graph is one rendered page.
 *
 * A widget root path is only ever an answer about the container that rendered
 * it, so a realm-wide map is a category error: two Markless roots on one page
 * each render their own widgets, and a torn-down container's roots must not
 * answer for the render that replaces it. Filing the registry against the graph
 * makes both true by construction - the entries die with the graph, and a
 * lookup can only reach the rendered widgets of the graph it was asked about.
 *
 * The key is the PAGE graph, recovered through `marklessPageGraph`, because
 * every scope adapter below hands its symbol a fresh wrapper object over the
 * same page graph and all of them must reach the same answer.
 */
const graphRegistries = new WeakMap<object, MarklessWidgetRegistry>();

// A view is spelled in a descendant's local space, not the page's, so nothing
// may re-note the page's own definitions into one.
const composedRegistryViews = new WeakSet<MarklessWidgetRegistry>();

// Nothing writes to this one. It is the answer for a lookup with no graph in
// hand and no compose running: no rendered widget, so no id belongs to one.
const NO_WIDGETS: MarklessWidgetRegistry = { rootPaths: new Map(), rowRooted: new Set() };

/**
 * Which registry the lookups below read when the CALLER names no graph.
 *
 * Two readers cannot name one. Inside a compose there is no graph yet, so
 * composition.ts swaps this to the render's own registry and swaps it back.
 * And the generated symbol-resolver module's bound-symbol adapter holds the
 * dispatching graph in a closure it never passes on, so it reaches this field
 * instead - which is why every entry point that DOES hold a graph points this
 * at that graph's registry before running anything (`marklessScopeWidgetsTo`).
 *
 * `composing` is what keeps a dispatch from stealing the field out from under a
 * compose. Only a server ever composes and dispatches at once.
 */
export const marklessWidgetScope = { active: NO_WIDGETS, composing: false };

/**
 * Points the graph-less readers at the registry of the graph now being read.
 *
 * A dispatch is not synchronous, so this is a pointer re-aimed per entry rather
 * than a scope that unwinds: the next entry re-aims it, and a torn-down
 * container's registry is never re-aimed at again. Two containers dispatching
 * async bodies that interleave their writes are the one case it cannot separate
 * - the readers that hold a graph are exact regardless.
 */
function marklessScopeWidgetsTo(registry: MarklessWidgetRegistry): MarklessWidgetRegistry {
	if (!marklessWidgetScope.composing) marklessWidgetScope.active = registry;
	return registry;
}

function marklessRegistryHolder(graph: RuntimeGraph): object {
	const scoped = graph as MarklessRowScopedGraph;
	return scoped.marklessPageGraph ?? scoped.marklessWidgetHostGraph ?? graph;
}

/**
 * This graph's rendered widgets, minted on first ask and filled from the graph
 * itself: the payload's subtree-scoped definitions carry their qualified root ids
 * and the projection sites composition registered them under, which is every
 * answer a lookup needs and the only place resume has ever read them from.
 */
export function marklessGraphWidgetRegistry(graph?: RuntimeGraph): MarklessWidgetRegistry {
	if (!graph) return marklessWidgetScope.active;
	// An adapter may hold a registry of its OWN - the local-space view an instance
	// scope files for the parts reading through it - which its page graph's
	// registry cannot answer for. Ask the object itself before its holder.
	const own =
		(graph as MarklessScopedGraph).marklessComposedWidgets ?? graphRegistries.get(graph);
	if (own) return marklessScopeWidgetsTo(own);
	const holder = marklessRegistryHolder(graph);
	const held = graphRegistries.get(holder);
	if (held) return marklessScopeWidgetsTo(held);
	const registry: MarklessWidgetRegistry = { rootPaths: new Map(), rowRooted: new Set() };
	graphRegistries.set(holder, registry);
	marklessNoteGraphWidgetRoots(registry, graph);
	return marklessScopeWidgetsTo(registry);
}

// Every scope adapter hands its symbol a fresh wrapper over the same page graph,
// and all of them must reach the one registry that page's widgets are filed in.
function marklessShareWidgetRegistry(graph: object, registry: MarklessWidgetRegistry): void {
	graphRegistries.set(graph, registry);
}

function marklessNoteGraphWidgetRoots(registry: MarklessWidgetRegistry, graph: RuntimeGraph): void {
	for (const definition of graph.listSharedDefinitions?.() ?? [])
		if (definition.scope === 'subtree') {
			const rootPath = marklessInstancePath(definition.id);
			marklessNoteWidgetRoot(registry, definition.id, rootPath);
			for (const projectionId of definition.projectionIds ?? [])
				marklessNoteWidgetRoot(registry, projectionId, rootPath);
		}
}

export function marklessNoteWidgetRoot(
	registry: MarklessWidgetRegistry,
	id: string,
	rootPath: string,
): void {
	registry.rootPaths.set(id, rootPath);
	if (rootPath.includes('r:')) registry.rowRooted.add(id.slice(marklessInstancePath(id).length));
}

/**
 * The rendered widgets a client-minted repeat row is standing INSIDE.
 *
 * A minted row composes alone, so the registry that render builds holds only the
 * roots the row itself is. A part reading a widget rooted in an ancestor - the
 * collection the repeat iterates, most of all - would find nothing and mint a
 * second instance of it, whose writes no served node ever sees. The mint reads
 * the live page's roots off its graph and installs them here for the row's
 * render; the `rowSegment` guard is what keeps a render running beside it from
 * reading the answer, the same separation `marklessWidgetScope` settles for.
 */
const enclosingWidgetScope: {
	rowSegment: string;
	roots: ReadonlyMap<string, string> | undefined;
} = { rowSegment: '', roots: undefined };

/**
 * The ancestor roots a row minted at `anchorInstancePath` can reach, by the
 * definition id its parts spell. The anchor is a live position at or above the
 * repeat host, so this is the same walk a served row's part resolves through.
 */
export function marklessEnclosingWidgetRoots(
	anchorInstancePath: string,
	registry: MarklessWidgetRegistry,
): ReadonlyMap<string, string> {
	const roots = new Map<string, string>();
	if (!anchorInstancePath) return roots;
	for (const id of registry.rootPaths.keys()) {
		const definitionId = id.slice(marklessInstancePath(id).length);
		if (roots.has(definitionId)) continue;
		const rootPath = marklessWidgetRootPathThroughRows(
			definitionId,
			anchorInstancePath,
			registry,
		);
		if (rootPath) roots.set(definitionId, rootPath);
	}
	return roots;
}

/**
 * The same roots, asked of where the rows physically STAND.
 *
 * A repeat authored outside a widget and projected into it - a consumer's `@for`
 * inside a family root's children - iterates a collection the widget never owns,
 * so the collection's instance path is page space and the anchor walk above
 * answers nothing. The rendered widget is still real: the live hosts around the
 * repeat carry its root path, which is the same instance the server resolved the
 * served rows' parts through. Deepest root wins, so a nested widget answers with
 * its own.
 */
export function marklessWidgetRootsAroundPaths(
	registry: MarklessWidgetRegistry,
	instancePaths: ReadonlySet<string>,
): ReadonlyMap<string, string> {
	const roots = new Map<string, string>();
	if (instancePaths.size === 0) return roots;
	for (const [id, rootPath] of registry.rootPaths) {
		if (!rootPath) continue;
		let encloses = false;
		for (const path of instancePaths)
			if (path.startsWith(rootPath)) {
				encloses = true;
				break;
			}
		if (!encloses) continue;
		const definitionId = id.slice(marklessInstancePath(id).length);
		const held = roots.get(definitionId);
		if (held === undefined || rootPath.length > held.length) roots.set(definitionId, rootPath);
	}
	return roots;
}

export function marklessWithEnclosingWidgetRoots<T>(
	rowSegment: string,
	roots: ReadonlyMap<string, string> | undefined,
	render: () => Awaitable<T>,
): Awaitable<T> {
	if (!roots?.size) return render();
	const heldSegment = enclosingWidgetScope.rowSegment,
		heldRoots = enclosingWidgetScope.roots;
	enclosingWidgetScope.rowSegment = rowSegment;
	enclosingWidgetScope.roots = roots;
	const release = () => {
		enclosingWidgetScope.rowSegment = heldSegment;
		enclosingWidgetScope.roots = heldRoots;
	};
	let answered: Awaitable<T>;
	// The synchronous prologue of a render that never returns is the one edge
	// marklessSettled cannot see, and leaving the roots installed there would
	// hand them to whatever renders next.
	try {
		answered = render();
	} catch (error) {
		release();
		throw error;
	}
	return marklessSettled(answered, release, (settled) => settled);
}

/** The ancestor root for a bare widget id, or the id untouched when none owns it. */
export function marklessEnclosingWidgetGraphNodeId(
	graphNodeId: string,
	roots: ReadonlyMap<string, string>,
): string {
	const pageSpace = PAGE_SPACE_ID.exec(graphNodeId);
	if (!pageSpace || pageSpace[2] !== 'shared' || pageSpace[1]) return graphNodeId;
	const rootPath = enclosingRootPathFor(graphNodeId, roots);
	return rootPath ? rootPath + graphNodeId : graphNodeId;
}

function enclosingRootPathFor(
	graphNodeId: string,
	roots: ReadonlyMap<string, string>,
): string | undefined {
	return byDefinition(graphNodeId, (key) => roots.get(key));
}

/**
 * The same question asked of a path that may carry rows the ROOT does not.
 *
 * One root per rendered widget means a root inside a repeat is registered under
 * its row and a root outside one is registered without any - but a part
 * projected INTO an outside root from inside the repeat carries the row in its
 * own path regardless. The walk below chops segments off the right, so a leading
 * `r:<key>:` blocks it from ever reaching that root. Rows are asked first, so a
 * per-row root always wins over the row-free reading; a path no rendered row
 * answers drops its innermost row and asks again, so a root standing in an outer
 * row still answers the parts of a list inside it.
 */
function marklessWidgetRootPathThroughRows(
	graphNodeId: string,
	instancePath: string,
	registry: MarklessWidgetRegistry,
): string {
	// A root above the first row is the row-free walk's to answer: it also sees any deeper root the row hid.
	const rowStart = instancePath.search(ROW_SEGMENT);
	return (
		widgetRootPathFor(graphNodeId, instancePath, registry, rowStart) ??
		(rowStart < 0 ? '' : marklessWidgetRootPathThroughRows(graphNodeId, instancePath.replace(LAST_ROW, '$1'), registry))
	);
}

/**
 * The two spellings of one containment, and the one that has to wait for a row.
 *
 * A widget root is filed under the path it RENDERED at, rows and all
 * (`r:page%3A5:c0:p2:`). A dispatching bound symbol runs at the compose tree's
 * path for that same containment, which names the component edges and no row
 * (`c0:p2:p3:`) - a bound symbol is minted per edge, and a row key is a runtime
 * value no symbol id can hold. Neither spelling is a prefix of the other, so the
 * walk above can never get from one to the other on its own.
 *
 * Leaving the id in page space here is what breaks the projection bridge: the
 * write lands on an id no rendered widget owns, the record matches, the symbol
 * runs, and nothing moves. Keeping the reading path ON the id instead hands the
 * question to `marklessRowWidgetGraphNodeId`, which is spelled for exactly this
 * input - it holds the dispatched record's rows and re-asks the registry with
 * them, reaching the ONE root this row rendered. An alias resolved at lookup,
 * never a second registry entry, so one containment still yields one instance.
 *
 * Two guards keep that from minting a phantom instance instead. The path must
 * carry no row of its own, because a path that already names its rows and STILL
 * found no root is not waiting on one. And the definition must be one some row
 * really did root: an id belonging to no widget at all - an app-scoped
 * `shared()` graph, a storage slot - is page space and stays exactly as spelled.
 */
function marklessUnresolvedWidgetGraphNodeId(
	graphNodeId: string,
	instancePath: string,
	registry: MarklessWidgetRegistry,
): string {
	return !instancePath.includes('r:') && byDefinition(graphNodeId, (key) => registry.rowRooted.has(key) || undefined)
		? instancePath + graphNodeId
		: graphNodeId;
}

// `undefined` is "no widget claims this id from here", which is not the same
// answer as a widget whose root is the page itself.
function widgetRootPathFor(
	graphNodeId: string,
	instancePath: string,
	registry: MarklessWidgetRegistry,
	floor = 0,
): string | undefined {
	if (!registry.rootPaths.size) return undefined;
	for (let end = instancePath.length; end > floor; end--) {
		if (instancePath[end - 1] !== ':') continue;
		const prefix = instancePath.slice(0, end);
		const rootPath = byDefinition(graphNodeId, (key) => registry.rootPaths.get(prefix + key));
		if (rootPath !== undefined) return rootPath;
	}
	return undefined;
}

// The id is either a definition id (`shared:<file>#<export>`) or one of its
// nodes (`<definitionId>/<kind>:<name>`). The definition id carries the module
// path, which has separators of its own, so ask both ways instead of guessing
// which separator splits them.
function byDefinition<T>(id: string, lookup: (key: string) => T | undefined): T | undefined {
	const slash = id.lastIndexOf('/');
	return lookup(id) ?? (slash > 0 ? lookup(id.slice(0, slash)) : undefined);
}

// Every id family a component owns is instance-local; an app-scoped shared()
// graph and a persisted storage slot are page-space on purpose. The compiler
// refuses at build time to emit an id belonging to neither, so this stays a
// concatenation.
export function marklessComposedGraphNodeId(
	graphNodeId: string,
	instancePath: string,
	registry: MarklessWidgetRegistry = marklessWidgetScope.active,
): string {
	if (!instancePath) return graphNodeId;
	const pageSpace = PAGE_SPACE_ID.exec(graphNodeId);
	if (!pageSpace) return instancePath + graphNodeId;
	if (pageSpace[2] === 'storage') return graphNodeId;
	// Only a widget lookup writes a prefix onto a `shared:` id, so a prefixed one
	// names a widget root: composing it AGAIN is another rendered widget.
	if (pageSpace[1]) {
		// The row-free path an inner adapter kept for a row this adapter names.
		const sharedId = graphNodeId.slice(pageSpace[1].length);
		const rowRoot =
			!pageSpace[1].includes('r:') && instancePath.includes('r:')
				? widgetRootPathFor(sharedId, instancePath + pageSpace[1], registry)
				: undefined;
		return (rowRoot ?? instancePath + pageSpace[1]) + sharedId;
	}
	const rootPath = marklessWidgetRootPathThroughRows(graphNodeId, instancePath, registry);
	if (rootPath) return rootPath + graphNodeId;
	// Only a minted row installs enclosing roots, and only for ids its own render
	// registered no root for - so a widget the row IS still answers with the row's.
	const enclosing =
		enclosingWidgetScope.roots && instancePath.startsWith(enclosingWidgetScope.rowSegment)
			? enclosingRootPathFor(graphNodeId, enclosingWidgetScope.roots)
			: undefined;
	if (enclosing) return enclosing + graphNodeId;
	return marklessUnresolvedWidgetGraphNodeId(graphNodeId, instancePath, registry);
}

// Host ids take the whole prefix; symbol ids the symbol prefix, which past one level of nesting differs; graph ids its instance-path part.
function composedBoundaryPrefixes(
	boundary: Parameters<ComposedArmRecordQualifier>[0],
	symbolPrefix?: string,
): { readonly prefix: string; readonly symbols: string } | undefined {
	const local = /(?:boundary|branch-site):[^:]*$/.exec(boundary.id);
	const prefix = local ? boundary.id.slice(0, local.index) : '';
	if (!prefix) return undefined;
	// A served boundary's update symbol was spelled through the composing edges' symbol prefixes.
	const symbols =
		symbolPrefix ??
		boundary.composedSymbolPrefix ??
		(marklessInstancePath(boundary.updateSymbolId) || prefix);
	return { prefix, symbols };
}

type BehaviorReads = {
	readonly inputGraphReads?: ReadonlyArray<{ readonly graphNodeId: string; readonly path?: ReadonlyArray<string> }>;
	readonly symbolId?: string;
};

/** What a list's collection, rows and `@empty` arm read, each named by `route`: a record spells them in its own component's ids. */
export function marklessRoutedListReads(
	repeat: Pick<ResumeKeyedRepeatRecord, 'collectionGraphNodeId' | 'collectionPath' | 'rowTemplate' | 'emptyArm'>,
	route: <R extends { readonly graphNodeId: string; readonly path?: ReadonlyArray<string> }>(read: R) => R,
): Partial<Pick<ResumeKeyedRepeatRecord, 'collectionGraphNodeId' | 'collectionPath' | 'rowTemplate' | 'emptyArm'>> {
	// A slot reading the item carries no graph id and rides through untouched.
	const slot = <S extends RowTemplateSlot>(own: S): S => {
		const loose = own as S & {
			graphNodeId?: string;
			reads?: ReadonlyArray<{ graphNodeId: string; path: ReadonlyArray<string> }>;
			graphPath?: ReadonlyArray<string>;
		};
		if (loose.reads) return { ...loose, reads: loose.reads.map(route) };
		if (typeof loose.graphNodeId !== 'string') return own;
		const read = route({ graphNodeId: loose.graphNodeId, path: loose.graphPath ?? [] });
		return { ...loose, graphNodeId: read.graphNodeId, graphPath: read.path };
	};
	const slots = <
		T extends {
			readonly textSlots?: ReadonlyArray<RowTemplateSlot>;
			readonly attributeSlots?: ReadonlyArray<RowTemplateSlot>;
		},
	>(
		owner: T,
	): T => ({
		...owner,
		...(owner.textSlots && { textSlots: owner.textSlots.map(slot) }),
		...(owner.attributeSlots && { attributeSlots: owner.attributeSlots.map(slot) }),
	});
	const { collectionGraphNodeId, collectionPath, rowTemplate, emptyArm } = repeat;
	const collection = collectionGraphNodeId && route({ graphNodeId: collectionGraphNodeId, path: collectionPath });
	return {
		...(collection && { collectionGraphNodeId: collection.graphNodeId, collectionPath: collection.path }),
		...(rowTemplate && {
			rowTemplate: {
				...slots(rowTemplate),
				...((typeof __MARKLESS_ROW_PROP_VALUES__ === 'undefined' || __MARKLESS_ROW_PROP_VALUES__) &&
					rowTemplate.propSlots && { propSlots: rowTemplate.propSlots.map(slot) }),
				...(rowTemplate.branchSlots && {
					branchSlots: rowTemplate.branchSlots.map((branch) => ({ ...slot(branch), arms: branch.arms.map(slots) })),
				}),
			},
		}),
		...(emptyArm && { emptyArm: slots(emptyArm) }),
	};
}

function composedLateSpreads({ events, domUpdates = [], elementHandles }: ResumeArmRecordSet): ResumeArmRecordSet['lateSpreads'] {
	return { events, domUpdates, elementHandles };
}

// Composed child-owned boundaries load their update symbol through the
// instance prefix riding boundary.id (c0:boundary:1 -> prefix "c0:"). The
// arm-render module mints records in the child module's own id space, so
// committed host, symbol, arm-branch, AND graph node ids take the same prefix
// before registration — host ids join the page-wide host map, symbol ids
// resolve through the same prefix routes the update symbol itself resolved
// through, and graph reads land on the instance's own cells (the child's nodes
// were merged into the page graph under this path). Page-space ids (shared,
// storage) are excepted by marklessComposedGraphNodeId.
function composedBoundaryArmRecords(
	boundary: Parameters<ComposedArmRecordQualifier>[0],
	set: ResumeArmRecordSet,
	graph?: RuntimeGraph,
	symbolPrefix?: string,
	// Set for a render rooted at its owner: bound ids stay spelled from the module root.
	moduleRootPath?: string,
): ResumeArmRecordSet {
	const exhaustive = {
		locators: true,
		events: true,
		domUpdates: true,
		behaviors: true,
		elementHandles: true,
		keyedRepeats: true,
		branches: true,
		asyncBoundaries: true,
		lateSpreads: true,
	} satisfies Record<keyof ResumeArmRecordSet, true>;
	void exhaustive;
	const prefixes = composedBoundaryPrefixes(boundary, symbolPrefix);
	if (!prefixes) return set;
	const { prefix, symbols } = prefixes;
	const instancePath = marklessInstancePath(symbols);
	const registry = marklessGraphWidgetRegistry(graph);
	const node = (graphNodeId: string) => marklessComposedGraphNodeId(graphNodeId, instancePath, registry);
	const routes = boundary.composedGraphProps ?? [];
	const symbol = (symbolId: string) =>
		(moduleRootPath !== undefined && protocolBoundSymbolBase(symbolId) ? moduleRootPath : symbols) +
		symbolId;
	const prefixHost = <T extends { readonly hostNodeId: string }>(record: T): T => ({
		...record,
		hostNodeId: prefix + record.hostNodeId,
	});
	const qualifyRead = <T extends { readonly graphNodeId: string; readonly path?: ReadonlyArray<string> }>(
		read: T,
	): T => ({
		...read,
		...(marklessPropRoute(routes, read.graphNodeId, read.path) ?? {
			graphNodeId: marklessComposedGraphNodeId(read.graphNodeId, instancePath, registry),
		}),
	});
	const qualifyRoutes = (nested: Pick<ResumeAsyncBoundaryRecord, 'composedInstancePath' | 'composedGraphProps'>) =>
		nested.composedGraphProps && {
			composedInstancePath: instancePath + (nested.composedInstancePath ?? ''),
			composedGraphProps: nested.composedGraphProps.map((route) => qualifyRead({ ...route, path: route.path ?? [] })),
		};
	const ownSymbol = (record: { readonly symbolId?: unknown }) =>
		record.symbolId ? { symbolId: symbol(String(record.symbolId)) } : {};
	const qualifyBehavior = <T extends BehaviorReads>(behavior: T): T => ({
		...behavior,
		...(behavior.inputGraphReads && { inputGraphReads: behavior.inputGraphReads.map(qualifyRead) }),
		...ownSymbol(behavior),
	});
	const ownHandle = <T extends { readonly handleId: string }>(handle: T): T => ({
		...handle,
		handleId: marklessWidgetHandleId(handle.handleId, instancePath, registry),
	});
	const contentReadsOf = (branch: unknown): BranchContentReads | undefined => {
		const reads = (branch as { readonly contentReads?: unknown }).contentReads;
		return Array.isArray(reads) && reads.length > 0 ? (reads as BranchContentReads) : undefined;
	};
	// Arm-scoped branch records ride the protocol's untyped record bag.
	const qualifyLooseRead = (record: Record<string, unknown>): Record<string, unknown> =>
		typeof record.graphNodeId === 'string'
			? qualifyRead(record as { readonly graphNodeId: string })
			: record;
	if (typeof __MARKLESS_ROW_BEHAVIORS__ === 'undefined' || __MARKLESS_ROW_BEHAVIORS__)
		set = {
			...set,
			keyedRepeats: set.keyedRepeats?.map((repeat) =>
				repeat.rowBehaviors
					? {
							...repeat,
							rowBehaviors: repeat.rowBehaviors.map(qualifyBehavior),
						}
					: repeat,
			),
		};
	return {
		...((typeof __MARKLESS_LATE_SPREADS__ === 'undefined' || __MARKLESS_LATE_SPREADS__) &&
			set.lateSpreads && {
				lateSpreads: composedLateSpreads(
					composedBoundaryArmRecords(
						boundary,
						{ locators: [], behaviors: [], ...set.lateSpreads },
						graph,
						symbolPrefix,
						moduleRootPath,
					),
				),
			}),
		locators: set.locators.map(prefixHost),
		events: set.events.map((event) => ({
			...prefixHost(event),
			symbolIds: event.symbolIds.map(symbol),
		})),
		domUpdates: set.domUpdates?.map((update) => ({
			...prefixHost(qualifyRead(update)),
			...ownSymbol(update),
		})),
		behaviors: set.behaviors.map((behavior) => qualifyBehavior(prefixHost(behavior))),
		elementHandles: set.elementHandles.map((handle) => ownHandle(prefixHost(handle))),
		keyedRepeats: set.keyedRepeats?.map((repeat) => ({
			...repeat,
			...marklessPrefixedRepeatId(repeat, prefix),
			parentHostNodeId: prefix + repeat.parentHostNodeId,
			...(repeat.ownerHostNodeId ? { ownerHostNodeId: prefix + repeat.ownerHostNodeId } : {}),
			...marklessRoutedListReads(repeat, qualifyRead),
			instancePath: instancePath + (repeat.instancePath ?? ''),
			rowElementHandles: repeat.rowElementHandles?.map(ownHandle),
			// A list inside a row's component has routes of its own, which name nodes of this module.
			propRoutes:
				repeat.propRoutes?.map(qualifyRead) ??
				(routes[0] && routes.map((route) => ({ ...route, path: route.path ?? [] }))),
			rowEvents: repeat.rowEvents.map((event) => ({
				...event,
				symbolIds: event.symbolIds.map(symbol),
			})),
		})),
		...(set.branches
			? {
					branches: set.branches.map((branch) => ({
						...branch,
						id: prefix + branch.id,
						sourceId: branch.sourceId ?? branch.id,
						testReads: branch.testReads.map(qualifyRead),
						// An @if a component in the arm draws names its props in this module's space.
						...(marklessInstancePath(branch.id) && qualifyRoutes(branch)),
						...(branch.armSeeds && {
							armSeeds: branch.armSeeds.map((seed) => ({ ...seed, graphNodeId: node(seed.graphNodeId) })),
						}),
						...(contentReadsOf(branch)
							? { contentReads: contentReadsOf(branch)!.map(qualifyRead) }
							: {}),
						...ownSymbol(branch),
						// The arm it was first drawn with, already in the owner's own space as the rest of the set is.
						...(branch.servedArmRecords && { servedArmRecords: composedBoundaryArmRecords(boundary, branch.servedArmRecords, graph, symbolPrefix, moduleRootPath) }),
						...(branch.armRecords
							? {
									armRecords: branch.armRecords.map((arm) => ({
										...arm,
										...marklessPrefixedRepeatParents(arm, prefix),
										events: (arm.events ?? []).map((event) => ({
											...event,
											symbolIds: (event.symbolIds ?? []).map(symbol),
										})),
										domUpdates: (arm.domUpdates ?? []).map((update) => ({
											...qualifyLooseRead(update),
											...ownSymbol(update),
										})),
										behaviors: ((arm.behaviors ?? []) as ReadonlyArray<BehaviorReads>).map(qualifyBehavior),
									})),
								}
							: {}),
					})),
				}
			: {}),
		...(set.asyncBoundaries && {
			asyncBoundaries: set.asyncBoundaries.map((nested) => {
				const id = prefix + nested.id;
				const armRecords = nested.armRecords;
				return {
					...nested,
					id,
					runnerGraphNodeId: nested.runnerGraphNodeId && node(nested.runnerGraphNodeId),
					...(nested.updateSymbolId && { updateSymbolId: symbol(nested.updateSymbolId) }),
					asyncReads: nested.asyncReads.map((read) => ({
						...qualifyRead(read),
						...(read.runnerSymbolId && { runnerSymbolId: symbol(read.runnerSymbolId) }),
					})),
					...(nested.rerenderReads && { rerenderReads: nested.rerenderReads.map(qualifyRead) }),
					...(nested.asyncSources && {
						asyncSources: Object.fromEntries(
							Object.entries(nested.asyncSources).map(([read, sources]) => [
								node(read),
								sources.map(node),
							]),
						),
					}),
					...(routes.length > 0 && {
						composedInstancePath: instancePath,
						composedGraphProps: routes,
					}),
					// The owner's render spelled the nested boundary's own routes in its space.
					...(moduleRootPath !== undefined && qualifyRoutes(nested)),
					...(symbols !== prefix && { composedSymbolPrefix: symbols }),
					...(moduleRootPath !== undefined &&
						nested.updateSymbolId && {
							composedSymbolPrefix: symbols + marklessInstancePath(nested.updateSymbolId),
						}),
					...(armRecords && {
						armRecords: composedBoundaryArmRecords(
							{ ...boundary, id },
							armRecords,
							graph,
							symbols,
							moduleRootPath,
						),
					}),
				};
			}),
		}),
	};
}

type ComposedUpdate = {
	readonly armRecords: ResumeArmRecordSet;
	readonly cells?: ReadonlyArray<{ readonly graphNodeId: string; readonly value: unknown; readonly derived?: true; readonly callback?: boolean }>;
	readonly moduleRootPath?: string;
	readonly computed?: ReadonlyArray<ComposedDerive>;
	readonly sharedSeeds?: ReadonlyArray<ComposedDerive>;
};
type ComposedRead = { readonly graphNodeId: string; readonly path: ReadonlyArray<string>; readonly reads?: ComposedRead };
type ComposedDerive = {
	readonly graphNodeId: string;
	readonly deriveSymbolId?: string | null;
	readonly dependencies?: ReadonlyArray<ComposedRead>;
};

// An escalated @if render of a composed child: its records, the cells of what it created, and its computeds, in page space.
function composedBranchUpdate<U extends ComposedUpdate>(
	branch: Parameters<ComposedArmRecordQualifier>[0] & { readonly symbolId?: string },
	update: U,
	graph: RuntimeGraph | undefined,
): U {
	// Past one level of nesting the symbol prefix differs from the host prefix the branch id carries.
	const symbolPrefix = marklessInstancePath(branch.symbolId);
	if (!symbolPrefix) return update;
	noteLiveProps(graph, symbolPrefix, branch.composedGraphProps, branch.startAnchor);
	return composedUpdateNodes(branch, update, graph, symbolPrefix, {
		...update,
		armRecords: composedBoundaryArmRecords(
			branch,
			update.armRecords,
			graph,
			symbolPrefix,
			update.moduleRootPath,
		),
	});
}

// A settled @try arm of a composed child: its cells and computeds take the prefix its records take.
function composedBoundaryUpdate<U extends ComposedUpdate>(
	boundary: Parameters<ComposedArmRecordQualifier>[0],
	update: U,
	graph: RuntimeGraph | undefined,
): U {
	const prefixes = composedBoundaryPrefixes(boundary);
	if (!prefixes) return update;
	noteLiveProps(graph, prefixes.symbols, boundary.composedGraphProps, boundary.startAnchor);
	const rooted = update.moduleRootPath;
	const armRecords = composedBoundaryArmRecords(boundary, update.armRecords, graph, undefined, rooted);
	return composedUpdateNodes(boundary, update, graph, prefixes.symbols, { ...update, armRecords });
}

function composedUpdateNodes<U extends ComposedUpdate>(
	owner: Parameters<ComposedArmRecordQualifier>[0],
	update: U,
	graph: RuntimeGraph | undefined,
	symbolPrefix: string,
	qualified: U,
): U {
	const instancePath = marklessInstancePath(symbolPrefix);
	const registry = marklessGraphWidgetRegistry(graph);
	const node = (graphNodeId: string) => marklessComposedGraphNodeId(graphNodeId, instancePath, registry);
	const read = (dependency: ComposedRead): ComposedRead => ({
		...dependency,
		graphNodeId: node(dependency.graphNodeId),
		...marklessPropRoute(owner.composedGraphProps, dependency.graphNodeId, dependency.path),
		// The read the seed's own symbol makes stays in this instance, wherever its value comes from.
		...(dependency.reads && { reads: { ...dependency.reads, graphNodeId: node(dependency.reads.graphNodeId) } }),
	});
	const symbol = (symbolId: string) =>
		(update.moduleRootPath !== undefined && protocolBoundSymbolBase(symbolId) ? update.moduleRootPath : symbolPrefix) +
		symbolId;
	const derive = (record: ComposedDerive) => ({
		...record,
		graphNodeId: node(record.graphNodeId),
		...(record.deriveSymbolId && { deriveSymbolId: symbol(record.deriveSymbolId) }),
		...(record.dependencies && { dependencies: record.dependencies.map(read) }),
	});
	return {
		...qualified,
		...(update.cells && {
			cells: update.cells.map((cell) => ({
				...cell,
				graphNodeId: node(cell.graphNodeId),
				// A widget's callback slot holds a symbol id, placed as the arm's event records are.
				...(cell.callback && { value: symbol(cell.value as string) }),
			})),
		}),
		...(update.computed && { computed: update.computed.map(derive) }),
		...(update.sharedSeeds && { sharedSeeds: update.sharedSeeds.map(derive) }),
	};
}

// A prop composition routed to the caller's node, read there; anything else is undefined.
export function marklessPropRoute(
	routes: ResumeAsyncBoundaryRecord['composedGraphProps'],
	graphNodeId: string,
	path: ReadonlyArray<string> = [],
) {
	const spread = graphNodeId === PROPS;
	const name = spread ? path[0] : graphNodeId.startsWith(PROP) && graphNodeId.slice(PROP.length);
	const route = routes?.find((one) => one.name === name);
	return route && { graphNodeId: route.graphNodeId, path: [...(route.path ?? []), ...path.slice(+spread)] };
}

// The settle symbol reads ids scoped to its instance; its whole props object takes each routed prop live.
function composedBoundaryGraph(
	graph: RuntimeGraph,
	{ composedInstancePath: scope = '', composedGraphProps: routes }: Parameters<ComposedArmRecordQualifier>[0],
): RuntimeGraph {
	if (!routes?.length) return graph;
	return {
		...graph,
		read(id: string, path: ReadonlyArray<string> = []) {
			const local = id.startsWith(scope) ? id.slice(scope.length) : id;
			if (local === PROPS && !path.length)
				return Object.fromEntries([
					...Object.entries(graph.read(id) ?? {}),
					...routes.map((route) => [route.name, graph.read(route.graphNodeId, route.path ?? [])]),
				]);
			const routed = marklessPropRoute(routes, local, path);
			return routed ? graph.read(routed.graphNodeId, routed.path) : graph.read(id, path);
		},
	};
}

/** Re-spells a composed child's arm records in page space; a page with component edges and each MDX island's loader call it. */
export function installMarklessComposedArmRecords(): void {
	liveRoute = (page, instancePath, graphNodeId, path) =>
		marklessPropRoute(liveProps.get(page)?.get(instancePath)?.routes, graphNodeId, path);
	installComposedArmRecordQualifier(
		Object.assign(composedBoundaryArmRecords, {
			graph: composedBoundaryGraph,
			branchUpdate: composedBranchUpdate,
			boundaryUpdate: composedBoundaryUpdate,
		}),
	);
	// An `@if` arm's handles are filed at resume from the arm record, which the
	// serializer never qualified: the record's owning id carries the instance.
	installElementHandleQualifier((handleId, ownerId, graph) =>
		marklessWidgetHandleId(
			handleId,
			marklessInstancePath(ownerId),
			marklessGraphWidgetRegistry(graph as RuntimeGraph | undefined),
		),
	);
}

/** A record's id under a composition prefix, with its enclosing list's id prefixed alike: one never moves without the other. */
export function marklessPrefixedRepeatId<R extends { readonly id: string; readonly enclosingRow?: { readonly prefix?: string } }>(
	repeat: R,
	prefix: string,
): Pick<R, 'id' | 'enclosingRow'> {
	const at = repeat.enclosingRow;
	return { id: prefix + repeat.id, ...(at && { enclosingRow: { ...at, prefix: prefix + (at.prefix ?? '') } }) } as Pick<R, 'id' | 'enclosingRow'>;
}

/** An arm record set's references to the lists it renders the parent of, under the same prefix their records take. */
export function marklessPrefixedRepeatParents<A extends { readonly repeatParents?: ReadonlyArray<{ readonly repeatId: string }> }>(
	arm: A,
	prefix: string,
): Pick<A, 'repeatParents'> {
	return (arm.repeatParents ? { repeatParents: arm.repeatParents.map((list) => ({ ...list, repeatId: prefix + list.repeatId })) } : {}) as Pick<A, 'repeatParents'>;
}
