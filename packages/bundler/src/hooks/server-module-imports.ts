import { readFileSync, statSync } from 'node:fs';
import { isAbsolute } from 'pathe';
import type { SemanticModuleImport } from '@markless/compiler';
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
};

const ownCodeByFile = new Map<
	string,
	{ readonly mtimeMs: number; readonly size: number; readonly serverOnly: boolean }
>();

/**
 * The value imports of `importer` (the analyzer's, framework API imports left out) whose module, or an app module
 * it statically imports, is server-only code as the browser guard defines it. Packages and `.tsrx` modules are not
 * walked into: a package is judged by its specifier and resolution, a `.tsrx` module by its own compile.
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
		!SCRIPT_FILE.test(file) ||
		!isAppModule(file, walk.root)
	)
		return false;
	visited.add(file);
	if (ownCodeIsServerOnly(file, walk.root)) return true;
	for (const entry of moduleCallReachOf(file)?.imports ?? []) {
		if (entry.dynamic) continue;
		if (await reachesServerCode(context, file, entry.specifier, walk, visited)) return true;
	}
	return false;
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
