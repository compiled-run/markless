import type { AliasOptions, UserConfig } from 'vite';
import { basename, dirname, isAbsolute, join, resolve } from 'pathe';
import { listFiles, readableTextFiles } from './build/folder-files.ts';
import { filePathFrom } from './file-url.ts';
import { createInstalledFiles } from './installed-files.ts';
import { RUNTIME_FUNCTIONS_PREFIX } from './virtual-ids.ts';

// Vite's `parent > dependency` include form: an app reaches @markless/web only through @markless/core.
const NESTED_DEPENDENCY = ' > ';

/** Outside `dist`, a folder Vite's scan leaves out. */
export const DEV_SCAN_ENTRY = filePathFrom(new URL('../dev-scan.js', import.meta.url).href);

export type DepResolution = Pick<UserConfig, 'root'> & {
	readonly resolve?: Pick<NonNullable<UserConfig['resolve']>, 'alias' | 'preserveSymlinks'>;
};

// Vite pre-bundles what resolves inside node_modules and serves a linked package
// from source; forcing a linked runtime entry through the optimizer ships the
// browser a second copy of the runtime, split from every other source import.
export function optimizedDepsToInclude(
	specifiers: ReadonlyArray<string>,
	resolution: DepResolution,
): string[] {
	const root = resolve(resolution.root ?? '');
	const installed = createInstalledFiles(resolution.resolve?.preserveSymlinks === true);
	const alias = resolution.resolve?.alias;
	const servedFromSource = (id: string): boolean => {
		if (!isAbsolute(id) && !id.startsWith('.')) {
			const folder = installed.packageFolder(packageName(id), root);
			return folder !== undefined && !folder.includes('/node_modules/');
		}
		const path = resolve(root, id);
		return !`${installed.file(path) ?? installed.folder(path) ?? path}/`.includes('/node_modules/');
	};
	return specifiers.filter(
		(specifier) => !servedFromSource(applyAlias(specifier.split(NESTED_DEPENDENCY)[0]!, alias)),
	);
}

// Emitted code reaches these entries only from a browser interaction, so dev has
// to pre-bundle them up front or the first click triggers a re-optimize that
// invalidates the hashed chunk URLs pages are already holding.
export function includeOptimizedDeps(config: UserConfig, specifiers: ReadonlyArray<string>): void {
	const bundled = optimizedDepsToInclude(specifiers, config);
	if (bundled.length === 0) return;
	const optimizeDeps = (config.optimizeDeps ??= {});
	const include = optimizeDeps.include ?? [];
	optimizeDeps.include = [
		...include,
		...bundled.filter((specifier) => !include.includes(specifier)),
	];
}

// Emitted code imports these from @markless/web directly; pre-bundled beside the resume entries, every module both reach is one copy.
export async function runtimeFunctionSpecifiers(
	webEntry: string | undefined = import.meta.resolve?.('@markless/web'),
): Promise<string[]> {
	if (!webEntry?.startsWith('file://')) return [];
	// A source checkout's `.ts` modules are served as they are, never pre-bundled.
	const files = await listFiles(dirname(filePathFrom(webEntry)), ['/fns/*.js']);
	return files.map(
		(file) =>
			`@markless/core${NESTED_DEPENDENCY}${RUNTIME_FUNCTIONS_PREFIX}${basename(file, '.js')}`,
	);
}

