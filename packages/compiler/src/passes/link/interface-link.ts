// Pass `interface-link`: reduces the module interfaces a module imports into
// the linked interface map and the two invalidation keys a linker caches on,
// plus the link-time results that only exist once imported interfaces are
// known. Resolution is an input: the pass never resolves or loads a specifier,
// and virtual module naming stays with the caller that owns the module ids.
import { protocolBoundSymbolBase } from '@markless/serializer';
import { compileTsrxModule } from '../../compile-module.ts';
import { prerenderInterfacesComplete } from './interfaces-complete.ts';
import { outsideArm, type OutsideArm } from './outside-arm.ts';
import {
	componentEdgeSymbolRoutes,
	entersPlacementPartway,
	type ComponentEdgeSymbolRoute,
} from '../../component-edge-instance.ts';
import type {
	CompileTsrxModuleResult,
	LinkedArtifactChild,
	LinkedBoundarySymbol,
	LinkedBoundarySymbolsInput,
	LinkedInterfaceClaim,
	LinkedInterfaceImport,
	LinkedInterfacesArtifact,
	LinkedInterfacesInput,
	LinkedCompiledOutputs,
	ModuleGraphInterfaceArtifact,
	ModuleLinkArtifact,
} from '../../artifacts.ts';

export const INTERFACE_LINK_PASS_ID = 'interface-link';

// A cache-key decision over two compilations of one module: everything a
// consumer links against is unchanged and only the emitted render data moved.
// The caller keeps its cached link and republishes the render data instead of
// invalidating every module the link generated.
export function linkedRenderDataOnlyChange(
	previous: LinkedCompiledOutputs,
	next: LinkedCompiledOutputs,
): boolean {
	if (previous.interfaceHash !== next.interfaceHash || previous.code !== next.code) return false;
	if (JSON.stringify(previous.moduleImports) !== JSON.stringify(next.moduleImports)) return false;
	const withoutRenderData = (result: LinkedCompiledOutputs) =>
		result.virtualModules.filter((module) => module.type !== 'render-data');
	if (JSON.stringify(withoutRenderData(previous)) !== JSON.stringify(withoutRenderData(next))) {
		return false;
	}
	return JSON.stringify(previous.manifest) === JSON.stringify(next.manifest);
}

export function computeLinkedInterfaces(input: LinkedInterfacesInput): LinkedInterfacesArtifact {
	return {
		passId: INTERFACE_LINK_PASS_ID,
		interfaces: linkedInterfaceMap(input.imports),
		signature: interfaceHashSignature(input.imports),
		claimSignature: symbolClaimSignature(input.claims),
	};
}

// Keyed by the specifier the importer wrote, so a specifier whose interface
// arrives through another module (a barrel re-export) is one more resolved
// entry here, not a different key shape.
function linkedInterfaceMap(
	imports: ReadonlyArray<LinkedInterfaceImport>,
): Readonly<Record<string, ModuleGraphInterfaceArtifact>> {
	return Object.fromEntries(
		imports.flatMap((imported) =>
			imported.moduleInterface
				? ([[imported.specifier, imported.moduleInterface] as const] as const)
				: [],
		),
	);
}

// The key is over the resolved interface set — specifier, the source it
// resolved to, and that source's interface hash — so a module whose interface
// changed invalidates every importer of it, and a re-resolution to a different
// source does too.
function interfaceHashSignature(imports: ReadonlyArray<LinkedInterfaceImport>): string {
	return imports
		.map((imported) =>
			[imported.specifier, imported.source, imported.interfaceHash ?? 'missing']
				.map(encodeURIComponent)
				.join(':'),
		)
		.sort()
		.join('|');
}

// Cache key: every claim per source, merged and ordered, so a diverging later claim moves it.
function symbolClaimSignature(claims: ReadonlyArray<LinkedInterfaceClaim>): string {
	const rowsBySource = new Map<string, Set<string>>();
	for (const claim of claims) {
		const rows = rowsBySource.get(claim.source) ?? new Set<string>();
		for (const symbol of claim.symbols) rows.add(JSON.stringify(symbol));
		rowsBySource.set(claim.source, rows);
	}
	return [...rowsBySource.keys()]
		.sort()
		.map((source) => JSON.stringify([source, [...(rowsBySource.get(source) ?? [])].sort()]))
		.join('|');
}

