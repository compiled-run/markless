// Pass `module-link`: turns the specifiers a module imports, plus the linker's
// resolution table, into the typed imported-child graph the rest of the link
// stage reads. Resolution and loading are inputs, never work this pass does: it
// has no `resolve` and no `load`, so an externalized dependency cannot be
// loaded from here, and a child's kind is decided from its resolution and its
// compiled artifact rather than from the name of its file.
import { componentExportedAs, componentImport } from './component-target.ts';
import type {
	BoundSymbolResolverRow,
	CaptureAnalysisArtifact,
	CompilerDiagnostic,
	ExtractedCaptureSymbol,
	LinkedInterfaceImport,
	LinkedModuleChildKind,
	LinkedModuleChildResolution,
	LinkedModuleGraphArtifact,
	LinkedModuleGraphInput,
	LinkedModuleClaimPlan,
	LinkedSymbolClaimManifest,
	ModuleGraphInterfaceArtifact,
	ModuleGraphInterfaceLinkedComponent,
	ModuleGraphInterfaceReexport,
	ModuleLinkRequest,
	ModuleLinkResolutionTable,
	RenderDataReachRecord,
	SemanticModuleImport,
	SymbolResolverModuleInput,
} from '../../artifacts.ts';
import { MARKLESS_SOURCE_ID } from '../../source-files.ts';
import { protocolInstanceSegment } from '@markless/serializer';
import { computeLinkedInterfaces } from './interface-link.ts';

export const MODULE_LINK_PASS_ID = 'module-link';

// The only extension rule left: it decides nothing about a module that has a
// compiled artifact, it only names the author-time helpers that never had one.
const PLAIN_TYPESCRIPT_SOURCE = /\.[cm]?tsx?$/;

export function moduleLinkResolutionKey(specifier: string, importer: string): string {
	return `${specifier}@${importer}`;
}

// The imports whose interfaces this module links: TSUI sources only, because a
// plain module contributes no module-graph interface to link against.
export function linkedModuleImportRequests(
	parent: string,
	moduleImports: ReadonlyArray<{ readonly source: string }>,
): ModuleLinkRequest[] {
	return moduleImports
		.filter((moduleImport) => MARKLESS_SOURCE_ID.test(moduleImport.source))
		.map((moduleImport) => ({ parent, specifier: moduleImport.source }));
}

// The children this module composes, one per symbol route the manifest records.
export function linkedSymbolRouteRequests(
	parent: string,
	symbolRoutes:
		| ReadonlyArray<{ readonly importSource: string; readonly componentEdgeId?: string }>
		| undefined,
): ModuleLinkRequest[] {
	return (symbolRoutes ?? []).map((route) => ({
		parent,
		specifier: route.importSource,
		...(route.componentEdgeId ? { componentEdgeId: route.componentEdgeId } : {}),
	}));
}

export function planLinkedModuleChildren(
	requests: ReadonlyArray<ModuleLinkRequest>,
	resolution: ModuleLinkResolutionTable,
): LinkedModuleChildResolution[] {
	return requests.map((request) => {
		const resolved = resolution[moduleLinkResolutionKey(request.specifier, request.parent)];
		return {
			parent: request.parent,
			specifier: request.specifier,
			source: resolved?.id ?? request.specifier,
			...(request.componentEdgeId ? { componentEdgeId: request.componentEdgeId } : {}),
			externalized: resolved?.external === true,
		};
	});
}

export function linkedModuleChildKey(child: LinkedModuleChildResolution): string {
	return `${child.parent}\0${child.specifier}\0${child.source}`;
}

export function uniqueLinkedModuleChildren<Child extends LinkedModuleChildResolution>(
	children: ReadonlyArray<Child>,
): Child[] {
	return [...new Map(children.map((child) => [linkedModuleChildKey(child), child])).values()];
}

export function linkImportedModules(input: LinkedModuleGraphInput): LinkedModuleGraphArtifact {
	const children = input.children.map((child) => ({
		...child,
		kind: linkedModuleChildKind(child, input),
	}));
	return {
		passId: MODULE_LINK_PASS_ID,
		children,
		interfaces: computeLinkedInterfaces({
			imports: children.map(
				(child): LinkedInterfaceImport => ({
					specifier: child.specifier,
					source: child.source,
					interfaceHash: input.moduleArtifacts.get(child.source)?.interfaceHash,
					moduleInterface: input.moduleArtifacts.get(child.source)?.moduleGraphInterface,
				}),
			),
			claims: [],
		}).interfaces,
		routeArtifacts: Object.fromEntries(
			children.map((child) => [child.source, input.symbolRouteSource(child.source)]),
		),
		reachedRenderData: linkedRenderDataReach(children, input),
		diagnostics: linkedModuleChildDiagnostics(children, input),
	};
}

// `(root, source)` is the linked fact this pass records. The key is opaque on
// purpose: read it back through `renderDataReachImportSources` rather than
// splitting the string.
export function renderDataReachKey(root: string, source: string): string {
	return `${root}\0${source}`;
}

// Whether a render-data link is qualified by a route root at all, and by which
// one. A source that is itself a materialized root answers for itself; anything
// else is only reached if the caller was told which root reached it.
export function linkedRenderDataReachRoot(input: {
	readonly source: string;
	readonly materializedSources: ReadonlySet<string> | ReadonlyMap<string, unknown>;
	readonly reachedFrom: string | undefined;
}): string | undefined {
	return input.materializedSources.has(input.source) ? input.source : input.reachedFrom;
}