// Pages are not scanned for imports, so what a Markless package may load in the browser is read from its
// own `publishConfig.marklessBrowserEntries`. A package that ships Markless source
// (`publishConfig.marklessShipsSource`) is compiled by the app's own pipeline; the optimizer would parse
// its `.tsui` as JavaScript.
export async function prepareInstalledPackages(config: UserConfig): Promise<void> {
	const appManifest = await nearestManifest(resolve(config.root ?? ''));
	if (!appManifest) return;
	const installed = createInstalledFiles();
	const shipsSource = new Set<string>();
	const browserEntries: string[] = [];
	const seen = new Set<string>();
	let named = [
		...Object.keys(appManifest.manifest.dependencies ?? {}),
		...Object.keys(appManifest.manifest.devDependencies ?? {}),
	].map((name) => ({ name, from: appManifest.directory, through: '' }));
	while (named.length > 0) {
		const found = named.flatMap(({ name, from, through }) => {
			const folder = installed.packageFolder(name, from);
			const key = `${name}\0${folder}`;
			if (folder === undefined || seen.has(key)) return [];
			seen.add(key);
			return [{ name, folder, through, file: join(folder, 'package.json') }];
		});
		const texts = await readableTextFiles(
			[...new Set(found.map(({ file }) => file))].filter(
				(file) => installed.file(file) !== undefined,
			),
		);
		named = [];
		for (const { name, folder, through, file } of found) {
			const manifest = manifestFrom(texts.get(file));
			const entries = manifest?.publishConfig?.marklessBrowserEntries ?? [];
			const source = manifest?.publishConfig?.marklessShipsSource === true;
			if (!manifest || (!source && entries.length === 0)) continue;
			if (source) shipsSource.add(name);
			// `runtimeFunctionSpecifiers` lists what a pattern stands for.
			for (const entry of entries)
				if (!entry.includes('*')) browserEntries.push(through + join(name, entry));
			for (const dependency of Object.keys(manifest.dependencies ?? {}))
				named.push({
					name: dependency,
					from: folder,
					through: `${through}${name}${NESTED_DEPENDENCY}`,
				});
		}
	}
	includeOptimizedDeps(config, browserEntries);
	if (shipsSource.size === 0) return;
	const optimizeDeps = (config.optimizeDeps ??= {});
	optimizeDeps.exclude = [...new Set([...(optimizeDeps.exclude ?? []), ...shipsSource])];
}

type PackageManifest = {
	readonly version?: string;
	readonly dependencies?: Record<string, string>;
	readonly peerDependencies?: Record<string, string>;
	readonly devDependencies?: Record<string, string>;
	readonly publishConfig?: {
		readonly marklessShipsSource?: unknown;
		readonly marklessBrowserEntries?: readonly string[];
	};
};

export function manifestFrom(text: string | undefined): PackageManifest | undefined {
	if (text === undefined) return undefined;
	try {
		return JSON.parse(text) as PackageManifest;
	} catch {
		return undefined;
	}
}

export async function nearestManifest(
	root: string,
): Promise<{ readonly directory: string; readonly manifest: PackageManifest } | undefined> {
	const directories = [root];
	while (dirname(directories.at(-1)!) !== directories.at(-1))
		directories.push(dirname(directories.at(-1)!));
	const installed = createInstalledFiles(true);
	const files = directories.map((directory) => join(directory, 'package.json'));
	const texts = await readableTextFiles(files.filter((file) => installed.file(file) !== undefined));
	for (const [index, directory] of directories.entries()) {
		const manifest = manifestFrom(texts.get(files[index]!));
		if (manifest) return { directory, manifest };
	}
	return undefined;
}

// Vite's alias matching: a string find is the id or a `find/` prefix of it.
function applyAlias(specifier: string, alias: AliasOptions | undefined): string {
	if (!alias) return specifier;
	const entries = Array.isArray(alias)
		? alias
		: Object.entries(alias as Record<string, string>).map(([find, replacement]) => ({
				find,
				replacement,
			}));
	for (const { find, replacement } of entries) {
		if (typeof find === 'string') {
			if (specifier === find || specifier.startsWith(`${find}/`))
				return replacement + specifier.slice(find.length);
		} else if (find.test(specifier)) return specifier.replace(find, replacement);
	}
	return specifier;
}

function packageName(specifier: string): string {
	return specifier.split('/', specifier.startsWith('@') ? 2 : 1).join('/');
}
