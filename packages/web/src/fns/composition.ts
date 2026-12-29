import { marklessBoundSymbolId, marklessLiveBoundGraphRoute } from './bound-symbol.ts';
import { marklessElementHandlePropValue } from './element-handle-prop.ts';
import {
	marklessComposedGraphNodeId,
	marklessGraphWidgetRegistry,
	marklessInstancePath,
	marklessInstanceScopedElementHandle,
	marklessInstanceScopedGraph,
	marklessMarkComposedSymbol,
	marklessNoteWidgetRoot,
	marklessWidgetHandleId,
	marklessWidgetScope,
} from './instance-scope.ts';
import type { MarklessRowTemplate, MarklessWidgetRegistry } from './instance-scope.ts';
import type { ResumeKeyedRepeatRecord, ResumeSymbol, ResumeSymbolContext } from '../resume-types.ts';
import type { ProtocolStatePayload } from '@markless/serializer';
import { protocolStateVersion } from '../../../serializer/src/protocol/constants.ts';

// Composition works on the DRAFT payload the compiled render modules build:
// mutable, partially populated, and carrying producer fields composition itself
// never reads. Each type below names only the fields composition touches and
// lets the rest ride through.
export type ComposeGraphRead = {
	readonly graphNodeId: string;
	readonly path: ReadonlyArray<string>;
	/** The read of the component's own prop that this one answers. */
	readonly reads?: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> };
};
export type ComposeGraphProp = {
	readonly name: string;
	readonly kind?: string;
	readonly graphNodeId?: string;
	readonly path?: ReadonlyArray<string>;
	/** Arrives as its HTML. */
	readonly projected?: unknown;
	readonly syncPolicy?: unknown;
	readonly rowItem?: true;
	/** The texts of a child's mixed children, each written where the child shows it. */
	readonly texts?: ReadonlyArray<ComposeGraphText>;
};
/** `writer` names the page's own symbol that writes it. */
export type ComposeGraphText = ComposeGraphRead & {
	readonly target?: ComposeDomUpdate['target'];
	readonly writer?: string;
};
export type ComposeGraphProps = ReadonlyArray<ComposeGraphProp> | null | undefined;
export type ComposeDomUpdate = ComposeGraphRead & {
	readonly hostNodeId: string;
	readonly symbolId?: string;
	readonly target?: { readonly kind?: string; readonly name?: string };
};
export type ComposeRowTemplate = MarklessRowTemplate;
type RowTemplateSlot =
	| NonNullable<ComposeRowTemplate['textSlots']>[number]
	| NonNullable<ComposeRowTemplate['attributeSlots']>[number]
	| NonNullable<ComposeRowTemplate['propSlots']>[number]
	| NonNullable<ComposeRowTemplate['branchSlots']>[number];
declare const __MARKLESS_ROW_PROP_VALUES__: boolean;
export type ComposeKeyedRepeat = {
	readonly id: string;
	readonly collectionGraphNodeId?: string;
	readonly collectionPath: ReadonlyArray<string>;
	readonly rowTemplate?: ComposeRowTemplate;
	readonly emptyArm?: ComposeEmptyArm;
	readonly rowElementHandles?: ResumeKeyedRepeatRecord['rowElementHandles'];
	readonly instancePath?: string;
	readonly propRoutes?: ReadonlyArray<ComposePropRoute>;
};
type ComposeEmptyArm = NonNullable<ResumeKeyedRepeatRecord['emptyArm']>;
// `rowTemplate` is present and undefined exactly when the child shipped one that
// composition then dropped, which is what tells a caller to unset its own.
export type ComposeMappedKeyedRepeat = ComposeGraphRead & {
	readonly rowTemplate?: ComposeRowTemplate;
	readonly emptyArm?: ComposeEmptyArm;
	readonly rowElementHandles?: ResumeKeyedRepeatRecord['rowElementHandles'];
	readonly instancePath?: string;
	readonly propRoutes?: ReadonlyArray<ComposePropRoute>;
};
export type ComposePropRoute = ComposeGraphRead & { readonly name: string };
export type ComposeStateNode = {
	readonly graphNodeId: string;
	readonly directValue?: unknown;
};
export type ComposeStateComputed = ComposeStateNode & {
	readonly deriveSymbolId?: string;
	readonly dependencies?: ReadonlyArray<ComposeGraphRead>;
	readonly hostScope?: string;
	readonly async?: boolean;
	readonly snapshot?: ProtocolStatePayload['computed'][number]['snapshot'];
};
// "This shared node follows these prop reads": the child module's own seed, so a
// write on the composing instance re-runs it.
export type ComposeSharedSeed = {
	readonly graphNodeId: string;
	readonly deriveSymbolId: string;
	readonly dependencies: ReadonlyArray<ComposeGraphRead & { readonly reads: ComposeGraphRead }>;
};
export type ComposeSharedDefinition = {
	readonly id: string;
	readonly scope?: string;
	readonly graphNodeIds?: ReadonlyArray<string>;
	readonly projectionIds?: ReadonlyArray<string>;
	readonly returnProperties?: ReadonlyArray<{
		readonly kind: string;
		readonly graphNodeId?: string;
	}>;
};
export type ComposeStateDraft = {
	storage?: ProtocolStatePayload['storage'];
	cells?: ReadonlyArray<ComposeStateNode>;
	computed?: ReadonlyArray<ComposeStateComputed>;
	sharedSeeds?: ReadonlyArray<ComposeSharedSeed>;
	sharedDefinitions?: ReadonlyArray<ComposeSharedDefinition>;
};
export type ComposeLoadSymbol = (symbolId: string) => ResumeSymbol | Promise<ResumeSymbol>;
export type ComposeChildOutput = {
	state?: ComposeStateDraft;
	loadSymbol?: ComposeLoadSymbol;
	// `m` remaps the child's own graph output against the parent's prop routes
	// and qualifies its remaining graph node ids with the instance path.
	readonly m?: (graphProps: ComposeGraphProps, instancePath?: string) => void;
};
export type ComposeChild = {
	readonly hostPrefix: string;
	readonly symbolPrefix?: string;
	readonly boundSymbols?: Readonly<Record<string, string>>;
	/** Where the module whose edge owns `boundSymbols` is rooted; absent when `symbolPrefix` is relative to that module. */
	readonly boundSymbolPrefix?: string;
	readonly graphProps?: ComposeGraphProps;
	readonly output?: ComposeChildOutput;
	/** Build-time: the child-relative path of the composed widget root its children land in. */
	readonly childrenWidgetRoot?: string;
	/**
	 * Build-time: the widget families this child CARRIES the cells of without
	 * rooting. Which families' cells a child owns is not the same question as
	 * which it starts — every resolver of a family nothing seeds owns them.
	 * Absent means "roots what it carries", which is every seeded family.
	 */
	readonly widgetFallbacks?: ReadonlyArray<string>;
};

