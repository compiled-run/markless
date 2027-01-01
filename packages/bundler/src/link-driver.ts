// Performs the I/O the `module-link` and `delegate-children` compiler passes
// may not: resolves specifiers, forces child loads, awaits sealing, imports a
// delegate's compiled JavaScript, then calls the passes. Nothing here decides
// what a child is or what it contributes; those verdicts belong to
// `@markless/compiler`, whose passes have no resolve, no load and no import.
import type { ClientGraphGate } from './build/runtime-parts.ts';
import {
	type ArtifactChildMaterialization,
	type CaptureAnalysisArtifact,
	type CompileTsrxModuleInput,
	type CompilerDiagnostic,
	type DelegateImportFailure,
	type LinkedArtifactChild,
	type LinkedInterfaceClaim,
	type LinkedInterfaceImport,
	type LinkedModuleChildResolution,
	type LinkedClaimsArtifact,
	type LinkedModuleGraphArtifact,
	type ModuleGraphInterfaceArtifact,
	type ModuleLinkRequest,
	type ModuleLinkResolutionTable,
	compileTsrxModule,
	computeLinkedInterfaces,
	delegateChildRenderPlan,
	delegateChildRendering,
	delegateChildResolutionRequests,
	importSpecifierSpans,
	linkBarrelComponents,
	linkClaimManifests,
	linkDelegateChildren,
	linkImportedModules,
	linkedModuleChildDiagnostics,
	linkedModuleImportRequests,
	linkedModuleClaimPlan,
	linkedModuleLoadSource,
	linkedSymbolRouteRequests,
	moduleLinkResolutionKey,
	planDelegateChildren,
	planLinkedModuleChildren,
	republishedClaimSources,
	uniqueLinkedModuleChildren,
} from '@markless/compiler';
import { isMarklessSourceFile } from '@markless/compiler/source-files';
import { dirname, isAbsolute, relative, resolve } from 'pathe';
import { withQuery } from 'ufo';
import type { BuildDelegateLoader, DelegateSpecifierResolve } from './build/delegate-loader.ts';
import { yieldToEventLoop } from './event-loop.ts';
import { fileUrlFor } from './file-url.ts';
import { leadsNowhere, throwMissingImports } from './hooks/missing-imports.ts';
import type { ModuleMetadataRegistry } from './module-metadata-registry.ts';
import type { ModuleSources } from './module-sources.ts';
import type { ListFiles } from './nearest-file.ts';
import { MARKLESS_VIRTUAL_PREFIX } from './transform.ts';
import type {
	MarklessEnvironment,
	MarklessModuleLinkArtifact,
	MarklessRolldownOptions,
	MarklessTransformManifest,
	TransformTsrxModuleResult,
} from './types.ts';
import { TSRX_SOURCE_FILE, isRelativeImport, pathname } from './virtual-ids.ts';

type ResolvedImport =
	| { readonly id: string; readonly external?: unknown; readonly meta?: object }
	| string
	| null;

export type LinkResolveContext = {
	readonly environment?: unknown;
	addWatchFile?: (filename: string) => void;
	resolve(
		source: string,
		importer?: string,
		options?: { readonly skipSelf?: boolean; readonly custom?: Readonly<Record<string, unknown>> },
	): Promise<ResolvedImport>;
};

export type LinkLoadContext = {
	load?: (input: { readonly id: string }) => Promise<unknown> | unknown;
	getModuleInfo?: (id: string) => unknown;
};

export type LinkForceOptions = Pick<
	MarklessRolldownOptions & {
		prerenderWakeChannel?: boolean;
		callerDecided?: { readonly gate: Pick<ClientGraphGate, 'published'> };
	},
	'dev' | 'devServer' | 'prerenderWakeChannel' | 'callerDecided'
>;

export type LinkGraphReaders = {
	readonly moduleArtifacts: ReadonlyMap<string, MarklessModuleLinkArtifact>;
	readonly metadata: ModuleMetadataRegistry;
	// A parent mid-transform is not in the registry yet, so its own manifest
	// answers for it.
	readonly parentManifest?: Pick<MarklessTransformManifest, 'captureMetadata'>;
	// Set only while linking render data reached from a materialized route root.
	// The pass records the `(root, source)` reach; the id that transports it is
	// still minted here.
	readonly renderDataReachRoot?: string;
	readonly reachedRenderDataSource?: (source: string, root: string) => string;
};

// The symbols-only route of a source: the module id a parent's resolver reaches
// a child's symbols through. Virtual module naming is the bundler's.
export function symbolRouteSource(source: string): string {
	return withQuery(source, { 'markless-symbols': null });
}

// The resolver every emitted sibling of a source must share. Virtual module
// naming is the bundler's, so the id is spelled here and handed to the pass.
function resolverVirtualModuleId(source: string): string {
	return `${MARKLESS_VIRTUAL_PREFIX}resolver:${encodeURIComponent(source)}`;
}

