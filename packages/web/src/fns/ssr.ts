import {
	marklessCarrierRootsWidget,
	marklessCarryWidgetRegistry,
	marklessComposedInstancePath,
	marklessComposedSyncPolicy,
	marklessComposeState,
	marklessComposeWidgetRegistry,
	marklessRegisterComposedWidgets,
	marklessRelayedPolicy,
	marklessCsrChildReadIsStatic,
	marklessCsrRemapChildGraph,
	marklessCsrRemapChildDomUpdate,
	marklessCsrRemapChildKeyedRepeat,
	marklessCsrRemapGraphOutput,
	marklessWithWidgetRegistry,
} from './composition.ts';
import type {
	ComposeChild,
	ComposeChildOutput,
	ComposeGraphProps,
	ComposeGraphRead,
	ComposeGraphText,
	ComposeMappedKeyedRepeat,
	ComposeRowTemplate,
	ComposeStateDraft,
	ComposeStateNode,
	MarklessWidgetSite,
} from './composition.ts';
import {
	marklessBaseSymbolId,
	marklessBoundSymbolId,
	marklessDomUpdateSymbolId,
	marklessLiveBoundGraphRoute,
} from './bound-symbol.ts';
import {
	marklessComposedGraphNodeId,
	marklessInstancePath,
	marklessPrefixedRepeatId,
	marklessPrefixedRepeatParents,
	marklessWidgetHandleId,
	marklessRowPath,
} from './instance-scope.ts';
import { SET_BY_COMPONENT } from './state-payload.ts';
import { marklessSerializeGraphValue } from './state-serialize.ts';
import type { SsrDataStructure } from '../ssr-data/renderer.ts';

declare const __MARKLESS_ROW_BEHAVIORS__: boolean;
// False when no component of the app hands its rest props on into a block or a list row, so what keeps their records folds away.
declare const __MARKLESS_LATE_SPREADS__: boolean;
import { ASYNC_BOUNDARY_ARM, serializeGraphValue, valueAlongPaths } from '@markless/serializer';
import type {
	ProtocolBranchArmSeed,
	ProtocolBranchIdrefSite,
	ProtocolComposedGraphProp,
	ProtocolViewPayload,
} from '@markless/serializer';

// SSR composition works on DRAFT payload records: the shapes the protocol
// eventually serializes, still mutable and still carrying producer-only fields.
// Each type below names the fields composition reads and lets the rest ride
// through the index signature.
type SsrRecord = { readonly [key: string]: unknown };
type SsrHostedRecord = SsrRecord & { readonly hostNodeId: string };
type SsrLocatorRecord = SsrRecord & {
	readonly hostNodeId: string;
	index: number;
	tagName: string;
};
type SsrEventRecord = SsrRecord & {
	readonly hostNodeId: string;
	symbolIds: ReadonlyArray<string>;
	readonly eventName?: string;
};
type SsrDomUpdateRecord = SsrRecord & {
	readonly hostNodeId: string;
	readonly graphNodeId: string;
	readonly path: ReadonlyArray<string>;
	symbolId?: string;
};
type SsrRowBehaviorRecord = SsrRecord & {
	readonly symbolId?: string;
	readonly inputGraphReads?: ReadonlyArray<ComposeGraphRead>;
};
type SsrBehaviorRecord = SsrRowBehaviorRecord & { readonly hostNodeId: string };
// Row events address their element by a row-relative path, not a host id.
type SsrRowEventRecord = SsrRecord & { readonly symbolIds: ReadonlyArray<string> };
type SsrKeyedRepeatRecord = SsrRecord & {
	readonly id: string;
	readonly parentHostNodeId: string;
	readonly ownerHostNodeId?: string;
	readonly collectionGraphNodeId?: string;
	readonly collectionPath: ReadonlyArray<string>;
	readonly rowTemplate?: ComposeRowTemplate;
	readonly emptyArm?: ComposeMappedKeyedRepeat['emptyArm'];
	readonly rowEvents: ReadonlyArray<SsrRowEventRecord>;
	rowBehaviors?: ReadonlyArray<SsrRecord & { readonly symbolId: string; readonly inputGraphReads?: ReadonlyArray<ComposeGraphRead> }>;
	readonly enclosingRow?: { readonly repeatId: string; readonly prefix?: string };
};
type SsrAnchoredRecord = SsrRecord & {
	readonly id: string;
	readonly startAnchor?: SsrRecord;
	readonly endAnchor?: SsrRecord;
};
export type SsrBranchRecord = SsrAnchoredRecord & {
	readonly testReads?: ReadonlyArray<ComposeGraphRead>;
	readonly contentReads?: ReadonlyArray<ComposeGraphRead>;
	readonly symbolId?: string;
	readonly takenArm?: number;
	readonly armSeeds?: ReadonlyArray<ProtocolBranchArmSeed>;
	readonly armRecords?: ReadonlyArray<SsrArmRecordSet>;
	readonly escalates?: true;
	readonly servedArmRecords?: SsrArmRecordSet;
	readonly composedInstancePath?: string;
	readonly composedGraphProps?: ReadonlyArray<ProtocolComposedGraphProp>;
	readonly elementHandleIds?: Readonly<Record<string, string>>;
	readonly idrefSites?: ReadonlyArray<ProtocolBranchIdrefSite>;
};
type SsrArmRecordSet = SsrRecord & {
	readonly locators?: ReadonlyArray<SsrLocatorRecord>;
	readonly events?: ReadonlyArray<SsrEventRecord>;
	readonly domUpdates?: ReadonlyArray<SsrDomUpdateRecord>;
	readonly behaviors?: ReadonlyArray<SsrBehaviorRecord>;
	readonly elementHandles?: ReadonlyArray<SsrHostedRecord>;
	readonly keyedRepeats?: ReadonlyArray<SsrKeyedRepeatRecord>;
	readonly branches?: ReadonlyArray<SsrBranchRecord>;
	readonly repeatParents?: ReadonlyArray<{ readonly repeatId: string }>;
};
type SsrAsyncReadRecord = ComposeGraphRead & { readonly runnerSymbolId?: string };
type SsrBoundaryRecord = SsrAnchoredRecord & {
	readonly runnerGraphNodeId?: string | null;
	readonly updateSymbolId?: string;
	readonly asyncReads?: ReadonlyArray<SsrAsyncReadRecord>;
	readonly rerenderReads?: ReadonlyArray<{ readonly graphNodeId: string; readonly path: ReadonlyArray<string> }>;
	readonly armRecords?: SsrArmRecordSet | ReadonlyArray<SsrArmRecordSet>;
	readonly composedInstancePath?: string;
	readonly composedGraphProps?: ReadonlyArray<ProtocolComposedGraphProp>;
	readonly asyncSources?: Readonly<Record<string, ReadonlyArray<string>>>;
};
type SsrViewDraft = SsrRecord & {
	readonly locators: ReadonlyArray<SsrLocatorRecord>;
	readonly events: ReadonlyArray<SsrEventRecord>;
	readonly domUpdates: ReadonlyArray<SsrDomUpdateRecord>;
	readonly behaviors: ReadonlyArray<SsrBehaviorRecord>;
	readonly elementHandles: ReadonlyArray<SsrHostedRecord>;
	readonly keyedRepeats?: ReadonlyArray<SsrKeyedRepeatRecord>;
	readonly branches?: ReadonlyArray<SsrBranchRecord>;
	readonly asyncBoundaries?: ReadonlyArray<SsrBoundaryRecord>;
	readonly asyncRunners?: Readonly<Record<string, string>>;
	readonly lateSpreads?: SsrLateSpreads;
};
type SsrLateSpreads = Pick<SsrViewDraft, 'events' | 'domUpdates' | 'elementHandles'>;
type SsrPropEvent = {
	readonly hostNodeId: string;
	readonly eventName: string;
	readonly propName: string;
	readonly wraps?: true;
};
type SsrChildOutput = ComposeChildOutput & {
	readonly html?: string;
	readonly view?: SsrViewDraft;
	readonly externalSymbolIds?: ReadonlyArray<string>;
	readonly propEvents?: ReadonlyArray<SsrPropEvent>;
	readonly structureTokens?: ReadonlyArray<unknown>;
};
type SsrChildComponent = {
	readonly renderSsr?: ((
		props?: unknown,
		renderContext?: unknown,
	) => SsrChildOutput | undefined | Promise<SsrChildOutput | undefined>) & {
		/** Set by the compiler on a component whose body seeds a shared instance. */
		readonly marklessSeedsShared?: boolean;
		/**
		 * The subtree-scoped shared definitions this component ROOTS, set by the
		 * compiler on a component whose payload owns their cells. Every rendered
		 * instance of it starts a widget instance of its own.
		 */
		readonly marklessWidgetRoots?: ReadonlyArray<string>;
		/**
		 * The subtree-scoped shared definitions this component holds the cells of
		 * WITHOUT designating them. Whether such a carrier is nevertheless a root
		 * is a fact about where the page puts it, so the marker names the
		 * candidates and the placement decides.
		 */
		readonly marklessWidgetCarries?: ReadonlyArray<string>;
		readonly marklessChildrenWidgetRoot?: string;
	};
	/** SSR entry per exported component, for a module that serves more than one. */
	readonly renderSsrComponents?: Readonly<Record<string, SsrChildComponent>>;
};
/** The prop a component edge hands its child the ids of its callback symbols under. */
export const MARKLESS_SSR_CALLBACKS_PROP = '__marklessSsrCallbacks';
type SsrChildProps = Readonly<Record<string, unknown>> & {
	readonly __marklessSsrCallbacks?: Readonly<Record<string, string>>;
};
// A child inside an @try names the arm holding it (0 = @try, 1 = @pending, 2 = @catch).
export type SsrAsyncArmPlacement =
	| { readonly asyncBoundaryId: string; readonly asyncBoundaryArm: number }
	| { readonly asyncBoundaryId?: undefined; readonly asyncBoundaryArm?: undefined };
export type MarklessSsrComposedChild = ComposeChild & SsrAsyncArmPlacement & {
	readonly callbackProps?: Readonly<Record<string, string>>;
	readonly output?: SsrChildOutput;
	readonly rowCellProps?: ComposeGraphProps;
};
type SsrComposedChild = MarklessSsrComposedChild;
// The composed child once its rendered view is known: composition also carries
// the child's external symbol ids as a lookup set.
type SsrChildData = SsrComposedChild & {
	readonly view: SsrViewDraft;
	readonly externalSymbolIds: Set<string>;
};
// Prefixing only needs the child's identity fields, so arm-record prefixing
// accepts any composed child shape carrying them.
type SsrPrefixChild = {
	readonly hostPrefix: string;
	readonly symbolPrefix?: string;
	readonly boundSymbols?: Readonly<Record<string, string>>;
	readonly boundSymbolPrefix?: string;
	readonly graphProps?: ComposeGraphProps;
	/** The routes its @if blocks and lists read by, where a row's values are read from the child's own prop cell. */
	readonly rowCellProps?: ComposeGraphProps;
	readonly externalSymbolIds?: ReadonlySet<string>;
};
type SsrBranchArmSelection = {
	readonly id: string;
	readonly takenArm: number;
	// Present only where the branch's arms bind an element() handle an IDREF
	// names: this render minted the ids, and no flip can mint them again.
	readonly elementHandleIds?: Readonly<Record<string, string>>;
	readonly idrefSites?: ReadonlyArray<ProtocolBranchIdrefSite>;
};
type SsrAsyncSnapshot = {
	readonly status: string;
	readonly version: number;
	readonly key?: unknown;
	readonly value?: unknown;
	readonly error?: unknown;
};
type SsrAsyncSnapshotEntry = {
	readonly graphNodeId: string;
	readonly snapshot: SsrAsyncSnapshot;
};
type SsrAsyncRead = (graphNodeId: string, path?: ReadonlyArray<string>) => unknown;
type SsrAsyncRunner = (context: {
	readonly key: unknown;
	readonly signal: AbortSignal;
	readonly read: SsrAsyncRead;
}) => unknown;
type SsrAsyncRunnerDefinition = {
	readonly run: SsrAsyncRunner;
	/** The dependency values the browser keys this value on, so a served answer is not fetched again for the same key. */
	readonly key?: (read: SsrAsyncRead) => unknown;
	readonly dependencies?: ReadonlyArray<string>;
	readonly async?: boolean;
};
type SsrAsyncRunEntry = {
	async?: boolean;
	promise?: Promise<SsrAsyncSnapshot>;
	settled?: SsrAsyncSnapshot;
};
type SsrAsyncRuns = Pick<Map<string, SsrAsyncRunEntry>, 'get' | 'set'>;
type SsrRenderContext = SsrRecord & {
	readonly idPrefix?: string;
	// The composed graph's name for this instance, which can differ from its host prefix.
	readonly instancePath?: string;
	// Per widget family, the instance path of the root this component stands in.
	readonly widgetPlaces?: Readonly<Record<string, string>>;
	readonly prerender?: boolean;
	readonly prerenderSettle?: {
		readonly graph?: {
			readonly read: (graphNodeId: string, path: ReadonlyArray<string>) => SsrAsyncSnapshot;
		};
	};
	readonly streaming?: {
		readonly runs?: SsrAsyncRuns;
		readonly signal?: AbortSignal;
		readonly prestart?: boolean;
		readonly deadline?: Promise<unknown>;
	};
};
// The SSR locator array doubles as the counter for elements that render
// without a locator of their own (repeat rows, async arm hosts).
export type MarklessSsrHostLocator = {
	readonly hostNodeId: string;
	readonly strategy: 'dom-order';
	readonly index: number;
	readonly tagName: string;
};
export type MarklessSsrHostLocators = Array<MarklessSsrHostLocator> & {
	marklessSsrExtraElements?: number;
};

