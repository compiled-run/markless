// Copies T3 Code's shared client packages into vendor/t3code at one commit and records what changed.
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import ts from 'typescript';
import { parse } from 'yaml';

const COMMIT = '7d83e0cad934e53da313b1e4e410695d9706669d';
const UPSTREAM = 'https://github.com/pingdotgg/t3code';
const WHOLE = ['contracts', 'client-runtime', 'shared', 'terminal-ghostty'];
// Every T3 entry the app imports; the graph from these decides which files of other packages come along.
export const ENTRIES = [
	'@t3tools/contracts',
	'@t3tools/contracts/relay',
	'@t3tools/client-runtime/authorization',
	'@t3tools/client-runtime/relay',
	'@t3tools/client-runtime/connection',
	'@t3tools/client-runtime/environment',
	'@t3tools/client-runtime/errors',
	'@t3tools/client-runtime/platform',
	'@t3tools/client-runtime/rpc',
	'@t3tools/client-runtime/operations',
	'@t3tools/client-runtime/state/client-state',
	'@t3tools/client-runtime/state/connections',
	'@t3tools/client-runtime/state/orchestration',
	'@t3tools/client-runtime/state/pending-user-input',
	'@t3tools/client-runtime/state/review',
	'@t3tools/client-runtime/state/revisionedQuery',
	'@t3tools/client-runtime/state/runtime',
	'@t3tools/client-runtime/state/shell',
	'@t3tools/client-runtime/state/source-control',
	'@t3tools/client-runtime/source-control-clients',
	'@t3tools/client-runtime/state/session',
	'@t3tools/client-runtime/state/thread-execution',
	'@t3tools/client-runtime/state/thread-requests',
	'@t3tools/client-runtime/state/thread-checkpoints',
	'@t3tools/client-runtime/state/threads',
	'@t3tools/client-runtime/state/vcs',
	'@t3tools/client-runtime/work-log/item-detail',
	'@t3tools/client-runtime/work-log/thread-feed',
	'@t3tools/shared/git',
	'@t3tools/shared/path',
	'@t3tools/client-runtime/clock',
	'@t3tools/client-runtime/composer-editor/inline-context-references',
	'@t3tools/client-runtime/highlighting-extensions',
	'@t3tools/client-runtime/model-search',
	'@t3tools/client-runtime/model-traits',
	'@t3tools/client-runtime/providerSubProviders',
	'@t3tools/client-runtime/state/models',
	'@t3tools/client-runtime/state/provider-instance-display',
	'@t3tools/client-runtime/state/projects',
	'@t3tools/client-runtime/state/server',
	'@t3tools/client-runtime/state/thread-inbox',
	'@t3tools/client-runtime/state/thread-list',
	'@t3tools/client-runtime/state/thread-search',
	'@t3tools/client-runtime/state/filesystem',
	'@t3tools/client-runtime/state/thread-sort',
	'@t3tools/client-runtime/state/thread-status',
	'@t3tools/client-runtime/state/thread-visits',
	'@t3tools/client-runtime/state/turn-item-presentation',
	'@t3tools/client-runtime/work-log/entry-icon',
	'@t3tools/shared/changedFileKind',
	'@t3tools/shared/composerContextReferences',
	'@t3tools/shared/diffExcerpt',
	'@t3tools/shared/fileTreeIcons',
	'@t3tools/shared/markdownClipboard',
	'@t3tools/shared/markdownPipeline',
	'@t3tools/shared/model',
	'@t3tools/shared/projectMonogram',
	'@t3tools/shared/reviewCommentFormat',
	'@t3tools/shared/serverSettings',
];

// T3 type-checks with noUncheckedIndexedAccess; without it these inferred types leave out the undefined or null assigned later.
const SOURCE_EDITS = [
	{
		file: 'packages/client-runtime/src/state/threadShell.ts',
		from: 'let held = previous.quiet[index];',
		to: 'let held: Row | undefined = previous.quiet[index];',
	},
	{
		file: 'packages/shared/src/markdownClipboard.ts',
		from: 'let remaining = node.childNodes[side === "start" ? offset : offset - 1] ?? null;',
		to: 'let remaining: ChildNode | null = node.childNodes[side === "start" ? offset : offset - 1] ?? null;',
	},
];

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 't3code');
const checkout = process.argv[2] ?? join(process.env.HOME ?? '', 'src/t3code-v0.1.17');

function git(args: string[]): Buffer {
	return execFileSync('git', args, { cwd: checkout, maxBuffer: 1 << 30 });
}

type Manifest = {
	name: string;
	dependencies?: Record<string, string>;
	devDependencies?: Record<string, string>;
	scripts?: Record<string, string>;
	exports?: Record<string, unknown>;
	[key: string]: unknown;
};
type ManifestChange = { package: string; field: string; key: string; from: string | null; to: string | null };