export async function compileTsrxModuleLinkArtifact(input: {
	readonly filename: string;
	readonly moduleId?: string;
	readonly source: string;
	readonly buildId?: string;
}): Promise<ModuleLinkArtifact> {
	const compiled = await compileTsrxModule({
		filename: input.filename,
		moduleId: input.moduleId,
		source: input.source,
		buildId: input.buildId,
		symbols: [],
	});
	return {
		moduleGraphInterface: compiled.moduleGraphInterface,
		interfaceHash: moduleInterfaceHash(compiled.moduleGraphInterface),
		moduleImports: compiled.semanticGraph.moduleImports,
	};
}

// Every importer of a barrel asks for the same interface object's hash; artifacts never change once built.
const interfaceHashes = new WeakMap<ModuleGraphInterfaceArtifact, string>();

export function moduleInterfaceHash(value: ModuleGraphInterfaceArtifact | undefined): string {
	if (!value) return interfaceHashOf(value);
	let hash = interfaceHashes.get(value);
	if (hash === undefined) interfaceHashes.set(value, (hash = interfaceHashOf(value)));
	return hash;
}

function interfaceHashOf(value: ModuleGraphInterfaceArtifact | undefined): string {
	let hash = 0x811c9dc5;
	const source = JSON.stringify(hashedInterface(value));
	for (let index = 0; index < source.length; index++) {
		hash ^= source.charCodeAt(index);
		hash = Math.imul(hash, 0x01000193);
	}
	return `mgi1-${(hash >>> 0).toString(36)}`;
}

/**
 * The interface as the hash reads it: the component's published arm markup is
 * left out, so an edit inside a child's own markup keeps reusing the parent the
 * way it always has. A parent that inlined that markup into an `@if` flip picks
 * the new markup up when it next compiles. The first-use reach is planner-only
 * build data, so it is left out for the same reason, and so are the lines a
 * nesting warning names.
 */
function hashedInterface(value: ModuleGraphInterfaceArtifact | undefined): unknown {
	if (!value) return null;
	return {
		...value,
		render: {
			...value.render,
			components: value.render.components.map(
				({ armMaterial: _armMaterial, firstUseReach: _firstUseReach, nestingPlaces: _nestingPlaces, ...rest }) => rest,
			),
		},
	};
}

export { prerenderInterfacesComplete };

export function linkedRenderDataBoundarySymbols(
	input: LinkedBoundarySymbolsInput,
): ReadonlyArray<LinkedBoundarySymbol> {
	if (
		!input.clientLink ||
		!input.compiled.publicRenderModule.renderDataModuleSource ||
		!prerenderInterfacesComplete(input.compiled, input.link)
	)
		return [];

	const emittedSymbolIds = new Set(
		input.compiled.symbolModules.modules.map((module) => module.symbolId),
	);
	const plannedSymbols = new Map(
		input.compiled.symbolResolver.symbols.map((symbol) => [symbol.id, symbol]),
	);
	const routes = componentEdgeSymbolRoutes(
		input.compiled,
		input.link.artifactChildMaterializations,
	);

	return [
		...linkedBoundaryUpdateSymbols(input, emittedSymbolIds, plannedSymbols, routes),
		...linkedBranchEscalationSymbols(input, emittedSymbolIds, routes),
	];
}

function linkedBoundaryUpdateSymbols(
	input: LinkedBoundarySymbolsInput,
	emittedSymbolIds: ReadonlySet<string>,
	plannedSymbols: ReadonlyMap<string, { readonly kind: string }>,
	routes: ReadonlyArray<ComponentEdgeSymbolRoute>,
): ReadonlyArray<LinkedBoundarySymbol> {
	return input.compiled.protocolView.asyncBoundaries.flatMap((boundary, index) => {
		const symbolId = boundary.updateSymbolId;
		if (!symbolId || emittedSymbolIds.has(symbolId)) return [];
		const planned = plannedSymbols.get(symbolId);
		if (planned?.kind !== 'async-boundary-update') return [];

		const virtualModuleId = input.symbolModuleId(symbolId);
		const exportName = input.boundaryExportName(index);
		const row = { id: symbolId, chunk: virtualModuleId, exportName };
		const takesOwnerFilePath = ownerEntersPartway(input.compiled, 'boundaries', boundary.id);
		return [
			{
				row,
				...(takesOwnerFilePath && { takesOwnerFilePath }),
				manifest: {
					symbolId,
					kind: 'async-boundary-update' as const,
					exportName,
					virtualModuleId,
				},
				module: {
					id: virtualModuleId,
					type: 'symbol' as const,
					symbolId,
					exportName,
					source: linkedRenderDataBoundarySymbolSource({
						boundaryId: boundary.id,
						exportName,
						renderDataId: input.renderDataId,
						...(input.servedRenderDataId && { servedRenderDataId: input.servedRenderDataId }),
						resolverId: input.resolverId,
						takesOwnerFilePath,
						routes,
					}),
				},
			},
		];
	});
}

