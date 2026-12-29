import {
	protocolBoundSymbolPrefix,
	protocolInstanceSegment,
	protocolProjectionSegment,
} from '@markless/serializer';
import type {
	ArtifactChildMaterialization,
	BoundSymbolResolverArtifact,
	BoundSymbolResolverRow,
	CaptureAnalysisArtifact,
	ExtractedCaptureSymbol,
	SemanticComponent,
	SemanticComponentEdge,
} from './artifacts.ts';

export const COMPONENT_EDGE_ID_PREFIX = 'component-edge:';

/** Every component edge of one module, keyed by edge id, spelling its module-root instance path. */
export type ComponentEdgeInstancePaths = ReadonlyMap<string, string>;

// Edge ids are numbered by the module that declares them; the list position is
// the same number, and answers for any id the compiler did not mint itself.
function componentEdgeIndex(
	edge: SemanticComponentEdge,
	edges: ReadonlyArray<SemanticComponentEdge>,
): number {
	const index = Number(edge.id.slice(COMPONENT_EDGE_ID_PREFIX.length));
	return Number.isInteger(index) ? index : edges.indexOf(edge);
}

// A component written inside another component's tag is PROJECTED: the parent
// places it into that component's children, so its instance lives under the
// component it was projected into. The projected segment kind keeps it disjoint
// from that component's own edges, which are numbered in the child module.
function projectionParentId(
	edge: SemanticComponentEdge,
	edges: ReadonlyArray<SemanticComponentEdge>,
): string | undefined {
	const span = edge.sourceSpan;
	if (!span) return undefined;
	let parent: SemanticComponentEdge | undefined;
	for (const candidate of edges) {
		const candidateSpan = candidate.sourceSpan;
		if (candidate.id === edge.id || !candidateSpan) continue;
		if (candidateSpan.start >= span.start || candidateSpan.end <= span.end) continue;
		if (!parent || candidateSpan.start > parent.sourceSpan!.start) parent = candidate;
	}
	return parent?.id;
}

/**
 * The instance path each component edge of a module contributes, outermost
 * segment first. Every edge contributes one segment; a projected edge is
 * additionally prefixed with the path of the component it was projected into.
 */
export function componentEdgeInstancePaths(
	edges: ReadonlyArray<SemanticComponentEdge>,
): ComponentEdgeInstancePaths {
	const paths = new Map<string, string>();
	const resolve = (edge: SemanticComponentEdge, seen: ReadonlySet<string>): string => {
		const cached = paths.get(edge.id);
		if (cached !== undefined) return cached;
		const parentId = seen.has(edge.id) ? undefined : projectionParentId(edge, edges);
		const parent = parentId ? edges.find((candidate) => candidate.id === parentId) : undefined;
		const path = parent
			? resolve(parent, new Set(seen).add(edge.id)) +
				protocolProjectionSegment(componentEdgeIndex(edge, edges))
			: protocolInstanceSegment(componentEdgeIndex(edge, edges));
		paths.set(edge.id, path);
		return path;
	};
	for (const edge of edges) resolve(edge, new Set());
	return paths;
}

// A projection parent always sits in the same component template as the edge it
// encloses, so any edge list that keeps a whole template together answers the
// same paths. Cached per list so repeated emission stays linear.
const pathsByEdgeList = new WeakMap<object, ComponentEdgeInstancePaths>();

function instancePathsFor(edges: ReadonlyArray<SemanticComponentEdge>): ComponentEdgeInstancePaths {
	const cached = pathsByEdgeList.get(edges);
	if (cached) return cached;
	const paths = componentEdgeInstancePaths(edges);
	pathsByEdgeList.set(edges, paths);
	return paths;
}

// A composed child's instance path, as the module that composes it spells it.
// Same-module children carry it too: their symbols route back to the composing
// module's own resolver after the prefix is stripped.
export function componentEdgeInstanceSegment(
	edge: SemanticComponentEdge | undefined,
	edges: ReadonlyArray<SemanticComponentEdge>,
): string {
	if (!edge) return '';
	return (
		instancePathsFor(edges).get(edge.id) ??
		protocolInstanceSegment(componentEdgeIndex(edge, edges))
	);
}

