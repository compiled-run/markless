import { readFileSync, statSync } from 'node:fs';
import { isAbsolute } from 'pathe';
import type { ModuleCallReach, SemanticModuleImport } from '@markless/compiler';
import { isAppModule } from '../build/byte-attribution.ts';
import type { LinkResolveContext } from '../link-driver.ts';
import {
	isBrowserExternal,
	isEnvFileIn,
	isNodeBuiltinSpecifier,
	serverOnlyCodeIn,
} from '../vite/browser-node-guard.ts';
import { TSRX_SOURCE_FILE, pathname } from '../virtual-ids.ts';
import { CALL_REACH_RESOLVE, moduleCallReachOf } from './call-reach.ts';

const SCRIPT_FILE = /\.[cm]?[jt]sx?$/;

export type ServerModuleWalk = {
	readonly root: string | undefined;
	readonly envDir: string | undefined;
	/** What this build found about each package, by the file an import of it leads to. */
	readonly packages: PackageVerdicts;
};

export type PackageVerdicts = Map<string, Promise<PackageVerdict>>;

type PackageVerdict = {
	readonly needsNode: boolean;
	// The files read that a person may edit, as a workspace package's are, with the facts the verdict rests on.
	readonly editable: ReadonlyMap<string, ModuleCallReach | undefined>;
};

const ownCodeByFile = new Map<
	string,
	{ readonly mtimeMs: number; readonly size: number; readonly serverOnly: boolean }
>();

/**
 * The value imports of `importer` (the analyzer's, framework API imports left out) whose module, or an app module
 * it statically imports, is server-only code as the browser guard defines it. A package is judged by whether the
 * files a browser would get for it import a Node module; a `.tsrx` module by its own compile.
 */
export async function serverModuleImports(
	context: LinkResolveContext,
	importer: string,
	moduleImports: ReadonlyArray<SemanticModuleImport>,
	walk: ServerModuleWalk,
): Promise<string[]> {
	const specifiers = [
		...new Set(
			moduleImports.flatMap((entry) =>
				entry.typeOnly || TSRX_SOURCE_FILE.test(entry.source) ? [] : [entry.source],
			),
		),
	];
	const reaching = await Promise.all(
		specifiers.map(async (specifier) =>
			(await reachesServerCode(context, importer, specifier, walk, new Set()))
				? specifier
				: undefined,
		),
	);
	return reaching.filter((specifier): specifier is string => specifier !== undefined);
}

async function reachesServerCode(
	context: LinkResolveContext,
	importer: string,
	specifier: string,
	walk: ServerModuleWalk,
	visited: Set<string>,
): Promise<boolean> {
	if (isNodeBuiltinSpecifier(specifier)) return true;
	const resolved = await context.resolve(specifier, importer, {
		skipSelf: true,
		custom: { [CALL_REACH_RESOLVE]: true },
	});
	const id =
		typeof resolved === 'string' ? resolved : resolved?.external ? undefined : resolved?.id;
	if (!id) return false;
	if (isBrowserExternal(id)) return true;
	if (isEnvFileIn(walk.envDir, id)) return true;
	const file = pathname(id);
	if (
		file !== id ||
		!isAbsolute(file) ||
		visited.has(file) ||
		TSRX_SOURCE_FILE.test(file) ||
		!SCRIPT_FILE.test(file)
	)
		return false;
	visited.add(file);
	if (!isAppModule(file, walk.root)) return packageNeedsNode(context, file, walk.packages);
	context.addWatchFile?.(file);
	if (ownCodeIsServerOnly(file, walk.root)) return true;
	for (const entry of moduleCallReachOf(file)?.imports ?? []) {
		if (entry.dynamic) continue;
		if (await reachesServerCode(context, file, entry.specifier, walk, visited)) return true;
	}
	return false;
}

async function packageNeedsNode(
	context: LinkResolveContext,
	entry: string,
	packages: PackageVerdicts,
): Promise<boolean> {
	const read = () => {
		const reading = importsNode(context, entry);
		packages.set(entry, reading);
		reading.catch(() => packages.delete(entry));
		return reading;
	};
	let verdict = await (packages.get(entry) ?? read());
	if ([...verdict.editable].some(([file, facts]) => moduleCallReachOf(file) !== facts))
		verdict = await read();
	for (const file of verdict.editable.keys()) context.addWatchFile?.(file);
	return verdict.needsNode;
}

// A bare `buffer` or `events` can be an installed polyfill, so inside a package only what the import resolves to counts.
async function importsNode(context: LinkResolveContext, entry: string): Promise<PackageVerdict> {
	const editable = new Map<string, ModuleCallReach | undefined>();
	const seen = new Set([entry]);
	let wave = [entry];
	while (wave.length > 0) {
		const imports = wave.flatMap((file) => {
			const facts = moduleCallReachOf(file);
			if (!file.includes('/node_modules/')) editable.set(file, facts);
			return (facts?.imports ?? []).flatMap((entry) =>
				entry.dynamic ? [] : [{ file, specifier: entry.specifier }],
			);
		});
		if (imports.some(({ specifier }) => specifier.startsWith('node:')))
			return { needsNode: true, editable };
		const ids = await Promise.all(
			imports.map(async ({ file, specifier }) => {
				const resolved = await context.resolve(specifier, file, {
					skipSelf: true,
					custom: { [CALL_REACH_RESOLVE]: true },
				});
				return typeof resolved === 'string' ? resolved : resolved?.external ? undefined : resolved?.id;
			}),
		);
		wave = [];
		for (const id of ids) {
			if (id === undefined) continue;
			if (isBrowserExternal(id)) return { needsNode: true, editable };
			if (seen.has(id) || pathname(id) !== id || !isAbsolute(id) || !SCRIPT_FILE.test(id)) continue;
			seen.add(id);
			wave.push(id);
		}
	}
	return { needsNode: false, editable };
}

function ownCodeIsServerOnly(file: string, root: string | undefined): boolean {
	const stat = statSync(file, { throwIfNoEntry: false });
	if (!stat?.isFile()) return false;
	const cached = ownCodeByFile.get(file);
	if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size)
		return cached.serverOnly;
	const serverOnly = serverOnlyCodeIn(file, readFileSync(file, 'utf8'), root) !== undefined;
	ownCodeByFile.set(file, { mtimeMs: stat.mtimeMs, size: stat.size, serverOnly });
	return serverOnly;
}