function ownerEntersPartway(
	{ publicRenderModule, semanticGraph }: LinkedBoundarySymbolsInput['compiled'],
	kind: 'boundaries' | 'branches',
	id: string,
): boolean {
	const definitions = publicRenderModule.componentDefinitions as ReadonlyArray<{
		readonly name: string;
		readonly boundaries?: ReadonlyArray<{ readonly boundaryId?: string }>;
		readonly branches?: ReadonlyArray<{ readonly branchSiteId?: string }>;
	}>;
	const owner = definitions.find((definition) =>
		kind === 'boundaries'
			? definition.boundaries?.some((boundary) => boundary.boundaryId === id)
			: definition.branches?.some((branch) => branch.branchSiteId === id),
	);
	return owner !== undefined && entersPlacementPartway(owner.name, semanticGraph);
}

/**
 * The escalation symbols for branches whose arms hold a component that has to
 * run. Rebuilding such an arm from compiled markup is impossible, so the flip
 * re-renders the page through the prerender evaluator — which runs the
 * component under its own instance identity — and commits the arm range from
 * what that render produced. A linker that names no branch export fulfills
 * nothing, leaving the symbol-modules refusal in force.
 */
function linkedBranchEscalationSymbols(
	input: LinkedBoundarySymbolsInput,
	emittedSymbolIds: ReadonlySet<string>,
	routes: ReadonlyArray<ComponentEdgeSymbolRoute>,
): ReadonlyArray<LinkedBoundarySymbol> {
	const branchExportName = input.branchExportName;
	if (!branchExportName) return [];
	return (input.compiled.symbolModules.armEscalationCandidates ?? []).flatMap(
		(candidate, index) => {
			if (emittedSymbolIds.has(candidate.symbolId)) return [];
			const virtualModuleId = input.symbolModuleId(candidate.symbolId);
			const exportName = branchExportName(index);
			const takesOwnerFilePath = ownerEntersPartway(input.compiled, 'branches', candidate.branchSiteId);
			return [
				{
					...(takesOwnerFilePath && { takesOwnerFilePath }),
					row: { id: candidate.symbolId, chunk: virtualModuleId, exportName },
					branchSiteId: candidate.branchSiteId,
					manifest: {
						symbolId: candidate.symbolId,
						kind: 'branch-update' as const,
						exportName,
						virtualModuleId,
					},
					module: {
						id: virtualModuleId,
						type: 'symbol' as const,
						symbolId: candidate.symbolId,
						exportName,
						source: linkedRenderDataBranchSymbolSource({
							branchSiteId: candidate.branchSiteId,
							rootsWidgets: candidate.rootsWidgets === true,
							showsKeptAsync: candidate.showsKeptAsync === true,
							drawsRows: candidate.drawsRows === true,
							outside: outsideArm(input, candidate.branchSiteId),
							emptyArms: candidate.emptyArms ?? [],
							placesArm: candidate.decidedByProps === true || candidate.holdsFlips === true,
							forwarded: candidate.decidedByProps ? forwardingHandlers(input) : {},
							takesOwnerFilePath,
							exportName,
							renderDataId: input.renderDataId,
							resolverId: input.resolverId,
							routes,
						}),
					},
				},
			];
		},
	);
}

function linkedRenderDataBoundarySymbolSource(input: {
	readonly boundaryId: string;
	readonly exportName: string;
	readonly renderDataId: string;
	readonly servedRenderDataId?: string;
	readonly resolverId: string;
	readonly takesOwnerFilePath: boolean;
	readonly routes: ReadonlyArray<ComponentEdgeSymbolRoute>;
}): string {
	const served = input.servedRenderDataId;
	return [
		...linkedRenderDataSymbolPreamble(
			served ? { ...input, renderDataId: served } : input,
			'renderPrerenderBoundary',
		),
		// The settle kernel draws from the served data; only a render it refuses loads the whole module.
		...(served
			? [
					`const marklessWholePrerenderData = () => import(${JSON.stringify(input.renderDataId)}).then((module) => module.marklessPrerenderData);`,
				]
			: []),
		`export async function ${input.exportName}(context) {`,
		`\tconst rendered = await renderPrerenderBoundary(marklessPrerenderData, ${JSON.stringify(input.boundaryId)}, context.status, context.graph, marklessLoadLinkedSymbol, context.asyncBoundary?.id, ${served ? 'marklessWholePrerenderData' : 'undefined'}, context.element${ownerFilePathArgument(input)});`,
		'\treturn { ...rendered, arm: context.status === "rejected" ? 2 : 0 };',
		'}',
	].join('\n');
}