export { marklessComposeState };

// What a served prop bag keeps once its composer's routes carry its keys: only a server render body seeds one and composes it here.
const marklessRoutedPropCells = new WeakMap<
	object,
	(graphProps: ComposeGraphProps) => ReadonlyArray<ComposeStateNode>
>();

export function marklessSsrComposeState<T extends ComposeStateDraft>(
	state: T,
	children: ReadonlyArray<ComposeChild>,
) {
	for (const child of children) {
		const childState = child.output?.state;
		if (childState?.cells)
			childState.cells = childState.cells.flatMap(
				(cell) => marklessRoutedPropCells.get(cell)?.(child.graphProps) ?? [cell],
			);
	}
	marklessKeepSetCells([state, ...children.flatMap((child) => child.output?.state ?? [])]);
	const composed = marklessComposeState(state, children);
	return marklessCarryWidgetRegistry(composed, { ...composed, computed: marklessMergedAsyncRecords(composed.computed ?? []) });
}

// A shared() value a component set is the page's value, wherever a copy that still starts from the factory stands.
function marklessKeepSetCells(states: ReadonlyArray<ComposeStateDraft>): void {
	const isSet = (cell: ComposeStateNode) => Reflect.has(cell, SET_BY_COMPONENT);
	const set = new Set(
		states.flatMap((state) => (state.cells ?? []).filter(isSet).map((cell) => cell.graphNodeId)),
	);
	if (set.size === 0) return;
	for (const state of states)
		state.cells = (state.cells ?? []).filter((cell) => isSet(cell) || !set.has(cell.graphNodeId));
}

// Every component showing a shared() async value carries its record; the one that ran it holds the answer.
function marklessMergedAsyncRecords(
	computed: NonNullable<ComposeStateDraft['computed']>,
): NonNullable<ComposeStateDraft['computed']> {
	const answers = new Map(
		computed.flatMap((record) => (record.async === true && record.snapshot ? [[record.graphNodeId, record.snapshot] as const] : [])),
	);
	const placed = new Set<string>();
	return computed.flatMap((record) => {
		if (record.async !== true) return [record];
		if (placed.has(record.graphNodeId)) return [];
		placed.add(record.graphNodeId);
		const snapshot = answers.get(record.graphNodeId);
		return [snapshot ? { ...record, snapshot } : record];
	});
}
export const marklessSsrRemapChildGraph = marklessCsrRemapChildGraph;
// A prop with no live route was seeded into this instance's own prop cell, so the read follows the instance.
function marklessSsrRemapBehaviorRead<T extends ComposeGraphRead>(
	read: T,
	graphProps: ComposeGraphProps,
	instancePath: string,
): T {
	const mapped = marklessCsrRemapChildGraph(read, graphProps, instancePath);
	return {
		...read,
		graphNodeId:
			mapped?.graphNodeId ?? marklessComposedGraphNodeId(read.graphNodeId, instancePath),
		path: mapped?.path ?? read.path,
	};
}
export const marklessSsrRemapGraphOutput = marklessCsrRemapGraphOutput;

// The compiled module a composed child was imported from may serve several
// components. The child names the one it declared, so its own SSR entry
// answers; a module with a single entry has no map and answers as itself.
export function marklessSsrComponentPart(
	component: SsrChildComponent | undefined,
	componentName: string,
): SsrChildComponent | undefined {
	return component?.renderSsrComponents?.[componentName] ?? component;
}

// Asks a projecting child for the shared-instance seeds its body writes. Only a
// child the compiler marked as seeding is asked, so every other child renders once.
export async function marklessSsrSeedChild(
	component: SsrChildComponent | undefined,
	componentName: string | undefined,
	props: SsrChildProps | undefined,
	renderContext: unknown,
	sharedSeeds: Map<string, unknown>,
): Promise<void> {
	const part = componentName ? marklessSsrComponentPart(component, componentName) : component;
	const render = part?.renderSsr;
	if (!render?.marklessSeedsShared) return;
	await render(props, {
		...(renderContext as Record<string, unknown> | undefined),
		marklessSharedSeeds: sharedSeeds,
	});
}

/** The widget families a placed child roots; a child that roots none costs an undefined read. */
export function marklessSsrWidgetRoots(
	component: SsrChildComponent | undefined,
	componentName: string | undefined,
): ReadonlyArray<string> {
	const part = componentName ? marklessSsrComponentPart(component, componentName) : component;
	return part?.renderSsr?.marklessWidgetRoots ?? [];
}

/** The widget families a placed child holds the cells of without designating them. */
function marklessSsrWidgetCarries(
	component: SsrChildComponent | undefined,
	componentName: string | undefined,
): ReadonlyArray<string> {
	const part = componentName ? marklessSsrComponentPart(component, componentName) : component;
	return part?.renderSsr?.marklessWidgetCarries ?? [];
}

/** One other child placed on the same page, spelled as the seed pass spells a child. */
export type MarklessSsrPlacedChild = readonly [
	component: SsrChildComponent | undefined,
	componentName: string | undefined,
];

/**
 * The widget families a placed child STARTS where this page puts it: the ones
 * its own marker names, plus the ones it merely CARRIES and roots anyway
 * because it encloses other parts of the family and nothing designates the
 * family above it.
 *
 * The seed pass's twin of what composition asks (`marklessCarrierRootsWidget`)
 * over the same rule. It has no instance paths of its own this early, so the
 * nesting is spelled in strings whose prefix relation is the one composition
 * reads: one depth mark per enclosing placement, a distinct tail per enclosed
 * one. `enclosing` runs innermost first.
 */
export function marklessSsrPlacedWidgetRoots(
	component: SsrChildComponent | undefined,
	componentName: string | undefined,
	enclosing: ReadonlyArray<MarklessSsrPlacedChild>,
	enclosed: ReadonlyArray<MarklessSsrPlacedChild>,
	inRow = false,
): ReadonlyArray<string> {
	const roots = marklessSsrWidgetRoots(component, componentName);
	const carried = marklessSsrWidgetCarries(component, componentName);
	if (carried.length === 0 || inRow) return roots;
	const path = ':'.repeat(enclosing.length + 1);
	const rooted = carried.filter((definitionId) =>
		marklessCarrierRootsWidget(
			[
				...enclosing.map((placed, index) =>
					marklessSsrWidgetSite(
						placed,
						definitionId,
						':'.repeat(enclosing.length - index),
					),
				),
				...enclosed.map((placed, index) =>
					marklessSsrWidgetSite(placed, definitionId, `${path}@${index}`),
				),
			].flatMap((site) => (site ? [site] : [])),
			{ path, designates: false, inRow: false },
		),
	);
	return rooted.length > 0 ? [...roots, ...rooted] : roots;
}

// A placed child is a site of one family only when its own markers name that
// family; which of the two names it is what `designates` answers.
function marklessSsrWidgetSite(
	placed: MarklessSsrPlacedChild,
	definitionId: string,
	path: string,
): MarklessWidgetSite | undefined {
	if (marklessSsrWidgetRoots(placed[0], placed[1]).includes(definitionId))
		return { path, designates: true, inRow: false };
	if (marklessSsrWidgetCarries(placed[0], placed[1]).includes(definitionId))
		return { path, designates: false, inRow: false };
	return undefined;
}

/**
 * Where a placed child's own composition puts the children written into it: the
 * instance path of the composed widget root that encloses them, empty when no
 * composed root does. The child declared it at build time, so the parts written
 * into that child resolve to the root COMPOSITION placed them in.
 */
export function marklessSsrChildrenWidgetRoot(
	component: SsrChildComponent | undefined,
	componentName: string | undefined,
): string {
	const part = componentName ? marklessSsrComponentPart(component, componentName) : component;
	return part?.renderSsr?.marklessChildrenWidgetRoot ?? '';
}

/**
 * What `{...rest}` on a child COMPONENT tag hands the child: the props object
 * this component was handed, minus the names its signature destructured out of
 * the rest binding. Function props do not travel this way - a consumer handler
 * crosses the edge as a view record, written where the composition seam knows
 * the host it lands on - so the callback channel never rides along.
 */
export function marklessSsrSpreadProps(
	value: unknown,
	excludeNames: ReadonlyArray<string> = [],
): Record<string, unknown> {
	const carried: Record<string, unknown> = {};
	if (!value || typeof value !== 'object') return carried;
	for (const [name, entry] of Object.entries(value as Record<string, unknown>))
		// `__markless` is the framework's own reserved prefix for the channels a
		// parent render arranges with a child; none of them is a prop anyone wrote.
		if (
			typeof entry !== 'function' &&
			name !== 'children' &&
			!name.startsWith('__markless') &&
			!excludeNames.includes(name)
		)
			carried[name] = entry;
	return carried;
}

/**
 * Whether a placed child ends this widget's seed phase: it roots a family this
 * root started, so it and everything under it belong to their own instance.
 */
export function marklessSsrWidgetBoundary(
	families: ReadonlyArray<string>,
	component: SsrChildComponent | undefined,
	componentName: string | undefined,
): boolean {
	if (families.length === 0) return false;
	return marklessSsrWidgetRoots(component, componentName).some((definitionId) =>
		families.includes(definitionId),
	);
}

export async function marklessSsrRenderChild(
	children: SsrComposedChild[],
	component: SsrChildComponent | undefined,
	props: SsrChildProps | undefined,
	child: SsrComposedChild,
	renderContext?: SsrRenderContext,
) {
	const output = await component?.renderSsr?.(props, renderContext);
	if (!output) return '';
	const entry = {
		...child,
		output,
		callbackProps: props?.__marklessSsrCallbacks ?? {},
	};
	children.push(entry);
	return output.html ?? '';
}
/**
 * The runtime instance segments the `@for` rows around a placed child contribute.
 * A KEYED row has an identity of its own, so everything composed inside it -
 * payload entries, seeds, minted ids, event routes - hangs off `r:<key>:`, one
 * segment per enclosing row. Undefined when one of those rows is UNKEYED: it has
 * no identity to carry, so its interactive output refuses.
 */
export function marklessSsrRowSegment(context: Parameters<typeof marklessRowPath>[0]): string | undefined {
	return marklessRowPath(context);
}

/** Places a composed child inside its rows: the row segments lead the edge's own prefixes. */
export function marklessSsrRowPlacement<
	T extends { readonly hostPrefix: string; readonly symbolPrefix: string },
>(child: T, context: Parameters<typeof marklessRowPath>[0]): T {
	const segment = marklessRowPath(context);
	if (!segment) return child;
	return {
		...child,
		hostPrefix: segment + child.hostPrefix,
		symbolPrefix: segment + child.symbolPrefix,
	};
}