const catalog: Record<string, string> = parse(git(['show', `${COMMIT}:pnpm-workspace.yaml`]).toString()).catalog;
const changes: ManifestChange[] = [];

function readManifest(pkg: string): Manifest {
	return JSON.parse(git(['show', `${COMMIT}:packages/${pkg}/package.json`]).toString());
}

function pinCatalog(manifest: Manifest): void {
	for (const [key, value] of Object.entries(manifest.dependencies ?? {})) {
		if (value !== 'catalog:') continue;
		const pinned = catalog[key];
		if (pinned === undefined) throw new Error(`${manifest.name}: ${key} is not in T3's catalog`);
		manifest.dependencies![key] = pinned;
		changes.push({ package: manifest.name, field: 'dependencies', key, from: value, to: pinned });
	}
}

// Type packages stay, so the vendored sources still type-check; T3's test and build tools go.
function dropField(manifest: Manifest, field: 'devDependencies' | 'scripts'): void {
	const kept: Record<string, string> = {};
	for (const [key, value] of Object.entries(manifest[field] ?? {})) {
		if (field === 'devDependencies' && key.startsWith('@types/')) {
			kept[key] = value === 'catalog:' ? catalog[key]! : value;
			if (kept[key] !== value) changes.push({ package: manifest.name, field, key, from: value, to: kept[key]! });
			continue;
		}
		changes.push({ package: manifest.name, field, key, from: value, to: null });
	}
	if (Object.keys(kept).length > 0 && field === 'devDependencies') manifest[field] = kept;
	else delete manifest[field];
}