const ownerFilePathArgument = (input: { readonly takesOwnerFilePath: boolean }) =>
	input.takesOwnerFilePath ? ', context.ownerFilePath' : '';

// Files the widgets an arm rooted in page space; emitted only where one can be, since a runtime module would ride page loads.
const branchWidgetFiling = [
	// The instance's own path: asked for a new widget's id, the graph answers with one above it.
	"\tconst at = context.graph.marklessQualifyGraphNodeId?.('') ?? '';",
	'\tconst widgets = marklessGraphWidgetRegistry(context.graph.marklessPageGraph ?? context.graph);',
	"\tfor (const definition of rendered.sharedDefinitions ?? []) if (definition.scope === 'subtree') {",
	'\t\tconst id = at + definition.id;',
	// Spelled bare, it is rooted above the arm or nowhere: the arm only looks for it.
	'\t\tif (at && marklessInstancePath(id) === at) continue;',
	'\t\tfor (const widgetId of [id, ...(definition.projectionIds ?? []).map((projectionId) => at + projectionId)]) marklessNoteWidgetRoot(widgets, widgetId, marklessInstancePath(id));',
	'\t}',
];

type ForwardingHandlers = Readonly<Record<string, readonly [prefix: string, symbolId: string]>>;

// The handlers that call a callback this module was handed and passed on, by bound id: the path and id that reach the caller's binding.
function forwardingHandlers({ compiled }: LinkedBoundarySymbolsInput): ForwardingHandlers {
	return Object.fromEntries(
		compiled.boundSymbolResolver.rows.flatMap((row) => {
			if (!row.captureSlots.some((slot) => slot.route.kind === 'passthrough-route')) return [];
			let symbolId = row.id;
			for (let base; (base = protocolBoundSymbolBase(symbolId)) !== undefined;) symbolId = base;
			return [[row.id, [row.instancePath ?? '', symbolId]] as const];
		}),
	);
}

function linkedRenderDataBranchSymbolSource(input: {
	readonly branchSiteId: string;
	readonly rootsWidgets: boolean;
	readonly showsKeptAsync: boolean;
	readonly drawsRows: boolean;
	readonly outside: OutsideArm | undefined;
	readonly emptyArms: ReadonlyArray<number>;
	readonly placesArm: boolean;
	readonly forwarded: ForwardingHandlers;
	readonly takesOwnerFilePath: boolean;
	readonly exportName: string;
	readonly renderDataId: string;
	readonly resolverId: string;
	readonly routes: ReadonlyArray<ComponentEdgeSymbolRoute>;
}): string {
	return [
		...linkedRenderDataSymbolPreamble(input, 'renderPrerenderBranch'),
		...(input.rootsWidgets
			? ["import { marklessGraphWidgetRegistry, marklessInstancePath, marklessNoteWidgetRoot } from '@markless/web/fns/instance-scope';"]
			: []),
		...(input.showsKeptAsync
			? ["import { marklessAskAgainWhenShown } from '@markless/web/fns/ask-when-shown';"]
			: []),
		...(input.placesArm
			? ["import { marklessPlacedBranchArm } from '@markless/web/fns/placed-branch';"]
			: []),
		...(input.drawsRows ? ["import { marklessNoteDrawnRows } from '@markless/web/fns/drawn-rows';"] : []),
		...(input.outside ? [`const marklessOutside = ${JSON.stringify(input.outside)};`] : []),
		`export async function ${input.exportName}(context) {`,
		// Before the empty arm's return: closing is what hides the values a save then passes over.
		...(input.showsKeptAsync ? ['\tmarklessAskAgainWhenShown(context.graph);'] : []),
		...(input.emptyArms.length > 0
			? [
					`\tif (${JSON.stringify(input.emptyArms)}.includes(context.arm)) return { arm: context.arm, html: '', resolved: true };`,
				]
			: []),
		`\t${input.placesArm ? 'let' : 'const'} rendered = await renderPrerenderBranch(${input.outside ? ARM_ALONE_DATA : 'marklessPrerenderData'}, ${JSON.stringify(input.branchSiteId)}, context.graph, marklessLoadLinkedSymbol, context.composedBranchId, context.element${ownerFilePathArgument(input)});`,
		...(input.placesArm ? [`\trendered = marklessPlacedBranchArm(rendered, context.graph, ${JSON.stringify(input.forwarded)});`] : []),
		...(input.rootsWidgets ? branchWidgetFiling : []),
		// `resolved` marks the render authoritative: an arm that legitimately shows
		// nothing must not be mistaken for a module that found no parts.
		`\treturn { ...${input.drawsRows ? 'marklessNoteDrawnRows(rendered, context.graph)' : 'rendered'}, arm: context.arm, resolved: true };`,
		'}',
	].join('\n');
}