// Component invocation inside a keyed repeat row: rows repeat, so no composed
// child record can exist — the child contributes MARKUP ONLY. Interactive
// child output (own state, events, async content) would silently die after
// resume, so it refuses loudly instead (D2). Prop-keyed dom updates are
// allowed: prop values are static per row instance.
export async function marklessSsrRowChild(
	component: SsrChildComponent | undefined,
	props: SsrChildProps | undefined,
	componentName: string,
) {
	const output = await component?.renderSsr?.(props);
	if (!output) return '';
	marklessAssertPresentationalRowChild(output, componentName);
	return output.html ?? '';
}
export function marklessAssertPresentationalRowChild(
	output: SsrChildOutput,
	componentName: string,
) {
	const view = output.view;
	const state = output.state;
	const interactive =
		(view?.events?.length ?? 0) > 0 ||
		(view?.behaviors?.length ?? 0) > 0 ||
		(view?.elementHandles?.length ?? 0) > 0 ||
		(view?.branches?.length ?? 0) > 0 ||
		(view?.asyncBoundaries?.length ?? 0) > 0 ||
		(view?.domUpdates ?? []).some(
			(update) => !String(update.graphNodeId).startsWith('prop:'),
		) ||
		(state?.cells?.length ?? 0) > 0 ||
		(state?.computed?.length ?? 0) > 0 ||
		(output.propEvents?.length ?? 0) > 0;
	if (!interactive) return;
	const message = `MARKLESS_ROW_COMPONENT_INTERACTIVE: <${componentName}> inside a @for row keyed by position has its own state, events, or async content, so its interactions cannot resume: an index key carries no row value to route them to. Key the @for by a stable field of the item, or keep components in index-keyed rows presentational (markup from item props, like <Link>).`;
	const error = new Error(message) as Error & Record<string, unknown>;
	error.code = 'MARKLESS_ROW_COMPONENT_INTERACTIVE';
	error.severity = 'error';
	error.phase = 'runtime';
	error.componentName = componentName;
	error.docsUrl = 'https://markless.dev/errors/MARKLESS_ROW_COMPONENT_INTERACTIVE';
	throw error;
}
export function marklessSsrBranchArm(
	branches: SsrBranchArmSelection[],
	id: string,
	takenArm: number,
) {
	branches.push({ id, takenArm });
	return '';
}
export async function marklessSsrRunAsyncComputed(
	snapshots: SsrAsyncSnapshotEntry[],
	graphNodeId: string,
	run: SsrAsyncRunner,
	renderContext?: SsrRenderContext,
	hasPendingArm?: boolean,
	runnerDefinitions?: ReadonlyMap<string, SsrAsyncRunnerDefinition>,
	requestRuns?: SsrAsyncRuns,
) {
	// Prerender records preserve the authored pending arm without executing a
	// request-dependent runner at build time or during browser-side derivation.
	// The resumed graph owns the one real runner invocation after self-wake.
	if (renderContext?.prerender === true) {
		const snapshot: SsrAsyncSnapshot = { status: 'pending', version: 1, key: null };
		marklessSsrUpsertAsyncComputedSnapshot(graphNodeId, snapshot, snapshots);
		return snapshot;
	}
	if (renderContext?.prerenderSettle?.graph) {
		const snapshot = renderContext.prerenderSettle.graph.read(graphNodeId, []);
		marklessSsrUpsertAsyncComputedSnapshot(graphNodeId, snapshot, snapshots);
		return snapshot;
	}
	// Streaming mode (T107, owner-ratified three-layer semantics): the render
	// context carries a per-request runner registry. run() executes ONCE per
	// graph node across streaming passes; re-render passes reuse the in-flight
	// promise. Boundary tier: an authored @pending arm IS the streaming opt-in
	// (hasPendingArm) — a @try without @pending HOLDS the stream (awaits).
	// Per-request tier: runners get until the shared first-flush deadline to
	// settle inline; only still-pending boundaries stream.
	const streaming = renderContext?.streaming;
	const definitions: ReadonlyMap<string, SsrAsyncRunnerDefinition> =
		runnerDefinitions ?? new Map([[graphNodeId, { run, dependencies: [] }]]);
	const runs = requestRuns ?? marklessSsrRequestRuns(renderContext, {});
	const entry = marklessSsrEnsureAsyncComputedRun(
		graphNodeId,
		definitions,
		runs,
		snapshots,
		new Set(),
		streaming?.signal,
	);
	if (!entry) {
		const snapshot: SsrAsyncSnapshot = {
			status: 'rejected',
			version: 1,
			key: null,
			error: undefined,
		};
		marklessSsrUpsertAsyncComputedSnapshot(graphNodeId, snapshot, snapshots);
		return snapshot;
	}
	if (streaming?.runs) {
		// Discovery pass (C1 parallel runner starts): the first streaming pass
		// only STARTS runners — it never awaits one and never consumes the
		// first-flush deadline, so every boundary's runner is in flight before
		// the real render pass races any of them against the shared deadline.
		if (streaming.prestart) {
			const snapshot: SsrAsyncSnapshot = entry.settled ?? {
				status: 'pending',
				version: 1,
				key: null,
			};
			marklessSsrMaterializeAsyncComputedSnapshots(runs, snapshots, definitions, graphNodeId);
			return snapshot;
		}
		if (!entry.settled) {
			if (hasPendingArm !== true) await entry.promise;
			else if (streaming.deadline) await Promise.race([entry.promise, streaming.deadline]);
		}
		const snapshot: SsrAsyncSnapshot = entry.settled ?? {
			status: 'pending',
			version: 1,
			key: null,
		};
		marklessSsrMaterializeAsyncComputedSnapshots(runs, snapshots, definitions, graphNodeId);
		return snapshot;
	}
	const snapshot = await entry.promise;
	marklessSsrMaterializeAsyncComputedSnapshots(runs, snapshots, definitions, graphNodeId);
	return snapshot;
}

/**
 * The values a page-body statement that sets the response reads, awaited as a @try without @pending
 * awaits them, so the statement runs before the first byte. Undefined while runners only start (the
 * discovery pass, prerender); a value that failed fails the render, which the router answers with 500.
 */
export async function marklessSsrSettledValues(
	snapshots: SsrAsyncSnapshotEntry[],
	graphNodeIds: ReadonlyArray<string>,
	renderContext: SsrRenderContext | undefined,
	runnerDefinitions: ReadonlyMap<string, SsrAsyncRunnerDefinition>,
	requestRuns: SsrAsyncRuns,
): Promise<unknown[] | undefined> {
	const values: unknown[] = [];
	for (const graphNodeId of graphNodeIds) {
		const definition = runnerDefinitions.get(graphNodeId);
		if (!definition) throw new Error('MARKLESS_SSR_RESPONSE_VALUE_MISSING: ' + graphNodeId);
		const snapshot = await marklessSsrRunAsyncComputed(
			snapshots,
			graphNodeId,
			definition.run,
			renderContext,
			false,
			runnerDefinitions,
			requestRuns,
		);
		if (snapshot?.status === 'rejected')
			throw snapshot.error ?? new Error('MARKLESS_SSR_RESPONSE_VALUE_REJECTED: ' + graphNodeId);
		if (snapshot?.status !== 'fulfilled') return undefined;
		values.push(snapshot.value);
	}
	return values;
}

/** The instance path a placed child's own graph nodes compose under, which is where its request runs are filed. */
export function marklessSsrChildInstancePath(
	renderContext: SsrRenderContext | undefined,
	placed: { readonly symbolPrefix?: string },
): string {
	return (renderContext?.instancePath ?? '') + marklessComposedInstancePath(placed);
}

/** The context the parts of these widgets render in, outermost widget first: where each family's root stands. */
export function marklessSsrWidgetPlaces(
	renderContext: SsrRenderContext | undefined,
	roots: ReadonlyArray<readonly [place: string, families: ReadonlyArray<string>]>,
): SsrRenderContext {
	const widgetPlaces = { ...renderContext?.widgetPlaces };
	for (const [place, families] of roots) for (const family of families) widgetPlaces[family] = place;
	return { ...renderContext, widgetPlaces };
}

/**
 * The runs of one component's values in the request's registry. Its own live under its instance path. A `shared()`
 * value (`families`) lives where its instance does, so every reader waits on one run: under its plain id for the
 * whole request, under the widget root's place for a widget's.
 */
export function marklessSsrRequestRuns(
	renderContext: SsrRenderContext | undefined,
	families: Readonly<Record<string, string>>,
): SsrAsyncRuns {
	const runs = renderContext?.streaming?.runs;
	const path = renderContext?.instancePath;
	if (!runs || !path) return runs ?? new Map();
	const filed = (graphNodeId: string) => {
		const family = families[graphNodeId];
		return (family === '' ? '' : ((family && renderContext.widgetPlaces?.[family]) ?? path)) + graphNodeId;
	};
	const scoped: SsrAsyncRuns = {
		get: (graphNodeId) => runs.get(filed(graphNodeId)),
		set: (graphNodeId, entry) => (runs.set(filed(graphNodeId), entry), scoped as never),
	};
	return scoped;
}

function marklessSsrEnsureAsyncComputedRun(
	graphNodeId: string,
	definitions: ReadonlyMap<string, SsrAsyncRunnerDefinition>,
	runs: SsrAsyncRuns,
	snapshots: ReadonlyArray<SsrAsyncSnapshotEntry>,
	visiting: ReadonlySet<string> = new Set(),
	signal?: AbortSignal,
): SsrAsyncRunEntry | undefined {
	if (visiting.has(graphNodeId)) {
		const snapshot: SsrAsyncSnapshot = {
			status: 'rejected',
			version: 1,
			key: null,
			error: undefined,
		};
		return { settled: snapshot, promise: Promise.resolve(snapshot) };
	}
	const existing = runs.get(graphNodeId);
	if (existing) return existing;

	const definition = definitions.get(graphNodeId);
	if (!definition) return undefined;

	// Install the entry before traversing dependencies. Besides deduplicating
	// arbitrary document order, this prevents a malformed cycle from creating
	// unbounded recursive entries; valid computed graphs remain acyclic.
	const entry: SsrAsyncRunEntry = {};
	entry.async = definition.async !== false;
	runs.set(graphNodeId, entry);
	const dependencyPath = new Set(visiting);
	dependencyPath.add(graphNodeId);
	entry.promise = Promise.resolve()
		.then(async (): Promise<SsrAsyncSnapshot> => {
			const dependencyEntries = [...new Set(definition.dependencies ?? [])].flatMap(
				(dependencyGraphNodeId) => {
					const dependency = marklessSsrEnsureAsyncComputedRun(
						dependencyGraphNodeId,
						definitions,
						runs,
						snapshots,
						dependencyPath,
						signal,
					);
					return dependency ? [dependency] : [];
				},
			);
			const dependencySnapshots = await Promise.all(
				dependencyEntries.map((dependency) => dependency.promise),
			);
			const rejected = dependencySnapshots.find(
				(snapshot) => snapshot?.status === 'rejected',
			);
			if (rejected) {
				return {
					status: 'rejected',
					version: 1,
					key: null,
					error: rejected.error,
				};
			}
			return marklessSsrSettleAsyncComputed(
				definition.run,
				(readGraphNodeId, path) =>
					marklessSsrReadAsyncComputedSnapshot(readGraphNodeId, path, runs, snapshots),
				signal,
				definition.key,
			);
		})
		.then((settledSnapshot) => {
			entry.settled = settledSnapshot;
			return settledSnapshot;
		});
	return entry;
}

function marklessSsrMaterializeAsyncComputedSnapshots(
	runs: SsrAsyncRuns,
	snapshots: SsrAsyncSnapshotEntry[],
	definitions: ReadonlyMap<string, SsrAsyncRunnerDefinition>,
	graphNodeId: string,
) {
	const dependencyClosure = new Set([graphNodeId]);
	for (const candidateGraphNodeId of dependencyClosure)
		for (const dependencyGraphNodeId of definitions.get(candidateGraphNodeId)?.dependencies ??
			[])
			dependencyClosure.add(dependencyGraphNodeId);
	for (const candidateGraphNodeId of dependencyClosure) {
		const entry = runs.get(candidateGraphNodeId);
		if (!entry) continue;
		if (entry.async === false) continue;
		const snapshot: SsrAsyncSnapshot = entry.settled ?? {
			status: 'pending',
			version: 1,
			key: null,
		};
		marklessSsrUpsertAsyncComputedSnapshot(candidateGraphNodeId, snapshot, snapshots);
	}
}

function marklessSsrUpsertAsyncComputedSnapshot(
	graphNodeId: string,
	snapshot: SsrAsyncSnapshot,
	snapshots: SsrAsyncSnapshotEntry[],
) {
	const index = snapshots.findIndex((entry) => entry.graphNodeId === graphNodeId);
	const next = { graphNodeId, snapshot };
	if (index === -1) snapshots.push(next);
}

