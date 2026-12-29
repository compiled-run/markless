import { readdir, readFile } from 'node:fs/promises';
import { relative, resolve } from 'pathe';
import { describe, expect, test, vi } from 'vitest';
import { createLinkedModuleInterfaces } from '../src/build/linked-interfaces.ts';
import { transformTsrxModule } from '../src/rolldown.ts';

// Compiles every fixture: 3.1 s alone at load average 54, past 5 s in the pre-commit unit lane.
vi.setConfig({ testTimeout: 30_000 });

const repoRoot = resolve(import.meta.dirname, '../../..');
const doctrine =
	'Components are build-time markup organization; one render model at three execution times.';

// Component exports have no legitimate client-graph exception. Keeping the empty
// allowlist named makes any future exception an explicit doctrine change here.
const SYMBOLS_ONLY_ALLOWLIST: Readonly<Record<string, string>> = {};

const EMITTED_DOM_ORDER_WALK_ALLOWLIST: Readonly<Record<string, string>> = {
	'packages/web/src/fns/dom-order.ts :: const w = document.createTreeWalker(r, 129);':
		"The neutral emitted locator helper walks elements by compiler-recorded DOM order, counting the page's elements between the start and end comments an author's element carries.",
};

// Exact conditional sites are intentional: adding another environment decision
// requires adding its reason beside the guard instead of quietly distributing posture.
const POSTURE_CONDITIONAL_ALLOWLIST: Readonly<Record<string, string>> = {
	"packages/bundler/src/transform.ts :: ...(input.environment === 'server' && {":
		"Only a server render fills in a prerendered page's saved storage() values, so only the server payload carries the compiler's lookups.",
	"packages/bundler/src/virtual-ids.ts :: if (environment !== 'server') return undefined;":
		'A server build compiles client-only query variants to the plain source module, so it re-exports that module instead of shipping a second copy.',
	"packages/bundler/src/transform.ts :: ...(environment === 'client' && demandsOverlay(compiled.runtimeDemandMap)":
		'Client render-data registers the lazy overlay capability before CSR mount; server output excludes browser capability registration.',
	"packages/bundler/src/transform.ts :: const laterParts = environment === 'client' ? laterPartFunctions(partsDrawnLater, record.rowSurroundings) : [];":
		'Only the browser draws a part of a widget after the page; a server render writes the whole page, with every widget around its parts, and never looks one up.',
	"packages/bundler/src/transform.ts :: ...(environment === 'client' ? clientBehaviorsLoader(compiled) : []),":
		'Client render-data installs the behavior runtime loader for a module whose analysis found attach or onVisible; server output never starts behaviors.',
	"packages/bundler/src/transform.ts :: return (environment === 'client' && module.browserRenderDataModuleSource) || module.renderDataModuleSource;":
		"Only the browser parses render-data markup in a detached <template>, where a <noscript>'s content would become elements the served page never had; the server keeps the markup it serves.",
	"packages/bundler/src/hooks/transform-emit.ts :: if (currentEnvironment === 'client' && isBehaviorsSourceRequest(id))":
		'The behavior loader module is answered only to the resolved client request; the server compiles the query to the plain source module.',
	"packages/bundler/src/hooks/transform-request.ts :: ...(currentEnvironment === 'client' && { serverReadFacts: internalOptions.serverReadFacts }),":
		'Whether the browser can open the branch around a server read is judged once for each build, from the client graph that ships the branch.',
	"packages/bundler/src/build/chunking.ts :: if (environment === 'server') {":
		'Build output naming is selected once from the resolved bundler environment.',
	"packages/bundler/src/dev-invalidation.ts :: currentEnvironment === 'client' ||":
		'Invalidation projects the Rolldown environment into the client development graph.',
	"packages/bundler/src/dev-invalidation.ts :: (currentEnvironment === undefined && environment === 'client');":
		'Environment-less invalidation falls back to the already resolved client environment.',
	"packages/bundler/src/rolldown.ts :: if (currentEnvironment !== 'client') {":
		'Rolldown entry signatures are adjusted only for its resolved client build.',
	"packages/bundler/src/rolldown.ts :: environment === 'client' &&":
		'Native module packing applies only to the resolved production client build; server modules retain their existing delivery.',
	"packages/bundler/src/link-driver.ts :: clientEnvironment: environment === 'client',":
		'The link driver reports the already resolved build environment to the module-link pass.',
	"packages/bundler/src/link-driver.ts :: return environment === 'client' && options.dev !== true ? symbolRouteSource(source) : source;":
		'A client build forces an uncompiled child through the symbols module its claim plan loads anyway; the plain module the server imports would join the client graph only when compile timing left no variant started.',
	"packages/bundler/src/hooks/transform-link.ts :: clientEnvironment: currentEnvironment === 'client',":
		'The transform hook reports the already resolved build environment to the delegate-children pass.',
	"packages/bundler/src/hooks/transform-hook.ts :: currentEnvironment === 'client'":
		'Only browser code reads stored build results; a server render runs the call as written, in the engine the build ran it in.',
	"packages/bundler/src/hooks/transform-hook.ts :: (currentEnvironment !== 'client' ||":
		'Only the client build walks a page for server module imports, so only its cached compile is checked against a fresh walk.',
	"packages/bundler/src/hooks/transform-hook.ts :: if (currentEnvironment === 'client') {":
		'Only the browser build leaves out code that runs before the page is shown; the server build runs the whole page.',
	"packages/bundler/src/hooks/transform-hook.ts :: currentEnvironment === 'client' &&":
		'Rolldown transform hooks project the resolved environment into client-only build behavior.',
	"packages/bundler/src/hooks/transform-link.ts :: currentEnvironment === 'client' && clientRouteArtifactMaterializations.has(source)":
		'Rolldown transform hooks project the resolved environment into client-only build behavior.',
	"packages/bundler/src/hooks/transform-request.ts :: currentEnvironment === 'client' &&":
		'Rolldown transform hooks project the resolved environment into client-only build behavior.',
	"packages/bundler/src/hooks/transform-request.ts :: currentEnvironment === 'client' && renderDataRequest":
		'Reached-from lookup is limited to client render-data requests before materialized-route propagation is selected.',
	"packages/bundler/src/hooks/transform-request.ts :: servedScalarPlans: currentEnvironment === 'client' && !prerenderRecords,":
		'Only client resume modules dispatch events; served-locator scalar plans apply to client pages served as payload documents.',
	"packages/bundler/src/hooks/transform-request.ts :: includeScalarActionPlans: currentEnvironment === 'client' && isScalarPlanSourceRequest(id),":
		'Only an explicit client symbol-source request includes metadata for scalar dispatch; server and ordinary symbol output omit it.',
	"packages/bundler/src/hooks/transform-request.ts :: currentEnvironment === 'client' ? ctx.prerenderRecordsBySource?.get(source) : undefined,":
		'Prerender records are supplied only to the resolved client compilation that emits staged wake modules.',
	"packages/bundler/src/hooks/transform-hook.ts :: if (currentEnvironment === 'client' && clientRouteArtifact) {":
		'Only client route-artifact requests run package-child materialization.',
	"packages/bundler/src/hooks/transform-emit.ts :: if (currentEnvironment === 'client' && isClientPrimarySourceRequest(id)) {":
		'Primary-source tracking is scoped to the resolved client graph.',
	"packages/bundler/src/hooks/transform-emit.ts :: if (currentEnvironment === 'client' && renderDataRequest) {":
		'Client render-data requests are answered with the client-shaped module from the resolved build environment.',
	"packages/bundler/src/hooks/resolve-load.ts :: currentEnvironment === 'client' &&":
		'A shared render-data id is served to the resolved client compilation from its own emission.',
	"packages/bundler/src/hooks/transform-request.ts :: internalOptions.dev === true && currentEnvironment === 'server'":
		'Development resume URLs are emitted by the resolved server compilation.',
	"packages/bundler/src/hooks/transform-request.ts :: : currentEnvironment === 'server'":
		'Production resume URLs are selected by the resolved server compilation.',
	"packages/bundler/src/hooks/transform-request.ts :: currentEnvironment === 'server'":
		'Production prerender-wake URLs are selected by the resolved server compilation.',
	"packages/bundler/src/hooks/transform-request.ts :: if (currentEnvironment === 'client' && prerenderWakeRequest) {":
		'Prerender-wake source requests are answered only in the resolved client compilation.',
	"packages/bundler/src/hooks/transform-emit.ts :: if (currentEnvironment === 'client' && prerenderWakeRequest) {":
		'Prerender-wake source requests are answered only in the resolved client compilation.',
	"packages/bundler/src/hooks/transform-emit.ts :: if (currentEnvironment === 'client' && isResumeSourceRequest(id)) {":
		'Resume virtual modules are returned only to their resolved client request.',
	"packages/bundler/src/hooks/transform-emit.ts :: if (currentEnvironment === 'client' && !internalOptions.dev) {":
		'Production client virtual modules are registered from the resolved build environment.',
	"packages/bundler/src/plugin-state.ts :: const isClientSymbol = input.environment === 'client' && module.type === 'symbol';":
		'Virtual-module storage qualifies symbols using the transform input environment.',
	"packages/bundler/src/source-module.ts :: const symbolsOnly = input.environment === 'client' && input.clientOutput === 'symbols-only';":
		'Source emission derives its symbols-only module shape from compiler input.',
	"packages/bundler/src/source-module.ts :: const routeSymbols = input.environment === 'client' && input.symbolRoutes.length > 0;":
		'Source emission creates symbol routes only for a client module shape.',
	"packages/bundler/src/source-module.ts :: (input.environment === 'client' &&":
		'Source emission omits render-data imports for the resolved client-only shape.',
	"packages/bundler/src/source-module.ts :: input.environment === 'client' && input.storageCells === true":
		'Only client output installs the storage plane loader, and only for a module whose tree reaches a storage() cell.',
	"packages/bundler/src/source-module.ts :: input.environment === 'client' && input.executionLog !== 'never'":
		'Source emission includes execution logging only in client output.',
	"packages/bundler/src/source-module.ts :: input.devResumeReexport && input.environment === 'client'":
		'Source emission adds the development resume edge only to client output.',
	"packages/bundler/src/source-module.ts :: input.environment === 'server' || symbolsOnly || input.prerenderRecords":
		'Source emission excludes client render bodies from server and symbols-only shapes.',
	"packages/bundler/src/source-module.ts :: input.environment === 'client' &&":
		'Source emission keeps SSR code out of production ordinary and symbols-only client output while dev uses the canonical SSR surface for mounting; it omits the canonical SSR module from production ordinary and symbols-only client output while retaining it for server, prerender, and development output; and a CSR mount builds its graph from client output that has no resume module, so the derived reconcile plane installs there instead of in the resume module.',
	"packages/bundler/src/source-module.ts :: input.environment !== 'server' &&":
		'The direct render module reaches only these emitted variants, so its root binding - and the compiled app entry pointing at it - exist exactly there.',
	"packages/bundler/src/source-module.ts :: input.environment !== 'server' && input.rootExportName === null":
		'Non-server linked artifacts retain their emitted symbol loader when no direct render body exists.',
	"packages/bundler/src/source-module.ts :: (input.environment !== 'client' || input.prerenderRecords || input.dev);":
		'Compiled app metadata exposes canonical SSR rendering on servers, prerender builds, and development client mounts, for the root and for every component the module exports.',
	"packages/bundler/src/source-module.ts :: input.resumeModuleUrl && input.environment !== 'client'":
		'Compiled app metadata exposes resume URLs only from non-client output.',
	"packages/bundler/src/source-module.ts :: input.prerenderWakeModuleUrl && input.environment !== 'client'":
		'Compiled app metadata exposes prerender-wake URLs only from non-client output.',
	"packages/bundler/src/source-module.ts :: input.environment === 'server' &&":
		'Server modules read the build-wide inline boot scripts from one shared module; library output keeps its own copy so it runs without the plugin.',
	"packages/bundler/src/transform.ts :: ...(input.environment === 'server'":
		'Server modules name the shared inline boot-script module; library output keeps its own copy so it runs without the plugin.',
	"packages/bundler/src/source-module.ts :: input.inlineResumerSources && input.environment !== 'client'":
		'Compiled app metadata exposes inline resumers only from non-client output.',
	"packages/bundler/src/source-module.ts :: input.prerenderBoot && input.environment !== 'client'":
		'Compiled app metadata exposes the prerender settle boot only from non-client output.',
	"packages/bundler/src/source-module.ts :: input.headInjections?.length && input.environment !== 'client'":
		'Compiled app metadata exposes document head injections only from non-client output.',
	"packages/bundler/src/source-module.ts :: (!!input.storageSeeds?.length || storageSeedImports.length > 0) && input.environment !== 'client';":
		'Compiled app metadata exposes storage seeds only from non-client output.',
	"packages/bundler/src/source-module.ts :: input.resumeModuleUrl && input.environment === 'server'":
		'Compiled app metadata emits module preloads from server output.',
	"packages/bundler/src/source-module.ts :: input.environment === 'client'":
		'Compiled app metadata omits server document fields from client output.',
	"packages/bundler/src/source-module.ts :: input.environment === 'client' && input.rosterDerivation === true":
		'Same reason for the live roster: a CSR mount reaches the runtime start through client output, so the roster loader is named there or a row added after mount is never renumbered.',
	"packages/bundler/src/source-module.ts :: input.environment === 'client' && input.hasOverlayMarks === true":
		'Same reason for elevation: a CSR mount reaches the runtime start without a resume module, and the overlay behaviour must be named by client output or its chunk is never emitted.',
	"packages/bundler/src/source-module.ts :: input.environment === 'client' && input.hasLiveSharedState === true":
		'Same reason for shared() instances that outlive the page: a CSR mount builds its graph without a resume module, so the binding module is named by client output or the mount never binds to the document instance.',
	"packages/bundler/src/source-module.ts :: input.environment === 'client' && input.holdsShared === true ? emitSharedPlaneInstall() : null,":
		'Same reason for the shared() half of the graph: a CSR mount builds its graph without a resume module, so client output installs it or a graph with a definition is refused.',
	"packages/bundler/src/source-module.ts :: input.environment === 'client' && input.hasIdleEvents === true && !symbolsOnly":
		'Same reason for onIdle: a CSR mount has no resume module and no inline trigger, so the app module with an idle record hands the mount its idle wake or the handlers never run.',
	"packages/bundler/src/source-module.ts :: input.environment === 'client' && (input.globalEventNames?.length ?? 0) > 0":
		'Same reason for onDocument*/onWindow*: a page the browser renders has no inline relay, so the app module whose elements own such a record starts the relay for its names or they never listen.',
	"packages/bundler/src/source-module.ts :: input.environment === 'client' && input.fieldReads ? emitFieldCaptureInstall(input.fieldReads) : null,":
		'Same reason for a handler that reads its form field: a page the browser renders has no inline capture, so the app module starts it or a late handler reads what was typed after its event.',
	"packages/bundler/src/source-module.ts :: input.environment === 'client' ? clientRowMintLoader(input) : null,":
		'Same reason again for the row mints: a CSR mount reaches the resume runtime through client output and never evaluates a resume module, so the mint loader is installed there or its rows never build or rebuild.',
	"packages/bundler/src/transform.ts :: const linkedClientRenderData = input.environment === 'client' && !input.prerenderRecords;":
		'Build-time source emission recursively links ordinary client render-data modules while prerender records use their separately resolved shape.',
	"packages/bundler/src/transform.ts :: input.environment === 'server' ? await compilePrerenderInlineResumerSources() : undefined;":
		'Prerender boot scripts are compiled once for the resolved server compilation that inlines them into the document.',
	"packages/bundler/src/transform.ts :: linkedSymbolInput(compiled, input, renderDataId, resolverId, input.environment === 'client'),":
		'Linked render-data boundary symbols are requested from the compiler pass only for the resolved client compilation that can demand them.',
	"packages/bundler/src/vite/environment.ts :: if (environment === 'client') {":
		'This file is the Vite environment-name resolver for client posture.',
	"packages/bundler/src/vite/environment.ts :: if (environment === 'server') {":
		'This file is the Vite environment-name resolver for server posture.',
	"packages/bundler/src/vite/index.ts :: const prerender = buildSetting('PRERENDER') === '1';":
		'The Vite host adapter reads the process flag once at plugin construction.',
	"packages/bundler/src/vite/index.ts :: const explicitPrerenderWake = buildSetting('PRERENDER_WAKE');":
		'The Vite host adapter reads the wake-channel override once at plugin construction.',
	"packages/bundler/src/vite/index.ts :: ...(environment === 'client'":
		'Vite configuration projects the resolved client environment into module preload settings.',
	'packages/bundler/src/vite/index.ts :: if (config.build?.lib || config.build?.ssr) {':
		'Vite setup preserves consumer-owned library and SSR build configuration.',
	"packages/bundler/src/vite/index.ts :: if (environment === 'server') {":
		'Vite output directories are selected from the resolved environment.',
	"packages/web/src/debug-channel.ts :: phase = nextPhase === 'ssr-resume' && phase === 'csr' ? 'csr' : nextPhase;":
		'Debug reporting preserves an already observed direct-CSR phase; it does not select runtime posture.',
};