// Runs the `claim-manifest` pass over the registry once the barrier says every
// requested source has finished publishing. Waiting is the driver's; deciding
// who owns what is the pass's. An `unawaited` source is a cycle, read as it stands.
export function linkedClaims(
	metadata: ModuleMetadataRegistry,
	sources: ReadonlyArray<string>,
	environment: MarklessEnvironment,
	unawaited: ReadonlySet<string> = new Set(),
): LinkedClaimsArtifact<MarklessTransformManifest> {
	for (const source of sources) {
		if (!unawaited.has(source)) metadata.assertSourceClaimsSealed(environment, source);
	}
	const requests = sources.map((source) => ({
		source,
		resolverId: resolverVirtualModuleId(source),
	}));
	return linkClaimManifests({
		byEmittedModule: metadata.symbolClaimMapForResolvers(
			requests.map((request) => request.resolverId),
		),
		sources: requests,
	});
}

export function sourceSymbolManifest(
	metadata: ModuleMetadataRegistry,
	source: string,
	environment: MarklessEnvironment,
	unawaited?: ReadonlySet<string>,
): MarklessTransformManifest | undefined {
	const artifact = linkedClaims(metadata, [source], environment, unawaited);
	const contradiction = artifact.diagnostics[0];
	if (contradiction) throw new Error(contradiction.message);
	return artifact.bySource[source];
}

async function resolveModuleLinkRequests(
	context: LinkResolveContext,
	requests: ReadonlyArray<ModuleLinkRequest>,
	fallbackSource: (parent: string, specifier: string) => string,
): Promise<ModuleLinkResolutionTable> {
	const entries = await Promise.all(
		requests.map(async (request) => {
			const resolved = await context.resolve(request.specifier, request.parent, {
				skipSelf: true,
			});
			const id =
				typeof resolved === 'string'
					? resolved
					: resolved && 'id' in resolved
						? String(resolved.id)
						: undefined;
			return [
				moduleLinkResolutionKey(request.specifier, request.parent),
				id === undefined
					? {
							// Already query-free; pathname() would read a `#` subpath import as a URL hash and return "".
							id: fallbackSource(request.parent, request.specifier),
							external: false,
							kind: 'fallback' as const,
						}
					: {
							id: pathname(id),
							external:
								typeof resolved === 'object' && resolved !== null
									? Boolean(resolved.external)
									: false,
							kind: 'resolved' as const,
						},
			] as const;
		}),
	);
	return Object.fromEntries(entries);
}

export async function resolveImportedModuleInterfaces(
	context: LinkResolveContext,
	parent: string,
	moduleImports: ReadonlyArray<{ readonly source: string }>,
	fallbackSource: (parent: string, specifier: string) => string,
): Promise<LinkedModuleChildResolution[]> {
	const requests = linkedModuleImportRequests(parent, moduleImports);
	const children = planLinkedModuleChildren(
		requests,
		await resolveModuleLinkRequests(context, requests, fallbackSource),
	);
	// A Markdown file that another plugin reads is that plugin's own module.
	return children.filter(
		({ specifier, source }) =>
			TSRX_SOURCE_FILE.test(specifier) || TSRX_SOURCE_FILE.test(source),
	);
}

// The walk in `module-link` asks; this performs the I/O it may not: resolves
// each specifier the walk reached, and reads the module-graph interface of each
// file it reached, compiling one this build has not linked yet. The pass is
// called again after every round until it asks for nothing more.
const BARREL_WALK_ROUNDS = 32;

/** What naming a re-export of a file that is not there asks of the project. */
type ProjectFiles = {
	getRoot(): string | undefined;
	readonly listFiles: ListFiles;
	readonly isFile: (path: string) => boolean;
};