// One instance path qualifies a composed child's symbol ids AND its graph node
// ids. Keeping them the same string is what lets browser resume recover the
// instance a symbol belongs to from the symbol id it was loaded with; a child
// whose symbols do not carry the path cannot be graph-qualified either.
export function marklessComposedInstancePath(child: { readonly symbolPrefix?: string }): string {
	return marklessInstancePath(child.symbolPrefix);
}

export { marklessComposedGraphNodeId };

// Per-render widget registries, filed against the objects one render's compose
// tree already threads along: the children array a level composes, and the
// composed state that level returns, which the level above finds on its child.
// They live here rather than beside the lookups they feed because only a server
// composes twice at once — the browser's own chunk carries the lookups.
const renderRegistries = new WeakMap<object, MarklessWidgetRegistry>();

function heldRegistry(carrier: unknown): MarklessWidgetRegistry | undefined {
	return carrier && typeof carrier === 'object'
		? renderRegistries.get(carrier as object)
		: undefined;
}

/**
 * The registry one compose level works against: the union of what its children
 * carry, minted once per children array so the level's view compose and its
 * state compose reach the same answer.
 */
export function marklessComposeWidgetRegistry(
	children: ReadonlyArray<{ readonly output?: { readonly state?: unknown } }>,
): MarklessWidgetRegistry {
	const held = renderRegistries.get(children);
	if (held) return held;
	const registry: MarklessWidgetRegistry = { rootPaths: new Map(), rowRooted: new Set() };
	for (const child of children) {
		const from = heldRegistry(child.output?.state);
		if (!from) continue;
		for (const [id, rootPath] of from.rootPaths) registry.rootPaths.set(id, rootPath);
		for (const definitionId of from.rowRooted) registry.rowRooted.add(definitionId);
	}
	renderRegistries.set(children, registry);
	return registry;
}

/**
 * The registry a composed state carries, for a reader that holds the draft but
 * not the graph it will become. Composition's own answer, before serving.
 */
export function marklessComposedWidgetRegistry(from: unknown): MarklessWidgetRegistry | undefined {
	return heldRegistry(from);
}

/** Hands the registry a composed state carries to whatever record replaces it. */
export function marklessCarryWidgetRegistry<T extends object>(from: unknown, to: T): T {
	const held = heldRegistry(from);
	if (held) renderRegistries.set(to, held);
	return to;
}

/** Files this level's registry on the state it returns, for the level above. */
function marklessAttachWidgetRegistry<T extends object>(
	state: T,
	registry: MarklessWidgetRegistry,
): T {
	renderRegistries.set(state, registry);
	return state;
}

/**
 * Runs one compose against one render's registry.
 *
 * Composition is synchronous from the first registration to the last lookup, so
 * no other render can reach the scope between the two assignments; the await
 * points a second `renderToString` interleaves at are all OUTSIDE this call.
 */
export function marklessWithWidgetRegistry<T>(
	registry: MarklessWidgetRegistry,
	compose: () => T,
): T {
	const previous = marklessWidgetScope.active;
	const composing = marklessWidgetScope.composing;
	marklessWidgetScope.active = registry;
	// A dispatch reaching a graph mid-compose must not re-aim the field this
	// compose is reading through; nested composes restore the flag they found.
	marklessWidgetScope.composing = true;
	try {
		return compose();
	} finally {
		marklessWidgetScope.active = previous;
		marklessWidgetScope.composing = composing;
	}
}

// The render's own registry is what every lookup inside this compose reads, so
// the renders beside it cannot answer for it. Nothing is written through to a
// realm-wide map: the readers that ask AFTER a compose - resume, a dispatched
// bound symbol, a callback slot - ask the registry filed against the page graph
// this render produced, and fill it from the widget definitions it serves.
function marklessRegisterWidgetRoot(id: string, rootPath: string): void {
	marklessNoteWidgetRoot(marklessWidgetScope.active, id, rootPath);
}

function marklessRegisterWidgetInstanceIds(ids: Iterable<string>): void {
	for (const id of ids) marklessRegisterWidgetRoot(id, marklessInstancePath(id));
}

// A part is a SIBLING of the root composition placed it in (`c0:p1:` beside
// `c0:c0:`), so the root walk cannot reach that root from the part's own path;
// the composing child declared where its children land and this is that answer.
function marklessRegisterWidgetProjections(entries: Iterable<readonly [string, string]>): void {
	for (const [id, rootPath] of entries) marklessRegisterWidgetRoot(id, rootPath);
}