// What stands around the arm stays on the page as it is.
const ARM_ALONE_DATA =
	'{ ...marklessPrerenderData, keepsShown: true, renderData: { ...marklessPrerenderData.renderData, chunks: marklessPrerenderData.renderData.chunks.map((chunk) => ({ ...chunk, slots: chunk.slots.filter((_, at) => !marklessOutside[chunk.id]?.includes(at)) })) } }';

// The render-data surface, the local resolver, and the prefix routing that
// reaches an imported module's symbols: identical for either escalation entry.
function linkedRenderDataSymbolPreamble(
	input: {
		readonly renderDataId: string;
		readonly resolverId: string;
		readonly routes: ReadonlyArray<ComponentEdgeSymbolRoute>;
	},
	entry: 'renderPrerenderBoundary' | 'renderPrerenderBranch',
): ReadonlyArray<string> {
	return [
		`import { marklessPrerenderData } from ${JSON.stringify(input.renderDataId)};`,
		// Dynamic: the resolver loads this module, so a static edge back would defeat its lazy import.
		`const marklessLoadLocalSymbol = (symbolId) => import(${JSON.stringify(input.resolverId)}).then((resolver) => resolver.loadSymbol(symbolId));`,
		`import { ${entry} } from '@markless/web/fns/prerender-resume';`,
		'function marklessLoadLinkedSymbol(symbolId) {',
		...input.routes.flatMap((route) => [
			`\tif (symbolId.startsWith(${JSON.stringify(route.prefix)})) {`,
			'importSource' in route
				? `\t\treturn import(${JSON.stringify(linkedRenderDataSymbolRouteSource(route.importSource))}).then((module) => module.loadSymbol(symbolId.slice(${route.prefix.length})));`
				: `\t\treturn marklessLoadLinkedSymbol(symbolId.slice(${route.prefix.length}));`,
			'\t}',
		]),
		'\treturn marklessLoadLocalSymbol(symbolId);',
		'}',
	];
}

function linkedRenderDataSymbolRouteSource(importSource: string): string {
	return importSource.includes('?')
		? `${importSource}&markless-symbols`
		: `${importSource}?markless-symbols`;
}

export function artifactChildCandidates(
	compiled: Pick<CompileTsrxModuleResult, 'publicRenderModule' | 'semanticGraph'>,
): ReadonlyArray<LinkedArtifactChild> {
	const definitions = compiled.publicRenderModule.componentDefinitions as ReadonlyArray<{
		readonly edges?: ReadonlyArray<{
			readonly id: string;
			readonly props: LinkedArtifactChild['props'];
			readonly projection?: LinkedArtifactChild['projection'];
		}>;
	}>;
	const definitionsByEdge = new Map(
		definitions.flatMap((definition) =>
			(definition.edges ?? []).map((edge) => [edge.id, edge] as const),
		),
	);
	return compiled.semanticGraph.componentEdges.flatMap((edge) => {
		if (!edge.importSource || !edge.importKind) return [];
		const definition = definitionsByEdge.get(edge.id);
		return definition
			? [
					{
						edgeId: edge.id,
						componentName: edge.childComponentName,
						importSource: edge.importSource,
						importKind: edge.importKind,
						...(edge.importedName ? { importedName: edge.importedName } : {}),
						hasChildren: edge.children.childCount > 0,
						props: definition.props,
						...(definition.projection ? { projection: definition.projection } : {}),
					},
				]
			: [];
	});
}