/** The same-module edge chains that place a component, each from a component nothing else in the module places; a cycle is walked once. */
export function componentPlacementChains(
	componentName: string,
	edges: ReadonlyArray<SemanticComponentEdge>,
	parentsOnChain: ReadonlySet<string> = new Set(),
): ReadonlyArray<ReadonlyArray<SemanticComponentEdge>> {
	return edges.flatMap((edge) => {
		if (
			edge.importSource ||
			edge.childComponentName !== componentName ||
			parentsOnChain.has(edge.parentComponentName)
		)
			return [];
		const above = componentPlacementChains(
			edge.parentComponentName,
			edges,
			new Set(parentsOnChain).add(edge.parentComponentName),
		);
		return above.length > 0 ? above.map((chain) => [...chain, edge]) : [[edge]];
	});
}

/** Whether another file can enter a component's same-module chains partway: the component, or one above it, is both placed here and exported. */
export function entersPlacementPartway(
	componentName: string,
	graph: {
		readonly components: ReadonlyArray<SemanticComponent>;
		readonly componentEdges: ReadonlyArray<SemanticComponentEdge>;
	},
): boolean {
	const exported = new Set(
		graph.components.flatMap((component) =>
			component.exportName !== undefined || component.otherExportNames ? [component.name] : [],
		),
	);
	return componentPlacementChains(componentName, graph.componentEdges).some((chain) =>
		chain.some((edge) => exported.has(edge.childComponentName)),
	);
}

// The path of a component-edge chain, outermost segment first. Each edge
// contributes the path its OWN module spells, so the chain concatenates across
// module boundaries exactly as composition does at render time.
export function componentEdgeInstancePath(
	chain: ReadonlyArray<SemanticComponentEdge>,
	edges: ReadonlyArray<SemanticComponentEdge>,
): string {
	return chain.map((edge) => componentEdgeInstanceSegment(edge, edges)).join('');
}

/**
 * The component reaches itself through same-module edges: direct
 * self-composition and mutual cycles alike.
 */
export function composesItself(
	componentName: string,
	edges: ReadonlyArray<SemanticComponentEdge>,
): boolean {
	const seen = new Set<string>();
	const pending = [componentName];
	while (pending.length > 0) {
		const current = pending.pop();
		if (current === undefined || seen.has(current)) continue;
		seen.add(current);
		for (const candidate of edges) {
			if (candidate.importSource || candidate.parentComponentName !== current) continue;
			if (candidate.childComponentName === componentName) return true;
			pending.push(candidate.childComponentName);
		}
	}
	return false;
}

/**
 * Every chain of this module's edges that renders down to `edge`: from each component
 * nothing here places, from each exported component, which an importer renders
 * as its own entry and so names its instances from itself down, and from each component
 * that renders itself, whose levels no chain from outside it can count.
 */
export function componentEdgePathsEndingAt(
	edge: SemanticComponentEdge,
	graph: {
		readonly components: ReadonlyArray<SemanticComponent>;
		readonly componentEdges: ReadonlyArray<SemanticComponentEdge>;
	},
	parentsOnPath: ReadonlySet<string> = new Set(),
): ReadonlyArray<ReadonlyArray<SemanticComponentEdge>> {
	if (composesItself(edge.parentComponentName, graph.componentEdges)) return [[edge]];
	const parents = new Set(parentsOnPath).add(edge.parentComponentName);
	const incoming = graph.componentEdges.filter(
		(candidate) =>
			candidate.childComponentName === edge.parentComponentName &&
			!parents.has(candidate.parentComponentName),
	);
	if (incoming.length === 0) return [[edge]];
	const placed = incoming.flatMap((parent) =>
		componentEdgePathsEndingAt(parent, graph, parents).map((path) => [...path, edge]),
	);
	const entry = graph.components.some(
		(component) => component.name === edge.parentComponentName && component.exportName !== undefined,
	);
	return entry ? [[edge], ...placed] : placed;
}

/**
 * One symbol route: the instance prefix a child's symbol ids carry, and where
 * they are answered. A route either names the child module to import, or is a
 * `self` route whose symbols this module emitted itself.
 */
