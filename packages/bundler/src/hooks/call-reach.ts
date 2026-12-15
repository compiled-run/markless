import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { isAbsolute } from 'pathe';
import {
	analyzeModuleCallReach,
	linkCallReach,
	type CallReachDynamicImport,
	type CallReachResult,
	type CallReachSite,
	type ModuleCallReach,
} from '@markless/compiler';
import type { LinkResolveContext } from '../link-driver.ts';
import { TSRX_SOURCE_FILE, pathname } from '../virtual-ids.ts';

type ResolveResult = Awaited<ReturnType<LinkResolveContext['resolve']>>;

const SCRIPT_FILE = /\.[cm]?[jt]sx?$/;

/** Set on a resolve call reach makes to read the graph: it asks where an import leads, it does not add one to the build. */
export const CALL_REACH_RESOLVE = 'markless:call-reach';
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

const factsByFile = new Map<
	string,
	{ readonly mtimeMs: number; readonly size: number; readonly facts: ModuleCallReach }
>();
const fileByImportByBuild = new WeakMap<
	LinkResolveContext,
	Map<string, Map<string, Promise<string | null>>>
>();

const hashByFile = new Map<string, { readonly mtimeMs: number; readonly size: number; readonly hash: string }>();

/** A file's sha256, read once until the file changes. */
export function fileHashOf(file: string): string {
	const stat = statSync(file);
	const cached = hashByFile.get(file);
	if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) return cached.hash;
	const hash = createHash('sha256').update(readFileSync(file)).digest('hex');
	hashByFile.set(file, { mtimeMs: stat.mtimeMs, size: stat.size, hash });
	return hash;
}

/** A module whose import runs no code and hands the importer the file's contents. */
export function isDataModule(file: string): boolean {
	return DATA_FILE.test(file);
}

/** One module's call-reach facts, read and analyzed once until the file changes; undefined when it does not exist. */
export function moduleCallReachOf(file: string): ModuleCallReach | undefined {
	const stat = statSync(file, { throwIfNoEntry: false });
	if (!stat?.isFile()) return undefined;
	if (!TSRX_SOURCE_FILE.test(file) && !SCRIPT_FILE.test(file)) return FILE_MODULE;
	const cached = factsByFile.get(file);
	if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) return cached.facts;
	const facts = analyzeModuleCallReach({ filename: file, source: readFileSync(file, 'utf8') });
	factsByFile.set(file, { mtimeMs: stat.mtimeMs, size: stat.size, facts });
	return facts;
}

const factsByCompiledCode = new Map<string, { readonly source: string; readonly facts: ModuleCallReach }>();

/** The call-reach facts of one module's compiled code, read once per text. */
export function callReachOfCode(file: string, source: string): ModuleCallReach {
	const cached = factsByCompiledCode.get(file);
	if (cached?.source === source) return cached.facts;
	const facts = analyzeModuleCallReach({ filename: file, source });
	factsByCompiledCode.set(file, { source, facts });
	return facts;
}

/**
 * The call reach of one export, read through the build's own resolver, dependency packages included. Runs only when
 * a caller asks: no module is read for it otherwise. A module named in `virtualSources` is read from there, not disk.
 */
export async function callReachOf(
	context: LinkResolveContext,
	moduleId: string,
	exportName: string,
	virtualSources: ReadonlyMap<string, string> = new Map(),
): Promise<CallReachResult> {
	return (await callReachWithFacts(context, moduleId, exportName, virtualSources)).reach;
}