// Rewrites a child state draft from child-local ids into page-space ids: prop
// reads with a live parent route become that route, everything else takes the
// instance path.
export function marklessQualifyChildState(
	state: ComposeStateDraft,
	graphProps: ComposeGraphProps,
	instancePath: string,
) {
	state.cells = (state.cells ?? []).map((cell) => ({
		...cell,
		graphNodeId: marklessComposedGraphNodeId(cell.graphNodeId, instancePath),
	}));
	state.computed = (state.computed ?? []).map((computed) => ({
		...computed,
		graphNodeId: marklessComposedGraphNodeId(computed.graphNodeId, instancePath),
		...(computed.dependencies && {
			dependencies: computed.dependencies.map((dependency) => ({
				...dependency,
				...(marklessCsrRemapChildGraph(dependency, graphProps, instancePath) || {
					graphNodeId: marklessComposedGraphNodeId(dependency.graphNodeId, instancePath),
				}),
			})),
		}),
	}));
	// A module's own remap carries no instance path, and a seed follows its component's own props, which only the composer routes.
	if (state.sharedSeeds && instancePath)
		state.sharedSeeds = state.sharedSeeds.flatMap((seed) => {
			// A prop with no live route was never passed live, so the child already
			// rendered its final value and this seed has nothing to follow.
			const dependencies = seed.dependencies.flatMap((dependency) => {
				const mapped = marklessCsrRemapChildGraph(dependency, graphProps, instancePath);
				// The route moved onto the parent's node; the read the seed's own
				// symbol makes only takes this instance path.
				const reads = {
					...dependency.reads,
					graphNodeId: marklessComposedGraphNodeId(
						dependency.reads.graphNodeId,
						instancePath,
					),
				};
				return mapped ? [{ ...mapped, reads }] : [];
			});
			return dependencies.length
				? [
						{
							...seed,
							graphNodeId: marklessComposedGraphNodeId(
								seed.graphNodeId,
								instancePath,
							),
							dependencies,
						},
					]
				: [];
		});
}

// A `widget`-scoped definition is one graph per rendered widget. EVERY composed
// instance that owns the definition's cells is a widget root — the compiler
// gives those cells to the component that roots the family, so a
// root/trigger/content family contributes one owner per rendered widget, and a
// root nested in another root's projection contributes its own. Every other
// piece of the widget finds its root by INNERMOST instance-path prefix, which is
// what makes a nested root's parts read the nested root.
export function marklessRegisterComposedWidgets(children: ReadonlyArray<ComposeChild>): void {
	const roots: string[] = [];
	const projections: Array<readonly [string, string]> = [];
	const sites = marklessComposedWidgetSites(children);
	for (const child of children) {
		const instancePath = marklessComposedInstancePath(child);
		if (!instancePath) continue;
		for (const definition of child.output?.state?.sharedDefinitions ?? []) {
			if (definition.scope !== 'subtree') continue;
			if (!marklessCarriesWidgetCells(child, definition.id)) continue;
			if (
				!marklessDesignatesWidget(child, definition.id) &&
				!marklessCarrierRootsWidget(sites.get(definition.id) ?? [], {
					path: instancePath,
					designates: false,
					inRow: instancePath.includes('r:'),
				})
			)
				continue;
			roots.push(instancePath + definition.id);
			// The same widget, registered again under the projection site a part sits at.
			const rootPath = instancePath + marklessInstancePath(definition.id);
			for (const projectionId of marklessProjectionIds(definition, child.childrenWidgetRoot))
				projections.push([instancePath + projectionId, rootPath]);
		}
	}
	marklessRegisterWidgetInstanceIds(roots);
	marklessRegisterWidgetProjections(projections);
}

function marklessCarriesWidgetCells(child: ComposeChild, definitionId: string): boolean {
	return (child.output?.state?.cells ?? []).some((cell) =>
		cell.graphNodeId.startsWith(definitionId + '/'),
	);
}

// Every place one widget family's cells stand at this compose level, keyed by
// definition: the input the carrier rule reads, and the only thing about a
// compose child that rule needs.
function marklessComposedWidgetSites(
	children: ReadonlyArray<ComposeChild>,
): Map<string, MarklessWidgetSite[]> {
	const sites = new Map<string, MarklessWidgetSite[]>();
	for (const child of children) {
		const instancePath = marklessComposedInstancePath(child);
		if (!instancePath) continue;
		for (const definition of child.output?.state?.sharedDefinitions ?? []) {
			if (definition.scope !== 'subtree') continue;
			if (!marklessCarriesWidgetCells(child, definition.id)) continue;
			const site: MarklessWidgetSite = {
				path: instancePath,
				designates: marklessDesignatesWidget(child, definition.id),
				inRow: instancePath.includes('r:'),
			};
			const held = sites.get(definition.id);
			if (held) held.push(site);
			else sites.set(definition.id, [site]);
		}
	}
	return sites;
}

/**
 * One place a widget family's cells stand: where it stands relative to the other
 * places, whether it DESIGNATES the family rather than merely carrying it, and
 * whether it stands in a repeat row.
 *
 * `path` is compared only by prefix, so a caller with no instance paths of its
 * own — the render-side twin, working from build-time projection data — may
 * spell the nesting in any strings whose prefix relation is the same one.
 */
export type MarklessWidgetSite = {
	readonly path: string;
	readonly designates: boolean;
	readonly inRow: boolean;
};