// The per-specifier module sources a parent imports to reach its children's
// render data. Every specifier of one `(root, source)` reach resolves to the
// same module source, so flattening the records cannot disagree with itself.
export function renderDataReachImportSources(
	artifact: Pick<LinkedModuleGraphArtifact, 'reachedRenderData'>,
): Record<string, string> {
	const sources: Record<string, string> = {};
	for (const record of Object.values(artifact.reachedRenderData)) {
		for (const specifier of record.specifiers) sources[specifier] = record.moduleSource;
	}
	return sources;
}

function linkedRenderDataReach(
	children: ReadonlyArray<LinkedModuleChildResolution>,
	input: LinkedModuleGraphInput,
): Record<string, RenderDataReachRecord> {
	const root = input.renderDataReachRoot;
	const moduleSource = input.reachedRenderDataSource;
	if (root === undefined || !moduleSource) return {};

	const reach: Record<string, RenderDataReachRecord> = {};
	for (const child of children) {
		const key = renderDataReachKey(root, child.source);
		const existing = reach[key];
		reach[key] = existing
			? { ...existing, specifiers: [...existing.specifiers, child.specifier] }
			: {
					root,
					source: child.source,
					specifiers: [child.specifier],
					moduleSource: moduleSource(child.source, root),
				};
	}
	return reach;
}

// The kind is the reading at link time. A child still being loaded reads as
// `unresolved`; re-run `linkedModuleChildDiagnostics` once loading has settled
// to get the verdict the fail-closed check acts on.
function linkedModuleChildKind(
	child: LinkedModuleChildResolution,
	readers: Pick<
		LinkedModuleGraphInput,
		'captureMetadataForSource' | 'parentCaptureMetadataForSource'
	>,
): LinkedModuleChildKind {
	// A delegate the resolver kept external has no compiled artifact in this
	// build by construction, and nothing here may ask for one.
	if (child.externalized) return 'external-delegate';
	const childMetadata = readers.captureMetadataForSource(child.source);
	const parentMetadata = readers.parentCaptureMetadataForSource(child.parent);
	if (
		parentMetadata &&
		childMetadata?.passId === parentMetadata.passId &&
		Array.isArray(childMetadata.extractedSymbols) &&
		Array.isArray(childMetadata.diagnostics)
	) {
		return 'compiled-tsrx';
	}
	// Plain TypeScript source components (for example @markless/router's Html)
	// are author-time helpers, not compiled TSUI artifacts. A built JavaScript
	// component has no such excuse and stays fail-closed below.
	if (!childMetadata && PLAIN_TYPESCRIPT_SOURCE.test(child.source)) return 'plain-ts';
	return 'unresolved';
}

export function linkedModuleChildDiagnostics(
	children: ReadonlyArray<LinkedModuleChildResolution>,
	readers: Pick<
		LinkedModuleGraphInput,
		'captureMetadataForSource' | 'parentCaptureMetadataForSource'
	>,
): CompilerDiagnostic[] {
	return children.flatMap((child) =>
		linkedModuleChildKind(child, readers) === 'unresolved'
			? [linkedModuleChildMetadataDiagnostic(child)]
			: [],
	);
}