function marklessSsrReadAsyncComputedSnapshot(
	graphNodeId: string,
	path: ReadonlyArray<string> = [],
	runs: SsrAsyncRuns,
	snapshots: ReadonlyArray<SsrAsyncSnapshotEntry>,
): unknown {
	const run = runs.get(graphNodeId);
	let value: unknown = run?.settled;
	if (run?.async === false && run.settled?.status === 'fulfilled') value = run.settled.value;
	if (value === undefined) {
		for (const entry of snapshots) {
			if (entry.graphNodeId === graphNodeId) value = entry.snapshot;
		}
	}
	for (const segment of path)
		value = (value as Readonly<Record<string, unknown>> | null | undefined)?.[segment];
	return value;
}

async function marklessSsrSettleAsyncComputed(
	run: SsrAsyncRunner,
	read: SsrAsyncRead,
	signal: AbortSignal = new AbortController().signal,
	keyValues?: SsrAsyncRunnerDefinition['key'],
): Promise<SsrAsyncSnapshot> {
	let key: unknown = null;
	try {
		key = keyValues ? keyValues(read) : null;
	} catch {}
	try {
		const value = await run({ key, signal, read });
		return { status: 'fulfilled', version: 1, key, value };
	} catch (error) {
		return { status: 'rejected', version: 1, key, error };
	}
}
export function marklessSsrAttachSnapshots<T extends ComposeStateDraft>(
	state: T,
	snapshots: ReadonlyArray<SsrAsyncSnapshotEntry>,
) {
	if (snapshots.length === 0) return state;
	const byId = new Map(snapshots.map((entry) => [entry.graphNodeId, entry.snapshot]));
	// The record that replaces a composed state stands in for it at the level
	// above, so the render registry composition filed on it travels along.
	return marklessCarryWidgetRegistry(state, {
		...state,
		computed: (state.computed ?? []).map((computed) =>
			byId.has(computed.graphNodeId)
				? { ...computed, snapshot: byId.get(computed.graphNodeId) }
				: computed,
		),
	});
}
export function marklessSsrMergeBranches<Branch extends { readonly id: string }>(
	payloadBranches: ReadonlyArray<Branch> | undefined,
	runtimeBranches: ReadonlyArray<SsrBranchArmSelection>,
): Branch[] {
	const servedById = new Map(runtimeBranches.map((branch) => [branch.id, branch]));
	return (payloadBranches ?? []).map((branch) => {
		const served = servedById.get(branch.id);
		if (!served) return branch;
		const { id: _id, ...resolved } = served;
		return { ...branch, ...resolved };
	});
}
export function marklessSsrAsyncArm(snapshot?: { readonly status?: string } | null) {
	return snapshot?.status === 'fulfilled'
		? ASYNC_BOUNDARY_ARM.try
		: snapshot?.status === 'rejected'
			? ASYNC_BOUNDARY_ARM.catch
			: ASYNC_BOUNDARY_ARM.pending;
}
export function marklessSsrArmHost(hostLocators: MarklessSsrHostLocators) {
	hostLocators.marklessSsrExtraElements = (hostLocators.marklessSsrExtraElements ?? 0) + 1;
	return '';
}
export function marklessSsrHost(
	hostLocators: MarklessSsrHostLocators,
	hostNodeId: string,
	tagName: string,
) {
	hostLocators.push({
		hostNodeId,
		strategy: 'dom-order',
		index: hostLocators.length + (hostLocators.marklessSsrExtraElements ?? 0),
		tagName,
	});
	return '';
}
export function marklessSsrCallbacks(callbacks: Readonly<Record<string, string | undefined>>) {
	const result: Record<string, string> = {};
	for (const key of Object.keys(callbacks)) {
		const callback = callbacks[key];
		if (callback) result[key] = callback;
	}
	return result;
}
/**
 * A callback slot's answer: the id of the symbol the composing module's own prop
 * was compiled into. It stays a live value rather than a serialized one so
 * composition can lift it into that composer's instance space; the serving
 * boundary serializes it with every other live cell.
 */
export function marklessSsrCallbackSlot(
	state: ComposeStateDraft,
	graphNodeId: string,
	symbolId: string | undefined,
) {
	const cell = state.cells?.find((candidate) => candidate.graphNodeId === graphNodeId);
	if (cell && symbolId !== undefined)
		Object.assign(cell, { value: undefined, directValue: symbolId });
}
export function marklessSsrCallbackSymbol(
	props: SsrChildProps | undefined,
	path: ReadonlyArray<string>,
) {
	let value: unknown = props?.__marklessSsrCallbacks;
	for (const key of path)
		value = (value as Readonly<Record<string, unknown>> | null | undefined)?.[key];
	return typeof value === 'string' ? value : undefined;
}
// An arm rebuild and a resume-time derive read their props back out of the
// graph, which a CSR mount seeds and a served page must carry; `keys` narrows
// the bag, null means a lone prop. A `deriveKeys` property is one only a derive
// reads, carried when the serializer encodes it, with only the `derivePaths` its
// derives read; `scalarKeys` is projected children, whose markup the served HTML
// already holds. Any key is dropped when the composer routes it from its own
// graph, so a copy never ships it twice.
export function marklessSsrSeedPropCells(
	state: ComposeStateDraft,
	props: Readonly<Record<string, unknown>> | undefined,
	cells: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly keys: ReadonlyArray<string> | null;
		readonly scalarKeys?: ReadonlyArray<string>;
		readonly deriveKeys?: ReadonlyArray<string>;
		readonly derivePaths?: Readonly<Record<string, ReadonlyArray<ReadonlyArray<string>>>>;
		readonly rowKeys?: ReadonlyArray<string>;
		readonly restWithout?: ReadonlyArray<string>;
	}>,
	renderContext?: Pick<SsrRenderContext, 'prerenderSettle'>,
) {
	const seeded = cells.flatMap((cell) => {
		const name = cell.graphNodeId.slice('prop:'.length);
		const derived = new Map<string, unknown>();
		const spread = cell.restWithout ? Object.keys(marklessSsrSpreadProps(props, cell.restWithout)) : [];
		for (const key of new Set([...(cell.deriveKeys ?? []), ...spread])) {
			const raw = props?.[key];
			const paths =
				!spread.includes(key) && cell.derivePaths && Object.hasOwn(cell.derivePaths, key)
					? cell.derivePaths[key]
					: undefined;
			const value = paths ? valueAlongPaths(raw, paths) : raw;
			// A forced-arm probe hands structured props over as placeholders, not data.
			if (
				marklessIsScalarProp(raw) ||
				(raw !== undefined &&
					!renderContext?.prerenderSettle &&
					serializeGraphValue(value).ok)
			)
				derived.set(key, value);
		}
		const valueOf = (key: string) => (derived.has(key) ? derived.get(key) : props?.[key]);
		const present = [
			...(cell.keys ?? []).filter((key) => props?.[key] !== undefined),
			...(cell.scalarKeys ?? []).filter((key) => marklessIsScalarProp(props?.[key])),
			...derived.keys(),
			...(cell.rowKeys ?? []).filter((key) => props?.[key] !== undefined),
		];
		if (cell.keys ? present.length === 0 : props?.[name] === undefined) return [];
		const value = cell.keys
			? Object.fromEntries(present.map((key) => [key, valueOf(key)]))
			: props?.[name];
		const seededCell = {
			graphNodeId: cell.graphNodeId,
			name,
			valueKind: marklessSsrValueKind(value),
			value: marklessSerializeGraphValue(value, { graphNodeId: cell.graphNodeId, name }),
		};
		if (cell.keys && cell.graphNodeId === 'prop:props')
			// Every browser read of a live-routed prop follows the route to the composer's node, so that key leaves this copy.
			marklessRoutedPropCells.set(seededCell, (graphProps) => {
				// A row reads its key back from this cell whatever routes it, so only other keys leave.
				const kept = Object.fromEntries(
					present.flatMap((key) =>
						!cell.rowKeys?.includes(key) &&
						marklessLiveBoundGraphRoute(graphProps?.find((prop) => prop.name === key))
							? []
							: [[key, valueOf(key)]],
					),
				);
				return (
					Object.keys(kept).length
						? [
								{
									...seededCell,
									valueKind: marklessSsrValueKind(kept),
									value: marklessSerializeGraphValue(kept, seededCell),
								},
							]
						: []
				);
			});
		return [seededCell];
	});
	if (seeded.length === 0) return state;
	return marklessCarryWidgetRegistry(state, {
		...state,
		cells: [...(state.cells ?? []), ...seeded],
	});
}

function marklessIsScalarProp(value: unknown) {
	return (
		value !== undefined &&
		(value === null || (typeof value !== 'object' && typeof value !== 'function'))
	);
}

function marklessSsrValueKind(value: unknown) {
	if (Array.isArray(value)) return 'array' as const;
	if (value !== null && typeof value === 'object') return 'object' as const;
	return 'scalar' as const;
}

function marklessSsrUnbindLocalSymbolId(symbolId: string) {
	return marklessBaseSymbolId(symbolId) ?? symbolId;
}

function marklessSsrUnbindLocalRecordSet(set: SsrArmRecordSet) {
	for (const event of set.events ?? [])
		event.symbolIds = (event.symbolIds ?? []).map(marklessSsrUnbindLocalSymbolId);
	for (const update of set.domUpdates ?? [])
		if (update.symbolId) update.symbolId = marklessSsrUnbindLocalSymbolId(update.symbolId);
	for (const branch of set.branches ?? [])
		for (const arm of branch.armRecords ?? []) marklessSsrUnbindLocalRecordSet(arm);
	return set;
}

function marklessSsrUnbindLocalView(
	view: SsrViewDraft,
	localHostIds: ReadonlySet<string>,
	renderedRepeat: (repeat: { readonly id: string }) => boolean = () => false,
) {
	const events = view.events.filter((event) => localHostIds.has(event.hostNodeId));
	for (const event of events)
		event.symbolIds = event.symbolIds.map(marklessSsrUnbindLocalSymbolId);
	const domUpdates = view.domUpdates.filter((update) => localHostIds.has(update.hostNodeId));
	for (const update of domUpdates)
		if (update.symbolId) update.symbolId = marklessSsrUnbindLocalSymbolId(update.symbolId);
	// Rendered anchors identify hostless repeats that belong to this render.
	const keyedRepeats = (view.keyedRepeats ?? [])
		.filter(
			(repeat) =>
				localHostIds.has(repeat.ownerHostNodeId ?? repeat.parentHostNodeId) ||
				renderedRepeat(repeat),
		)
		.map((repeat) => ({
			...repeat,
			rowEvents: repeat.rowEvents.map((event) => ({
				...event,
				symbolIds: event.symbolIds.map(marklessSsrUnbindLocalSymbolId),
			})),
		}));
	if (typeof __MARKLESS_ROW_BEHAVIORS__ === 'undefined' || __MARKLESS_ROW_BEHAVIORS__)
		for (const repeat of keyedRepeats as SsrKeyedRepeatRecord[])
			repeat.rowBehaviors &&= repeat.rowBehaviors.map((behavior) => ({
				...behavior,
				symbolId: marklessSsrUnbindLocalSymbolId(behavior.symbolId),
			}));
	// A branch arm's records address a child component this module rebuilds from
	// compiled markup, so a bound id here is the capture route THIS module minted
	// for its own edge; unbinding it would drop the caller's captured values.
	for (const boundary of view.asyncBoundaries ?? []) {
		const sets = Array.isArray(boundary.armRecords)
			? boundary.armRecords
			: [boundary.armRecords];
		for (const set of sets) if (set) marklessSsrUnbindLocalRecordSet(set);
	}
	return {
		events,
		domUpdates,
		keyedRepeats,
		branches: [...(view.branches ?? [])],
		asyncBoundaries: [...(view.asyncBoundaries ?? [])],
	};
}

// View composition runs before state composition and registers the same widget
// roots, so both work against the ONE registry this level's children carry —
// this render's, never a render in flight beside it.
export function marklessSsrComposeView(
	structure: SsrDataStructure,
	view: SsrViewDraft,
	children: ReadonlyArray<SsrComposedChild>,
	asyncSnapshots: ReadonlyArray<SsrAsyncSnapshotEntry>,
	idPrefix = '',
) {
	return marklessWithWidgetRegistry(marklessComposeWidgetRegistry(children), () =>
		marklessSsrComposedView(structure, view, children, asyncSnapshots, idPrefix),
	);
}