/**
 * Whether a CARRIER is nevertheless the root of the family it carries.
 *
 * A family nothing seeds hands its cells to every resolver and designates one,
 * so a page rendering a second root-shaped component of that family - a variant
 * root beside the designated one - would leave that whole half of the page
 * rooted nowhere, reading the same cells every other instance reads. Two facts
 * make a carrier that root, and it needs both.
 *
 * It has to ENCLOSE another part of the family: a carrier standing at a proper
 * prefix of another resolver's instance path is what those parts resolve into.
 * Co-maximal carriers - siblings enclosing nobody - stay page-wide, because
 * which single instance they share is unobservable and rooting each of them
 * separately is the several-instances-of-one-widget defect this rule avoids.
 *
 * And nothing may root the family ABOVE it, because a content part wrapping a
 * family's options inside the family's own designated root encloses them too,
 * and is a part of that widget rather than the start of a second one nested in
 * it. A row's carrier never roots either; its cells are dropped below.
 *
 * Composition and the render-side seed pass both ask this, over the same sites
 * spelled from what each of them has.
 */
export function marklessCarrierRootsWidget(
	sites: ReadonlyArray<MarklessWidgetSite>,
	carrier: MarklessWidgetSite,
): boolean {
	if (carrier.inRow) return false;
	if (sites.some((site) => site.designates && marklessEncloses(site.path, carrier.path)))
		return false;
	return sites.some((site) => !site.designates && marklessEncloses(carrier.path, site.path));
}

// A proper prefix: what `inner` resolves out through on its way to `outer`.
function marklessEncloses(outer: string, inner: string): boolean {
	return inner.length > outer.length && inner.startsWith(outer);
}

/**
 * Whether a composed child STARTS this widget family or is a part of it.
 *
 * The cells alone cannot answer: a family nothing seeds hands them to every
 * component that resolves it, so a page that renders none of the designated
 * root still has them. An id the child already composed carries a root path of
 * its own, which is the deeper level's answer, not this one's.
 */
function marklessDesignatesWidget(child: ComposeChild, definitionId: string): boolean {
	if (marklessInstancePath(definitionId).length > 0) return true;
	// The compose child a render-data placement pushes is built by the PLACING
	// module, which cannot see an imported child's mark; the child's own render
	// output carries it for that path.
	const carried =
		child.widgetFallbacks ??
		(child.output as { readonly widgetFallbacks?: ReadonlyArray<string> } | undefined)
			?.widgetFallbacks;
	return !carried?.includes(definitionId);
}

// The child-local ids a projected part spells this definition under: what deeper
// composes recorded, plus this compose's own when the child declared the chain.
function marklessProjectionIds(
	definition: ComposeSharedDefinition,
	childrenWidgetRoot: string | undefined,
): string[] {
	return [
		...(definition.projectionIds ?? []),
		...(childrenWidgetRoot && definition.id.startsWith(childrenWidgetRoot)
			? [definition.id.slice(childrenWidgetRoot.length)]
			: []),
	];
}

function marklessComposedSharedDefinition(
	definition: ComposeSharedDefinition,
	instancePath: string,
	childrenWidgetRoot: string | undefined,
): ComposeSharedDefinition {
	if (definition.scope !== 'subtree' || !instancePath) return definition;
	const projectionIds = marklessProjectionIds(definition, childrenWidgetRoot).map(
		(projectionId) => instancePath + projectionId,
	);
	return {
		...definition,
		id: marklessComposedGraphNodeId(definition.id, instancePath),
		// Resume registers these; a part loaded by its path alone has no other road.
		...(projectionIds.length ? { projectionIds } : {}),
		...(definition.graphNodeIds
			? {
					graphNodeIds: definition.graphNodeIds.map((graphNodeId) =>
						marklessComposedGraphNodeId(graphNodeId, instancePath),
					),
				}
			: {}),
		...(definition.returnProperties
			? {
					returnProperties: definition.returnProperties.map((property) =>
						typeof property.graphNodeId === 'string'
							? {
									...property,
									graphNodeId: marklessComposedGraphNodeId(
										property.graphNodeId,
										instancePath,
									),
								}
							: property,
					),
				}
			: {}),
	};
}

// A projected part and the child that ROOTS the widget derive the same composed
// definition id, and only the rooting child carries the projection sites resume
// needs. Keeping whichever record came first therefore drops the projection
// bridge whenever a part is placed first, so records that collapse are merged:
// the sites union, and the rooting record supplies every other field.
function marklessMergedSharedDefinitions(
	definitions: ReadonlyArray<ComposeSharedDefinition>,
): ComposeSharedDefinition[] {
	const byId = new Map<string, ComposeSharedDefinition>();
	const sitesById = new Map<string, Set<string>>();
	for (const definition of definitions) {
		const held = byId.get(definition.id);
		// Records that all root describe the same composed widget, so they agree
		// on everything the projection sites are not.
		if (!held || (!held.projectionIds?.length && definition.projectionIds?.length))
			byId.set(definition.id, definition);
		const sites = sitesById.get(definition.id) ?? new Set<string>();
		for (const projectionId of definition.projectionIds ?? []) sites.add(projectionId);
		sitesById.set(definition.id, sites);
	}
	return [...byId].map(([id, definition]) => {
		const sites = sitesById.get(id);
		// Sorted so the served definition never depends on child order; every
		// reader registers these against a widget root rather than walking them.
		return sites?.size ? { ...definition, projectionIds: [...sites].sort() } : definition;
	});
}

/**
 * Composes one level against ONE render's widget registry.
 *
 * The registry is this level's children's, unioned - so the roots the levels
 * below registered are all here, and the roots a render running beside this one
 * registered are not. The composed state carries it out, which is how the level
 * above finds it on its own child.
 */