export type ComponentEdgeSymbolRoute = {
	readonly prefix: string;
	readonly componentEdgeId: string;
	/** The child's own symbol ids this edge binds, to the bound row that carries the edge's captures. */
	readonly boundSymbols?: Readonly<Record<string, string>>;
	/** The bound ids the child answers for a callback this module hands it to forward, to this module's row. */
	readonly forwardedSymbols?: Readonly<Record<string, string>>;
} & ({ readonly importSource: string; readonly selfRecursive?: true } | { readonly self: true });

// Whether a same-module edge sits on a cycle: the component it places reaches
// the component that placed it again through same-module edges. Rendering walks
// that cycle once per level, so ids under such an edge carry one segment per
// LEVEL and the count is a render-time answer.
function onSameModuleCycle(
	edge: SemanticComponentEdge,
	edges: ReadonlyArray<SemanticComponentEdge>,
): boolean {
	const target = edge.parentComponentName;
	if (target === undefined) return false;
	const seen = new Set<string>();
	const pending = [edge.childComponentName];
	while (pending.length > 0) {
		const componentName = pending.pop()!;
		if (componentName === target) return true;
		if (seen.has(componentName)) continue;
		seen.add(componentName);
		for (const candidate of edges)
			if (!candidate.importSource && candidate.parentComponentName === componentName)
				pending.push(candidate.childComponentName);
	}
	return false;
}

// The specifier a module names itself by, so a route emitted into it can re-enter
// its own symbol surface.
function selfImportSource(edge: SemanticComponentEdge): string | undefined {
	const filename = edge.sourceSpan?.filename;
	const base = filename?.split(/[\\/]/).pop();
	return base ? `./${base}` : undefined;
}

// One symbol route per composed component edge, keyed by the FULL instance path
// the compiler spelled for that edge. A projected child nests under the
// component it was projected into (`c0:p1:`), so its route must be tried before
// that component's own (`c0:`) — hence longest prefix first.
export function componentEdgeSymbolRoutes(
	compiled: {
		readonly semanticGraph: { readonly componentEdges: ReadonlyArray<SemanticComponentEdge> };
		readonly boundSymbolResolver: Pick<
			BoundSymbolResolverArtifact,
			'componentEdgeInstancePaths'
		>;
		readonly captureAnalysis?: Pick<
			CaptureAnalysisArtifact,
			'boundResolverRows' | 'extractedSymbols'
		>;
	},
	artifactChildMaterializations:
		| Readonly<Record<string, ArtifactChildMaterialization>>
		| undefined,
): ComponentEdgeSymbolRoute[] {
	const instancePaths = new Map(
		(compiled.boundSymbolResolver.componentEdgeInstancePaths ?? []).map((entry) => [
			entry.componentEdgeId,
			entry.instancePath,
		]),
	);
	const { componentEdges } = compiled.semanticGraph;
	const boundByEdge = edgeBoundSymbols(compiled.captureAnalysis, componentEdges);
	const forwardedByEdge = edgeForwardedSymbols(compiled.captureAnalysis, componentEdges);
	const boundByInstance = instanceBoundSymbols(compiled.captureAnalysis, boundByEdge);
	return compiled.semanticGraph.componentEdges
		.flatMap((edge, index): ComponentEdgeSymbolRoute[] => {
			if (artifactChildMaterializations?.[edge.id]) return [];
			const prefix = instancePaths.get(edge.id) ?? protocolInstanceSegment(index);
			const boundSymbols = boundByEdge.get(edge.id);
			const bound = boundSymbols ? { boundSymbols } : {};
			// Another placement of this edge's parent binds its own rows, so its full instance path gets a route of its own.
			const instanceRoutes = (boundByInstance.get(edge.id) ?? []).flatMap(
				({ path, boundSymbols: instanceSymbols }): ComponentEdgeSymbolRoute[] => {
					const segments = path.map((edgeId) => instancePaths.get(edgeId));
					if (segments.some((segment) => segment === undefined)) return [];
					const instancePrefix = segments.join('');
					return [
						edge.importSource
							? {
									prefix: instancePrefix,
									importSource: edge.importSource,
									componentEdgeId: edge.id,
									boundSymbols: instanceSymbols,
								}
							: {
									prefix: instancePrefix,
									self: true,
									componentEdgeId: edge.id,
									boundSymbols: instanceSymbols,
								},
					];
				},
			);
			// A same-module child's symbols were emitted by THIS module, so its
			// route strips the instance path and answers from the page's own
			// resolver. It never names an import, so it never reaches the
			// manifest's import resolution.
			if (edge.importSource) {
				const forwardedSymbols = forwardedByEdge.get(edge.id);
				return [
					...instanceRoutes,
					{
						prefix,
						importSource: edge.importSource,
						componentEdgeId: edge.id,
						...bound,
						...(forwardedSymbols ? { forwardedSymbols } : {}),
					},
				];
			}
			// A cyclic same-module edge is entered once per rendered level, so what
			// is left after one strip may carry more of the same segments. Naming
			// this module itself re-enters this route table instead of dropping to
			// the local resolver after exactly one strip.
			const selfSource = onSameModuleCycle(edge, compiled.semanticGraph.componentEdges)
				? selfImportSource(edge)
				: undefined;
			return [
				selfSource
					? {
							prefix,
							importSource: selfSource,
							selfRecursive: true,
							componentEdgeId: edge.id,
						}
					: { prefix, self: true, componentEdgeId: edge.id, ...bound },
				...(selfSource ? [] : instanceRoutes),
			];
		})
		.sort((left, right) => right.prefix.length - left.prefix.length);
}

