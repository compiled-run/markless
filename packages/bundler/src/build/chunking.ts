import { MARKLESS_SOURCE_ID } from '@markless/compiler/source-files';
import type { CodeSplittingOptions, OutputOptions } from 'rolldown';
import type { MarklessEnvironment } from '../types.ts';
import { EXECUTION_LOG_CHUNK_MODULE_PATTERN } from '../execution-log.ts';

export const MARKLESS_BUILD_DIR = 'build';
export const MARKLESS_BUILD_PREFIX = `${MARKLESS_BUILD_DIR}/`;
export const MARKLESS_BUNDLE_GRAPH = `${MARKLESS_BUILD_PREFIX}bundle-graph.json`;
export const MARKLESS_EXECUTION_SIZES = `${MARKLESS_BUILD_PREFIX}execution-sizes.json`;
export const MARKLESS_EXECUTION_DEMAND = `${MARKLESS_BUILD_PREFIX}execution-demand.json`;
export const MARKLESS_INTERACTION_CLOSURES = `${MARKLESS_BUILD_PREFIX}interaction-closures.json`;
export const MARKLESS_BYTE_ATTRIBUTION = `${MARKLESS_BUILD_PREFIX}byte-attribution.json`;
// The compiled records each route's pages may refer to; the server build reads it.
export const MARKLESS_COMPILED_RECORDS = `${MARKLESS_BUILD_PREFIX}compiled-records.json`;
export const MARKLESS_ASSETS = `${MARKLESS_BUILD_PREFIX}assets.json`;
// A 78 MB server chunk crashed V8's Maglev compiler on arm64 (`Check failed: is_int26(x)`); compiled modules split well below it.
export const MARKLESS_SERVER_CHUNK_MAX_BYTES = 4 * 1024 * 1024;
// Fixed-name build metadata: written beside the client output, never inside the directory a host serves.
export const MARKLESS_BUILD_TIME_SETUP_REPORT = `${MARKLESS_BUILD_PREFIX}build-time-setup.json`;
export const MARKLESS_BUILD_METADATA_FILES = [
	MARKLESS_BUILD_TIME_SETUP_REPORT,
	MARKLESS_BUNDLE_GRAPH,
	MARKLESS_EXECUTION_SIZES,
	MARKLESS_EXECUTION_DEMAND,
	MARKLESS_INTERACTION_CLOSURES,
	MARKLESS_BYTE_ATTRIBUTION,
	MARKLESS_ASSETS,
	MARKLESS_COMPILED_RECORDS,
] as const;
// The in-page execution log fetches this one, so it also stays served (and revalidated) while the log can activate.
export const MARKLESS_PUBLIC_BUILD_METADATA_FILES = [MARKLESS_EXECUTION_SIZES] as const;

