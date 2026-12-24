// The id every compiled artifact spells a module by: root-relative posix, so a
// build carries no machine path. A dependency file reachable through a link in
// `root/node_modules` (pnpm's store layout, a workspace package) is spelled
// through that link, so the store spelling does not leak either.
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, normalize, relative, resolve } from 'pathe';
import { machinePathRoots } from './build/machine-paths.ts';
import { symbolVirtualModuleId, symbolVirtualModuleSourceFile } from './symbol-module-id.ts';

type LinkedPackage = { readonly id: string; readonly real: string };

const linkedPackagesByRoot = new Map<string, ReadonlyArray<LinkedPackage>>();
const mintedSources = new Map<string, string>();
// Like `linkedPackagesByRoot`, this trusts the install layout for the life of the process: resolving a file's
// links on every call was 10 s of a 57 s docs build.
const mintedIds = new Map<string, string>();

export function moduleIdFor(filename: string, root: string | undefined): string {
	if (!root || !isAbsolute(filename)) return filename;
	const key = `${root}\0${filename}`;
	let id = mintedIds.get(key);
	if (id === undefined) {
		const relativeId = relative(root, filename);
		id =
			!relativeId.startsWith('..') && !relativeId.includes('node_modules/')
				? relativeId
				: (packageRootedModuleId(filename, root) ??
					(outsideCheckout(filename, root) ? namedPackageModuleId(filename) : null) ??
					relativeId);
		mintedIds.set(key, id);
	}
	mintedSources.set(`${root}\0${id}`, filename);
	return id;
}

/** The file a module id names, spelled the way the bundler resolved it. */
export function sourceForModuleId(moduleId: string, root: string | undefined): string {
	if (!root || isAbsolute(moduleId)) return moduleId;
	return mintedSources.get(`${root}\0${moduleId}`) ?? realpathOf(resolve(root, moduleId));
}

function packageRootedModuleId(filename: string, root: string): string | null {
	const real = realpathOf(filename);
	for (const linked of linkedPackages(root)) {
		if (real === linked.real) return linked.id;
		if (real.startsWith(`${linked.real}/`))
			return `${linked.id}${real.slice(linked.real.length)}`;
	}
	return null;
}

function outsideCheckout(filename: string, root: string): boolean {
	const real = realpathOf(filename);
	return !machinePathRoots(root).some(
		(checkout) => filename.startsWith(`${checkout}/`) || real.startsWith(`${checkout}/`),
	);
}

// A file linked in from outside the checkout is spelled by the package that holds it, as an install would place it.
function namedPackageModuleId(filename: string): string | null {
	const real = realpathOf(filename);
	for (
		let directory = dirname(real);
		dirname(directory) !== directory;
		directory = dirname(directory)
	) {
		let name: unknown;
		try {
			name = (
				JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')) as {
					name?: unknown;
				}
			).name;
		} catch {
			continue;
		}
		if (typeof name === 'string' && name)
			return `node_modules/${name}${real.slice(directory.length)}`;
	}
	return null;
}

/** What tells this build from another on one document: the app's package name and the base its files load from. */
export function appIdentity(root: string | undefined, base: string): string {
	let name: unknown;
	try {
		if (root)
			name = (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { name?: unknown })
				.name;
	} catch {
		// An app without a package.json is named by its base alone.
	}
	return [typeof name === 'string' ? name : '', base === '/' ? '' : base]
		.filter(Boolean)
		.join('\0');
}

function linkedPackages(root: string): ReadonlyArray<LinkedPackage> {
	const cached = linkedPackagesByRoot.get(root);
	if (cached) return cached;
	const directory = join(root, 'node_modules');
	const packages: LinkedPackage[] = [];
	for (const name of packageNames(directory)) {
		try {
			packages.push({ id: `node_modules/${name}`, real: realpathOf(join(directory, name)) });
		} catch {
			// A dangling link names nothing.
		}
	}
	// Longest real path first, so a package nested inside another wins for its own files.
	packages.sort((a, b) => b.real.length - a.real.length);
	linkedPackagesByRoot.set(root, packages);
	return packages;
}

function packageNames(directory: string): string[] {
	let entries: string[];
	try {
		entries = readdirSync(directory);
	} catch {
		return [];
	}
	return entries.flatMap((entry) => {
		if (entry.startsWith('.')) return [];
		if (!entry.startsWith('@')) return [entry];
		try {
			return readdirSync(join(directory, entry)).map((scoped) => `${entry}/${scoped}`);
		} catch {
			return [];
		}
	});
}

function realpathOf(path: string): string {
	try {
		return normalize(realpathSync(path));
	} catch {
		return normalize(path);
	}
}

/** A symbol module's execution-log identity: its virtual id with the source spelled root-relative. */
export function symbolExecutionLogId(virtualModuleId: string, root: string | undefined): string {
	const bare = virtualModuleId.startsWith('\0') ? virtualModuleId.slice(1) : virtualModuleId;
	const source = symbolVirtualModuleSourceFile(bare);
	if (source === null) return bare;
	const encodedSymbolId = bare.slice(bare.lastIndexOf(':') + 1);
	return symbolVirtualModuleId(moduleIdFor(source, root), decodeURIComponent(encodedSymbolId));
}

const EMBEDDED_SOURCE_RE = new RegExp(
	`^(${String.fromCharCode(0)}?(?:virtual:markless:[a-z-]+:|imported:))((?:[A-Za-z]:(?=/))?[^:?]*)(.*)$`,
	's',
);

/**
 * Any id a build writes into output, with the file it names spelled by `moduleIdFor`:
 * a bare path, `virtual:markless:<kind>:<source>...` or `imported:<source>:...`,
 * the source raw or URI-encoded. Other ids pass through unchanged.
 */
export function rootRelativeId(id: string, root: string | undefined): string {
	if (!root) return id;
	if (isAbsolute(id)) {
		const query = id.search(/[?#]/);
		return query < 0
			? moduleIdFor(id, root)
			: `${moduleIdFor(id.slice(0, query), root)}${id.slice(query)}`;
	}
	const match = EMBEDDED_SOURCE_RE.exec(id);
	if (!match) return id;
	const [, prefix, spelled, rest] = match as unknown as [string, string, string, string];
	let source: string;
	try {
		source = decodeURIComponent(spelled);
	} catch {
		return id;
	}
	if (!isAbsolute(source)) return id;
	const moduleId = moduleIdFor(source, root);
	return `${prefix}${spelled === source ? moduleId : encodeURIComponent(moduleId)}${rest}`;
}