/** The call reach, with the facts of each module it read on the way, so later questions about them read nothing. */
export async function callReachWithFacts(
	context: LinkResolveContext,
	moduleId: string,
	exportName: string,
	virtualSources: ReadonlyMap<string, string> = new Map(),
	args?: readonly unknown[],
): Promise<{
	readonly reach: CallReachResult;
	readonly factsOf: (module: string) => ModuleCallReach | undefined;
}> {
	const entry = pathname(moduleId);
	const { factsByModule, fileByImport } = await collectFacts(context, entry, {
		factsOf: async (module) => {
			const virtual = virtualSources.get(module);
			return virtual === undefined
				? moduleCallReachOf(module)
				: analyzeModuleCallReach({ filename: module, source: virtual });
		},
	});
	const factsOf = (module: string) => factsByModule.get(module);
	const reach = linkCallReach(
		{
			moduleReach: factsOf,
			resolve: (specifier, importer) => fileByImport.get(importer)?.get(specifier) ?? null,
		},
		entry,
		exportName,
		{ args },
	);
	return { reach, factsOf };
}

/** The `import()`s a step's code runs, each with the module it loads, following only the modules `follows` accepts. */
export type DynamicImportsRun = {
	readonly imports: ReadonlyArray<CallReachSite<CallReachDynamicImport>>;
	/** `import()` calls whose module name is built at run time: the build cannot say what they load. */
	readonly unnamed: ReadonlyArray<{ readonly module: string; readonly offset: number }>;
};

/**
 * Every literal `import()` that evaluating `entry` and calling any of its exports can run, without following into the
 * modules those imports load. `codeOf` gives the code to read for a module, or undefined to leave it unread; `code`
 * stands for the entry's own.
 */
export async function dynamicImportsRun(
	context: LinkResolveContext,
	entry: { readonly id: string; readonly code?: string },
	codeOf: (file: string) => Promise<string | undefined>,
): Promise<DynamicImportsRun> {
	const factsOf = async (file: string) => {
		const code = file === entry.id && entry.code !== undefined ? entry.code : await codeOf(file);
		return code === undefined ? undefined : callReachOfCode(file, code);
	};
	const entryFacts = await factsOf(entry.id);
	if (!entryFacts) return { imports: [], unnamed: [] };
	const { factsByModule, fileByImport } = await collectFacts(context, entry.id, {
		factsOf,
		dynamic: false,
	});
	const result = linkCallReach(
		{
			moduleReach: (module) => factsByModule.get(module),
			resolve: (specifier, importer) => fileByImport.get(importer)?.get(specifier) ?? null,
		},
		entry.id,
		Object.keys(entryFacts.exports),
		{ dynamicImports: 'boundary' },
	);
	return {
		imports: result.dynamicImports,
		unnamed: result.unfollowable
			.filter((site) => site.reason === 'dynamic-import')
			.map(({ module, offset }) => ({ module, offset })),
	};
}

type CollectOptions = {
	/** A module's facts, or undefined to leave it unread; from its file on disk by default. */
	readonly factsOf?: (file: string) => Promise<ModuleCallReach | undefined>;
	/** Whether the modules an `import()` loads are read too. */
	readonly dynamic?: boolean;
};

async function collectFacts(context: LinkResolveContext, entry: string, options: CollectOptions = {}) {
	const factsByModule = new Map<string, ModuleCallReach | undefined>();
	const fileByImport = new Map<string, Map<string, string | null>>();
	const factsOf = options.factsOf ?? (async (module: string) => moduleCallReachOf(module));
	let wave = [entry];
	while (wave.length > 0) {
		const next: string[] = [];
		const resolutions: Promise<void>[] = [];
		const unread = [...new Set(wave)].filter((module) => !factsByModule.has(module));
		const read = await Promise.all(unread.map(factsOf));
		for (const [index, module] of unread.entries()) {
			const facts = read[index];
			factsByModule.set(module, facts);
			const files = new Map<string, string | null>();
			fileByImport.set(module, files);
			for (const { specifier, dynamic } of facts?.imports ?? []) {
				resolutions.push(
					(async () => {
						const file = await resolveImport(context, module, specifier);
						files.set(specifier, file);
						const reads = !dynamic || options.dynamic !== false;
						if (file && reads && !factsByModule.has(file)) next.push(file);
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