export async function linkBarrelComponentInterfaces(
	context: LinkResolveContext,
	sources: ModuleSources,
	parent: string,
	moduleImports: ReadonlyArray<{ readonly source: string }>,
	artifacts: ReadonlyMap<string, MarklessModuleLinkArtifact>,
	compileInput: (filename: string, source: string) => CompileTsrxModuleInput,
	project: ProjectFiles,
	resolvedImports: ReadonlyArray<LinkedModuleChildResolution> = [],
): Promise<{
	readonly interfaces: Record<string, ModuleGraphInterfaceArtifact>;
	readonly children: ReadonlyArray<LinkedModuleChildResolution>;
}> {
	const resolution: Record<string, string | null> = {};
	// Imports the caller already resolved: a `.tsui` one is followed for its re-exports at no further resolve.
	const imported = new Set<string>();
	for (const resolved of resolvedImports)
		if (!resolved.externalized) {
			const id = pathname(resolved.source);
			resolution[moduleLinkResolutionKey(resolved.specifier, resolved.parent)] = id;
			imported.add(id);
		}
	// A direct import is already in the module graph; watching it as well breaks a server runner's HMR.
	const watchFile = (file: string) => {
		if (!imported.has(file)) context.addWatchFile?.(file);
	};
	const interfacesByFile = new Map<string, ModuleGraphInterfaceArtifact | null>();
	const rebase = (target: string) => {
		const specifier = relative(dirname(parent), target);
		return specifier.startsWith('.') ? specifier : `./${specifier}`;
	};
	const packageBarrels = await packageBarrelSpecifiers(
		context,
		sources,
		parent,
		moduleImports,
		rebase,
	);
	const textOf = (filename: string) => sources.textOf(context, filename);
	const passImports =
		packageBarrels.size === 0
			? moduleImports
			: moduleImports.map((moduleImport) => {
					const barrel = packageBarrels.get(moduleImport.source);
					return barrel ? { ...moduleImport, source: barrel.specifier } : moduleImport;
				});
	for (const barrel of packageBarrels.values()) {
		resolution[moduleLinkResolutionKey(barrel.specifier, parent)] = barrel.id;
	}
	const passInput = () => ({
		parent,
		moduleImports: passImports,
		resolution,
		moduleInterface: (filename: string) => interfacesByFile.get(filename),
		rebase,
		followTsrxImports: resolvedImports.length > 0,
	});

	let artifact = linkBarrelComponents(passInput());
	for (
		let round = 0;
		artifact.pendingResolutions.length + artifact.pendingInterfaces.length > 0;
		round += 1
	) {
		if (round === BARREL_WALK_ROUNDS) {
			throw new Error(
				`MARKLESS_COMPONENT_BARREL_UNRESOLVED: Module ${JSON.stringify(parent)} re-exports through more than ${BARREL_WALK_ROUNDS} chained barrels.`,
			);
		}
		await Promise.all(
			artifact.pendingResolutions.map(async (request) => {
				const resolved = await context.resolve(request.specifier, request.parent, {
					skipSelf: true,
				});
				const id = typeof resolved === 'string' ? resolved : resolved?.id;
				resolution[moduleLinkResolutionKey(request.specifier, request.parent)] =
					id && !leadsNowhere(resolved) ? pathname(String(id)) : null;
			}),
		);
		await Promise.all(
			artifact.pendingInterfaces.map(async (filename) => {
				interfacesByFile.set(
					filename,
					await barrelModuleInterface(filename, textOf, artifacts, compileInput, watchFile),
				);
			}),
		);
		artifact = linkBarrelComponents(passInput());
	}
	// The pass decides; a barrel it could not follow stays fail-closed.
	const [diagnostic] = artifact.diagnostics;
	if (diagnostic) {
		const barrel = diagnostic.source ?? parent;
		const source = (await textOf(barrel)) ?? '';
		const spans = importSpecifierSpans(source, barrel, { usedAsValue: true });
		await throwMissingImports({
			filename: barrel,
			source,
			root: project.getRoot(),
			listFiles: project.listFiles,
			isFile: project.isFile,
			specifiers: spans.keys(),
			spans: () => spans,
			resolve: (specifier) => context.resolve(specifier, barrel, { skipSelf: true }),
			environment: context.environment,
			compiling: parent,
		});
		throw new Error(diagnostic.message);
	}
	return {
		interfaces: republishPackageBarrels(artifact.interfaces, packageBarrels),
		children: artifact.children,
	};
}

// The walk saw the dependency barrel under the path spelling it was offered;
// the importing module wrote the package specifier, so that is the key its
// compile looks the interface up by.
function republishPackageBarrels(
	linked: Record<string, ModuleGraphInterfaceArtifact>,
	packageBarrels: ReadonlyMap<string, PackageBarrel>,
): Record<string, ModuleGraphInterfaceArtifact> {
	if (packageBarrels.size === 0) return linked;
	const reexported = new Set(
		Object.values(linked).flatMap((entry) =>
			(entry.reexports ?? []).map((reexport) => reexport.source),
		),
	);
	const interfaces = { ...linked };
	for (const [source, barrel] of packageBarrels) {
		const entry = linked[barrel.specifier];
		if (!entry) continue;
		interfaces[source] = entry;
		// One key per interface: a second spelling of the same file makes the
		// compiler's filename fallback ambiguous.
		if (!reexported.has(barrel.specifier)) delete interfaces[barrel.specifier];
	}
	return interfaces;
}

type PackageBarrel = { readonly specifier: string; readonly id: string };

/**
 * A dependency package's barrel, offered to the walk under the path spelling it
 * follows. Only a package that declares it ships Markless source is followed:
 * its modules compile in this build, so an interface for them can exist. Any
 * other dependency contributes none and the call behind it stays fail-closed.
 */