/** Of the ids composition kept verbatim, the callbacks this render was handed; the rest are its own and take its prefix. */
export function marklessSsrHandedDown(
	externalSymbolIds: ReadonlyArray<string>,
	props: SsrChildProps | undefined,
): string[] {
	const received = new Set(Object.values(props?.__marklessSsrCallbacks ?? {}));
	return externalSymbolIds.filter((symbolId) => received.has(symbolId));
}

// Every component of a module carries the module's whole view, and a record stated for a child's spread host is this render's only when it placed that child through the same edge.
function marklessSsrEdgeOwnedView(
	structure: SsrDataStructure,
	view: SsrViewDraft,
	idPrefix: string,
): SsrViewDraft {
	const placed = new Set(structure.componentEdgeIds ?? []);
	const own = <T extends SsrRecord>(records: ReadonlyArray<T>, mark?: SsrRecord): T[] =>
		records.flatMap((record) => {
			const edgeId = record.componentEdgeId;
			if (typeof edgeId !== 'string') return [record];
			if (!placed.has(idPrefix + edgeId)) return [];
			const { componentEdgeId: _edgeId, ...rest } = record;
			return [{ ...rest, ...mark } as T];
		});
	return {
		...view,
		locators: own(view.locators),
		events: own(view.events, { forwarded: true }),
		domUpdates: own(view.domUpdates),
		elementHandles: own(view.elementHandles),
	};
}

function marklessSsrComposedView(
	structure: SsrDataStructure,
	moduleView: SsrViewDraft,
	children: ReadonlyArray<SsrComposedChild>,
	asyncSnapshots: ReadonlyArray<SsrAsyncSnapshotEntry>,
	idPrefix = '',
) {
	const view = marklessSsrEdgeOwnedView(structure, moduleView, idPrefix);
	// View composition qualifies child dom updates before state composition runs,
	// so the widget roots must be known by here or a widget's reads land on the
	// first widget of its family.
	marklessRegisterComposedWidgets(children);
	const renderedHostIds = new Set(structure.locators.map((locator) => locator.hostNodeId));
	const plannedArmHostIds = new Set(
		(view.asyncBoundaries ?? []).flatMap((boundary) => {
			const plannedArms: ReadonlyArray<SsrArmRecordSet> = Array.isArray(boundary.armRecords)
				? boundary.armRecords
				: [];
			return plannedArms.flatMap((arm) =>
				(arm.locators ?? []).map((locator) => locator.hostNodeId),
			);
		}),
	);
	const localHostIds = new Set(
		[...view.locators.map((locator) => locator.hostNodeId), ...plannedArmHostIds].flatMap(
			(hostNodeId) => (renderedHostIds.has(idPrefix + hostNodeId) ? [hostNodeId] : []),
		),
	);
	const childData = children
		.map((child) => ({
			...child,
			view: child.output?.view,
			externalSymbolIds: new Set(child.output?.externalSymbolIds ?? []),
		}))
		.filter((child): child is SsrChildData => Boolean(child.view))
		.filter((child) => marklessSsrChildServed(child, renderedHostIds, idPrefix));
	const locators: SsrLocatorRecord[] = [];
	const renderedRepeatIds = new Set(structure.repeatIds ?? []);
	// A list in an arm this render left shut ships too: the browser builds it when the arm opens.
	const renderedAnchorIds = new Set(structure.anchors.map((anchor) => anchor.id));
	for (const repeatId of marklessSsrArmListIds([
		...(view.branches ?? []).filter((branch) => renderedAnchorIds.has(idPrefix + branch.id)),
		...(view.asyncBoundaries ?? []).flatMap((boundary) =>
			renderedAnchorIds.has(idPrefix + boundary.id)
				? [boundary.armRecords ?? []].flat().flatMap((set) =>
						// A list under an @if the boundary did not draw reached no served byte; the commit that renders the @if brings its own record.
						(set.branches ?? []).filter((branch) => renderedAnchorIds.has(idPrefix + branch.id)),
					)
				: [],
		),
	]))
		renderedRepeatIds.add(idPrefix + repeatId);
	const { events, domUpdates, keyedRepeats, branches, asyncBoundaries } =
		marklessSsrUnbindLocalView(view, localHostIds, (repeat) =>
			renderedRepeatIds.has(idPrefix + repeat.id),
		);
	const behaviors = view.behaviors.filter((behavior) => localHostIds.has(behavior.hostNodeId));
	const elementHandles = view.elementHandles.filter((handle) =>
		localHostIds.has(handle.hostNodeId),
	);
	const asyncRunners: Record<string, string> = { ...view.asyncRunners };
	const externalSymbolIds = new Set<string>();
	const boundaryArmBranches = new Map<string, Map<number, SsrBranchRecord[]>>();
	for (const child of childData) {
		if (child.view)
			marklessSsrAppendChildView({
				child,
				baseIndex: 0,
				locators,
				events,
				domUpdates,
				keyedRepeats,
				behaviors,
				elementHandles,
				branches,
				asyncBoundaries,
				asyncRunners,
				externalSymbolIds,
				boundaryArmBranches,
			});
	}
	const locatorByHostId = new Map<string, { readonly index: number; readonly tagName: string }>(
		structure.locators.map((locator) => [locator.hostNodeId, locator]),
	);
	for (const locator of view.locators.filter((candidate) =>
		localHostIds.has(candidate.hostNodeId),
	)) {
		const rendered = locatorByHostId.get(idPrefix + locator.hostNodeId);
		if (!rendered) throw new Error(`MARKLESS_SSR_DATA_HOST_MISSING: ${locator.hostNodeId}`);
		locators.push({ ...locator, index: rendered.index, tagName: rendered.tagName });
	}
	for (const locator of locators) {
		const rendered = locatorByHostId.get(idPrefix + locator.hostNodeId);
		if (rendered) Object.assign(locator, { index: rendered.index, tagName: rendered.tagName });
	}
	locators.sort((a, b) => a.index - b.index);
	// Every component of a module carries the module's whole view, so a boundary counts only where this render placed it.
	// A @try in a keyed row is one boundary per row, each named by the row it rendered in; a child's records already are.
	const renderedBoundaryIds = new Map<string, Set<string>>();
	for (const anchor of structure.anchors)
		if (anchor.kind === 'async')
			for (const name of new Set([anchor.id, anchor.site ?? anchor.id]))
				renderedBoundaryIds.set(name, (renderedBoundaryIds.get(name) ?? new Set()).add(anchor.id));
	const renderedBoundaries = asyncBoundaries.flatMap((boundary) =>
		[...(renderedBoundaryIds.get(idPrefix + boundary.id) ?? [])].map((id) => ({ ...boundary, id: id.slice(idPrefix.length) })),
	);
	// An arm's @if nested in a closed @if drew no anchors, so it has nothing to resume until a flip renders it.
	const renderedArmBranchIds = new Set(
		structure.anchors.filter((anchor) => anchor.kind === 'arm-branch').map((anchor) => anchor.id),
	);
	const boundariesWithComposedBranches = renderedBoundaries.map((boundary) => {
		if (!Array.isArray(boundary.armRecords)) return boundary;
		const composed = boundaryArmBranches.get(boundary.id);
		return {
			...boundary,
			armRecords: boundary.armRecords.map((arm: SsrArmRecordSet, index) => {
				const own = arm.branches?.filter((branch) => renderedArmBranchIds.has(idPrefix + branch.id));
				const armBranches = composed?.get(index);
				return own === undefined && !armBranches
					? arm
					: { ...arm, branches: [...(own ?? []), ...(armBranches ?? [])] };
			}),
		};
	});
	const armizedBoundaries = marklessSsrArmizeBoundaries(
		structure,
		marklessSsrResolveAnchorRecords(
			structure,
			'async',
			boundariesWithComposedBranches,
			idPrefix,
		),
		{ locators, events, domUpdates, behaviors, elementHandles, keyedRepeats },
		idPrefix,
	);
	const renderedBranchIds = new Set(
		structure.anchors.filter((anchor) => anchor.kind === 'branch').map((anchor) => anchor.id),
	);
	const composedBranches = marklessSsrArmizeBranches(
		structure,
		marklessSsrResolveAnchorRecords(
			structure,
			'branch',
			branches.filter((branch) => renderedBranchIds.has(idPrefix + branch.id)),
			idPrefix,
		),
		{ locators, events, domUpdates, behaviors, elementHandles, keyedRepeats },
		idPrefix,
	);
	const composedView: SsrViewDraft = {
		...view,
		...((typeof __MARKLESS_LATE_SPREADS__ === 'undefined' || __MARKLESS_LATE_SPREADS__) &&
			composedLateSpreads(view, childData, externalSymbolIds)),
		locators,
		events,
		domUpdates,
		keyedRepeats,
		behaviors,
		elementHandles,
		branches: composedBranches,
		asyncBoundaries: armizedBoundaries,
		...(Object.keys(asyncRunners).length > 0 ? { asyncRunners } : {}),
	};
	return {
		// The drafts are complete here: from now on this is the view the page is served.
		view: composedView as SsrViewDraft & ProtocolViewPayload,
		elementCount: structure.elementCount,
		externalSymbolIds: [...externalSymbolIds],
	};
}

// The records a caller stated for an element that is not drawn yet, or is drawn anew each time its block opens.
function composedLateSpreads(
	view: SsrViewDraft,
	children: ReadonlyArray<SsrChildData>,
	externalSymbolIds: Set<string>,
): { readonly lateSpreads?: SsrLateSpreads } {
	const late = { events: [] as SsrEventRecord[], domUpdates: [] as SsrDomUpdateRecord[], elementHandles: [] as SsrHostedRecord[] };
	for (const child of children)
		if (child.view.lateSpreads)
			marklessSsrAppendChildView({
				child: { ...child, view: { locators: [], behaviors: [], ...child.view.lateSpreads } as SsrViewDraft },
				baseIndex: 0,
				locators: [],
				keyedRepeats: [],
				behaviors: [],
				branches: [],
				asyncBoundaries: [],
				asyncRunners: {},
				externalSymbolIds,
				boundaryArmBranches: new Map(),
				...late,
			});
	for (const kind of ['events', 'domUpdates', 'elementHandles'] as const)
		for (const record of view[kind])
			if (record.late) {
				const { late: _late, ...stated } = record;
				(late[kind] as SsrRecord[]).push(stated);
			}
	return late.events.length + late.domUpdates.length + late.elementHandles.length > 0
		? { lateSpreads: late }
		: {};
}