export function marklessComposeState<T extends ComposeStateDraft>(
	state: T,
	children: ReadonlyArray<ComposeChild>,
) {
	const childStates = children
		.map((child) => child.output?.state)
		.filter((childState): childState is ComposeStateDraft => Boolean(childState));
	if (!childStates.length) return state;
	const registry = marklessComposeWidgetRegistry(children);
	return marklessWithWidgetRegistry(registry, () =>
		marklessAttachWidgetRegistry(marklessComposedState(state, children, childStates), registry),
	);
}

function marklessComposedState<T extends ComposeStateDraft>(
	state: T,
	children: ReadonlyArray<ComposeChild>,
	childStates: ReadonlyArray<ComposeStateDraft>,
) {
	marklessRegisterComposedWidgets(children);
	marklessDropCarriedWidgetCells(children);
	for (const child of children) {
		const output = child.output;
		if (!output?.state) continue;
		const instancePath = marklessComposedInstancePath(child);
		if (output.m) output.m(child.graphProps, instancePath);
		else marklessQualifyChildState(output.state, child.graphProps, instancePath);
	}
	const sharedDefinitions = marklessMergedSharedDefinitions([
		...(state.sharedDefinitions ?? []),
		...children.flatMap((child) =>
			(child.output?.state?.sharedDefinitions ?? []).map((definition) =>
				marklessComposedSharedDefinition(
					definition,
					marklessComposedInstancePath(child),
					child.childrenWidgetRoot,
				),
			),
		),
	]);
	const sharedSeeds = [
		...(state.sharedSeeds ?? []),
		...children.flatMap((child) =>
			(child.output?.state?.sharedSeeds ?? []).map((seed) => ({
				...seed,
				deriveSymbolId: marklessBoundSymbolId(child, seed.deriveSymbolId),
			})),
		),
	];
	const storage = [
		...new Map(
			[state, ...childStates]
				.flatMap((state) => state.storage ?? [])
				.map((record) => [record.graphNodeId, record]),
		).values(),
	];
	const cells = marklessMergedSharedCells(
		[...(state.cells ?? []), ...childStates.flatMap((childState) => childState.cells ?? [])],
		sharedDefinitions,
		storage,
	);
	return {
		...state,
		...(storage.length ? { storage, version: protocolStateVersion(storage) } : {}),
		cells,
		computed: [
			...(state.computed ?? []),
			...children.flatMap((child) =>
				(child.output?.state?.computed ?? []).map((computed) => ({
					...computed,
					...(computed.deriveSymbolId
						? { deriveSymbolId: marklessBoundSymbolId(child, computed.deriveSymbolId) }
						: {}),
					...(computed.dependencies?.some((read) =>
						read.graphNodeId.includes('/element:'),
					) && {
						hostScope: child.hostPrefix + (computed.hostScope ?? ''),
					}),
				})),
			),
		],
		...(sharedDefinitions.length ? { sharedDefinitions } : {}),
		...(sharedSeeds.length ? { sharedSeeds } : {}),
	};
}

/**
 * Drops a CARRIER's copy of a widget family's cells inside a repeat ROW.
 *
 * The cells are a guarantee, not an authority: a resolver of a family nothing
 * seeds carries them so a page that roots the family nowhere still has a graph
 * to read. A part standing in a row has that guarantee already - the row either
 * stands inside a rendered root or the family is page-wide - and one carried
 * copy PER ROW is a widget the row never rooted. A minted row writes every cell
 * of its composed state into the live graph unconditionally, so the carried
 * factory default lands back over the value the widget just advanced.
 */
function marklessDropCarriedWidgetCells(children: ReadonlyArray<ComposeChild>): void {
	for (const child of children) {
		const state = child.output?.state;
		if (!state?.cells?.length) continue;
		if (!marklessComposedInstancePath(child).includes('r:')) continue;
		const carried = new Set(
			(state.sharedDefinitions ?? []).flatMap((definition) =>
				definition.scope === 'subtree' && !marklessDesignatesWidget(child, definition.id)
					? [definition.id]
					: [],
			),
		);
		if (carried.size === 0) continue;
		state.cells = state.cells.filter(
			(cell) => !carried.has(cell.graphNodeId.slice(0, cell.graphNodeId.lastIndexOf('/'))),
		);
	}
}

// Several children may carry one shared() instance's cells; the composed state keeps one per node id.
// A shared() instance or a storage() key is one cell on the page, however many modules declare it.
function marklessMergedSharedCells(
	cells: ReadonlyArray<ComposeStateNode>,
	sharedDefinitions: ReadonlyArray<ComposeSharedDefinition>,
	storage: ReadonlyArray<{ readonly graphNodeId: string }>,
): ReadonlyArray<ComposeStateNode> {
	const definitionIds = new Set(sharedDefinitions.map((definition) => definition.id));
	const storageIds = new Set(storage.map((record) => record.graphNodeId));
	if (definitionIds.size === 0 && storageIds.size === 0) return cells;
	const taken = new Set<string>();
	return cells.filter((cell) => {
		const graphNodeId = cell.graphNodeId;
		if (
			!storageIds.has(graphNodeId) &&
			!definitionIds.has(graphNodeId.slice(0, graphNodeId.lastIndexOf('/')))
		)
			return true;
		if (taken.has(graphNodeId)) return false;
		taken.add(graphNodeId);
		return true;
	});
}