async function packageBarrelSpecifiers(
	context: LinkResolveContext,
	sources: ModuleSources,
	parent: string,
	moduleImports: ReadonlyArray<{ readonly source: string }>,
	rebase: (target: string) => string,
): Promise<ReadonlyMap<string, PackageBarrel>> {
	const specifiers = [
		...new Set(moduleImports.map((moduleImport) => moduleImport.source)),
	].filter(
		(source) =>
			!isRelativeImport(source) &&
			!isAbsolute(source) &&
			!source.startsWith('\0') &&
			!TSRX_SOURCE_FILE.test(source),
	);
	const entries = await Promise.all(
		specifiers.map(async (source) => {
			const resolved = await context.resolve(source, parent, { skipSelf: true });
			if (typeof resolved === 'object' && resolved !== null && Boolean(resolved.external)) {
				return null;
			}
			const raw = typeof resolved === 'string' ? resolved : resolved?.id;
			if (!raw) return null;
			const id = pathname(String(raw));
			if (!isAbsolute(id) || !MARKLESS_SOURCE_FILE.test(id)) return null;
			if (!(await sources.has(context, id))) return null;
			if (!(await shipsMarklessSource(context, sources, dirname(id)))) return null;
			return [source, { specifier: rebase(id), id }] as const;
		}),
	);
	return new Map(entries.filter((entry) => entry !== null));
}

const MARKLESS_SOURCE_FILE = /\.(?:m?ts|tsx|tsui)$/;

const shipsMarklessSourceBySources = new WeakMap<ModuleSources, Map<string, Promise<boolean>>>();

// `publishConfig.marklessShipsSource` is the package's own declaration that its
// tarball is source compiled by the consumer's build.
function shipsMarklessSource(
	context: LinkResolveContext,
	sources: ModuleSources,
	directory: string,
): Promise<boolean> {
	let byDirectory = shipsMarklessSourceBySources.get(sources);
	if (!byDirectory) shipsMarklessSourceBySources.set(sources, (byDirectory = new Map()));
	let ships = byDirectory.get(directory);
	if (!ships) byDirectory.set(directory, (ships = nearestPackageShips(context, sources, directory)));
	return ships;
}

async function nearestPackageShips(
	context: LinkResolveContext,
	sources: ModuleSources,
	directory: string,
): Promise<boolean> {
	const manifest = await sources.textOf(context, resolve(directory, 'package.json'));
	const parent = dirname(directory);
	if (manifest === undefined)
		return parent !== directory && shipsMarklessSource(context, sources, parent);
	try {
		return JSON.parse(manifest)?.publishConfig?.marklessShipsSource === true;
	} catch {
		return false;
	}
}

// Any other file re-exports nothing, and a binary one has no text.
const RE_EXPORTING_FILE = /\.(?:[cm]?[jt]sx?|mdx?)$/;

// Compiled with the input this module's own transform compiles it with, so the two share one compile.
async function barrelModuleInterface(
	filename: string,
	textOf: (filename: string) => Promise<string | undefined>,
	artifacts: ReadonlyMap<string, MarklessModuleLinkArtifact>,
	compileInput: (filename: string, source: string) => CompileTsrxModuleInput,
	watchFile?: (filename: string) => void,
): Promise<ModuleGraphInterfaceArtifact | null> {
	const known = artifacts.get(filename)?.moduleGraphInterface;
	if (known) {
		watchFile?.(filename);
		return known;
	}
	if (!isMarklessSourceFile(filename) && !RE_EXPORTING_FILE.test(filename)) return null;
	const source = await textOf(filename);
	if (source === undefined) return null;
	watchFile?.(filename);
	await yieldToEventLoop();
	const compiled = await compileTsrxModule(compileInput(filename, source));
	return compiled.moduleGraphInterface;
}

export async function resolveImportedChildren(
	context: LinkResolveContext,
	parent: string,
	manifest: Pick<MarklessTransformManifest, 'symbolRoutes'>,
	fallbackSource: (parent: string, specifier: string) => string,
): Promise<LinkedModuleChildResolution[]> {
	const requests = linkedSymbolRouteRequests(parent, manifest.symbolRoutes);
	return planLinkedModuleChildren(
		requests,
		await resolveModuleLinkRequests(context, requests, fallbackSource),
	);
}