function linkedModuleChildMetadataDiagnostic(
	child: LinkedModuleChildResolution,
): CompilerDiagnostic {
	return {
		code: 'MARKLESS_CAPTURE_METADATA_MISSING',
		severity: 'error',
		phase: 'capture-analysis',
		title: 'Imported child has no current capture metadata',
		message: `MARKLESS_CAPTURE_METADATA_MISSING: Parent module ${JSON.stringify(child.parent)} composes imported child ${JSON.stringify(child.specifier)}, but its compiled artifact has no current capture metadata. Rebuild the child with the current Markless compiler and clear any stale build cache.`,
		why: 'Composing a child whose capture metadata is stale or absent would link captures against an artifact this compiler did not produce.',
		passId: MODULE_LINK_PASS_ID,
		artifactKeys: ['linkedModuleGraph'],
		source: child.source,
		suggestions: [
			{
				message:
					'Rebuild the child with the current Markless compiler and clear any stale build cache.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_CAPTURE_METADATA_MISSING',
	};
}

// The one module a linker must force before this child can be read, or nothing
// when it is already linked. An externalized child is never a load: it has no
// module in this build to load, which is the whole point of the kind.
export function linkedModuleLoadSource(
	child: LinkedModuleChildResolution,
	linked: boolean,
): string | undefined {
	return linked || child.externalized ? undefined : child.source;
}

// What the linker must publish and wait for once the child has been loaded and
// its capture metadata is readable.
export function linkedModuleClaimPlan(input: {
	readonly child: LinkedModuleChildResolution;
	readonly captureMetadata: CaptureAnalysisArtifact | undefined;
	readonly clientEnvironment: boolean;
	readonly completeWakeVariants: boolean;
	readonly symbolRouteSource: (source: string) => string;
	readonly resumeSource: (source: string) => string;
	readonly wakeSource: (source: string) => string;
}): LinkedModuleClaimPlan {
	if (!input.clientEnvironment) return { claimSources: [], expectClaims: false, seal: false };
	if (!input.captureMetadata?.extractedSymbols.length)
		return { claimSources: [], expectClaims: false, seal: true };
	const source = input.child.source;
	return {
		claimSources: [
			...(input.completeWakeVariants
				? [source, input.resumeSource(source), input.wakeSource(source)]
				: []),
			input.symbolRouteSource(source),
		],
		expectClaims: true,
		seal: true,
	};
}

/**
 * The two reasons a composed child's symbol needs the parent to bind it.
 *
 * `prop-bound` is the original one: the child's symbol captures a prop, and only
 * the parent's edge knows what that prop is. `widget-callback` is the second: the
 * child's symbol dispatches to a callback slot on its own widget graph, and only
 * the parent's edge knows which consumer handler answers it. They are separate
 * claims because a prop-bound row rebinds the symbol's *other* capture slots
 * against the parent edge too, which a widget-callback row must not do — the
 * child's own graph reads and its trigger record stay the child's.
 */
export type LinkedImportedClaimKind = 'prop-bound' | 'widget-callback';

export function linkedImportedClaimKind(
	captureSymbol: ExtractedCaptureSymbol,
): LinkedImportedClaimKind | undefined {
	if (captureSymbol.captureSlots.some((slot) => slot.propName !== undefined)) return 'prop-bound';
	return captureSymbol.captureSlots.some((slot) =>
		slot.routes.some((route) => route.kind === 'widget-callback-route'),
	)
		? 'widget-callback'
		: undefined;
}

/**
 * The component a claim belongs to, so the consuming module can hand it to the
 * edge that composes that component and to no other.
 *
 * The symbol's own `owner` is read from its FIRST capture slot, and a handler's
 * first slot is often a graph read that no component declares (`owner: {}`), so
 * the claim would arrive anonymous. Every slot of one symbol comes from the one
 * authored function that declared it, so the first slot naming a component names
 * the symbol's component. A widget-callback slot names none by construction: its
 * slot belongs to the family, not to one part, and such a claim stays anonymous.
 */
export function linkedClaimOwnerComponentName(
	captureSymbol: ExtractedCaptureSymbol,
): string | undefined {
	return (
		captureSymbol.owner?.componentName ??
		captureSymbol.captureSlots.find((slot) => slot.owner?.componentName !== undefined)?.owner
			?.componentName
	);
}

export type LinkedImportedSymbolInputs = {
	readonly passId: typeof MODULE_LINK_PASS_ID;
	readonly symbols: SymbolResolverModuleInput['symbols'];
	readonly diagnostics: CompilerDiagnostic[];
};

// The parent-bound symbol rows a composed child contributes. A child only
// contributes rows once its claims and its capture metadata agree on a symbol
// the parent has to bind — through a prop, or through a widget callback slot.
// A child whose metadata says the parent must bind a symbol but which has not
// published its claims in this environment is a diagnostic, never an empty row
// set, unless the linker names it in `unawaitedSources` (a cycle). A child with
// no metadata at all is reported by `linkedModuleChildDiagnostics`.
export function linkedImportedSymbolInputs(input: {
	readonly children: ReadonlyArray<LinkedModuleChildResolution>;
	readonly captureMetadataForSource: (source: string) => CaptureAnalysisArtifact | undefined;
	readonly symbolClaimsForSource: (source: string) => LinkedSymbolClaimManifest | undefined;
	readonly claimsPublished: (source: string) => boolean;
	readonly unawaitedSources?: ReadonlySet<string>;
	/** Spells a child source in minted ids; claim ids ship to the client, so the bundler passes a root-relative spelling. */
	readonly moduleIdForSource?: (source: string) => string;
	/** Reads a spelling from `moduleIdForSource` back to the source it names. */
	readonly sourceForModuleId?: (moduleId: string) => string;
}): LinkedImportedSymbolInputs {
	const diagnostics: CompilerDiagnostic[] = [];
	const symbols = input.children.flatMap((child) => {
		if (!child.componentEdgeId) return [];
		const captureMetadata = input.captureMetadataForSource(child.source);
		const claimManifest = input.symbolClaimsForSource(child.source);
		const republished = captureMetadata
			? republishedClaimInputs(child, captureMetadata, input)
			: [];
		if (!captureMetadata || !claimManifest) {
			if (
				captureMetadata &&
				!child.externalized &&
				!input.unawaitedSources?.has(child.source) &&
				!input.claimsPublished(child.source) &&
				captureMetadata.extractedSymbols.some(
					(symbol: ExtractedCaptureSymbol) => linkedImportedClaimKind(symbol) !== undefined,
				)
			) {
				diagnostics.push(linkedImportedClaimsMissingDiagnostic(child));
			}
			// A child with no symbols of its own publishes no manifest, yet may still pass its child's claims up.
			return input.claimsPublished(child.source) ? republished : [];
		}
		const own = claimManifest.symbols.flatMap((symbol): LinkedSymbolInput[] => {
			const captureSymbol = captureMetadata.extractedSymbols.find(
				(candidate: ExtractedCaptureSymbol) => candidate.symbolId === symbol.symbolId,
			);
			const claimKind = captureSymbol ? linkedImportedClaimKind(captureSymbol) : undefined;
			if (!captureSymbol || !claimKind) return [];
			// The claim's owner travels with it: a module publishes one manifest for
			// every component it exports, and this row is offered to every edge into
			// that module, so only the owner distinguishes the edge that composes
			// this component from its siblings.
			const ownerComponentName = linkedClaimOwnerComponentName(captureSymbol);
			return [
				{
					id: importedClaimId(child.source, symbol.symbolId, input),
					chunk: symbol.virtualModuleId,
					exportName: symbol.exportName,
					componentEdgeId: child.componentEdgeId,
					...(ownerComponentName ? { ownerComponentName } : {}),
					...childComponentNames(captureMetadata),
					claimKind,
					captureSymbol,
				},
			];
		});
		return [...own, ...republished];
	});
	return { passId: MODULE_LINK_PASS_ID, symbols, diagnostics };
}

type LinkedSymbolInput = SymbolResolverModuleInput['symbols'][number];

// The child's own components, so only the edge placing the claim's owner is offered it.
function childComponentNames(
	captureMetadata: CaptureAnalysisArtifact,
): Pick<LinkedSymbolInput, 'moduleComponentNames'> {
	const components = captureMetadata.componentComposition?.components;
	return components ? { moduleComponentNames: components } : {};
}

/**
 * The claims a child could not bind itself because they route through its own
 * props: its composer binds them, the way it binds the child's own claims.
 *
 * A callback of the child's own goes along, named under the child's place. A row
 * whose callback is placed by the child's own keyed rows stays behind: only the
 * child's module knows those rows.
 */
function republishedClaimInputs(
	child: LinkedModuleChildResolution,
	captureMetadata: CaptureAnalysisArtifact,
	input: ClaimSourceReaders,
): LinkedSymbolInput[] {
	return (captureMetadata.boundResolverRows ?? []).flatMap((row): LinkedSymbolInput[] => {
		const kinds = row.captureSlots.map((slot) => slot.route.kind);
		if (
			!kinds.includes('passthrough-route') ||
			kinds.some(
				(kind) =>
					kind !== 'passthrough-route' &&
					kind !== 'compiler-known-constant' &&
					kind !== 'graph-reference' &&
					kind !== 'callback-route' &&
					kind !== 'row-local',
			) ||
			row.captureSlots.some(
				(slot) => slot.route.kind === 'callback-route' && slot.route.callbackRowPieces !== undefined,
			)
		)
			return [];
		const onRow = (route: { readonly componentEdgePath?: ReadonlyArray<string> }) =>
			route.componentEdgePath?.join('/') === row.componentEdgePath.join('/');
		// The row already spells its graph routes in the child's root space.
		const bound = new Map(row.captureSlots.map((slot) => [slot.slotId, slot.route]));
		const rowSlots = (symbol: ExtractedCaptureSymbol) =>
			symbol.captureSlots.flatMap((slot) => {
				if (!bound.has(slot.id)) return [];
				const routes = slot.routes
					.filter(onRow)
					.map((route) =>
						route.kind === 'graph-reference' || route.kind === 'row-local' || route.kind === 'callback-route'
							? (bound.get(slot.id) ?? route)
							: route,
					);
				return routes.length ? [{ ...slot, routes }] : [];
			});
		// A render symbol's forwarded prop reads compose through the edge's graph props already.
		const extracted = captureMetadata.extractedSymbols.find(
			(symbol) =>
				(symbol.kind === 'event-handler' ||
					symbol.kind === 'callback-prop' ||
					symbol.kind === 'behavior' ||
					symbol.kind === 'sync-computed-derive' ||
					symbol.kind === 'async-computed-runner') &&
				(row.loaderSymbolId
					? symbol.loaderSymbolId === row.loaderSymbolId
					: !symbol.loaderSymbolId && symbol.symbolId === row.baseSymbolId) &&
				rowSlots(symbol).length === row.captureSlots.length,
		);
		// A handler that IS the forwarded prop dispatches as its composer's callback, which composition stands in.
		if (!extracted || isForwardedPropItself(extracted)) return [];
		const chunk = row.loaderSymbolId
			? claimedSymbolChunk(row.baseSymbolId, input, new Set())
			: input.symbolClaimsForSource(child.source)?.symbols.find(
					(symbol) => symbol.symbolId === row.baseSymbolId,
				);
		if (!chunk) return [];
		const captureSymbol: ExtractedCaptureSymbol = {
			...extracted,
			symbolId: row.id,
			...(row.instancePath
				? {
						innerInstancePath: row.instancePath,
						innerRowPieces: row.rowPieces ?? [
							...rowFreePieces(row.componentEdgePath, captureMetadata),
							...(extracted.innerRowPieces ?? []),
						],
					}
				: {}),
			captureSlots: rowSlots(extracted),
		};
		const claimKind = linkedImportedClaimKind(captureSymbol);
		if (!claimKind) return [];
		// The row belongs to the component its edge path starts in: the one a composing edge places.
		const ownerComponentName =
			captureMetadata.componentComposition?.edgeParents[row.componentEdgePath[0]!] ??
			linkedClaimOwnerComponentName(captureSymbol);
		return [
			{
				id: importedClaimId(child.source, row.id, input),
				chunk: chunk.virtualModuleId,
				exportName: chunk.exportName,
				componentEdgeId: child.componentEdgeId!,
				...(ownerComponentName ? { ownerComponentName } : {}),
				...childComponentNames(captureMetadata),
				claimKind,
				captureSymbol,
			},
		];
	});
}

// The place each edge on a child's path takes, for a child that keeps it in no list of its own.
function rowFreePieces(
	componentEdgePath: ReadonlyArray<string>,
	{ componentComposition, componentEdgeInstancePaths }: CaptureAnalysisArtifact,
): NonNullable<BoundSymbolResolverRow['rowPieces']> {
	const parents = componentComposition?.edgeParents ?? {};
	return componentEdgePath.map((edgeId) => {
		const siblings = Object.keys(parents).filter((id) => parents[id] === parents[edgeId]);
		const placed = componentEdgeInstancePaths?.find((edge) => edge.componentEdgeId === edgeId);
		return [protocolInstanceSegment(siblings.indexOf(edgeId)), placed?.instancePath ?? '', 0] as const;
	});
}

function isForwardedPropItself(symbol: ExtractedCaptureSymbol): boolean {
	const [slot, ...rest] = symbol.captureSlots;
	return !!slot && rest.length === 0 && symbol.source.trim() === slot.source.trim();
}

type ClaimSourceReaders = {
	readonly captureMetadataForSource: (source: string) => CaptureAnalysisArtifact | undefined;
	readonly symbolClaimsForSource: (source: string) => LinkedSymbolClaimManifest | undefined;
	readonly moduleIdForSource?: (source: string) => string;
	readonly sourceForModuleId?: (moduleId: string) => string;
};

function importedClaimId(source: string, symbolId: string, input: ClaimSourceReaders): string {
	return `imported:${encodeURIComponent(input.moduleIdForSource?.(source) ?? source)}:${symbolId}`;
}

// Reads back the source and symbol `importedClaimId` spells.
function importedClaim(
	loaderSymbolId: string,
	input: Pick<ClaimSourceReaders, 'sourceForModuleId'>,
): { readonly source: string; readonly symbolId: string } | undefined {
	const match = /^imported:([^:]*):(.*)$/.exec(loaderSymbolId);
	if (!match) return undefined;
	const moduleId = decodeURIComponent(match[1]!);
	return { source: input.sourceForModuleId?.(moduleId) ?? moduleId, symbolId: match[2]! };
}

/**
 * The files `linkedImportedSymbolInputs` reads claims of besides `source` when
 * it links that child: the ones behind the claims the child passes up. The
 * linker waits for them as it waits for the child.
 */
export function republishedClaimSources(
	source: string,
	input: Pick<ClaimSourceReaders, 'captureMetadataForSource' | 'sourceForModuleId'>,
): Set<string> {
	const sources = new Set<string>();
	const seen = new Set<string>();
	const pending = (input.captureMetadataForSource(source)?.boundResolverRows ?? []).flatMap((row) =>
		row.loaderSymbolId &&
		row.captureSlots.some((slot) => slot.route.kind === 'passthrough-route')
			? [row.baseSymbolId]
			: [],
	);
	for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
		const claim = importedClaim(id, input);
		if (!claim || seen.has(id)) continue;
		seen.add(id);
		sources.add(claim.source);
		const row = input
			.captureMetadataForSource(claim.source)
			?.boundResolverRows?.find((candidate) => candidate.id === claim.symbolId);
		if (row) pending.push(row.baseSymbolId);
	}
	return sources;
}

// The emitted chunk behind a linked claim id, through as many republishing children as named it.
function claimedSymbolChunk(
	loaderSymbolId: string,
	input: ClaimSourceReaders,
	seen: Set<string>,
): { readonly virtualModuleId: string; readonly exportName: string } | undefined {
	const claim = importedClaim(loaderSymbolId, input);
	if (!claim || seen.has(loaderSymbolId)) return undefined;
	seen.add(loaderSymbolId);
	const { source, symbolId } = claim;
	const own = input.symbolClaimsForSource(source)?.symbols.find(
		(symbol) => symbol.symbolId === symbolId,
	);
	if (own) return own;
	const row = input
		.captureMetadataForSource(source)
		?.boundResolverRows?.find((candidate) => candidate.id === symbolId);
	if (!row) return undefined;
	return (
		claimedSymbolChunk(row.baseSymbolId, input, seen) ??
		input.symbolClaimsForSource(source)?.symbols.find((symbol) => symbol.symbolId === row.baseSymbolId)
	);
}

function linkedImportedClaimsMissingDiagnostic(
	child: LinkedModuleChildResolution,
): CompilerDiagnostic {
	return {
		code: 'MARKLESS_IMPORTED_SYMBOL_CLAIMS_MISSING',
		severity: 'error',
		phase: 'capture-analysis',
		title: 'Imported child has no published symbol claims',
		message: `MARKLESS_IMPORTED_SYMBOL_CLAIMS_MISSING: Parent module ${JSON.stringify(child.parent)} composes imported child ${JSON.stringify(child.specifier)}, whose symbols must be bound by the parent, but the child's symbol claims were not published when the parent linked it.`,
		why: 'Linking without the child claims silently drops the parent-bound symbol rows, so the child handlers would not resolve after resume.',
		passId: MODULE_LINK_PASS_ID,
		artifactKeys: ['linkedModuleGraph'],
		source: child.source,
		suggestions: [
			{
				message:
					'This is a linker ordering defect: the child must finish compiling in this environment before its parent links it.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_IMPORTED_SYMBOL_CLAIMS_MISSING',
	};
}

// A child that expects prop-bound claims but contributed no row has not
// published yet; the linker retries rather than emitting a half-linked resolver.
export function linkedImportedClaimsMissing(input: {
	readonly children: ReadonlyArray<LinkedModuleChildResolution>;
	readonly symbols: SymbolResolverModuleInput['symbols'];
	readonly captureMetadataForSource: (source: string) => CaptureAnalysisArtifact | undefined;
}): boolean {
	return input.children.some((child) => {
		// Edgeless children never get a symbol-input row; do not wait on one.
		if (!child.componentEdgeId) return false;
		const expectsClaims = input
			.captureMetadataForSource(child.source)
			?.extractedSymbols.some(
				(symbol: ExtractedCaptureSymbol) =>
					linkedImportedClaimKind(symbol) !== undefined,
			);
		return (
			expectsClaims === true &&
			!input.symbols.some((symbol) => symbol.componentEdgeId === child.componentEdgeId)
		);
	});
}

export function linkedChildrenHaveBrowserTriggers(input: {
	readonly children: ReadonlyArray<LinkedModuleChildResolution>;
	readonly symbolClaimsForSource: (source: string) => LinkedSymbolClaimManifest | undefined;
	readonly browserTriggerCapability: (source: string) => boolean | undefined;
}): boolean {
	return input.children.some((child) => {
		const manifest = input.symbolClaimsForSource(child.source);
		return (
			(manifest !== undefined && linkedManifestHasBrowserTriggers(manifest)) ||
			input.browserTriggerCapability(child.source) === true
		);
	});
}

export function linkedManifestHasBrowserTriggers(manifest: LinkedSymbolClaimManifest): boolean {
	return manifest.symbols.some(
		(symbol) => symbol.kind === 'event-handler' || symbol.kind === 'behavior',
	);
}

/**
 * Component parts are shipped as a barrel: `checkbox/index.ts` re-exports the
 * `.tsui` files, and an app may read it through another `export * as checkbox`.
 * A plain `.ts` module has no render data of its own, so the chain is followed
 * to the `.tsui` modules that do, and every reached component is reported with
 * its specifier rebased to the module that imports the barrel.
 *
 * The same walk carries the family's shared definitions: `export { famState as
 * state } from './fam.tsui'` reaches no component, but it is the ratified
 * `family.state()` surface, so the chain is republished as re-exports whose
 * sources are rebased for the importing module. The shared-call resolver walks
 * those exactly as it walks an authored barrel's; a chain that reaches no
 * published definition contributes nothing and stays fail-closed there.
 *
 * Resolution and reading are inputs, never work this pass does. A specifier the
 * driver has not resolved yet, or a file whose interface it has not read yet,
 * comes back as `pendingResolutions` / `pendingInterfaces`; the driver fills
 * them and calls again until both are empty.
 */
export type BarrelComponentLinkInput = {
	readonly parent: string;
	readonly moduleImports: ReadonlyArray<
		Pick<SemanticModuleImport, 'source'> &
			Partial<Pick<SemanticModuleImport, 'kind' | 'importedName' | 'typeOnly'>>
	>;
	/**
	 * `specifier@importer` (see `moduleLinkResolutionKey`) to the module id it
	 * resolves to, or `null` when the resolver answered with nothing. An absent
	 * key has not been asked yet.
	 */
	readonly resolution: Readonly<Record<string, string | null>>;
	/**
	 * The module-graph interface of a file the driver has already read: `null`
	 * when that file has none, `undefined` when it has not been read yet.
	 */
	readonly moduleInterface: (filename: string) => ModuleGraphInterfaceArtifact | null | undefined;
	/** The specifier `parent` must use to import `target`. Path math is the driver's. */
	readonly rebase: (target: string) => string;
	/** Follow a `.tsui` import's re-exports too, for an import already in `resolution`. */
	readonly followTsrxImports?: boolean;
};

export type BarrelComponentLinkArtifact = {
	readonly passId: typeof MODULE_LINK_PASS_ID;
	readonly interfaces: Record<string, ModuleGraphInterfaceArtifact>;
	readonly children: LinkedModuleChildResolution[];
	readonly diagnostics: CompilerDiagnostic[];
	readonly pendingResolutions: ModuleLinkRequest[];
	readonly pendingInterfaces: string[];
};

/**
 * What one barrel level publishes: the components reached under it, and the
 * re-exports that reach a shared definition, sources already rebased for the
 * module that imports the outermost barrel.
 */
type BarrelWalk = {
	readonly linkedComponents: ModuleGraphInterfaceLinkedComponent[];
	readonly sharedReexports: ModuleGraphInterfaceReexport[];
};

export function linkBarrelComponents(
	input: BarrelComponentLinkInput,
): BarrelComponentLinkArtifact {
	const interfaces: Record<string, ModuleGraphInterfaceArtifact> = {};
	const children: LinkedModuleChildResolution[] = [];
	const diagnostics: CompilerDiagnostic[] = [];
	const pendingResolutions: ModuleLinkRequest[] = [];
	const pendingInterfaces: string[] = [];

	// `undefined` means "ask the driver"; `null` means "the driver asked and got nothing".
	const resolveId = (specifier: string, importer: string): string | null | undefined => {
		const key = moduleLinkResolutionKey(specifier, importer);
		if (!Object.hasOwn(input.resolution, key)) {
			pendingResolutions.push({ parent: importer, specifier });
			return undefined;
		}
		return input.resolution[key] ?? null;
	};
	const readInterface = (filename: string): ModuleGraphInterfaceArtifact | null | undefined => {
		const known = input.moduleInterface(filename);
		if (known === undefined) pendingInterfaces.push(filename);
		return known;
	};

	// A module's identity is its resolved `filename`; the key is only the name
	// this importer calls it by. One file reached under one spelling twice — a
	// folder barrel named directly and again through a root barrel that
	// re-exports it — must not have its halves overwrite each other.
	const publishInterface = (key: string, published: ModuleGraphInterfaceArtifact): void => {
		const existing = interfaces[key];
		if (!existing || existing === published || existing.filename !== published.filename) {
			interfaces[key] = published;
			return;
		}
		interfaces[key] = mergeBarrelInterfaces(existing, published);
	};

	// One child per module the walk reached, however many exports reached it.
	const linkChild = (source: string, specifier: string): void => {
		const child = { parent: input.parent, specifier, source, externalized: false };
		if (children.some((existing) => linkedModuleChildKey(existing) === linkedModuleChildKey(child)))
			return;
		children.push(child);
	};

	const walkBarrel = (
		filename: string,
		prefix: ReadonlyArray<string>,
		seen: ReadonlySet<string>,
		selectedExport?: string,
	): BarrelWalk => {
		if (seen.has(filename)) return { linkedComponents: [], sharedReexports: [] };
		const reexports = readInterface(filename)?.reexports ?? [];
		const linkedComponents: ModuleGraphInterfaceLinkedComponent[] = [];
		const sharedReexports: ModuleGraphInterfaceReexport[] = [];
		for (const reexport of reexports) {
			if (
				selectedExport !== undefined &&
				reexport.exportName !== selectedExport &&
				reexport.exportName !== '*'
			)
				continue;
			const target = resolveId(reexport.source, filename);
			if (target === undefined) continue;
			if (target === null) {
				diagnostics.push(barrelUnresolvedDiagnostic(filename, reexport));
				continue;
			}
			const exportPath = [...prefix, reexport.exportName];
			const specifier = input.rebase(target);
			if (reexport.exportName === '*') {
				const flattened = walkStar(target, specifier, prefix, new Set([...seen, filename]), selectedExport);
				linkedComponents.push(...flattened.linkedComponents);
				sharedReexports.push(...flattened.sharedReexports);
				continue;
			}
			if (!MARKLESS_SOURCE_ID.test(target)) {
				const nested = walkBarrel(
					target,
					reexport.importedName === '*' ? exportPath : prefix,
					new Set([...seen, filename]),
				);
				linkedComponents.push(...nested.linkedComponents);
				// The nested barrel is republished under the specifier this module
				// would import it by, so one re-export segment steps into it.
				if (nested.sharedReexports.length > 0) {
					publishInterface(specifier, {
						passId: 'module-graph-interface',
						filename: target,
						exports: [],
						reexports: nested.sharedReexports,
						render: { version: 1, components: [] },
					});
					sharedReexports.push({
						exportName: reexport.exportName,
						importedName: reexport.importedName,
						source: specifier,
					});
				}
				continue;
			}
			const targetInterface = readInterface(target);
			if (!targetInterface) continue;
			const component = componentExportedAs(targetInterface, reexport.importedName);
			const sharedDefinition = targetInterface.sharedDefinitions?.some(
				(candidate) => candidate.exportName === reexport.importedName,
			);
			if (!component && !sharedDefinition) {
				// A `.tsui` module re-exporting a component it does not declare: follow it, keeping the outer name.
				const forwarded = walkBarrel(
					target,
					prefix,
					new Set([...seen, filename]),
					reexport.importedName,
				);
				for (const linked of forwarded.linkedComponents) {
					linkedComponents.push({
						...linked,
						exportPath: [...exportPath, ...linked.exportPath.slice(prefix.length + 1)],
					});
				}
				continue;
			}
			publishInterface(specifier, targetInterface);
			linkChild(target, specifier);
			if (component) {
				linkedComponents.push({
					exportPath,
					source: specifier,
					...componentImport(component),
					componentName: component.componentName,
				});
			}
			if (sharedDefinition) {
				sharedReexports.push({
					exportName: reexport.exportName,
					importedName: reexport.importedName,
					source: specifier,
				});
			}
		}
		return { linkedComponents, sharedReexports };
	};

	// `export * from`: every named export of the target joins this module's own names; `default` never does.
	const walkStar = (
		target: string,
		specifier: string,
		prefix: ReadonlyArray<string>,
		seen: ReadonlySet<string>,
		selectedExport?: string,
	): BarrelWalk => {
		const named = (exportName: string | undefined): exportName is string =>
			exportName !== undefined &&
			exportName !== 'default' &&
			(selectedExport === undefined || exportName === selectedExport);
		if (selectedExport === 'default') return { linkedComponents: [], sharedReexports: [] };
		const nested = walkBarrel(target, prefix, seen, selectedExport);
		const linkedComponents = nested.linkedComponents.filter((linked) =>
			named(linked.exportPath[prefix.length]),
		);
		const sharedReexports = nested.sharedReexports.filter((reexport) =>
			named(reexport.exportName),
		);
		const targetInterface = MARKLESS_SOURCE_ID.test(target) ? readInterface(target) : null;
		if (!targetInterface) return { linkedComponents, sharedReexports };
		const components = targetInterface.render.components.flatMap((component) =>
			[component.exportName, ...(component.otherExportNames ?? [])]
				.filter(named)
				.map((exportName) => ({ exportName, component })),
		);
		const sharedNames = (targetInterface.sharedDefinitions ?? [])
			.map((candidate) => candidate.exportName)
			.filter(named);
		if (components.length === 0 && sharedNames.length === 0)
			return { linkedComponents, sharedReexports };
		publishInterface(specifier, targetInterface);
		linkChild(target, specifier);
		for (const { exportName, component } of components)
			linkedComponents.push({
				exportPath: [...prefix, exportName],
				source: specifier,
				...componentImport(component),
				componentName: component.componentName,
			});
		for (const exportName of sharedNames)
			sharedReexports.push({ exportName, importedName: exportName, source: specifier });
		return { linkedComponents, sharedReexports };
	};

	for (const moduleImport of input.moduleImports) {
		if (moduleImport.typeOnly) continue;
		if (!moduleImport.source.startsWith('.')) continue;
		if (
			MARKLESS_SOURCE_ID.test(moduleImport.source) &&
			!(
				input.followTsrxImports &&
				Object.hasOwn(input.resolution, moduleLinkResolutionKey(moduleImport.source, input.parent))
			)
		)
			continue;
		const barrel = resolveId(moduleImport.source, input.parent);
		// An import that names no module in this build is not a barrel to follow.
		if (barrel === undefined || barrel === null) continue;
		const ownInterface = MARKLESS_SOURCE_ID.test(barrel) ? readInterface(barrel) : undefined;
		if (ownInterface === undefined && MARKLESS_SOURCE_ID.test(barrel)) continue;
		const selectedExport =
			moduleImport.kind === 'default'
				? 'default'
				: moduleImport.kind === 'named'
					? moduleImport.importedName
					: undefined;
		const { linkedComponents, sharedReexports } = walkBarrel(
			barrel,
			[],
			new Set(),
			selectedExport,
		);
		if (ownInterface !== undefined) {
			// A `.tsui` module keeps its own surface; only the components it re-exports are added.
			if (ownInterface !== null && linkedComponents.length > 0) {
				publishInterface(moduleImport.source, { ...ownInterface, linkedComponents });
			}
			continue;
		}
		if (linkedComponents.length === 0 && sharedReexports.length === 0) continue;
		publishInterface(moduleImport.source, {
			passId: 'module-graph-interface',
			filename: barrel,
			exports: [],
			linkedComponents,
			...(sharedReexports.length > 0 ? { reexports: sharedReexports } : {}),
			render: { version: 1, components: [] },
		});
	}

	return {
		passId: MODULE_LINK_PASS_ID,
		interfaces,
		children,
		diagnostics,
		pendingResolutions,
		pendingInterfaces,
	};
}

/**
 * The interfaces a module compiles against: the barrel walk's entries under the
 * linked ones, except that a `.tsui` module's own interface keeps the
 * components the walk found it re-exporting.
 */
export function overlayBarrelInterfaces(
	barrel: Readonly<Record<string, ModuleGraphInterfaceArtifact>>,
	linked: Readonly<Record<string, ModuleGraphInterfaceArtifact>>,
): Record<string, ModuleGraphInterfaceArtifact> {
	const interfaces = { ...barrel, ...linked };
	for (const [key, entry] of Object.entries(linked)) {
		const walked = barrel[key];
		if (walked?.linkedComponents && walked.filename === entry.filename && walked !== entry)
			interfaces[key] = mergeBarrelInterfaces(entry, walked);
	}
	return interfaces;
}

// Two interfaces published under one key for one resolved file: the halves the
// walk gathered separately (components under one spelling, shared re-exports
// under the other) become one interface instead of the second erasing the first.
function mergeBarrelInterfaces(
	existing: ModuleGraphInterfaceArtifact,
	published: ModuleGraphInterfaceArtifact,
): ModuleGraphInterfaceArtifact {
	// The half that actually read the module owns the render and the rest of the
	// surface; a republished barrel carries an empty one by construction.
	const base = published.render.components.length > existing.render.components.length
		? published
		: existing;
	const other = base === existing ? published : existing;
	const linkedComponents = dedupeBy(
		[...(existing.linkedComponents ?? []), ...(published.linkedComponents ?? [])],
		(component) => `${component.exportPath.join('\0')}\0${component.source}`,
	);
	const reexports = dedupeBy(
		[...(existing.reexports ?? []), ...(published.reexports ?? [])],
		(reexport) => `${reexport.exportName}\0${reexport.source}`,
	);
	return {
		...base,
		...(base.exports.length === 0 && other.exports.length > 0 ? { exports: other.exports } : {}),
		...(base.sharedDefinitions === undefined && other.sharedDefinitions !== undefined
			? { sharedDefinitions: other.sharedDefinitions }
			: {}),
		...(linkedComponents.length > 0 ? { linkedComponents } : {}),
		...(reexports.length > 0 ? { reexports } : {}),
	};
}

function dedupeBy<Entry>(entries: ReadonlyArray<Entry>, key: (entry: Entry) => string): Entry[] {
	return [...new Map(entries.map((entry) => [key(entry), entry])).values()];
}

function barrelUnresolvedDiagnostic(
	filename: string,
	reexport: ModuleGraphInterfaceReexport,
): CompilerDiagnostic {
	return {
		code: 'MARKLESS_COMPONENT_BARREL_UNRESOLVED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'Component barrel re-export does not resolve',
		message: `MARKLESS_COMPONENT_BARREL_UNRESOLVED: ${JSON.stringify(filename)} re-exports ${JSON.stringify(reexport.exportName)} from ${JSON.stringify(reexport.source)}, which does not resolve to a module.`,
		why: 'A barrel names the parts module rather than the components, so a re-export that resolves to nothing would silently drop every component behind it.',
		passId: MODULE_LINK_PASS_ID,
		artifactKeys: ['linkedModuleGraph'],
		source: filename,
		suggestions: [
			{
				message: `Check that ${JSON.stringify(reexport.source)} exists next to ${JSON.stringify(filename)} and is reachable by this build's resolver.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_COMPONENT_BARREL_UNRESOLVED',
	};
}
