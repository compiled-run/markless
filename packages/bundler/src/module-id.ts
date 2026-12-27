// The id every compiled artifact spells a module by: root-relative posix, so a
// build carries no machine path. A dependency file reachable through a link in
// `root/node_modules` (pnpm's store layout, a workspace package) is spelled
// through that link, so the store spelling does not leak either.
import { dirname, isAbsolute, join, normalize, relative, resolve } from 'pathe';
import { learnMachinePathRoots, machinePathRoots, type FileLookup } from './build/machine-paths.ts';
import { symbolVirtualModuleId, symbolVirtualModuleSourceFile } from './symbol-module-id.ts';

const DEPENDENCY_FIELDS = [
	'dependencies',
	'devDependencies',
	'optionalDependencies',
	'peerDependencies',
] as const;

/** What a `package.json` may say of what is read here; any file can hold anything, so each value is `unknown`. */
type PackageManifest = { readonly [field in 'name' | (typeof DEPENDENCY_FIELDS)[number]]?: unknown };

type LinkedPackage = { readonly id: string; readonly real: string };

type RootFacts = {
	readonly name: string;
	/** The root with its links followed. */
	readonly real: string;
	/** Longest real path first, so a package nested inside another wins for its own files. */
	readonly linked: ReadonlyArray<LinkedPackage>;
	/** Packages outside the checkout that no link in the root names, added as the build meets their files. */
	readonly outside: LinkedPackage[];
};

// Learned once: the install layout is trusted for the life of the process.
const factsByRoot = new Map<string, RootFacts>();
const learningByRoot = new Map<string, Promise<void>>();
const mintedSources = new Map<string, string>();
const mintedIds = new Map<string, string>();

/** What spelling a module id needs to know of the machine, asked of the bundler before the first module loads. */
export function learnModuleIds(
	root: string,
	lookup: FileLookup,
	readText: (file: string) => Promise<string | undefined>,
): Promise<void> {
	let learning = learningByRoot.get(root);
	if (!learning)
		learningByRoot.set(
			root,
			(learning = learnRoot(root, lookup, readText).then((facts) => {
				factsByRoot.set(root, facts);
				mintedIds.clear();
			})),
		);
	return learning;
}

async function learnRoot(
	root: string,
	lookup: FileLookup,
	readText: (file: string) => Promise<string | undefined>,
): Promise<RootFacts> {
	const real = await learnMachinePathRoots(root, lookup);
	const manifest = await packageManifest(join(root, 'package.json'), readText);
	const linked = await Promise.all(
		manifest.dependencies.map(async (name) => {
			const file = await lookup(join(root, 'node_modules', name, 'package.json'));
			return file ? { id: `node_modules/${name}`, real: dirname(file) } : [];
		}),
	);
	return {
		name: manifest.name,
		real,
		linked: linked.flat().sort((a, b) => b.real.length - a.real.length),
		outside: [],
	};
}

/** Learns which package holds a file from outside the checkout, before its id is spelled; nothing to wait for otherwise. */
export function learnModuleId(
	filename: string,
	root: string | undefined,
	readText: (file: string) => Promise<string | undefined>,
): Promise<void> | undefined {
	const facts = root ? factsByRoot.get(root) : undefined;
	if (!root || !facts || !isAbsolute(filename) || !outsideCheckout(filename, root)) return undefined;
	if (idThroughLink(filename, facts.linked) ?? idThroughLink(filename, facts.outside)) return undefined;
	return holdingPackage(filename, readText).then((found) => {
		if (!found || idThroughLink(filename, facts.outside)) return;
		facts.outside.push(found);
		facts.outside.sort((a, b) => b.real.length - a.real.length);
		mintedIds.clear();
	});
}

async function holdingPackage(
	filename: string,
	readText: (file: string) => Promise<string | undefined>,
): Promise<LinkedPackage | undefined> {
	for (let folder = dirname(filename); dirname(folder) !== folder; folder = dirname(folder)) {
		const { name } = await packageManifest(join(folder, 'package.json'), readText);
		if (name) return { id: `node_modules/${name}`, real: folder };
	}
	return undefined;
}

async function packageManifest(
	file: string,
	readText: (file: string) => Promise<string | undefined>,
): Promise<{ readonly name: string; readonly dependencies: string[] }> {
	let manifest: PackageManifest | null = {};
	try {
		manifest = JSON.parse((await readText(file)) ?? '{}');
	} catch {
		// A manifest that does not parse names nothing.
	}
	return {
		name: typeof manifest?.name === 'string' ? manifest.name : '',
		dependencies: [...new Set(DEPENDENCY_FIELDS.flatMap((field) => Object.keys(manifest?.[field] ?? {})))],
	};
}

export function moduleIdFor(filename: string, root: string | undefined): string {
	if (!root || !isAbsolute(filename)) return filename;
	const key = `${root}\0${filename}`;
	let id = mintedIds.get(key);
	if (id === undefined) {
		const relativeId = relative(root, filename);
		id =
			!relativeId.startsWith('..') && !relativeId.includes('node_modules/')
				? relativeId
				: (packageRootedModuleId(filename, root) ?? relativeId);
		mintedIds.set(key, id);
	}
	mintedSources.set(`${root}\0${id}`, filename);
	return id;
}

/** The file a module id names, spelled the way the bundler resolved it. */
export function sourceForModuleId(moduleId: string, root: string | undefined): string {
	if (!root || isAbsolute(moduleId)) return moduleId;
	return mintedSources.get(`${root}\0${moduleId}`) ?? linkedSource(moduleId, root) ?? resolve(root, moduleId);
}

function linkedSource(moduleId: string, root: string): string | undefined {
	for (const { id, real } of factsByRoot.get(root)?.linked ?? [])
		if (moduleId === id || moduleId.startsWith(`${id}/`)) return `${real}${moduleId.slice(id.length)}`;
	return undefined;
}

function packageRootedModuleId(filename: string, root: string): string | null {
	const facts = factsByRoot.get(root);
	if (!facts) return null;
	// A file linked in from outside the checkout is spelled by the package that holds it, as an install would place it.
	return (
		idThroughLink(realSpelling(filename, root, facts), facts.linked) ??
		idThroughLink(filename, facts.outside)
	);
}

function idThroughLink(file: string, packages: ReadonlyArray<LinkedPackage>): string | null {
	for (const { id, real } of packages)
		if (file === real || file.startsWith(`${real}/`)) return `${id}${file.slice(real.length)}`;
	return null;
}

// The bundler follows a file's links; only the root itself may still be spelled through one.
function realSpelling(filename: string, root: string, facts: RootFacts): string {
	const spelled = `${normalize(root)}/`;
	return filename.startsWith(spelled)
		? `${facts.real}/${filename.slice(spelled.length)}`
		: normalize(filename);
}

function outsideCheckout(filename: string, root: string): boolean {
	return !machinePathRoots(root).some((checkout) => filename.startsWith(`${checkout}/`));
}

/** What tells this build from another on one document: the app's package name and the base its files load from. */
export function appIdentity(root: string | undefined, base: string): string {
	const name = root ? factsByRoot.get(root)?.name : undefined;
	return [name ?? '', base === '/' ? '' : base].filter(Boolean).join('\0');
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
	`^(${String.fromCharCode(0)}?(?:virtual:markless:[a-z-]+:|imported:))([^:?]*)(.*)$`,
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