// Loads every child the pass says still needs one, publishes the claim sources
// it named, and awaits sealing. An externalized child yields no load source, so
// a bare external id can never reach `this.load`. Returns the children the
// barrier could not wait on because they are blocked on this module.
export async function forceImportedModules(
	context: LinkLoadContext,
	children: ReadonlyArray<LinkedModuleChildResolution>,
	moduleArtifacts: ReadonlyMap<string, MarklessModuleLinkArtifact>,
	metadata: ModuleMetadataRegistry,
	options: LinkForceOptions,
	environment: MarklessEnvironment,
): Promise<Set<string>> {
	for (const child of children) {
		const artifact = moduleArtifacts.get(child.source);
		// A child waiting on this parent cannot finish first, so the parent links its first pass.
		const pendingRequest =
			options.dev === true ||
			metadata.waitsOn(environment, child.source, pathname(child.parent))
				? undefined
				: artifact?.provisionalUntil;
		// A dev failure may come from an import edited since, which invalidates only that import, so it compiles again.
		const staleFailure =
			options.dev === true &&
			metadata.compileFailedAndIdle(environment, child.source) &&
			!metadata.waitsOn(environment, child.source, pathname(child.parent));
		const loadSource =
			linkedModuleLoadSource(
				child,
				artifact !== undefined && pendingRequest === undefined && !staleFailure,
			) &&
			(pendingRequest ?? firstLoadSource(child.source, environment, options));
		if (loadSource !== undefined) {
			await metadata.whileWaiting(
				environment,
				pathname(child.parent),
				child.source,
				async () => {
					if (options.dev === true) {
						await options.devServer?.transformRequest(loadSource, environment);
					} else if (typeof context.load === 'function') {
						await loadPublished(context, loadSource, options);
					}
				},
			);
		}
		// Read the child's metadata only once it has been forced: the claim plan
		// is a fact about the loaded module, not about the request for it.
		const plan = linkedModuleClaimPlan({
			child,
			captureMetadata: metadata.captureMetadataForSource(child.source),
			clientEnvironment: environment === 'client',
			completeWakeVariants: options.prerenderWakeChannel === true,
			symbolRouteSource,
			resumeSource: (source) => withQuery(source, { 'markless-resume': null }),
			wakeSource: (source) => withQuery(source, { 'markless-prerender-wake': null }),
		});
		if (plan.expectClaims && typeof context.getModuleInfo === 'function') {
			metadata.expectSourceSymbolClaims(environment, child.source, plan.claimSources);
		}
		if (plan.claimSources.length > 0) {
			if (options.dev === true) {
				await Promise.all(
					plan.claimSources.map((source) =>
						compileExpectedVariant(metadata, child.source, source, options, environment),
					),
				);
			} else if (typeof context.load === 'function') {
				// Sequential, and it has to stay that way: loading these in parallel let
				// module registration land in completion order, so an unchanged tree built
				// different chunk contents (and a different chunk COUNT) run to run.
				for (const id of plan.claimSources) await loadPublished(context, id, options);
			}
		}
		if (plan.seal) await metadata.sealSourceSymbolClaims(environment, child.source);
	}
	return await awaitChildClaimPublications(metadata, children, environment);
}

// Whoever waits for the variant waits until it compiles, so a request that ends without a compile must not leave it expected.
async function compileExpectedVariant(
	metadata: ModuleMetadataRegistry,
	source: string,
	variant: string,
	{ devServer }: LinkForceOptions,
	environment: MarklessEnvironment,
): Promise<void> {
	try {
		await devServer?.transformRequest(variant, environment);
		// Answered with the compile of the text before a save, whose claims that save dropped.
		if (metadata.nothingCompiles(environment, source, variant)) {
			devServer?.invalidateModule?.(variant, environment);
			await devServer?.transformRequest(variant, environment);
		}
	} catch (error) {
		// A closing server refuses the request, and it closes only once every waiter has ended.
		metadata.refuseSourceSymbolClaims(environment, source, variant, error);
		throw error;
	}
}

// A component held back for its callers has published what its importers read; waiting for its code would wait for them.
async function loadPublished(
	context: LinkLoadContext,
	id: string,
	{ callerDecided }: LinkForceOptions,
): Promise<void> {
	const load = context.load!({ id });
	await (callerDecided ? Promise.race([load, callerDecided.gate.published(id)]) : load);
}

// The claim plan loads the symbols module anyway; a plain one forced here joins the graph only when no variant had started yet.
function firstLoadSource(
	source: string,
	environment: MarklessEnvironment,
	options: LinkForceOptions,
): string {
	return environment === 'client' && options.dev !== true ? symbolRouteSource(source) : source;
}

/**
 * Re-enters the publication barrier immediately before claims are read. Any
 * await between forcing a child and reading it reopens the window a sibling can
 * start compiling in. Callers must invoke this with no further await before the
 * read: the registry state it settles is the state the read sees. Returns the
 * child sources that could not be awaited because they are blocked on the parent.
 *
 * With `sourceForModuleId` it also covers the files whose claims the children
 * pass up, which linking imported symbols reads as well.
 */