function writeManifest(pkg: string, manifest: Manifest): void {
	writeFileSync(join(out, 'packages', pkg, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
}

function packageOf(id: string): { kind: 't3'; pkg: string; file: string } | { kind: 'npm'; name: string } | null {
	const packagesDir = join(checkout, 'packages') + '/';
	if (id.startsWith(packagesDir)) {
		const [pkg, ...rest] = id.slice(packagesDir.length).split('/');
		return { kind: 't3', pkg: pkg!, file: rest.join('/') };
	}
	const marker = '/node_modules/';
	const at = id.lastIndexOf(marker);
	if (at === -1) return null;
	const parts = id.slice(at + marker.length).split('/');
	return { kind: 'npm', name: parts[0]!.startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0]! };
}

async function traceGraph() {
	const scratch = join(here, '.trace-entry.ts');
	writeFileSync(scratch, ENTRIES.map((entry) => `export * from '${entry}';\n`).join(''));
	// Resolve the entries as T3's own web app would, so its workspace links and installed packages answer.
	const importer = join(checkout, 'apps/web/src/main.tsx');
	const graph = new Map<string, readonly string[]>();
	try {
		const bundle = await rolldown({
			input: scratch,
			platform: 'browser',
			logLevel: 'silent',
			plugins: [
				{
					name: 'resolve-from-t3',
					async resolveId(source, from) {
						if (from === scratch) return this.resolve(source, importer, { skipSelf: true });
						return null;
					},
					buildEnd() {
						for (const id of this.getModuleIds()) {
							graph.set(id, this.getModuleInfo(id)?.importedIds ?? []);
						}
					},
				},
			],
		});
		await bundle.generate({ format: 'esm' });
		await bundle.close();
	} finally {
		rmSync(scratch, { force: true });
	}
	return graph;
}

// Type-only imports vanish from the bundle graph but the type checker still opens their files.
function traceTypeGraph(): Map<string, readonly string[]> {
	const scratch = join(here, '.trace-entry.ts');
	writeFileSync(scratch, ENTRIES.map((entry) => `export * from '${entry}';\n`).join(''));
	const importer = join(checkout, 'apps/web/src/main.tsx');
	const options: ts.CompilerOptions = {
		module: ts.ModuleKind.NodeNext,
		moduleResolution: ts.ModuleResolutionKind.NodeNext,
		allowImportingTsExtensions: true,
		noEmit: true,
		skipLibCheck: true,
		noResolve: false,
	};
	const host = ts.createCompilerHost(options);
	const edges = new Map<string, string[]>();
	host.resolveModuleNameLiterals = (literals, containingFile, _redirect, compilerOptions, file) =>
		literals.map((literal) => {
			const from = containingFile === scratch ? importer : containingFile;
			const mode = ts.getModeForUsageLocation(file, literal, compilerOptions);
			const resolved = ts.resolveModuleName(literal.text, from, compilerOptions, host, undefined, undefined, mode);
			const target = resolved.resolvedModule?.resolvedFileName;
			if (target !== undefined) edges.set(containingFile, [...(edges.get(containingFile) ?? []), target]);
			return resolved;
		});
	try {
		const program = ts.createProgram([scratch], options, host);
		for (const file of program.getSourceFiles()) if (!edges.has(file.fileName)) edges.set(file.fileName, []);
	} finally {
		rmSync(scratch, { force: true });
	}
	return edges;
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
execFileSync('sh', ['-c', `git archive ${COMMIT} LICENSE TRADEMARK.md tsconfig.base.json tsconfig.effect.json native/libghostty-vt/LICENSE native/libghostty-vt/VERSION ${WHOLE.map((p) => `packages/${p}`).join(' ')} | tar -x -C "${out}"`], {
	cwd: checkout,
});

const graph = await traceGraph();
for (const [id, imported] of traceTypeGraph()) {
	if (id.endsWith('.d.ts') && packageOf(id)?.kind !== 'npm') continue;
	graph.set(id, [...new Set([...(graph.get(id) ?? []), ...imported])]);
}
const partialFiles = new Map<string, Set<string>>();
const partialImports = new Map<string, Set<string>>();
const npmReached = new Set<string>();
for (const [id, imported] of graph) {
	const owner = packageOf(id);
	if (owner?.kind === 'npm') npmReached.add(owner.name);
	if (owner?.kind !== 't3' || WHOLE.includes(owner.pkg)) continue;
	partialFiles.set(owner.pkg, (partialFiles.get(owner.pkg) ?? new Set()).add(owner.file));
	const deps = partialImports.get(owner.pkg) ?? new Set<string>();
	for (const target of imported) {
		const dep = packageOf(target);
		if (dep?.kind === 't3' && dep.pkg !== owner.pkg) deps.add(readManifest(dep.pkg).name);
		if (dep?.kind === 'npm') deps.add(dep.name);
	}
	partialImports.set(owner.pkg, deps);
}

const vendored = new Set([...WHOLE, ...partialFiles.keys()].map((pkg) => readManifest(pkg).name));
for (const pkg of WHOLE) {
	const manifest = readManifest(pkg);
	for (const [key, value] of Object.entries(manifest.dependencies ?? {})) {
		if (value !== 'workspace:*' || vendored.has(key)) continue;
		delete manifest.dependencies![key];
		changes.push({ package: manifest.name, field: 'dependencies', key, from: value, to: null });
	}
	pinCatalog(manifest);
	dropField(manifest, 'devDependencies');
	dropField(manifest, 'scripts');
	writeManifest(pkg, manifest);
}

const partial: Record<string, string[]> = {};
for (const [pkg, files] of [...partialFiles].sort(([a], [b]) => a.localeCompare(b))) {
	const sorted = [...files].sort();
	partial[pkg] = sorted;
	for (const file of sorted) {
		const target = join(out, 'packages', pkg, file);
		mkdirSync(dirname(target), { recursive: true });
		writeFileSync(target, git(['show', `${COMMIT}:packages/${pkg}/${file}`]));
	}
	const manifest = readManifest(pkg);
	const used = partialImports.get(pkg) ?? new Set();
	for (const [key, value] of Object.entries(manifest.dependencies ?? {})) {
		if (used.has(key)) continue;
		delete manifest.dependencies![key];
		changes.push({ package: manifest.name, field: 'dependencies', key, from: value, to: null });
	}
	pinCatalog(manifest);
	for (const [key, value] of Object.entries(manifest.exports ?? {})) {
		const target = typeof value === 'string' ? value : (value as { default?: string; import?: string }).default ?? (value as { import?: string }).import;
		if (target !== undefined && files.has(relative('.', target))) continue;
		delete manifest.exports![key];
		changes.push({ package: manifest.name, field: 'exports', key, from: JSON.stringify(value), to: null });
	}
	dropField(manifest, 'devDependencies');
	dropField(manifest, 'scripts');
	writeManifest(pkg, manifest);
}

for (const edit of SOURCE_EDITS) {
	const target = join(out, edit.file);
	const text = readFileSync(target, 'utf8');
	if (text.split(edit.from).length !== 2) throw new Error(`${edit.file}: "${edit.from}" is not there once`);
	writeFileSync(target, text.replace(edit.from, edit.to));
}

const source = {
	upstream: UPSTREAM,
	commit: COMMIT,
	whole: WHOLE.map((pkg) => `packages/${pkg}`),
	byModuleGraph: {
		entries: ENTRIES,
		note: 'Files of other @t3tools packages that the entries reach, traced with rolldown resolving from T3 apps/web at the commit.',
		files: partial,
	},
	npmPackagesReached: [...npmReached].sort(),
	upstreamPatchesNotApplied: Object.keys(parse(git(['show', `${COMMIT}:pnpm-workspace.yaml`]).toString()).patchedDependencies ?? {}).filter((key) =>
		[...npmReached].some((name) => key.startsWith(`${name}@`)),
	),
	sourceEdits: SOURCE_EDITS,
	manifestChanges: changes,
};
writeFileSync(join(out, 'SOURCE.json'), `${JSON.stringify(source, null, 2)}\n`);
console.log(`vendored ${WHOLE.length} whole packages and ${Object.keys(partial).length} by module graph`);