// D3 arm-relative coordinates: renderData structure is the truth for which arm
// a boundary served and where its elements sit. The structural element range
// at the anchor gives the arm's page offset; every flat record in that range
// pair moves into boundary.armRecords with anchor-relative indexes, and the
// taken arm's compile-time record set (events/behaviors/handles keyed by
// hostNodeId) merges in. Composed children inside arms are covered by the
// same positional move, so no page-absolute offset surgery remains for arms.
export function marklessSsrArmizeBoundaries(
	structure: SsrDataStructure,
	boundaries: ReadonlyArray<SsrBoundaryRecord>,
	streams: {
		locators: SsrLocatorRecord[];
		events: SsrEventRecord[];
		domUpdates: SsrDomUpdateRecord[];
		behaviors: SsrBehaviorRecord[];
		elementHandles: SsrHostedRecord[];
		keyedRepeats: SsrKeyedRepeatRecord[];
	},
	idPrefix = '',
) {
	if (boundaries.length === 0) return boundaries;
	const anchorById = new Map<
		string,
		{ readonly elementStart: number; readonly elementEnd: number; readonly arm?: number }
	>(
		structure.anchors
			.filter((anchor) => anchor.kind === 'async')
			.map((anchor) => [anchor.id, anchor]),
	);
	const armByBranchId = new Map(
		structure.anchors.flatMap((anchor) => (anchor.kind === 'arm-branch' ? [[anchor.id, anchor.arm] as const] : [])),
	);
	// Document order reversed: a nested boundary claims its own records before the arm around it does.
	const armized = new Map(
		[...boundaries].reverse().map((boundary) => [boundary, armizeBoundary(boundary)]),
	);
	return boundaries.map((boundary) => armized.get(boundary)!);
	function paintedArm(branch: SsrBranchRecord): SsrBranchRecord {
		const arm = armByBranchId.get(idPrefix + branch.id);
		return arm === undefined ? branch : { ...branch, takenArm: arm };
	}
	function armizeBoundary(boundary: SsrBoundaryRecord): SsrBoundaryRecord {
		// Child-composed boundaries already carry a single armized record set;
		// arm-relative coordinates survive composition untouched.
		if (!Array.isArray(boundary.armRecords)) return boundary;
		const plannedArms: ReadonlyArray<SsrArmRecordSet> = boundary.armRecords;
		const anchor = anchorById.get(idPrefix + boundary.id);
		if (anchor?.arm === undefined) throw new Error(`MARKLESS_SSR_DATA_ANCHOR_MISSING: async:${boundary.id}`);
		const opensStart = anchor.elementStart;
		const opensEnd = anchor.elementEnd;
		const armLocators: SsrLocatorRecord[] = [];
		for (let i = streams.locators.length - 1; i >= 0; i--) {
			const locator = streams.locators[i];
			if (locator.index < opensStart || locator.index >= opensEnd) continue;
			armLocators.unshift({
				hostNodeId: locator.hostNodeId,
				index: locator.index - opensStart,
				tagName: locator.tagName,
			});
			streams.locators.splice(i, 1);
		}
		const takenArm = anchor.arm!;
		const planned: SsrArmRecordSet = plannedArms[takenArm] ?? {};
		const renderedArmLocators = new Map<string, SsrDataStructure['locators'][number]>();
		for (const locator of structure.locators) {
			if (locator.index < opensStart || locator.index >= opensEnd) continue;
			if (!renderedArmLocators.has(locator.hostNodeId))
				renderedArmLocators.set(locator.hostNodeId, locator);
		}
		for (const locator of planned.locators ?? []) {
			const rendered = renderedArmLocators.get(idPrefix + locator.hostNodeId);
			if (!rendered) continue;
			if (armLocators.some((candidate) => candidate.hostNodeId === locator.hostNodeId))
				continue;
			armLocators.push({
				hostNodeId: locator.hostNodeId,
				index: rendered.index - opensStart,
				tagName: rendered.tagName,
			});
		}
		armLocators.sort((left, right) => left.index - right.index);
		const completeArmHostIds = new Set(armLocators.map((locator) => locator.hostNodeId));
		const moved: {
			events: SsrEventRecord[];
			domUpdates: SsrDomUpdateRecord[];
			behaviors: SsrBehaviorRecord[];
			elementHandles: SsrHostedRecord[];
		} = { events: [], domUpdates: [], behaviors: [], elementHandles: [] };
		for (const key of Object.keys(moved) as ReadonlyArray<keyof typeof moved>) {
			const records: SsrHostedRecord[] = streams[key] ?? [];
			for (let i = records.length - 1; i >= 0; i--) {
				if (completeArmHostIds.has(records[i].hostNodeId))
					(moved[key] as SsrHostedRecord[]).unshift(...records.splice(i, 1));
			}
		}
		const movedKeyedRepeats: SsrKeyedRepeatRecord[] = [];
		for (let i = (streams.keyedRepeats ?? []).length - 1; i >= 0; i--) {
			if (completeArmHostIds.has(streams.keyedRepeats[i].parentHostNodeId))
				movedKeyedRepeats.unshift(...streams.keyedRepeats.splice(i, 1));
		}
		// A list in an arm of a branch here travels with the arm, whichever arm the render painted.
		const armListIds = withEnclosedLists(marklessSsrArmListIds(planned.branches ?? []), streams.keyedRepeats ?? []);
		for (let i = (streams.keyedRepeats ?? []).length - 1; i >= 0; i--)
			if (armListIds.has(streams.keyedRepeats[i].id)) movedKeyedRepeats.unshift(...streams.keyedRepeats.splice(i, 1));
		const keyedRepeats = [...(planned.keyedRepeats ?? []), ...movedKeyedRepeats];
		return {
			...boundary,
			initiallyServedArm: takenArm,
			armRecords: {
				locators: armLocators,
				events: [...(planned.events ?? []), ...moved.events],
				domUpdates: [...(planned.domUpdates ?? []), ...moved.domUpdates],
				behaviors: [...(planned.behaviors ?? []), ...moved.behaviors],
				elementHandles: [...(planned.elementHandles ?? []), ...moved.elementHandles],
				...(keyedRepeats.length > 0 ? { keyedRepeats } : {}),
				// Arm-scoped branch records (flips + escalations) ride the taken
				// arm's planned set; resume resolves their anchors arm-locally.
				branches: (planned.branches ?? []).map(paintedArm),
			},
		};
	}
}
// An escalating branch holds a component that has to run, so a flip replaces its
// range wholesale rather than rebuilding markup. Its served records therefore
// have to leave the page-absolute streams and become arm-relative, exactly as a
// boundary arm's do. Nothing else armizes: a page with no escalating branch
// keeps every record where it was, byte for byte.
export function marklessSsrArmizeBranches(
	structure: SsrDataStructure,
	branches: ReadonlyArray<SsrBranchRecord>,
	streams: {
		locators: SsrLocatorRecord[];
		events: SsrEventRecord[];
		domUpdates: SsrDomUpdateRecord[];
		behaviors: SsrBehaviorRecord[];
		elementHandles: SsrHostedRecord[];
		keyedRepeats: SsrKeyedRepeatRecord[];
	},
	idPrefix = '',
): ReadonlyArray<SsrBranchRecord> {
	if (branches.length === 0) return branches;
	const anchorById = new Map(
		structure.anchors
			.filter((anchor) => anchor.kind === 'branch')
			.map((anchor) => [anchor.id, anchor] as const),
	);
	const armLists = withEnclosedLists(marklessSsrArmListIds(branches), streams.keyedRepeats);
	return branches.map((branch) => {
		const anchor = anchorById.get(idPrefix + branch.id);
		if (!anchor) throw new Error(`MARKLESS_SSR_DATA_ANCHOR_MISSING: branch:${branch.id}`);
		if (branch.escalates === true) {
			if (branch.servedArmRecords) return branch;
			return { ...branch, servedArmRecords: marklessSsrMoveArmRange(streams, anchor) };
		}
		// A list in a component the arm draws has no record on the branch, so the painted arm's copy carries it.
		const projected = marklessSsrMoveServedBranchRepeats(
			structure,
			streams.keyedRepeats.filter((repeat) => !armLists.has(repeat.id)),
			anchor,
			idPrefix,
		);
		if (!projected) return branch;
		for (const repeat of projected.keyedRepeats ?? []) streams.keyedRepeats.splice(streams.keyedRepeats.indexOf(repeat), 1);
		return { ...branch, escalates: true, servedArmRecords: projected };
	});
}
// A list inside another list's rows is wired through its enclosing list, so it stays wherever that list's record goes.
export function withEnclosedLists(
	ids: ReadonlyArray<string>,
	repeats: ReadonlyArray<Pick<SsrKeyedRepeatRecord, 'id' | 'enclosingRow'>>,
): Set<string> {
	const lists = new Set(ids);
	for (let grew = lists.size > 0; grew; ) {
		grew = false;
		for (const { id, enclosingRow: at } of repeats)
			if (at && !lists.has(id) && lists.has((at.prefix ?? '') + at.repeatId)) {
				lists.add(id);
				grew = true;
			}
	}
	return lists;
}
// The page record ids of the lists whose parent element the branches' arms render.
export function marklessSsrArmListIds(
	branches: ReadonlyArray<{
		readonly armRecords?: ReadonlyArray<{ readonly repeatParents?: ReadonlyArray<{ readonly repeatId: string }> }>;
	}>,
): string[] {
	return branches.flatMap((branch) =>
		(branch.armRecords ?? []).flatMap((arm) => (arm.repeatParents ?? []).map((list) => list.repeatId)),
	);
}

function marklessSsrMoveServedBranchRepeats(
	structure: SsrDataStructure,
	repeats: SsrKeyedRepeatRecord[],
	anchor: { readonly elementStart: number; readonly elementEnd: number },
	idPrefix: string,
): SsrArmRecordSet | undefined {
	const locators: SsrLocatorRecord[] = [];
	const keyedRepeats: SsrKeyedRepeatRecord[] = [];
	for (let index = repeats.length - 1; index >= 0; index--) {
		const repeat = repeats[index]!;
		const rendered = structure.locators.find(
			(locator) =>
				locator.hostNodeId === idPrefix + repeat.parentHostNodeId &&
				locator.index >= anchor.elementStart &&
				locator.index < anchor.elementEnd,
		);
		if (!rendered) continue;
		locators.unshift({
			hostNodeId: repeat.parentHostNodeId,
			index: rendered.index - anchor.elementStart,
			tagName: rendered.tagName,
		});
		keyedRepeats.unshift(...repeats.splice(index, 1));
	}
	if (keyedRepeats.length === 0) return undefined;
	return {
		locators,
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		keyedRepeats,
		branches: [],
	};
}

function marklessSsrMoveArmRange(
	streams: {
		locators: SsrLocatorRecord[];
		events: SsrEventRecord[];
		domUpdates: SsrDomUpdateRecord[];
		behaviors: SsrBehaviorRecord[];
		elementHandles: SsrHostedRecord[];
		keyedRepeats: SsrKeyedRepeatRecord[];
	},
	anchor: { readonly elementStart: number; readonly elementEnd: number },
): SsrArmRecordSet {
	const armLocators: SsrLocatorRecord[] = [];
	for (let i = streams.locators.length - 1; i >= 0; i--) {
		const locator = streams.locators[i];
		if (locator.index < anchor.elementStart || locator.index >= anchor.elementEnd) continue;
		armLocators.unshift({
			hostNodeId: locator.hostNodeId,
			index: locator.index - anchor.elementStart,
			tagName: locator.tagName,
		});
		streams.locators.splice(i, 1);
	}
	const armHostIds = new Set(armLocators.map((locator) => locator.hostNodeId));
	const moved: {
		events: SsrEventRecord[];
		domUpdates: SsrDomUpdateRecord[];
		behaviors: SsrBehaviorRecord[];
		elementHandles: SsrHostedRecord[];
	} = { events: [], domUpdates: [], behaviors: [], elementHandles: [] };
	for (const key of Object.keys(moved) as ReadonlyArray<keyof typeof moved>) {
		const records: SsrHostedRecord[] = streams[key] ?? [];
		for (let i = records.length - 1; i >= 0; i--) {
			if (armHostIds.has(records[i].hostNodeId))
				(moved[key] as SsrHostedRecord[]).unshift(...records.splice(i, 1));
		}
	}
	const keyedRepeats: SsrKeyedRepeatRecord[] = [];
	for (let i = (streams.keyedRepeats ?? []).length - 1; i >= 0; i--) {
		if (armHostIds.has(streams.keyedRepeats[i].parentHostNodeId))
			keyedRepeats.unshift(...streams.keyedRepeats.splice(i, 1));
	}
	armLocators.sort((left, right) => left.index - right.index);
	return {
		locators: armLocators,
		events: moved.events,
		domUpdates: moved.domUpdates,
		behaviors: moved.behaviors,
		elementHandles: moved.elementHandles,
		...(keyedRepeats.length > 0 ? { keyedRepeats } : {}),
		branches: [],
	};
}

export function marklessSsrIsArmBranchAnchor(text: unknown) {
	return (
		typeof text === 'string' &&
		(text.startsWith('markless:arm-branch:') || text.startsWith('/markless:arm-branch:'))
	);
}

// A child rendered into a projection placed only in an arm not taken reached no served byte.
function marklessSsrChildServed(
	child: SsrChildData,
	rendered: ReadonlySet<string>,
	idPrefix: string,
): boolean {
	const { locators } = child.view;
	return (
		!child.output?.structureTokens ||
		!locators.length ||
		locators.some((locator) => rendered.has(idPrefix + child.hostPrefix + locator.hostNodeId))
	);
}

/** A child's write as this page files it: a text of this page's own, shown by the child, brings its own write. */
function marklessComposedDomUpdates<T extends object>(
	update: T,
	mapped: ComposeGraphText | ReadonlyArray<ComposeGraphText>,
	hostNodeId: string,
	symbolId: string | undefined,
) {
	return [mapped].flat().map(({ writer, ...read }) => ({
		...update,
		...read,
		hostNodeId,
		...((writer ?? symbolId) ? { symbolId: writer ?? symbolId } : {}),
	}));
}