export async function awaitChildClaimPublications(
	metadata: ModuleMetadataRegistry,
	children: ReadonlyArray<LinkedModuleChildResolution>,
	environment: MarklessEnvironment,
	sourceForModuleId?: (moduleId: string) => string,
): Promise<Set<string>> {
	// Asked again on every pass: a child that publishes meanwhile can pass up other claims.
	const reads = () =>
		children.flatMap((child) => {
			const passedUp = sourceForModuleId
				? republishedClaimSources(child.source, {
						captureMetadataForSource: (source) => metadata.captureMetadataForSource(source),
						sourceForModuleId,
					})
				: [];
			return [child.source, ...passedUp].map((source) => ({
				source,
				waiter: pathname(child.parent),
			}));
		});
	// Waiting on one child lets a sibling of another start, so the pass repeats until none waits.
	for (let waited = true; waited;) {
		waited = false;
		for (const { source, waiter } of reads()) {
			if (!metadata.claimsStillPublishing(environment, source, waiter)) continue;
			waited = true;
			await metadata.awaitSourceClaimsPublished(environment, source, waiter);
		}
	}
	return new Set(
		reads()
			.filter(({ source, waiter }) => metadata.waitsOn(environment, source, waiter))
			.map(({ source }) => source),
	);
}

export function mergeLinkedModuleChildren(
	...sets: ReadonlyArray<ReadonlyArray<LinkedModuleChildResolution>>
): LinkedModuleChildResolution[] {
	return uniqueLinkedModuleChildren(sets.flat());
}

// The pass call itself: readers are bound here so the pass never touches the
// bundler's registry, its virtual module names, or a plugin context.
export function linkModuleGraph(
	children: ReadonlyArray<LinkedModuleChildResolution>,
	readers: LinkGraphReaders,
): LinkedModuleGraphArtifact {
	return linkImportedModules({
		children,
		moduleArtifacts: readers.moduleArtifacts,
		captureMetadataForSource: (source) => readers.metadata.captureMetadataForSource(source),
		parentCaptureMetadataForSource: (parent) => parentCaptureMetadata(parent, readers),
		symbolRouteSource,
		...(readers.renderDataReachRoot !== undefined && readers.reachedRenderDataSource
			? {
					renderDataReachRoot: readers.renderDataReachRoot,
					reachedRenderDataSource: readers.reachedRenderDataSource,
				}
			: {}),
	});
}

function parentCaptureMetadata(
	parent: string,
	readers: LinkGraphReaders,
): CaptureAnalysisArtifact | undefined {
	return (
		readers.parentManifest?.captureMetadata ??
		readers.metadata.captureMetadataForSource(pathname(parent))
	);
}

// Whether the bundler considers this id an entry module. Reading a plugin
// context is bundler I/O; what an entry may compose is the pass's verdict.
export function moduleIsEntry(
	context: { getModuleInfo?(id: string): { readonly isEntry?: boolean } | null },
	id: string,
): boolean {
	try {
		return context.getModuleInfo?.(id)?.isEntry === true;
	} catch {
		// Unknown entry posture cannot authorize page-root materialization.
		return false;
	}
}

// What the linker materialized, plus every delegate whose `import()` rejected:
// the failure keeps the source and the original error the pass cannot observe,
// and the pass's own diagnostics travel with them so a caller can report them.
export type DelegateChildMaterializationResult = {
	readonly materializations: Readonly<Record<string, ArtifactChildMaterialization>>;
	readonly importFailures: ReadonlyArray<DelegateImportFailure>;
	readonly diagnostics: ReadonlyArray<CompilerDiagnostic>;
};

export type DelegateWarnContext = { warn?: (message: string) => void };

// Reports the delegates whose `import()` rejected as build warnings. The pass
// owns the message; the module still skips, so this never fails the build.
export function warnDelegateImportFailures(
	pluginContext: DelegateWarnContext,
	result: Pick<DelegateChildMaterializationResult, 'diagnostics' | 'importFailures'>,
): void {
	if (typeof pluginContext.warn !== 'function' || result.importFailures.length === 0) return;
	const failed = new Set(result.importFailures.map((failure) => failure.source));
	for (const diagnostic of result.diagnostics) {
		if (diagnostic.source !== undefined && failed.has(diagnostic.source)) {
			pluginContext.warn(diagnostic.message);
		}
	}
}

// A dependency that ships TypeScript source: Node refuses to type-strip under
// node_modules, so a plain `import()` can never load one of these.
const isSourceShippedDelegate = (source: string) =>
	/\.(?:m|c)?tsx?$/.test(source) || isMarklessSourceFile(source);

// How a delegate module is executed. The build environment's module runner is
// the only loader that can run a source-shipped package, because it applies the
// same transform pipeline the app's own modules go through.
export type DelegateModuleImport = (source: string) => Promise<unknown>;

// One module table per build: a delegate imported by several pages is executed
// once, and a delegate that failed once is not retried on every later edge.
export type DelegateModuleCache = ReturnType<typeof createDelegateModuleCache>;