// Progressive runtime execution (docs/specs/framework/06-runtime-resumer.md): each web
// runtime capability chunks separately so an action never executes untouched
// capabilities and no runtime chunk can absorb the others (per-chunk walls in
// fixture-builds.test.ts). Named groups FORCE-merge their matches into one chunk,
// so every group here must stay under the walls on its own (~8K raw / ~2K gz).
const WEB_RUNTIME_CAPABILITY_GROUPS = [
	// Keep the sizeable direct renderer out of the public render chunk so both
	// halves remain below the permanent runtime-heavy chunk walls.
	{ name: 'markless-direct-renderer', test: fileBasenamePattern('direct') },
	{
		name: 'markless-resume-branches',
		test: fileBasenamePattern('resume-branches', 'resume-arm-records-lazy'),
	},
	{ name: 'markless-resume-behaviors', test: fileBasenamePattern('resume-behaviors') },
	{
		name: 'markless-resume-repeats',
		test: fileBasenamePattern(
			'resume-keyed-repeats',
			'resume-keyed-repeats-lazy',
			'repeat-runtime',
		),
	},
	{
		name: 'markless-resume-async',
		test: fileBasenamePattern('resume-async-boundaries', 'resume-async-wiring'),
	},
	{
		name: 'markless-resume-shared-patch',
		test: fileBasenamePattern('resume-shared-patch'),
	},
	{ name: 'markless-resume-runtime', test: fileBasenamePattern('resume-runtime') },
	{ name: 'markless-resume-runtime-start', test: fileBasenamePattern('resume-runtime-start') },
	{ name: 'markless-resume-runtime-shared', test: fileBasenamePattern('resume-runtime-shared') },
	{ name: 'markless-resume-events', test: fileBasenamePattern('resume-events') },
	{ name: 'markless-resume-handoff', test: fileBasenamePattern('resume-handoff') },
	// Only an app whose state declares a non-widget shared() loads these.
	// The start decides whether to bind and ships with the binding it loads.
	{
		name: 'markless-shared-instances',
		test: fileBasenamePattern('web/src/fns/shared-instances', 'shared-start'),
	},
	{ name: 'markless-shared-swap', test: fileBasenamePattern('shared-swap') },
	{ name: 'markless-kept-swap', test: fileBasenamePattern('kept-swap') },
	// The census splice chunks with the module that pins the census: a chunk of
	// its own would cost every importer a preload for ~40 lines.
	{
		name: 'markless-resume-locators',
		test: fileBasenamePattern('resume-locators', 'resume-census'),
	},
	{ name: 'markless-resume-errors', test: fileBasenamePattern('resume-errors') },
	{ name: 'markless-resume-sync-computed', test: fileBasenamePattern('resume-sync-computed') },
	{ name: 'markless-resume-sync-demand', test: fileBasenamePattern('resume-sync-demand') },
	{
		name: 'markless-payload-full',
		test: fileBasenamePattern('payload-full', 'payload-full-storage-free'),
	},
	{
		name: 'markless-payload-resume',
		test: fileBasenamePattern('payload-resume', 'payload-resume-lazy'),
	},
	{
		name: 'markless-inline-payload-document',
		test: /[/\\]web[/\\]src[/\\]inline[/\\]payload-document\.ts(?:[?#].*)?$/,
	},
	{
		name: 'markless-payload-document',
		test: fileBasenamePattern(
			'payload-document',
			'payload-document-common',
			'payload-resume-registry',
		),
	},
	{
		name: 'markless-payload-graph-construct',
		test: fileBasenamePattern('payload-graph-construct'),
	},
	{ name: 'markless-dom-journal', test: fileBasenamePattern('dom-journal') },
	{
		name: 'markless-protocol-decode',
		test: fileBasenamePattern(
			'serializer/src/protocol/client',
			'serializer/src/protocol/client-storage',
			'serializer/src/protocol/state',
			'serializer/src/storage/record-client',
		),
	},
	{
		name: 'markless-value-decode',
		test: fileBasenamePattern(
			'value-decode-client',
			'serializer/src/value/decode-client-lazy',
			'serializer/src/value/decode-extensions',
		),
	},
	{
		name: 'markless-payload-leaves',
		test: fileBasenamePattern('payload', 'payload-document'),
	},
	{
		name: 'markless-dev-log',
		test: EXECUTION_LOG_CHUNK_MODULE_PATTERN,
	},
	{ name: 'markless-resume-core', test: fileBasenamePattern('resume') },
	{ name: 'markless-runtime-graph-core', test: fileBasenamePattern('runtime/src/graph/core') },
	{ name: 'markless-runtime-graph-collections', test: fileBasenamePattern('runtime/src/graph/collections') },
	{ name: 'markless-runtime-graph-computed', test: fileBasenamePattern('runtime/src/graph/computed') },
	{ name: 'markless-runtime-graph-async', test: fileBasenamePattern('graph-async', 'graph-async-load') },
	{ name: 'markless-runtime-graph-async-refresh', test: fileBasenamePattern('graph-async-refresh') },
	{ name: 'markless-runtime-graph-scheduler', test: fileBasenamePattern('runtime/src/graph/scheduler') },
	{ name: 'markless-runtime-graph-shared', test: fileBasenamePattern('runtime/src/graph/shared') },
	// Workspace-source paths: @markless/runtime + serializer resolve to packages/*/src
	// in this monorepo, so the package-name groups below never match them.
	{
		name: 'markless-graph',
		test: /[/\\](?:runtime[/\\]src[/\\](?!graph[/\\]|graph-async(?:-load|-refresh)?\.ts)|core[/\\]src[/\\]runtime)[/\\]?/,
	},
	{ name: 'markless-serializer', test: /[/\\]serializer[/\\]src[/\\](?!protocol[-/\\]validation)/ },
];

function fileBasenamePattern(...names: string[]): RegExp {
	const paths = names.map((name) => name.replaceAll('/', '[/\\\\]'));
	return new RegExp(`[/\\\\](?:${paths.join('|')})\\.ts(?:[?#].*)?$`);
}

const MARKLESS_RUNTIME_GROUPS = [
	...WEB_RUNTIME_CAPABILITY_GROUPS,
	{
		name: 'markless-runtime',
		test: /[/\\]@markless[/\\]runtime[/\\]/,
	},
] satisfies NonNullable<CodeSplittingOptions['groups']>;

// Modules several entries share, grouped as automatic chunking would (by those entries), then split at the cap.
const MARKLESS_SERVER_COMPILED_GROUP = {
	name: 'markless-server',
	minShareCount: 2,
	test: new RegExp(`${MARKLESS_SOURCE_ID.source}|^\\0?virtual:markless:`),
	entriesAware: true,
	maxSize: MARKLESS_SERVER_CHUNK_MAX_BYTES,
} satisfies NonNullable<CodeSplittingOptions['groups']>[number];

export function outputDefaults(
	output: OutputOptions,
	environment: MarklessEnvironment,
): OutputOptions {
	if (environment === 'lib') {
		return output;
	}

	// Rolldown splits an oversized group by module path, not import order, so its pieces can import each other.
	const next: OutputOptions = {
		...output,
		hoistTransitiveImports: false,
		strictExecutionOrder: true,
	};
	if (environment === 'server') {
		next.entryFileNames ??= '[name].js';
		next.chunkFileNames ??= 'chunk-[hash].js';
		const splitting = marklessCodeSplitting(next.codeSplitting);
		next.codeSplitting = {
			...splitting,
			groups: [...splitting.groups, MARKLESS_SERVER_COMPILED_GROUP],
		};
		return next;
	}

	next.entryFileNames ??= `${MARKLESS_BUILD_PREFIX}chunk-[hash].js`;
	next.chunkFileNames ??= `${MARKLESS_BUILD_PREFIX}chunk-[hash].js`;
	next.minifyInternalExports = true;
	next.codeSplitting = marklessCodeSplitting(next.codeSplitting);
	return next;
}

function marklessCodeSplitting(codeSplitting: OutputOptions['codeSplitting']) {
	if (typeof codeSplitting === 'boolean') {
		throw new Error(
			'@markless/bundler requires output.codeSplitting to be an object so runtime chunks can be grouped.',
		);
	}

	return {
		...codeSplitting,
		groups: [...MARKLESS_RUNTIME_GROUPS, ...(codeSplitting?.groups ?? [])],
	} satisfies CodeSplittingOptions;
}