export function marklessSsrAppendChildView(context: {
	readonly child: SsrChildData;
	readonly baseIndex: number;
	readonly locators: SsrLocatorRecord[];
	readonly events: SsrEventRecord[];
	readonly domUpdates: SsrDomUpdateRecord[];
	readonly keyedRepeats: SsrKeyedRepeatRecord[];
	readonly behaviors: SsrBehaviorRecord[];
	readonly elementHandles: SsrHostedRecord[];
	readonly branches: SsrBranchRecord[];
	readonly asyncBoundaries: SsrBoundaryRecord[];
	readonly asyncRunners: Record<string, string>;
	readonly externalSymbolIds: Set<string>;
	readonly boundaryArmBranches: Map<string, Map<number, SsrBranchRecord[]>>;
}) {
	const childView = context.child.view;
	const propEvents = context.child.output?.propEvents ?? [];
	const callbackProps = context.child.callbackProps ?? {};
	const callbackSymbolIds = new Map<string, string>();
	// A wrapping handler runs through its bound route, arguments and all; standing in this render's own callback would drop them.
	const standInCallback = (event: SsrEventRecord): string | undefined => {
		const propEvent = propEvents.find(
			(item) => item.hostNodeId === event.hostNodeId && item.eventName === event.eventName,
		);
		const callback = propEvent ? callbackProps[propEvent.propName] : undefined;
		if (!callback || !propEvent?.wraps) return callback;
		return event.symbolIds.some((symbolId) => context.child.boundSymbols?.[symbolId])
			? undefined
			: callback;
	};
	for (const event of childView.events) {
		const callbackSymbolId = standInCallback(event);
		if (callbackSymbolId)
			for (const symbolId of event.symbolIds)
				callbackSymbolIds.set(symbolId, callbackSymbolId);
	}
	const childInstancePath = marklessComposedInstancePath(context.child);
	const childGraphNodeId = (graphNodeId: string) =>
		marklessSsrRemapChildGraph({ graphNodeId, path: [] }, context.child.graphProps, childInstancePath)
			?.graphNodeId ?? graphNodeId;
	for (const [graphNodeId, symbolId] of Object.entries<string>(childView.asyncRunners ?? {}))
		context.asyncRunners[childGraphNodeId(graphNodeId)] = marklessBoundSymbolId(
			context.child,
			symbolId,
		);
	for (const locator of childView.locators)
		context.locators.push({
			...locator,
			hostNodeId: context.child.hostPrefix + locator.hostNodeId,
			index: context.baseIndex + locator.index,
		});
	for (const event of childView.events) {
		const callbackSymbolId = standInCallback(event);
		const symbolIds = callbackSymbolId
			? [callbackSymbolId]
			: event.symbolIds.map((symbolId) =>
					context.child.externalSymbolIds.has(symbolId)
						? symbolId
						: marklessBoundSymbolId(context.child, symbolId),
				);
		for (const symbolId of symbolIds)
			if (callbackSymbolId || context.child.externalSymbolIds.has(symbolId))
				context.externalSymbolIds.add(symbolId);
		const composed = marklessRelayedPolicy(
			{
				...event,
				hostNodeId: context.child.hostPrefix + event.hostNodeId,
				symbolIds,
				...(event.syncPolicy
					? {
							syncPolicy: marklessComposedSyncPolicy(
								event.syncPolicy,
								context.child.graphProps,
								childInstancePath,
							),
						}
					: {}),
			},
			context.child.graphProps,
		);
		// The consumer's `{...rest}` handler for this same element was forwarded
		// into the PARENT's payload, so the part's own record and the consumer's
		// only meet here. One element, one listener list: they merge into one
		// record with the part's own symbols first - a part writes its handler
		// expecting to act, and a consumer passing one through is adding to that.
		// Merging here rather than in a resumer keeps every entry (full resume,
		// lean event-only, CSR) reading one already-ordered record.
		const forwardedAt = context.events.findIndex(
			(held) =>
				held.hostNodeId === composed.hostNodeId && held.eventName === composed.eventName,
		);
		if (forwardedAt < 0) {
			context.events.push(composed);
			continue;
		}
		const forwarded = context.events[forwardedAt]!;
		context.events[forwardedAt] = {
			...composed,
			...(composed.syncPolicy || !forwarded.syncPolicy
				? {}
				: { syncPolicy: forwarded.syncPolicy }),
			symbolIds: [
				...composed.symbolIds,
				...forwarded.symbolIds.filter((symbolId) => !composed.symbolIds.includes(symbolId)),
			],
		};
	}
	const keepsCells = !!context.child.output?.state?.cells?.length;
	for (const update of childView.domUpdates) {
		const mapped = marklessCsrRemapChildDomUpdate(
			update,
			context.child.graphProps,
			context.child.hostPrefix,
			childInstancePath,
			keepsCells,
		);
		if (!mapped) continue;
		context.domUpdates.push(
			...marklessComposedDomUpdates(
				update,
				mapped,
				context.child.hostPrefix + update.hostNodeId,
				update.symbolId && marklessDomUpdateSymbolId(context.child, update.symbolId),
			),
		);
	}
	for (const repeat of childView.keyedRepeats ?? []) {
		const mapped = marklessCsrRemapChildKeyedRepeat(
			repeat,
			context.child.rowCellProps ?? context.child.graphProps,
			context.child.hostPrefix,
			childInstancePath,
		);
		if (!mapped) continue;
		const rowEvents = repeat.rowEvents.map((event) =>
			marklessRelayedPolicy(
				{
					...event,
					...(event.syncPolicy
						? {
								syncPolicy: marklessComposedSyncPolicy(
									event.syncPolicy,
									context.child.graphProps,
									childInstancePath,
								),
							}
						: {}),
					symbolIds: event.symbolIds.map((symbolId) => {
						const callbackSymbolId = callbackSymbolIds.get(symbolId);
						if (callbackSymbolId) {
							context.externalSymbolIds.add(callbackSymbolId);
							return callbackSymbolId;
						}
						return marklessBoundSymbolId(context.child, symbolId);
					}),
				},
				context.child.graphProps,
			),
		);
		const { graphNodeId, path, ...composed } = mapped;
		context.keyedRepeats.push({
			...repeat,
			...composed,
			...marklessPrefixedRepeatId(repeat, context.child.hostPrefix),
			parentHostNodeId: context.child.hostPrefix + repeat.parentHostNodeId,
			...(repeat.ownerHostNodeId
				? { ownerHostNodeId: context.child.hostPrefix + repeat.ownerHostNodeId }
				: {}),
			collectionGraphNodeId: graphNodeId,
			collectionPath: path,
			rowEvents,
		});
		if (typeof __MARKLESS_ROW_BEHAVIORS__ === 'undefined' || __MARKLESS_ROW_BEHAVIORS__) {
			const pushed = context.keyedRepeats.at(-1) as SsrKeyedRepeatRecord;
			pushed.rowBehaviors &&= pushed.rowBehaviors.map((behavior) => ({
				...behavior,
				...(behavior.inputGraphReads && {
					inputGraphReads: behavior.inputGraphReads.map((read) =>
						marklessSsrRemapBehaviorRead(read, context.child.graphProps, childInstancePath),
					),
				}),
				symbolId: marklessBoundSymbolId(context.child, behavior.symbolId),
			}));
		}
	}
	for (const behavior of childView.behaviors)
		context.behaviors.push({
			...marklessSsrBindBehavior(behavior, context.child, childInstancePath),
			hostNodeId: context.child.hostPrefix + behavior.hostNodeId,
		});
	// A subtree-scoped handle id is one module-level string every instance of that
	// widget spells, so it takes the same qualification every other record's graph
	// ids take here. Without it the served payload files both instances' elements
	// under one key and the last one registered answers every handler on the page.
	for (const handle of childView.elementHandles)
		context.elementHandles.push({
			...handle,
			hostNodeId: context.child.hostPrefix + handle.hostNodeId,
			handleId: marklessWidgetHandleId(handle.handleId as string, childInstancePath),
		});
	for (const branch of childView.branches ?? []) {
		const mappedBranch = marklessSsrLiftBranch(branch, context.child, childInstancePath);
		if (!mappedBranch) continue;
		if (context.child.asyncBoundaryId) {
			const arms =
				context.boundaryArmBranches.get(context.child.asyncBoundaryId) ??
				new Map<number, SsrBranchRecord[]>();
			const arm = context.child.asyncBoundaryArm ?? 0;
			arms.set(arm, [...(arms.get(arm) ?? []), mappedBranch]);
			context.boundaryArmBranches.set(context.child.asyncBoundaryId, arms);
		} else {
			context.branches.push(mappedBranch);
		}
	}
	for (const boundary of childView.asyncBoundaries ?? [])
		context.asyncBoundaries.push({
			...boundary,
			id: context.child.hostPrefix + boundary.id,
			...(boundary.updateSymbolId &&
				marklessSsrComposedRoutes(boundary, context.child, childInstancePath)),
			...(boundary.runnerGraphNodeId
				? { runnerGraphNodeId: childGraphNodeId(boundary.runnerGraphNodeId) }
				: {}),
			...(boundary.asyncSources && {
				asyncSources: Object.fromEntries(
					Object.entries(boundary.asyncSources).map(([read, sources]) => [
						childGraphNodeId(read),
						sources.map(childGraphNodeId),
					]),
				),
			}),
			// A literal prop never changes, so a read of one has nothing to re-render for.
			...(boundary.rerenderReads && {
				rerenderReads: boundary.rerenderReads.flatMap(
					(read) => marklessSsrRemapChildGraph(read, context.child.graphProps, childInstancePath) ?? [],
				),
			}),
			asyncReads: marklessSsrRemapChildReads(
				boundary.asyncReads,
				context.child.graphProps,
				context.child.hostPrefix + boundary.id,
				childInstancePath,
			).map((read) => ({
				...read,
				...(read.runnerSymbolId
					? { runnerSymbolId: marklessBoundSymbolId(context.child, read.runnerSymbolId) }
					: {}),
			})),
			...(boundary.updateSymbolId
				? { updateSymbolId: marklessBoundSymbolId(context.child, boundary.updateSymbolId) }
				: {}),
			...(boundary.armRecords && !Array.isArray(boundary.armRecords)
				? {
						// The guard is the check; Array.isArray cannot narrow a
						// readonly-array member out of the union.
						armRecords: marklessSsrPrefixBoundaryArmRecords(
							boundary.armRecords as SsrArmRecordSet,
							context.child,
						),
					}
				: {}),
		});
}
// One branch record lifted one composition level, for the page's own branches and a boundary arm's alike.
function marklessSsrLiftBranch(
	branch: SsrBranchRecord,
	owner: SsrPrefixChild,
	instancePath: string,
): SsrBranchRecord | undefined {
	const child = owner.rowCellProps ? { ...owner, graphProps: owner.rowCellProps } : owner;
	const liveTestReads = (branch.testReads ?? []).filter(
		(read) => !marklessCsrChildReadIsStatic(read, child.graphProps),
	);
	const armRecords = branch.armRecords?.map((arm) => marklessSsrPrefixArmRecord(arm, child));
	// A fragment arm has no element to update; its content read refreshes the arm through the branch symbol.
	const liveContentReads = (branch.contentReads ?? []).filter(
		(read) => !marklessCsrChildReadIsStatic(read, child.graphProps),
	);
	// Decided by constant props alone, it is kept only while its painted arm has records to follow.
	const decided = liveTestReads.length === 0;
	const {
		symbolId: childSymbolId,
		contentReads: _unmappedContentReads,
		composedInstancePath: _unroutedInstancePath,
		composedGraphProps: _unroutedGraphProps,
		servedArmRecords,
		...unwired
	} = branch;
	const contentDriven = liveContentReads.length > 0 && Boolean(childSymbolId);
	// An IDREF outside the arms is answered from the record, so a branch that names one stays.
	const namesIdrefs = Boolean(branch.idrefSites?.length);
	if (
		decided &&
		!contentDriven &&
		!namesIdrefs &&
		!marklessSsrArmRecordSetIsLive(servedArmRecords) &&
		!marklessSsrDecidedArmIsLive(branch, armRecords)
	)
		return undefined;
	const keepSymbol = Boolean(childSymbolId) && (!decided || contentDriven);
	const id = child.hostPrefix + branch.id;
	return {
		...unwired,
		id,
		testReads: decided
			? []
			: marklessSsrRemapChildReads(liveTestReads, child.graphProps, id, instancePath),
		...(keepSymbol && liveContentReads.length > 0
			? {
					contentReads: marklessSsrRemapChildReads(
						liveContentReads,
						child.graphProps,
						id,
						instancePath,
					),
				}
			: {}),
		...(keepSymbol ? { symbolId: marklessBoundSymbolId(child, childSymbolId!) } : {}),
		...(armRecords ? { armRecords } : {}),
		...(branch.armSeeds && {
			armSeeds: branch.armSeeds.map((seed) => ({
				...seed,
				graphNodeId: marklessComposedGraphNodeId(seed.graphNodeId, instancePath),
			})),
		}),
		// A row child's own @if reads the row's values from its own prop cell already; a table would only hand its arm another graph.
		...(keepSymbol &&
			marklessSsrComposedRoutes(branch, branch.composedInstancePath === undefined ? owner : child, instancePath)),
		// The served arm keeps its arm-relative coordinates; only ids and symbols take the prefixes.
		...(servedArmRecords && {
			servedArmRecords: marklessSsrPrefixBoundaryArmRecords(servedArmRecords, child),
		}),
	};
}
// A child boundary's armized record set keeps its arm-relative coordinates
// through composition (the anchor is located live at resume); only host ids,
// symbol ids, and behavior graph reads need the child prefixes/remaps.
export function marklessSsrPrefixBoundaryArmRecords(
	set: SsrArmRecordSet,
	child: SsrPrefixChild,
): SsrArmRecordSet {
	const instancePath = marklessComposedInstancePath(child);
	const exhaustive = {
		locators: true,
		events: true,
		domUpdates: true,
		behaviors: true,
		elementHandles: true,
		keyedRepeats: true,
		branches: true,
		// Only a client settle render nests boundaries in an arm set; served sets list them flat.
		asyncBoundaries: true,
		// Kept on the view, which every arm set of a served page is part of.
		lateSpreads: true,
	} satisfies Record<keyof import('../resume-types.ts').ResumeArmRecordSet, true>;
	void exhaustive;
	return {
		locators: (set.locators ?? []).map((locator) => ({
			...locator,
			hostNodeId: child.hostPrefix + locator.hostNodeId,
		})),
		events: (set.events ?? []).map((event) => ({
			...event,
			hostNodeId: child.hostPrefix + event.hostNodeId,
			symbolIds: (event.symbolIds ?? []).map((symbolId) =>
				child.externalSymbolIds?.has?.(symbolId)
					? symbolId
					: marklessBoundSymbolId(child, symbolId),
			),
			// An arm event's policy reads the graph by id like any other child event.
			...(event.syncPolicy
				? {
						syncPolicy: marklessComposedSyncPolicy(
							event.syncPolicy,
							child.graphProps,
							instancePath,
						),
					}
				: {}),
		})),
		domUpdates: (set.domUpdates ?? []).flatMap((update) => {
			const mapped = marklessCsrRemapChildDomUpdate(
				update,
				child.graphProps,
				child.hostPrefix,
				instancePath,
			);
			return mapped
				? marklessComposedDomUpdates(
						update,
						mapped,
						child.hostPrefix + update.hostNodeId,
						update.symbolId && marklessBoundSymbolId(child, update.symbolId),
					)
				: [];
		}),
		behaviors: (set.behaviors ?? []).map((behavior) => ({
			...behavior,
			hostNodeId: child.hostPrefix + behavior.hostNodeId,
			...(behavior.inputGraphReads
				? {
						inputGraphReads: behavior.inputGraphReads.map((read) =>
							marklessSsrRemapBehaviorRead(read, child.graphProps, instancePath),
						),
					}
				: {}),
			...(behavior.symbolId
				? { symbolId: marklessBoundSymbolId(child, behavior.symbolId) }
				: {}),
		})),
		elementHandles: (set.elementHandles ?? []).map((handle) => ({
			...handle,
			hostNodeId: child.hostPrefix + handle.hostNodeId,
			handleId: marklessWidgetHandleId(handle.handleId as string, instancePath),
		})),
		keyedRepeats: (set.keyedRepeats ?? []).flatMap((repeat) => {
			const mapped = marklessCsrRemapChildKeyedRepeat(
				repeat,
				child.graphProps,
				child.hostPrefix,
				instancePath,
			);
			if (!mapped) return [];
			const { graphNodeId, path, ...composed } = mapped;
			return [
				{
					...repeat,
					...composed,
					...marklessPrefixedRepeatId(repeat, child.hostPrefix),
					parentHostNodeId: child.hostPrefix + repeat.parentHostNodeId,
					...(repeat.ownerHostNodeId
						? { ownerHostNodeId: child.hostPrefix + repeat.ownerHostNodeId }
						: {}),
					collectionGraphNodeId: graphNodeId,
					collectionPath: path,
					rowEvents: repeat.rowEvents.map((event) => ({
						...event,
						symbolIds: event.symbolIds.map((symbolId) =>
							marklessBoundSymbolId(child, symbolId),
						),
						...(event.syncPolicy
							? {
									syncPolicy: marklessComposedSyncPolicy(
										event.syncPolicy,
										child.graphProps,
										instancePath,
									),
								}
							: {}),
					})),
					...((typeof __MARKLESS_ROW_BEHAVIORS__ === 'undefined' || __MARKLESS_ROW_BEHAVIORS__) &&
						repeat.rowBehaviors && {
							rowBehaviors: repeat.rowBehaviors.map((behavior) =>
								marklessSsrBindBehavior(behavior, child, instancePath),
							),
						}),
				},
			];
		}),
		...(set.branches
			? {
					branches: set.branches.flatMap((branch) => {
						const lifted = marklessSsrLiftBranch(branch, child, instancePath);
						return lifted ? [lifted] : [];
					}),
				}
			: {}),
	};
}
export function marklessSsrRemapChildReads<T extends ComposeGraphRead>(
	reads: ReadonlyArray<T> | undefined,
	graphProps: ComposeGraphProps,
	recordId: string,
	instancePath = '',
): T[] {
	return (reads ?? []).map((read) => {
		const mapped = marklessSsrRemapChildGraph(read, graphProps, instancePath);
		if (!mapped) throw new Error('MARKLESS_COMPOSED_READ_UNMAPPED: ' + recordId);
		return { ...read, graphNodeId: mapped.graphNodeId, path: mapped.path };
	});
}
/**
 * The route table and instance path a composed branch's own update symbol
 * needs, as this level of composition can spell them.
 *
 * The symbol reads the part-local prop ids its module spells, and the record's
 * reads being rewritten leaves it nothing: only this table says where those
 * props now live. A branch that already carries a path was authored deeper than
 * this child, so its table names that module and travels this level exactly as
 * a read does; a branch whose id carries no instance path at all is this
 * child's own, and this child's route table is the answer. `undefined` means
 * there is nothing for this level to say.
 */