export function createDelegateModuleCache() {
	const loaded = new Map<string, Record<string, unknown>>();
	const failures = new Map<string, string>();
	return {
		failureFor(source: string) {
			return failures.get(source);
		},
		moduleFor(source: string) {
			return loaded.get(source);
		},
		async load(
			source: string,
			importModule: DelegateModuleImport | undefined,
		): Promise<Record<string, unknown> | undefined> {
			const cached = loaded.get(source);
			if (cached) return cached;
			if (failures.has(source)) return undefined;
			let firstMessage: string | undefined;
			// The runner runs first for source-shipped delegates; a plain `import()`
			// of raw TypeScript is refused before it can produce a module.
			for (const load of importModule && isSourceShippedDelegate(source)
				? [importModule, nodeImport]
				: [nodeImport, ...(importModule ? [importModule] : [])]) {
				try {
					const module = (await load(source)) as Record<string, unknown>;
					loaded.set(source, module);
					return module;
				} catch (error) {
					firstMessage ??= error instanceof Error ? error.message : String(error);
				}
			}
			failures.set(source, firstMessage ?? 'the delegate module could not be loaded.');
			return undefined;
		},
		clear() {
			loaded.clear();
			failures.clear();
		},
	};
}

function nodeImport(source: string): Promise<unknown> {
	return import(fileUrlFor(source));
}

// The build's own module table and loader, so every delegate edge in a build
// shares one execution of a given dependency. A dev server hands over its module
// runner; `vite build` has none, so the build-mode loader compiles the delegate
// itself and resolves its imports through the build's own resolver.
export function delegateLoadOptions(
	ctx: {
		readonly state: {
			readonly delegateModules: DelegateModuleCache;
			readonly buildDelegateLoader: BuildDelegateLoader;
		};
		readonly sources: ModuleSources;
		readonly internalOptions: {
			readonly devServer?: { readonly importModule?: DelegateModuleImport };
		};
		readonly getRoot?: () => string | undefined;
	},
	resolveContext: LinkResolveContext,
) {
	const { buildDelegateLoader } = ctx.state;
	const resolve = buildDelegateSpecifierResolve(resolveContext);
	return {
		modules: ctx.state.delegateModules,
		importModule:
			ctx.internalOptions.devServer?.importModule ??
			((source: string) => buildDelegateLoader.load(source, resolve, ctx.getRoot?.(), (file) =>
				ctx.sources.textOf(resolveContext, file),
			)),
	};
}

function buildDelegateSpecifierResolve(context: LinkResolveContext): DelegateSpecifierResolve {
	return async (specifier, importer) => {
		const resolved = await context.resolve(specifier, importer, { skipSelf: true });
		if (typeof resolved === 'string') return resolved;
		if (!resolved || resolved.external) return undefined;
		return String(resolved.id);
	};
}

// Performs the I/O the `delegate-children` pass may not: resolves each edge,
// loads the dependency's module, and calls its `renderSsr`. It is the one place
// a linker executes code the compiler did not produce, which is exactly why it
// lives here and not in the pass.
export function moduleLinkArtifact(
	result: Pick<
		TransformTsrxModuleResult,
		'interfaceHash' | 'moduleGraphInterface' | 'moduleImports' | 'artifactChildren' | 'compiledRecords'
	>,
): MarklessModuleLinkArtifact {
	return {
		interfaceHash: result.interfaceHash,
		moduleGraphInterface: result.moduleGraphInterface,
		moduleImports: result.moduleImports,
		...(result.compiledRecords ? { compiledRecords: result.compiledRecords } : {}),
		delegateChildren: delegateChildResolutionRequests(result.artifactChildren).length > 0,
	};
}

// A first pass never replaces a final artifact in a build: which variant of a source compiled last must not change what importers link against.
export function publishModuleLinkArtifact(
	artifacts: Map<string, MarklessModuleLinkArtifact>,
	source: string,
	artifact: MarklessModuleLinkArtifact,
	options: { readonly provisionalUntil?: string; readonly dev: boolean },
): void {
	const current = artifacts.get(source);
	if (options.provisionalUntil !== undefined) {
		if (!options.dev && current && current.provisionalUntil === undefined) return;
		artifacts.set(source, { ...artifact, provisionalUntil: options.provisionalUntil });
	} else artifacts.set(source, artifact);
}

