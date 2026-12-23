// Defines the context object every hook body receives: one build's state, the
// normalized options, the development graph, and the readers the plugin resolved
// for its environment and root.
import type { LinkedModuleChildResolution, SemanticGraphInput } from '@markless/compiler';
import type { BuildResultsFor } from '../build-time-setup/plugin.ts';
import type { ScriptRenderedExportsFor } from './script-rendered-exports.ts';
import type { serverModuleImports } from './server-module-imports.ts';
import type { moduleServerReads } from '../server-read-branches.ts';
import type { ChildReadRefusal } from '../prop-flow.ts';
import type { BuiltPrerenderRecords } from '../build/prerender.ts';
import type { createMarklessDevGraph } from '../dev.ts';
import type { ExecutionAttributionTables } from '../execution-log.ts';
import type { MarklessPluginState } from '../plugin-state.ts';
import type { ChangingProps } from '../prop-flow.ts';
import type {
	MarklessEnvironment,
	MarklessRolldownOptions,
	MarklessTransformManifest,
} from '../types.ts';

export type Environment = MarklessEnvironment | ((context: unknown) => MarklessEnvironment);

export type InternalMarklessRolldownOptions = MarklessRolldownOptions & {
	// Chunks name each other through an import map every document must carry, so it stays opt-in.
	chunkImportMap?: boolean;
	// The host's documents carry every stylesheet their pages' code can load.
	documentStylesheets?: boolean;
	serverOnlyProps?: (moduleId: string) => SemanticGraphInput['serverOnlyProps'];
	pageAddressProps?: (moduleId: string) => SemanticGraphInput['pageAddressProps'];
	elementOnlyAttributes?: SemanticGraphInput['elementOnlyAttributes'];
	/** The target-constant analysis for `@markless/device`; set by the build plugin, left out by the docs pages' compiler. */
	deviceTargetFacts?: SemanticGraphInput['deviceTargetFacts'];
	routeModules?: (moduleId: string) => boolean;
	// Set once a client build compiled a @for keyed by fields joined into a string: the next build ships the key-joining runtime.
	joinedRepeatKeys?: boolean;
	// Set the same way once a client build compiled a nested @for over an expression of its enclosing rows.
	nestedRowCollections?: boolean;
	// Set the same way once a client build compiled attach on an element in a @for row.
	rowBehaviors?: boolean;
	// Set the same way once a client build compiled a shared() seed and a component in an arm the browser can render.
	freshSharedSeeds?: boolean;
	// Set the same way once a client build compiled a @for that can change but cannot build a new row.
	unbuiltRows?: boolean;
	// Set the same way once a client build compiled an @if arm the browser renders that holds a component with shared() state.
	armWidgets?: boolean;
	// Set the same way, by file, once a client build found a caller changing a prop that decides an @if only the browser can render.
	changingProps?: ReadonlyMap<string, ChangingProps>;
	// What this build already said about rows a changing prop leaves stale.
	warnedPropFlow?: Set<string>;
	// The build driver runs that second client build; a client build without it refuses such a @for or @if instead.
	joinedKeysRebuild?: boolean;
	// Set per build: a page no file imports, so only the router renders it and its props never change.
	unimportedRouteModule?: (moduleId: string) => boolean;
	emitResumeModules?: boolean;
	inlineResumerDebug?: boolean;
	prerender?: boolean;
	productionResumeModuleUrls?: Map<string, string>;
	productionPrerenderWakeModuleUrls?: Map<string, string>;
	// Created here, not by the host: the settle chunk exists only for pages the
	// client build actually emitted one for, and the server prerender pass reads
	// the same options object back.
	productionSettleModuleUrls?: Map<string, string>;
	prerenderWakeChannel?: boolean;
	publicPath?: (fileName: string) => string;
	updateDevPrerenderHashes?: (hashes: ReadonlyMap<string, string>) => void;
	/** Builds only: the calls in a module the build ran ahead of time, each with the module that reads its result. */
	buildResults?: BuildResultsFor;
	/** Builds only: the exports of a `.tsrx` source that the plain scripts importing it render. */
	scriptRenderedExports?: ScriptRenderedExportsFor;
	// Set by the Vite plugin: the page imports that reach server-only code; without it every page is drawn in the browser.
	serverModuleImports?: typeof serverModuleImports;
	serverReadFacts?: typeof moduleServerReads;
	// Set by a client build that can run once more, and by dev: a child's server read ships as a request to the page unless refused.
	childServerReads?: { readonly refused: ReadonlyArray<ChildReadRefusal> };
	// Whether this client build's output is about to be replaced by another run, so its verdicts on it are moot.
	clientBuildRunsAgain?: () => boolean;
};

export type MarklessHookContext = {
	readonly state: MarklessPluginState;
	readonly internalOptions: InternalMarklessRolldownOptions;
	readonly dev: ReturnType<typeof createMarklessDevGraph>;
	// The configured environment, read only where a call arrives without one.
	readonly environment: Environment;
	// Every entry is written by the link driver, so the linked-child fields are
	// present even though the shared state map is typed by its narrower shape.
	readonly linkedChildren: Map<string, LinkedModuleChildResolution>;
	readonly prerenderRecordsBySource?: ReadonlyMap<string, BuiltPrerenderRecords>;
	getEnvironment(context: unknown): MarklessEnvironment;
	getRoot(): string | undefined;
	attributionTables(manifests: Iterable<MarklessTransformManifest>): ExecutionAttributionTables;
};