function marklessSsrComposedRoutes(
	record: Pick<SsrBranchRecord, 'id' | 'composedInstancePath' | 'composedGraphProps'>,
	child: SsrPrefixChild,
	childInstancePath: string,
): Pick<SsrBranchRecord, 'composedInstancePath' | 'composedGraphProps'> | undefined {
	const nested = record.composedInstancePath !== undefined;
	if (!nested && marklessInstancePath(record.id) !== '') return undefined;
	const props = nested
		? (record.composedGraphProps ?? []).map((prop) =>
				marklessSsrComposedGraphProp(
					prop.name,
					marklessSsrRemapBehaviorRead(
						{ graphNodeId: prop.graphNodeId, path: prop.path ?? [] },
						child.graphProps,
						childInstancePath,
					),
				),
			)
		: (child.graphProps ?? []).flatMap((prop) => {
				const route = marklessLiveBoundGraphRoute(prop);
				return route ? [marklessSsrComposedGraphProp(prop.name, route)] : [];
			});
	return props.length > 0
		? {
				composedInstancePath: childInstancePath + (record.composedInstancePath ?? ''),
				composedGraphProps: props,
			}
		: undefined;
}

function marklessSsrComposedGraphProp(
	name: string,
	route: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> },
): ProtocolComposedGraphProp {
	return {
		name,
		graphNodeId: route.graphNodeId,
		...(route.path.length ? { path: route.path } : {}),
	};
}
function marklessSsrArmRecordSetIsLive(arm: SsrArmRecordSet | undefined): boolean {
	return Boolean(
		arm &&
		((arm.events?.length ?? 0) > 0 ||
			(arm.domUpdates?.length ?? 0) > 0 ||
			(arm.behaviors?.length ?? 0) > 0 ||
			(arm.elementHandles?.length ?? 0) > 0 ||
			(arm.keyedRepeats?.length ?? 0) > 0 ||
			(arm.repeatParents?.length ?? 0) > 0 ||
			(arm.branches?.length ?? 0) > 0),
	);
}

// Whether a branch nothing can re-decide still has records to wire. Throwing
// beats dropping: a live arm whose painted index the render never reported
// would otherwise go stale in silence.
function marklessSsrDecidedArmIsLive(
	branch: SsrBranchRecord,
	armRecords: ReadonlyArray<SsrArmRecordSet> | undefined,
): boolean {
	if (!armRecords?.some(marklessSsrArmRecordSetIsLive)) return false;
	if (typeof branch.takenArm !== 'number')
		throw new Error(`MARKLESS_DECIDED_BRANCH_ARM_UNKNOWN: ${branch.id}`);
	return marklessSsrArmRecordSetIsLive(armRecords[branch.takenArm]);
}

export function marklessSsrPrefixArmRecord(arm: SsrArmRecordSet, child: SsrPrefixChild) {
	const instancePath = marklessComposedInstancePath(child);
	return {
		...arm,
		events: (arm.events ?? []).map((event) =>
			marklessRelayedPolicy(
				{
					...event,
					// A child's own arm records already carry the bound ids its module minted for this edge.
					symbolIds: event.symbolIds.map((symbolId) =>
						Object.values(child.boundSymbols ?? {}).includes(symbolId)
							? symbolId
							: marklessBoundSymbolId(child, symbolId),
					),
					...(event.syncPolicy
						? {
								syncPolicy: marklessComposedSyncPolicy(
									event.syncPolicy,
									child.graphProps,
									instancePath,
								),
							}
						: {}),
				},
				child.graphProps,
			),
		),
		domUpdates: (arm.domUpdates ?? []).flatMap((update) => {
			const mapped = marklessCsrRemapChildDomUpdate(
				update,
				child.graphProps,
				child.hostPrefix,
				instancePath,
			);
			return mapped
				? marklessComposedDomUpdates(
						update,
						mapped,
						update.hostNodeId,
						update.symbolId && marklessDomUpdateSymbolId(child, update.symbolId),
					)
				: [];
		}),
		...(arm.behaviors && {
			behaviors: arm.behaviors.map((behavior) =>
				marklessSsrBindBehavior(behavior, child, instancePath),
			),
		}),
		...marklessPrefixedRepeatParents(arm, child.hostPrefix),
	};
}
function marklessSsrBindBehavior<T extends SsrRowBehaviorRecord>(
	behavior: T,
	child: SsrPrefixChild,
	instancePath: string,
): T {
	return {
		...behavior,
		...(behavior.inputGraphReads && {
			inputGraphReads: behavior.inputGraphReads.map((read) =>
				marklessSsrRemapBehaviorRead(read, child.graphProps, instancePath),
			),
		}),
		...(behavior.symbolId && { symbolId: marklessBoundSymbolId(child, behavior.symbolId) }),
	};
}
export function marklessSsrResolveAnchorRecords<T extends SsrAnchoredRecord>(
	structure: SsrDataStructure,
	kind: 'branch' | 'async',
	records: ReadonlyArray<T>,
	idPrefix = '',
): ReadonlyArray<T> {
	if (records.length === 0) return records;
	const anchors = new Map<string, { readonly startIndex: number; readonly endIndex: number }>(
		structure.anchors
			.filter((anchor) => anchor.kind === kind)
			.map((anchor) => [anchor.id, anchor]),
	);
	return records.map((record) => {
		const anchor = anchors.get(idPrefix + record.id);
		if (!anchor) throw new Error(`MARKLESS_SSR_DATA_ANCHOR_MISSING: ${kind}:${record.id}`);
		return {
			...record,
			startAnchor: { ...record.startAnchor, index: anchor.startIndex },
			endAnchor: { ...record.endAnchor, index: anchor.endIndex },
		};
	});
}
