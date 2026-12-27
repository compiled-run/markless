import { isAbsolute } from 'pathe';
import {
	analyzeModuleCallReach,
	linkCallReach,
	type CallReachResult,
	type ModuleCallReach,
} from '@markless/compiler';
import type { LinkResolveContext } from '../link-driver.ts';
import type { ModuleSources } from '../module-sources.ts';
import { TSRX_SOURCE_FILE, pathname } from '../virtual-ids.ts';

type ResolveResult = Awaited<ReturnType<LinkResolveContext['resolve']>>;

const SCRIPT_FILE = /\.[cm]?[jt]sx?$/;
const DATA_FILE = /\.json$/;

/** Set on a resolve call reach makes to read the graph: it asks where an import leads, it does not add one to the build. */
export const CALL_REACH_RESOLVE = 'markless:call-reach';

// Importing a file that is not script (a stylesheet, an image) runs no code.
const FILE_MODULE: ModuleCallReach = {
	units: [
		{
			kind: 'module',
			name: '(file)',
			offset: 0,
			end: 0,
			hostReads: [],
			engineMath: 0,
			uses: [],
			members: [],
			moduleWrites: [],
			moduleReads: [],
			unfollowable: [],
			work: { sites: 0, calls: 0 },
		},
	],
	changing: [],
	changingExports: [],
	workSites: [],
	imports: [],
	exports: { default: { unit: 0 } },
	starExports: [],
	members: [],
};

const factsByFile = new Map<string, { readonly source: string; readonly facts: ModuleCallReach }>();
const fileByImportByBuild = new WeakMap<
	LinkResolveContext,
	Map<string, Map<string, Promise<string | null>>>
>();

/** A module whose import runs no code and hands the importer the file's contents. */
export function isDataModule(file: string): boolean {
	return DATA_FILE.test(file);
}

/** One module's call-reach facts, analyzed once until its text changes; undefined when the file does not exist. */
export async function moduleCallReachOf(
	context: LinkResolveContext,
	sources: ModuleSources,
	file: string,
): Promise<ModuleCallReach | undefined> {
	if (!isScript(file)) return (await sources.has(context, file)) ? FILE_MODULE : undefined;
	const source = await sources.textOf(context, file);
	return source === undefined ? undefined : callReachFactsOf(file, source);
}

/** The call-reach facts of a module whose text is at hand. */
export function callReachFactsOf(file: string, source: string): ModuleCallReach {
	if (!isScript(file)) return FILE_MODULE;
	const cached = factsByFile.get(file);
	if (cached?.source === source) return cached.facts;
	const facts = analyzeModuleCallReach({ filename: file, source });
	factsByFile.set(file, { source, facts });
	return facts;
}

export const isScript = (file: string) => TSRX_SOURCE_FILE.test(file) || SCRIPT_FILE.test(file);

/**
 * The call reach of one export, read through the build's own resolver, dependency packages included. Runs only when
 * a caller asks: no module is read for it otherwise. A module named in `virtualSources` exists only there.
 */
export async function callReachOf(
	context: LinkResolveContext,
	sources: ModuleSources,
	moduleId: string,
	exportName: string,
	virtualSources: ReadonlyMap<string, string> = new Map(),
): Promise<CallReachResult> {
	return (await callReachWithFacts(context, sources, moduleId, exportName, virtualSources)).reach;
}

/** The call reach, with the facts of each module it read on the way, so later questions about them read nothing. */
export async function callReachWithFacts(
	context: LinkResolveContext,
	sources: ModuleSources,
	moduleId: string,
	exportName: string,
	virtualSources: ReadonlyMap<string, string> = new Map(),
	args?: readonly unknown[],
): Promise<{
	readonly reach: CallReachResult;
	readonly factsOf: (module: string) => ModuleCallReach | undefined;
}> {
	const entry = pathname(moduleId);
	const { factsByModule, fileByImport } = await collectFacts(context, sources, entry, virtualSources);
	const factsOf = (module: string) => factsByModule.get(module);
	const reach = linkCallReach(
		{
			moduleReach: factsOf,
			resolve: (specifier, importer) => fileByImport.get(importer)?.get(specifier) ?? null,
		},
		entry,
		exportName,
		args,
	);
	return { reach, factsOf };
}

async function collectFacts(
	context: LinkResolveContext,
	sources: ModuleSources,
	entry: string,
	virtualSources: ReadonlyMap<string, string>,
) {
	const factsByModule = new Map<string, ModuleCallReach | undefined>();
	const fileByImport = new Map<string, Map<string, string | null>>();
	let wave = [entry];
	while (wave.length > 0) {
		const next: string[] = [];
		const resolutions: Promise<void>[] = [];
		const fresh = [...new Set(wave)].filter((module) => !factsByModule.has(module));
		const read = await Promise.all(
			fresh.map((module) => {
				const virtual = virtualSources.get(module);
				return virtual === undefined
					? moduleCallReachOf(context, sources, module)
					: callReachFactsOf(module, virtual);
			}),
		);
		for (const [index, module] of fresh.entries()) {
			const facts = read[index];
			factsByModule.set(module, facts);
			const files = new Map<string, string | null>();
			fileByImport.set(module, files);
			for (const { specifier } of facts?.imports ?? []) {
				resolutions.push(
					(async () => {
						const file = await resolveImport(context, module, specifier);
						files.set(specifier, file);
						if (file && !factsByModule.has(file)) next.push(file);
					})(),
				);
			}
		}
		await Promise.all(resolutions);
		wave = next;
	}
	return { factsByModule, fileByImport };
}

function resolveImport(
	context: LinkResolveContext,
	importer: string,
	specifier: string,
): Promise<string | null> {
	let byImporter = fileByImportByBuild.get(context);
	if (!byImporter) fileByImportByBuild.set(context, (byImporter = new Map()));
	let bySpecifier = byImporter.get(importer);
	if (!bySpecifier) byImporter.set(importer, (bySpecifier = new Map()));
	let file = bySpecifier.get(specifier);
	if (!file) {
		file = resolveFile(context, importer, specifier);
		bySpecifier.set(specifier, file);
	}
	return file;
}

async function resolveFile(
	context: LinkResolveContext,
	importer: string,
	specifier: string,
): Promise<string | null> {
	return resolvedFile(
		await context.resolve(specifier, importer, { skipSelf: true, custom: { [CALL_REACH_RESOLVE]: true } }),
	);
}

/** The module file a resolve result points at; null for an external, a virtual module, or a file read through a query. */
function resolvedFile(result: ResolveResult): string | null {
	if (!result) return null;
	if (typeof result === 'string') return isPlainFile(result) ? result : null;
	if (result.external) return null;
	return isPlainFile(result.id) ? result.id : null;
}

// An absolute path with no query: a virtual module, a browser stand-in for a Node built-in or a query read is not code to follow.
function isPlainFile(id: string): boolean {
	return isAbsolute(id) && pathname(id) === id;
}