type ClientGraphEntry = {
	readonly file: string;
	readonly componentNames: readonly string[];
	readonly code: string;
};

type SourceMatch = {
	readonly key: string;
	readonly file: string;
	readonly line: number;
	readonly source: string;
};

describe('mechanical doctrine guard', () => {
	test('every fixture client-graph entry is symbols-only', async () => {
		const plantedViolation: ClientGraphEntry = {
			file: 'self-test/LeakedCard.tsui',
			componentNames: ['LeakedCard'],
			code: 'export function LeakedCard() { return document.body; }',
		};
		expect(() => assertSymbolsOnly([plantedViolation])).toThrow(doctrine);

		const fixtureRoot = resolve(repoRoot, 'packages/bundler/fixtures');
		const files = await findFiles(fixtureRoot, '.tsui');
		// Dependency-shaped fixtures call a sibling's state helper, so the guard links
		// siblings the way the build delegate loader does before compiling each entry.
		const linkedInterfaces = createLinkedModuleInterfaces();
		const entries = await Promise.all(
			files.map(async (file): Promise<ClientGraphEntry> => {
				const source = await readFile(file, 'utf8');
				const transformed = await transformTsrxModule({
					filename: file,
					source,
					environment: 'client',
					clientOutput: 'symbols-only',
					importedModuleInterfaces: await linkedInterfaces.importedInterfacesFor(
						file,
						source,
						async () => undefined,
						fixtureRoot,
						(linked) => readFile(linked, 'utf8'),
					),
				});
				return {
					file: relative(repoRoot, file),
					componentNames: exportedComponentNames(source),
					code: transformed.code,
				};
			}),
		);

		expect(files.length, 'the doctrine guard must cover fixture TSUI entries').toBeGreaterThan(
			0,
		);
		assertSymbolsOnly(entries);
	});

	test('posture conditionals stay in resolvers or the reasoned allowlist', async () => {
		const planted = sourceMatches(
			'self-test/runtime.ts',
			"if (environment === 'client') mountComponent();",
			postureConditionalPatterns,
		);
		expect(() => assertAllowlisted('posture conditional', planted, {})).toThrow(doctrine);

		const roots = ['packages/bundler/src', 'packages/web/src'];
		const matches = (
			await Promise.all(
				roots.map(async (root) => {
					const absoluteRoot = resolve(repoRoot, root);
					return sourceMatchesForTree(absoluteRoot, postureConditionalPatterns);
				}),
			)
		).flat();
		assertAllowlisted('posture conditional', matches, POSTURE_CONDITIONAL_ALLOWLIST);
	});

	test('emitted DOM-order walks stay in the exact-line allowlist', async () => {
		const file = 'packages/web/src/fns/dom-order.ts';
		const matches = sourceMatches(file, await readFile(resolve(repoRoot, file), 'utf8'), [
			/\bcreateTreeWalker\b/,
		]);
		assertAllowlisted('emitted DOM-order walk', matches, EMITTED_DOM_ORDER_WALK_ALLOWLIST);
	});

	test('native mount paths never invoke component renderCsr artifacts', async () => {
		const invocation = /(?:\.|\?\.)renderCsr(?:\?\.)?\s*\(/;
		expect(invocation.test('artifact.renderCsr(props)')).toBe(true);
		for (const file of [
			'packages/web/src/render-csr.ts',
			'packages/router/src/route-renderer.ts',
		]) {
			expect(await readFile(resolve(repoRoot, file), 'utf8'), file).not.toMatch(invocation);
		}
	});
});

function assertSymbolsOnly(entries: readonly ClientGraphEntry[]): void {
	const violations: string[] = [];
	for (const entry of entries) {
		if (SYMBOLS_ONLY_ALLOWLIST[entry.file]) continue;
		for (const name of entry.componentNames) {
			const escaped = escapeRegExp(name);
			if (
				new RegExp(
					`\\bexport\\s+(?:default\\s+)?(?:async\\s+)?function\\s+${escaped}\\b`,
				).test(entry.code) ||
				new RegExp(`\\bexport\\s*\\{[^}]*\\b${escaped}\\b`, 's').test(entry.code)
			) {
				violations.push(`${entry.file}: exported component symbol ${name}`);
			}
		}
		if (/\b(?:renderCsr\s*:|marklessCompiledApp)\b/.test(entry.code)) {
			violations.push(`${entry.file}: retained a component render body`);
		}
	}
	if (violations.length > 0) {
		throw doctrineError(
			'client graphs must export symbols only',
			violations,
			'SYMBOLS_ONLY_ALLOWLIST',
		);
	}
}

const postureConditionalPatterns = [
	/process\.env\.MARKLESS_PRERENDER/,
	/\bbuildSetting\(['"]PRERENDER/,
	/\benvironment\s*[!=]==?\s*['"](?:client|server)['"]/,
	/['"](?:client|server)['"]\s*[!=]==?\s*environment\b/,
	/\bcurrentEnvironment\s*[!=]==?\s*['"](?:client|server)['"]/,
	/\binput\.environment\s*[!=]==?\s*['"](?:client|server)['"]/,
	/\bphase\s*[!=]==?\s*['"]csr['"]/,
	/['"]csr['"]\s*[!=]==?\s*phase\b/,
	/\.build\?*\.ssr\b/,
] as const;

async function sourceMatchesForTree(
	root: string,
	patterns: readonly RegExp[],
): Promise<SourceMatch[]> {
	const files = await findFiles(root, '.ts');
	return (
		await Promise.all(
			files.map(async (file) =>
				sourceMatches(relative(repoRoot, file), await readFile(file, 'utf8'), patterns),
			),
		)
	).flat();
}

function sourceMatches(file: string, source: string, patterns: readonly RegExp[]): SourceMatch[] {
	return source.split('\n').flatMap((rawLine, index) => {
		const line = rawLine.trim();
		if (!patterns.some((pattern) => pattern.test(line))) return [];
		return [{ key: `${file} :: ${line}`, file, line: index + 1, source: line }];
	});
}

function assertAllowlisted(
	kind: string,
	matches: readonly SourceMatch[],
	allowlist: Readonly<Record<string, string>>,
): void {
	const actual = new Set(matches.map((match) => match.key));
	const violations = matches
		.filter((match) => !allowlist[match.key])
		.map((match) => `${match.file}:${match.line}: ${match.source}`);
	for (const key of Object.keys(allowlist)) {
		if (!actual.has(key)) violations.push(`stale allowlist entry: ${key}`);
	}
	if (violations.length > 0) {
		throw doctrineError(kind, violations, 'POSTURE_CONDITIONAL_ALLOWLIST');
	}
}

function doctrineError(kind: string, violations: readonly string[], allowlist: string): Error {
	return new Error(
		[
			`DOCTRINE GUARD FAILED: ${kind}.`,
			doctrine,
			...violations,
			`Allowlist: ${allowlist} in ${relative(repoRoot, import.meta.filename)}`,
		].join('\n'),
	);
}

// node_modules holds build output that fixture builds in parallel test files create and delete mid-walk.
async function findFiles(root: string, suffix: string): Promise<string[]> {
	const entries = await readdir(root, { withFileTypes: true });
	const files = await Promise.all(
		entries.map((entry) => {
			if (entry.isDirectory() && entry.name === 'node_modules') return Promise.resolve([]);
			const path = resolve(root, entry.name);
			return entry.isDirectory()
				? findFiles(path, suffix)
				: Promise.resolve(path.endsWith(suffix) ? [path] : []);
		}),
	);
	return files.flat().sort();
}

function exportedComponentNames(source: string): string[] {
	return [
		...source.matchAll(
			/\bexport\s+(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*@\{/g,
		),
	].map((match) => match[1]!);
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