/** The child's own symbol id a bound row binds through its last edge; a forwarded claim spells a grandchild's id instead. */
export function boundRowChildSymbolId(
	row: Pick<BoundSymbolResolverRow, 'baseSymbolId' | 'loaderSymbolId'>,
	extractedSymbols: ReadonlyArray<ExtractedCaptureSymbol>,
): { readonly symbolId: string; readonly forwarded: boolean } | undefined {
	if (!row.loaderSymbolId) return { symbolId: row.baseSymbolId, forwarded: false };
	const claim = extractedSymbols.find((symbol) => symbol.loaderSymbolId === row.loaderSymbolId);
	return claim ? { symbolId: claim.symbolId, forwarded: claim.forwarded === true } : undefined;
}

function edgeBoundSymbols(
	captureAnalysis:
		| Pick<CaptureAnalysisArtifact, 'boundResolverRows' | 'extractedSymbols'>
		| undefined,
	componentEdges: ReadonlyArray<SemanticComponentEdge>,
): ReadonlyMap<string, Readonly<Record<string, string>>> {
	const byEdge = new Map<string, Record<string, string>>();
	for (const entry of componentEdgeBoundSymbolEntries(captureAnalysis, componentEdges)) {
		if (entry.via !== 'own' || entry.forwarded) continue;
		byEdge.set(entry.edgeId, { ...byEdge.get(entry.edgeId), [entry.key]: entry.rowId });
	}
	return byEdge;
}

function edgeForwardedSymbols(
	captureAnalysis:
		| Pick<CaptureAnalysisArtifact, 'boundResolverRows' | 'extractedSymbols'>
		| undefined,
	componentEdges: ReadonlyArray<SemanticComponentEdge>,
): ReadonlyMap<string, Readonly<Record<string, string>>> {
	const byEdge = new Map<string, Record<string, string>>();
	for (const entry of componentEdgeBoundSymbolEntries(captureAnalysis, componentEdges)) {
		if (entry.via !== 'own' || !entry.forwarded) continue;
		byEdge.set(entry.edgeId, { ...byEdge.get(entry.edgeId), [entry.key]: entry.rowId });
	}
	return byEdge;
}

// The rows each full edge path binds, kept only where they differ from the row its last edge binds for every instance.
function instanceBoundSymbols(
	captureAnalysis:
		| Pick<CaptureAnalysisArtifact, 'boundResolverRows' | 'extractedSymbols'>
		| undefined,
	boundByEdge: ReadonlyMap<string, Readonly<Record<string, string>>>,
): ReadonlyMap<
	string,
	ReadonlyArray<{
		readonly path: ReadonlyArray<string>;
		readonly boundSymbols: Record<string, string>;
	}>