export function marklessCsrRemapGraphOutput(
	output: ComposeChildOutput & {
		state: ComposeStateDraft & { readonly cells: ReadonlyArray<ComposeStateNode> };
	},
	graphProps: ComposeGraphProps,
	instancePath = '',
) {
	marklessQualifyChildState(output.state, graphProps, instancePath);
	// A composed prop is the source node's committed mount value. Seed that
	// node before the page graph is built so a downstream-first write can read it.
	const props = output.state.cells.find((cell) =>
		cell.graphNodeId.startsWith(instancePath + 'prop:'),
	)?.directValue as Readonly<Record<string, unknown>> | undefined;
	if (props)
		for (const prop of graphProps ?? []) {
			const route = marklessLiveBoundGraphRoute(prop);
			// The draft cell list belongs to this render pass, so seeding writes in place.
			// Projected text arrives as its HTML, so its source node keeps its own value.
			if (route?.path.length === 0 && !prop.projected && props[prop.name] !== undefined)
				(output.state.cells as ComposeStateNode[]).push({
					graphNodeId: route.graphNodeId,
					directValue: props[prop.name],
				});
		}
	const loadSymbol = output.loadSymbol;
	if (!loadSymbol || !(graphProps?.length || instancePath)) return;
	output.loadSymbol = (symbolId: string) =>
		Promise.resolve(loadSymbol(symbolId)).then((symbol) =>
			marklessComposedSymbol(symbol, graphProps, instancePath),
		);
}

function marklessComposedSymbol(
	symbol: ResumeSymbol,
	graphProps: ComposeGraphProps,
	instancePath: string,
): ResumeSymbol {
	const composed = (context: ResumeSymbolContext) => {
		const graph = context.graph;
		// A CSR container activates its authored behaviors BEFORE it demand-loads
		// the runtime graph, so a behavior on a composed child's element arrives
		// with no graph at all. Composed symbols are marked precisely so the
		// instance-scope adapter skips them, which is why the guard defect 96
		// landed there does not cover this path. There is nothing to remap, and
		// the behavior still has to run: it gets the absent graph its caller
		// handed over. Only the element handles carry a scope it can honour.
		if (!graph)
			return symbol({
				...context,
				getElementHandle: marklessInstanceScopedElementHandle(
					context.getElementHandle,
					instancePath,
					graph,
				),
			});
		// This dispatch runs long after the compose that placed this child, so the
		// rendered widgets it asks about are the ones its own page graph carries.
		const registry = marklessGraphWidgetRegistry(graph);
		// One route for both read channels: `context.read` is the same child-local
		// id space `graph.read` is, so an unmapped one would read the page graph raw.
		const read = (graphNodeId: string, path: ReadonlyArray<string> = []) => {
			const mapped = marklessCsrRemapChildGraph(
				{ graphNodeId, path },
				graphProps,
				instancePath,
				registry,
			);
			// A prop route that has stopped being a prop id has reached the module
			// that owns the value. If that is an element() handle, only the handle
			// registry holds the live node; a forward through another prop keeps
			// travelling and is answered by the level above.
			if (
				mapped &&
				marklessCompositionPropName(graphNodeId, path) !== null &&
				marklessCompositionPropName(mapped.graphNodeId, mapped.path) === null
			) {
				const handle = marklessElementHandlePropValue(
					context.getElementHandle,
					mapped.graphNodeId,
					mapped.path,
				);
				if (handle) return handle.value;
			}
			// No live route means the prop was never passed as a graph reference, so
			// the value sits in this instance's own qualified prop cell.
			return graph.read(
				mapped?.graphNodeId ??
					marklessComposedGraphNodeId(graphNodeId, instancePath, registry),
				mapped?.path ?? path,
			);
		};
		return symbol({
			...context,
			graph: {
				...marklessInstanceScopedGraph(graph, instancePath),
				read,
			},
			// A subtree-scoped element() handle is one element per rendered widget,
			// so it resolves against this instance the way this instance's graph
			// nodes do.
			getElementHandle: marklessInstanceScopedElementHandle(
				context.getElementHandle,
				instancePath,
				context.graph,
			),
			...(context.read ? { read } : {}),
		});
	};
	return marklessMarkComposedSymbol(composed);
}

export function marklessCsrRemapChildGraph(
	record: ComposeGraphRead,
	graphProps: ComposeGraphProps,
	instancePath = '',
	registry?: MarklessWidgetRegistry,
): ComposeGraphRead | null {
	const propName = marklessCompositionPropName(record.graphNodeId, record.path);
	if (propName === null)
		return instancePath
			? {
					...record,
					graphNodeId: marklessComposedGraphNodeId(
						record.graphNodeId,
						instancePath,
						registry,
					),
				}
			: record;
	const binding = marklessCompositionGraphProp(graphProps, propName);
	const liveRoute = marklessLiveBoundGraphRoute(binding);
	return liveRoute
		? {
				graphNodeId: liveRoute.graphNodeId,
				path: [
					...liveRoute.path,
					...record.path.slice(+(record.graphNodeId === 'prop:props')),
				],
			}
		: null;
}

// Sync policy conditions read the graph by id, so a composed child's policy
// travels the same route its other reads do.
export function marklessComposedSyncPolicy<T>(
	policy: T,
	graphProps: ComposeGraphProps,
	instancePath: string,
): T {
	if (!policy || typeof policy !== 'object' || !(instancePath || graphProps?.length))
		return policy;
	const condition = policy as Partial<ComposeGraphRead> & { readonly type?: string };
	if (condition.type === 'graph-truthy') {
		const read = { path: [], ...condition } as ComposeGraphRead;
		const name = marklessCompositionPropName(read.graphNodeId, read.path);
		// No payload carries a function, and a prop with no live source is read from the child's own stored props.
		return (
			graphProps?.some((prop) => prop.name === name && prop.kind === 'callback')
				? { type: 'constant-truthy', value: !('equals' in condition) }
				: {
						...read,
						graphNodeId: marklessComposedGraphNodeId(read.graphNodeId, instancePath),
						...marklessCsrRemapChildGraph(read, graphProps, instancePath),
					}
		) as T;
	}
	if (Array.isArray(policy))
		return policy.map((item) =>
			marklessComposedSyncPolicy(item, graphProps, instancePath),
		) as T;
	return Object.fromEntries(
		Object.entries(policy as Record<string, unknown>).map(([key, value]) => [
			key,
			marklessComposedSyncPolicy(value, graphProps, instancePath),
		]),
	) as T;
}

