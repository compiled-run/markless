import { isAbsolute } from 'pathe';
import type { ModuleCallReach, SemanticModuleImport } from '@markless/compiler';
import { isAppModule } from '../build/byte-attribution.ts';
import type { LinkResolveContext } from '../link-driver.ts';
import type { ModuleSources } from '../module-sources.ts';
import {
	isBrowserExternal,
	isEnvFileIn,
	isNodeBuiltinSpecifier,
	serverOnlyCodeIn,
} from '../vite/browser-node-guard.ts';
import { TSRX_SOURCE_FILE, pathname } from '../virtual-ids.ts';
import { CALL_REACH_RESOLVE, callReachFactsOf, moduleCallReachOf } from './call-reach.ts';

const SCRIPT_FILE = /\.[cm]?[jt]sx?$/;

export type ServerModuleWalk = {
	readonly root: string | undefined;
	readonly envDir: string | undefined;
	/** What this build found about each package, by the file an import of it leads to. */
	readonly packages: PackageVerdicts;
	/** Where the static imports of each app module lead, resolved once until the module changes. */
	readonly targets: ImportTargets;
	readonly sources: ModuleSources;
};

export type ImportTargets = Map<
	string,
	{ readonly facts: ModuleCallReach | undefined; readonly ids: Promise<readonly string[]> }
>;

export type PackageVerdicts = Map<string, Promise<PackageVerdict>>;

type PackageVerdict = {
	readonly needsNode: boolean;
	// The files read that a person may edit, as a workspace package's are, with the facts the verdict rests on.
	readonly editable: ReadonlyMap<string, ModuleCallReach | undefined>;
};

const ownCodeByFile = new Map<string, { readonly source: string; readonly serverOnly: boolean }>();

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
	const reaching: string[] = [];
	const clean = new Set<string>();
	const entries = await Promise.all(
		specifiers.map((specifier) => importTarget(context, importer, specifier)),
	);
	for (const [index, specifier] of specifiers.entries()) {
		const entry = entries[index];
		if (entry !== undefined && (await reachesServerCode(context, entry, walk, clean)))
			reaching.push(specifier);
	}
	return reaching;
}

/** The id an import leads to in the browser build; a Node module is its own specifier. */
async function importTarget(
	context: LinkResolveContext,
	importer: string,
	specifier: string,
): Promise<string | undefined> {
	return isNodeBuiltinSpecifier(specifier) ? specifier : resolvedId(context, importer, specifier);
}

async function resolvedId(
	context: LinkResolveContext,
	importer: string,
	specifier: string,
): Promise<string | undefined> {
	const resolved = await context.resolve(specifier, importer, {
		skipSelf: true,
		custom: { [CALL_REACH_RESOLVE]: true },
	});
	return typeof resolved === 'string' ? resolved : resolved?.external ? undefined : resolved?.id;
}

function importTargetsOf(
	context: LinkResolveContext,
	file: string,
	source: string | undefined,
	targets: ImportTargets,
): Promise<readonly string[]> {
	const facts = source === undefined ? undefined : callReachFactsOf(file, source);
	const known = targets.get(file);
	if (known && known.facts === facts) return known.ids;
	const specifiers = (facts?.imports ?? []).flatMap((entry) =>
		entry.dynamic ? [] : [entry.specifier],
	);
	const forget = () => {
		if (targets.get(file)?.ids === ids) targets.delete(file);
	};
	const ids = Promise.all(
		specifiers.map((specifier) => importTarget(context, file, specifier)),
	).then((found) => {
		// An import that leads nowhere yet can lead somewhere once its file is written.
		if (found.includes(undefined)) forget();
		return found.filter((id): id is string => id !== undefined);
	});
	targets.set(file, { facts, ids });
	ids.catch(forget);
	return ids;
}