> {
	const byPath = new Map<
		string,
		{
			edgeId: string;
			path: ReadonlyArray<string>;
			boundSymbols: Record<string, string>;
			differs: boolean;
		}
	>();
	for (const row of captureAnalysis?.boundResolverRows ?? []) {
		const path = row.componentEdgePath;
		const child = boundRowChildSymbolId(row, captureAnalysis!.extractedSymbols);
		if (!child || child.forwarded || path.length < 2) continue;
		const edgeId = path[path.length - 1]!;
		const key = JSON.stringify(path);
		const entry = byPath.get(key) ?? { edgeId, path, boundSymbols: {}, differs: false };
		entry.boundSymbols[child.symbolId] = row.id;
		if (boundByEdge.get(edgeId)?.[child.symbolId] !== row.id) entry.differs = true;
		byPath.set(key, entry);
	}
	const byEdge = new Map<
		string,
		Array<{ path: ReadonlyArray<string>; boundSymbols: Record<string, string> }>
	>();
	for (const { edgeId, path, boundSymbols, differs } of byPath.values())
		if (differs) byEdge.set(edgeId, [...(byEdge.get(edgeId) ?? []), { path, boundSymbols }]);
	return byEdge;
}

type ChildBoundRow = {
	readonly row: BoundSymbolResolverRow;
	readonly child: { readonly symbolId: string; readonly forwarded: boolean };
};

function childBoundRows(
	captureAnalysis: Pick<CaptureAnalysisArtifact, 'boundResolverRows' | 'extractedSymbols'>,
): ReadonlyArray<ChildBoundRow> {
	return (captureAnalysis.boundResolverRows ?? []).flatMap((row) => {
		const child = boundRowChildSymbolId(row, captureAnalysis.extractedSymbols);
		return child ? [{ row, child }] : [];
	});
}

const suffixKey = (symbolId: string, path: ReadonlyArray<string>) => JSON.stringify([symbolId, ...path]);

function pathRepresentatives(rows: ReadonlyArray<ChildBoundRow>): ReadonlyMap<string, string> {
	const representatives = new Map<string, string>();
	for (const { row, child } of rows)
		for (let at = 0; at < row.componentEdgePath.length; at++) {
			const key = suffixKey(child.symbolId, row.componentEdgePath.slice(at));
			if (!representatives.has(key)) representatives.set(key, row.id);
		}
	return representatives;
}

/** The row that stands for a child symbol under a path of edges; each edge above that path binds it on. */
export function placedBoundSymbolIds(
	captureAnalysis:
		| Pick<CaptureAnalysisArtifact, 'boundResolverRows' | 'extractedSymbols'>
		| undefined,
): (symbolId: string, componentEdgePath: ReadonlyArray<string>) => string | undefined {
	const representatives = captureAnalysis && pathRepresentatives(childBoundRows(captureAnalysis));
	return (symbolId, componentEdgePath) =>
		componentEdgePath.length > 0
			? representatives?.get(suffixKey(symbolId, componentEdgePath))
			: undefined;
}

