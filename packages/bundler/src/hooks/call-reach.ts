import { existsSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute } from 'pathe';
import {
	analyzeModuleCallReach,
	linkCallReach,
	type CallReachResult,
	type ModuleCallReach,
} from '@markless/compiler';
import type { LinkResolveContext } from '../link-driver.ts';
import { TSRX_SOURCE_FILE, pathname } from '../virtual-ids.ts';

type ResolveResult = Awaited<ReturnType<LinkResolveContext['resolve']>>;

const SCRIPT_FILE = /\.[cm]?[jt]sx?$/;

// Importing a file that is not script (a stylesheet, an image) runs no code.
const FILE_MODULE: ModuleCallReach = {
	units: [
		{
			kind: 'module',
			name: '(file)',
			offset: 0,
			hostReads: [],
			engineMath: 0,
			uses: [],
			members: [],
			moduleWrites: [],
			unfollowable: [],
		},
	],
	imports: [],
	exports: { default: { unit: 0 } },
	starExports: [],
	members: [],
};

const factsBySource = new Map<
	string,
	{ readonly source: string; readonly facts: ModuleCallReach }
>();
const fileByImportByBuild = new WeakMap<
	LinkResolveContext,
	Map<string, Map<string, Promise<string | null>>>
>();

/** One module's call-reach facts, read once per source text; undefined when the file does not exist. */
export function moduleCallReachOf(file: string): ModuleCallReach | undefined {
	if (!existsSync(file) || !statSync(file).isFile()) return undefined;
	if (!TSRX_SOURCE_FILE.test(file) && !SCRIPT_FILE.test(file)) return FILE_MODULE;
	const source = readFileSync(file, 'utf8');
	const cached = factsBySource.get(file);
	if (cached?.source === source) return cached.facts;
	const facts = analyzeModuleCallReach({ filename: file, source });
	factsBySource.set(file, { source, facts });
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
	const entry = pathname(moduleId);
	const { factsByModule, fileByImport } = await collectFacts(context, entry, virtualSources);
	return linkCallReach(
		{
			moduleReach: (module) => factsByModule.get(module),
			resolve: (specifier, importer) => fileByImport.get(importer)?.get(specifier) ?? null,
		},
		entry,
		exportName,
	);
}

async function collectFacts(
	context: LinkResolveContext,
	entry: string,
	virtualSources: ReadonlyMap<string, string>,
) {
	const factsByModule = new Map<string, ModuleCallReach | undefined>();
	const fileByImport = new Map<string, Map<string, string | null>>();
	let wave = [entry];
	while (wave.length > 0) {
		const next: string[] = [];
		const resolutions: Promise<void>[] = [];
		for (const module of wave) {
			if (factsByModule.has(module)) continue;
			const virtual = virtualSources.get(module);
			const facts =
				virtual === undefined
					? moduleCallReachOf(module)
					: analyzeModuleCallReach({ filename: module, source: virtual });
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
	return resolvedFile(await context.resolve(specifier, importer, { skipSelf: true }));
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