export function marklessCsrChildReadIsStatic(
	record: ComposeGraphRead,
	graphProps: ComposeGraphProps,
) {
	const propName = marklessCompositionPropName(record.graphNodeId, record.path);
	if (propName === null) return false;
	const binding = (graphProps ?? []).find((prop) => prop.name === propName);
	// A name the route table never lists was never passed, so the child read a
	// static undefined and rendered its final answer with it.
	if (!binding) return true;
	return binding.kind !== undefined && binding.kind !== 'graph-reference';
}

/** A child's event whose handler is its own prop takes the cancel the parent passed in that prop, or relays it on when the parent passed its own prop. */
export function marklessRelayedPolicy<T extends { readonly relayedProp?: unknown; readonly syncPolicy?: unknown }>(
	event: T,
	graphProps: ComposeGraphProps,
): T {
	const { relayedProp, ...rest } = event;
	const route = graphProps?.find((prop) => prop.name === relayedProp);
	if (!route) return (relayedProp ? rest : event) as T;
	if (route.kind === 'callback')
		return (route.syncPolicy && !event.syncPolicy ? { ...rest, syncPolicy: route.syncPolicy } : rest) as T;
	const passedOn =
		route.graphNodeId && (route.path?.length ?? 0) <= +(route.graphNodeId === 'prop:props')
			? marklessCompositionPropName(route.graphNodeId, route.path ?? [])
			: null;
	return (passedOn ? { ...rest, relayedProp: passedOn } : rest) as T;
}

function marklessCompositionPropName(
	graphNodeId: string,
	path: ReadonlyArray<string>,
): string | null {
	return graphNodeId === 'prop:props'
		? path[0]
		: graphNodeId.startsWith('prop:')
			? graphNodeId.slice('prop:'.length)
			: null;
}

function marklessCompositionGraphProp(graphProps: ComposeGraphProps, propName: string) {
	const binding = (graphProps ?? []).find((prop) => prop.name === propName);
	return binding?.kind === undefined || binding.kind === 'graph-reference' ? binding : null;
}

export function marklessCsrRemapChildKeyedRepeat(
	repeat: ComposeKeyedRepeat,
	graphProps: ComposeGraphProps,
	hostPrefix = '',
	instancePath = '',
): ComposeMappedKeyedRepeat | null {
	const graphNodeId = repeat.collectionGraphNodeId;
	if (!graphNodeId) return null;
	const propName = marklessCompositionPropName(graphNodeId, repeat.collectionPath);
	let mapped: ComposeGraphRead | null;
	// A static prop never moves, but its rows still resume against it: the child's own seeded prop cell holds it.
	if (propName === null || marklessCompositionGraphProp(graphProps, propName) === null)
		mapped = {
			graphNodeId: marklessComposedGraphNodeId(graphNodeId, instancePath),
			path: repeat.collectionPath,
		};
	else {
		mapped = marklessCsrRemapChildGraph(
			{ graphNodeId, path: repeat.collectionPath },
			graphProps,
			instancePath,
		);
		if (!mapped) throw new Error('MARKLESS_COMPOSED_READ_UNMAPPED: ' + hostPrefix + repeat.id);
	}
	// The repeat's OWN path, not the collection's: a `@for` reading a page-level
	// cell from inside two composed panels has one collection and two renderings,
	// and only this tells the two apart.
	const composedInstancePath = instancePath + (repeat.instancePath ?? '');
	const withPath = {
		...mapped,
		...(composedInstancePath && { instancePath: composedInstancePath }),
		...(repeat.rowElementHandles && {
			rowElementHandles: repeat.rowElementHandles.map((handle) => ({
				...handle,
				handleId: marklessWidgetHandleId(handle.handleId, instancePath),
			})),
		}),
		// A prop with no live route is read from the cell of the component that holds the list, so the arm always stands.
		...(repeat.emptyArm && {
			emptyArm: composedRowTemplate(repeat.emptyArm as ComposeRowTemplate, graphProps, undefined, instancePath) as ComposeEmptyArm,
		}),
	};
	// A row's outside read is a graph node id like the collection's, so it takes
	// the same qualification or the mint reads a node the live graph never holds.
	if (!repeat.rowTemplate) return withPath;
	// The row reader reads a prop under the child's own id, so each routed one names
	// the parent node it follows; a deeper level's routes follow this level onward.
	const routes = new Map<string, ComposeGraphRead>();
	const inner = repeat.propRoutes;
	const rowTemplate = composedRowTemplate(
		repeat.rowTemplate,
		graphProps,
		hostPrefix + repeat.id,
		instancePath,
		inner ? undefined : routes,
	);
	for (const route of inner ?? []) {
		const mapped = marklessCsrRemapChildGraph(route, graphProps, instancePath);
		if (mapped && !routes.has(route.name)) routes.set(route.name, mapped);
	}
	const propRoutes = [...routes].map(([name, read]) => ({
		name,
		graphNodeId: read.graphNodeId,
		path: read.path,
	}));
	return {
		...withPath,
		rowTemplate,
		// An inner route that ends at a constant is replaced by none: the caller spreads this over the child's record.
		...(rowTemplate && (inner || propRoutes.length > 0) && { propRoutes }),
	};
}