// An edge's table serves every instance under it, so an outer edge keys by the exact id its inner edge hands up, never by the symbol's base.
export function componentEdgeBoundSymbolEntries(
	captureAnalysis:
		| Pick<CaptureAnalysisArtifact, 'boundResolverRows' | 'extractedSymbols'>
		| undefined,
	componentEdges: ReadonlyArray<SemanticComponentEdge>,
): ReadonlyArray<{
	readonly edgeId: string;
	readonly key: string;
	readonly rowId: string;
	readonly via: 'own' | 'inner' | 'base';
	readonly forwarded?: true;
}> {
	if (!captureAnalysis) return [];
	const rows = childBoundRows(captureAnalysis);
	const representatives = pathRepresentatives(rows);
	const entries: Array<{
		edgeId: string;
		key: string;
		rowId: string;
		via: 'own' | 'inner' | 'base';
		forwarded?: true;
	}> = [];
	const baseRows = new Map<string, Set<string>>();
	const innerByBase = new Map<string, Map<string, string>>();
	for (const { row, child } of rows) {
		const path = row.componentEdgePath;
		path.forEach((edgeId, at) => {
			const rowId = representatives.get(suffixKey(child.symbolId, path.slice(at)))!;
			const base = `${edgeId}\n${protocolBoundSymbolPrefix(child.symbolId)}`;
			if (at < path.length - 1) {
				const inner = representatives.get(suffixKey(child.symbolId, path.slice(at + 1)))!;
				innerByBase.set(base, (innerByBase.get(base) ?? new Map()).set(inner, rowId));
				baseRows.set(base, (baseRows.get(base) ?? new Set()).add(rowId));
				return;
			}
			entries.push({
				edgeId,
				key: child.symbolId,
				rowId,
				via: 'own',
				...(child.forwarded && { forwarded: true as const }),
			});
			// A forwarded claim reaches this edge as the bound id its child composed, never as the child's own id.
			if (child.forwarded) baseRows.set(base, (baseRows.get(base) ?? new Set()).add(rowId));
		});
	}
	// Another module's symbol can spell the same id, so an inner id this edge binds no row for must not find one through the base.
	const edgesById = new Map(componentEdges.map((edge) => [edge.id, edge]));
	const rowsByKey = new Map<string, ChildBoundRow[]>();
	for (const each of rows) {
		const key = protocolBoundSymbolPrefix(each.child.symbolId);
		const known = rowsByKey.get(key);
		if (known) known.push(each);
		else rowsByKey.set(key, [each]);
	}
	const handsUpUnbound = (edgeId: string, key: string, base: string) => {
		const composer = edgesById.get(edgeId)?.childComponentName;
		return (rowsByKey.get(key) ?? []).some(({ row, child }) =>
			row.componentEdgePath.some(
				(innerId, at) =>
					edgesById.get(innerId)?.parentComponentName === composer &&
					!innerByBase.get(base)?.has(representatives.get(suffixKey(child.symbolId, row.componentEdgePath.slice(at)))!),
			),
		);
	};
	// One row behind a base answers every inner id; only several need the exact id each inner edge hands up.
	for (const [base, rowIds] of baseRows) {
		const [edgeId, key] = base.split('\n') as [string, string];
		if (rowIds.size === 1 && !handsUpUnbound(edgeId, key, base)) {
			entries.push({ edgeId, key, rowId: [...rowIds][0]!, via: 'base' });
			continue;
		}
		for (const [inner, rowId] of innerByBase.get(base) ?? [])
			entries.push({ edgeId, key: inner, rowId, via: 'inner' });
	}
	return entries;
}

// Only routes that name a CHILD module belong in the manifest: the manifest's
// consumers resolve every entry to an import source, and a self-recursive route
// names the module that already owns the manifest.
export function importedSymbolRoutes(
	routes: ReadonlyArray<{
		readonly prefix: string;
		readonly componentEdgeId?: string;
		readonly importSource?: string;
		readonly selfRecursive?: true;
	}>,
): Array<{
	readonly prefix: string;
	readonly importSource: string;
	readonly componentEdgeId?: string;
}> {
	// An edge reached under several instance paths names its child module once, by its own shortest route.
	const shortest = new Map<string, number>();
	for (const route of routes)
		if (route.componentEdgeId !== undefined)
			shortest.set(
				route.componentEdgeId,
				Math.min(shortest.get(route.componentEdgeId) ?? Infinity, route.prefix.length),
			);
	return routes.flatMap((route) =>
		'importSource' in route &&
		route.importSource !== undefined &&
		!route.selfRecursive &&
		(route.componentEdgeId === undefined ||
			shortest.get(route.componentEdgeId) === route.prefix.length)
			? [{ ...route, importSource: route.importSource }]
			: [],
	);
}

// Where a composed child's elements sit, as its composer's render spells their host ids: the edge's position among its parent component's own edges.
export function componentEdgeHostSegment(
	edge: SemanticComponentEdge,
	edges: ReadonlyArray<SemanticComponentEdge>,
): string {
	return protocolInstanceSegment(
		edges
			.filter((candidate) => candidate.parentComponentName === edge.parentComponentName)
			.findIndex((candidate) => candidate.id === edge.id),
	);
}