export async function materializeDelegateChildren(
	context: LinkResolveContext,
	sources: ModuleSources,
	parent: string,
	candidates: ReadonlyArray<LinkedArtifactChild>,
	options: {
		readonly interfaces?: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
		readonly modules?: DelegateModuleCache;
		readonly importModule?: DelegateModuleImport;
	} = {},
): Promise<DelegateChildMaterializationResult> {
	const resolution: Record<string, string> = {};
	for (const candidate of delegateChildResolutionRequests(candidates)) {
		const resolved = await context.resolve(candidate.importSource, parent, { skipSelf: true });
		const id = typeof resolved === 'string' ? resolved : resolved?.id;
		if (id) resolution[candidate.edgeId] = pathname(id);
	}
	const children = planDelegateChildren(candidates, resolution, options.interfaces);
	const byEdge = new Map(candidates.map((candidate) => [candidate.edgeId, candidate]));
	const modules = options.modules ?? createDelegateModuleCache();
	const unloadable = new Map<string, { readonly message: string; readonly edgeIds: string[] }>();
	const renderings: Record<string, ArtifactChildMaterialization> = {};
	for (const child of children) {
		const candidate = byEdge.get(child.edgeId);
		const source = child.source;
		if (!child.loadable || !candidate || source === undefined) continue;
		if (!isAbsolute(source) || !(await sources.has(context, source))) continue;
		const failed = unloadable.get(source);
		if (failed) {
			failed.edgeIds.push(child.edgeId);
			continue;
		}
		// A delegate no loader could execute is not materialized, never a crash.
		const module = await modules.load(source, options.importModule);
		if (!module) {
			unloadable.set(source, {
				message: modules.failureFor(source) ?? 'the delegate module could not be loaded.',
				edgeIds: [child.edgeId],
			});
			continue;
		}
		const imported =
			candidate.importKind === 'default'
				? module.default
				: candidate.importKind === 'namespace'
					? module
					: module[candidate.importedName ?? candidate.componentName];
		// `<pack.icon>` renders the member; a package that throws on the read fails the build with its message.
		const component = candidate.componentName
			.split('.')
			.slice(1)
			.reduce<unknown>(
				(object, member) => (object as Record<string, unknown> | undefined)?.[member],
				imported,
			);
		const renderSsr = (component as { readonly renderSsr?: unknown } | undefined)?.renderSsr;
		if (typeof renderSsr !== 'function') continue;
		const plan = delegateChildRenderPlan(candidate);
		if (!plan.ok) throw new Error(plan.diagnostic.message);
		const rendering = delegateChildRendering(
			candidate,
			await renderSsr.call(component, plan.props),
		);
		if (!rendering.ok) throw new Error(rendering.diagnostic.message);
		renderings[child.edgeId] = rendering.rendering;
	}
	const importFailures = [...unloadable].map(([source, failure]) => ({
		source,
		edgeIds: [...failure.edgeIds],
		message: failure.message,
	}));
	const linked = linkDelegateChildren({ children, renderings, importFailures });
	return {
		materializations: linked.materializations,
		importFailures,
		diagnostics: linked.diagnostics,
	};
}

// Resolution and path math stay with the bundler by the ruling's own list of
// bundler concepts; the `module-link` pass reads the resulting table.
export function fallbackImportedSource(parent: string, specifier: string): string {
	const source = specifier.split('?')[0]!;
	return isRelativeImport(source) ? resolve(dirname(parent), source) : source;
}

export function linkedInterfaces(
	imports: ReadonlyArray<LinkedModuleChildResolution>,
	artifacts: ReadonlyMap<string, MarklessModuleLinkArtifact>,
	claims: ReadonlyArray<LinkedInterfaceClaim> = [],
) {
	return computeLinkedInterfaces({
		imports: imports.map((imported): LinkedInterfaceImport => ({
			specifier: imported.specifier,
			source: imported.source,
			interfaceHash: artifacts.get(imported.source)?.interfaceHash,
			moduleInterface: artifacts.get(imported.source)?.moduleGraphInterface,
		})),
		claims,
	});
}

export function linkedInterfaceClaims(
	imports: ReadonlyArray<LinkedModuleChildResolution>,
	metadata: ModuleMetadataRegistry,
	environment: MarklessEnvironment,
	unawaited?: ReadonlySet<string>,
): LinkedInterfaceClaim[] {
	return imports.map((imported) => ({
		source: imported.source,
		symbols:
			sourceSymbolManifest(metadata, imported.source, environment, unawaited)?.symbols ?? [],
	}));
}

// The pass decides; composing a child it could not classify stays fail-closed.
export function throwLinkedModuleChildDiagnostics(
	metadata: ModuleMetadataRegistry,
	children: ReadonlyArray<LinkedModuleChildResolution>,
	parentManifest?: Pick<MarklessTransformManifest, 'captureMetadata'>,
) {
	const [diagnostic] = linkedModuleChildDiagnostics(children, {
		captureMetadataForSource: (source) => metadata.captureMetadataForSource(source),
		parentCaptureMetadataForSource: (parent) =>
			parentManifest?.captureMetadata ?? metadata.captureMetadataForSource(pathname(parent)),
	});
	if (!diagnostic) return;
	// A child whose own compile threw has no metadata for that reason; its error is the one to show.
	const failure =
		diagnostic.source === undefined ? undefined : metadata.compileFailure(diagnostic.source);
	throw failure ?? new Error(diagnostic.message);
}