/** Walks the app modules `entry` statically imports; a walk that finds nothing adds all it saw to `clean`. */
async function reachesServerCode(
	context: LinkResolveContext,
	entry: string,
	walk: ServerModuleWalk,
	clean: Set<string>,
): Promise<boolean> {
	const seen = new Set<string>();
	let wave: readonly string[] = [entry];
	while (wave.length > 0) {
		const modules: string[] = [];
		for (const id of wave) {
			if (seen.has(id) || clean.has(id)) continue;
			if (isNodeBuiltinSpecifier(id) || isBrowserExternal(id) || isEnvFileIn(walk.envDir, id))
				return true;
			seen.add(id);
			if (
				pathname(id) !== id ||
				!isAbsolute(id) ||
				TSRX_SOURCE_FILE.test(id) ||
				!SCRIPT_FILE.test(id)
			)
				continue;
			if (!isAppModule(id, walk.root)) {
				if (await packageNeedsNode(context, id, walk)) return true;
				continue;
			}
			context.addWatchFile?.(id);
			modules.push(id);
		}
		const texts = await Promise.all(modules.map((file) => walk.sources.textOf(context, file)));
		if (
			modules.some((file, index) => {
				const source = texts[index];
				return source !== undefined && ownCodeIsServerOnly(file, source, walk.root);
			})
		)
			return true;
		wave = (
			await Promise.all(
				modules.map((file, index) => importTargetsOf(context, file, texts[index], walk.targets)),
			)
		).flat();
	}
	for (const id of seen) clean.add(id);
	return false;
}

async function packageNeedsNode(
	context: LinkResolveContext,
	entry: string,
	{ packages, sources }: ServerModuleWalk,
): Promise<boolean> {
	const read = () => {
		const reading = importsNode(context, sources, entry);
		packages.set(entry, reading);
		reading.catch(() => packages.delete(entry));
		return reading;
	};
	let verdict = await (packages.get(entry) ?? read());
	const edited = await Promise.all(
		[...verdict.editable].map(
			async ([file, facts]) => (await moduleCallReachOf(context, sources, file)) !== facts,
		),
	);
	if (edited.includes(true)) verdict = await read();
	for (const file of verdict.editable.keys()) context.addWatchFile?.(file);
	return verdict.needsNode;
}

// A bare `buffer` or `events` can be an installed polyfill, so inside a package only what the import resolves to counts.
async function importsNode(
	context: LinkResolveContext,
	sources: ModuleSources,
	entry: string,
): Promise<PackageVerdict> {
	const editable = new Map<string, ModuleCallReach | undefined>();
	const seen = new Set([entry]);
	let wave = [entry];
	while (wave.length > 0) {
		const read = await Promise.all(wave.map((file) => moduleCallReachOf(context, sources, file)));
		const imports = wave.flatMap((file, index) => {
			const facts = read[index];
			if (!file.includes('/node_modules/')) editable.set(file, facts);
			return (facts?.imports ?? []).flatMap((entry) =>
				entry.dynamic ? [] : [{ file, specifier: entry.specifier }],
			);
		});
		if (imports.some(({ specifier }) => specifier.startsWith('node:')))
			return { needsNode: true, editable };
		const ids = await Promise.all(
			imports.map(({ file, specifier }) => resolvedId(context, file, specifier)),
		);
		wave = [];
		for (const id of ids) {
			if (id === undefined) continue;
			if (isBrowserExternal(id)) return { needsNode: true, editable };
			if (seen.has(id) || pathname(id) !== id || !isAbsolute(id) || !SCRIPT_FILE.test(id))
				continue;
			seen.add(id);
			wave.push(id);
		}
	}
	return { needsNode: false, editable };
}

function ownCodeIsServerOnly(file: string, source: string, root: string | undefined): boolean {
	const cached = ownCodeByFile.get(file);
	if (cached?.source === source) return cached.serverOnly;
	const serverOnly = serverOnlyCodeIn(file, source, root) !== undefined;
	ownCodeByFile.set(file, { source, serverOnly });
	return serverOnly;
}