// One unqualifiable slot drops the WHOLE template: a slot cannot be dropped
// alone, because the mint would then write nothing where the server wrote a
// value, and a repeat keeping its served rows is what it did before templates.
function composedRowTemplate(
	rowTemplate: ComposeRowTemplate,
	graphProps: ComposeGraphProps,
	/** Absent for an @empty arm, which is never dropped. */
	repeatId: string | undefined,
	instancePath: string,
	routes?: Map<string, ComposeGraphRead>,
): ComposeRowTemplate | undefined {
	let dropped: string | null | undefined;
	const remap = <S extends RowTemplateSlot>(slot: S): S => {
		// An unpassed or constant prop never moves, so the value the child's own prop cell serves stands; one that holds the row's item follows it there.
		const route = (read: ComposeGraphRead, stands?: true): ComposeGraphRead | undefined => {
			const mapped = marklessCsrRemapChildGraph(read, graphProps, instancePath);
			if (mapped) return mapped;
			const name = marklessCompositionPropName(read.graphNodeId, read.path);
			const prop = graphProps?.find((each) => each.name === name);
			if (!prop?.rowItem) {
				if (prop?.kind === 'opaque' || prop?.kind === 'projection') dropped = name;
				if (!stands) return;
			}
			return { ...read, graphNodeId: marklessComposedGraphNodeId(read.graphNodeId, instancePath) };
		};
		if ('source' in slot && slot.reads)
			return {
				...slot,
				reads: slot.reads.flatMap((read) => {
					const name = marklessCompositionPropName(read.graphNodeId, read.path);
					// The row's reader adds the member it reads to the prop's own route.
					const prop = route({ ...read, path: read.path.slice(0, +(read.graphNodeId === 'prop:props')) });
					if (prop && name != null) routes?.set(name, prop);
					return route(read) ?? [];
				}),
			};
		if (!('graphNodeId' in slot)) return slot;
		const read = route({ graphNodeId: slot.graphNodeId, path: slot.graphPath }, true);
		return { ...slot, graphNodeId: read!.graphNodeId, graphPath: read!.path };
	};
	const remapSlots = <T extends Pick<ComposeRowTemplate, 'textSlots' | 'attributeSlots'>>(
		owner: T,
	): T => ({
		...owner,
		...(owner.textSlots && { textSlots: owner.textSlots.map(remap) }),
		...(owner.attributeSlots && { attributeSlots: owner.attributeSlots.map(remap) }),
	});
	const composed = {
		...remapSlots(rowTemplate),
		...((typeof __MARKLESS_ROW_PROP_VALUES__ === 'undefined' || __MARKLESS_ROW_PROP_VALUES__) &&
			rowTemplate.propSlots && { propSlots: rowTemplate.propSlots.map(remap) }),
		...(rowTemplate.branchSlots && {
			branchSlots: rowTemplate.branchSlots.map((branch) => ({
				...remap(branch),
				arms: branch.arms.map(remapSlots),
			})),
		}),
	};
	if (dropped && repeatId !== undefined) {
		console.warn(`markless: ${repeatId} drops its row template - it reads prop ${dropped}`);
		return undefined;
	}
	return composed;
}

// A class or a title that reads the children is no place for their text, and a write with a prefix owns all the text of a <title>.
function showsChildren(target: ComposeDomUpdate['target']): boolean {
	return target?.kind === 'text' && !('prefix' in target) && !('trueValue' in target);
}

export function marklessCsrRemapChildDomUpdate(
	update: ComposeDomUpdate,
	graphProps: ComposeGraphProps,
	hostPrefix = '',
	instancePath = '',
	keepsCells = false,
): ComposeGraphText | ReadonlyArray<ComposeGraphText> | null {
	const propName = marklessCompositionPropName(update.graphNodeId, update.path);
	if (propName === null)
		return instancePath
			? {
					...update,
					graphNodeId: marklessComposedGraphNodeId(update.graphNodeId, instancePath),
				}
			: update;
	const binding = marklessCompositionGraphProp(graphProps, propName);
	// A row's item has no route up; the kept row writes it into the child's own prop cell.
	if (
		binding === null &&
		keepsCells &&
		instancePath &&
		graphProps!.find((prop) => prop.name === propName)?.rowItem === true
	)
		return { ...update, graphNodeId: marklessComposedGraphNodeId(update.graphNodeId, instancePath) };
	if (binding === null) {
		// Where the child shows its children as text, each text of mixed children is written there by the page that has it.
		const texts = graphProps!.find((prop) => prop.name === propName)!.texts;
		return texts && update.path.length === +(update.graphNodeId === 'prop:props')
			? texts.filter((text) => !text.target || showsChildren(update.target))
			: null;
	}
	// The route table lists every prop written at the invocation site, so a name
	// missing from it was never passed (or came through a static spread): the
	// child already rendered its final value and there is nothing live to wire.
	// Projected children reach the same conclusion by a different road.
	if (!binding) return null;
	const mapped = marklessCsrRemapChildGraph(update, graphProps);
	if (mapped) return mapped;

	const targetName = update.target?.name ? `:${update.target.name}` : '';
	const recordId = `dom-update:${update.hostNodeId}:${update.target?.kind ?? 'unknown'}${targetName}`;
	const hostNodeId = hostPrefix + update.hostNodeId;
	const symbolId = update.symbolId ?? '<missing>';
	throw Object.assign(
		new Error(
			`MARKLESS_COMPOSED_DOM_UPDATE_UNMAPPED: DOM update "${recordId}" on host "${hostNodeId}" with symbol "${symbolId}" reads prop "${propName}", but composition found no route.`,
		),
		{ code: 'MARKLESS_COMPOSED_DOM_UPDATE_UNMAPPED', recordId, hostNodeId, symbolId, propName },
	);
}
