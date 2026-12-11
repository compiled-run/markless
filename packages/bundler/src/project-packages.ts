import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { analyzeModule } from '@markless/compiler';
import { dirname, extname, join, resolve } from 'pathe';
import type { ViteDevServer } from 'vite';
import { installedPackage, optimizedDepsToInclude } from './optimized-deps.ts';
import { isNodeBuiltinSpecifier } from './vite/browser-node-guard.ts';

// Vite's dependency scanner cannot read .tsrx, so it finds no package a .tsrx page reaches until a page asks for it.
// These are the packages the analyzer records the project's .tsrx modules importing, directly or through the script
// modules they import, so the dev server pre-bundles them before the first page.

const SCRIPT_EXTENSIONS = ['.tsrx', '.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs'];
// The forms a relative import may leave off: the extension, or an index module.
const IMPLIED = [...SCRIPT_EXTENSIONS, ...SCRIPT_EXTENSIONS.map((extension) => `/index${extension}`)];
// Imports a browser module can carry at runtime; type and require imports never reach the pre-bundler.
const RUNTIME_IMPORT_KINDS = new Set(['named', 'namespace', 'sideEffect', 'dynamic']);
// Markless's own packages are pre-bundled, or served from source, by their own rules.
const FRAMEWORK_SCOPE = '@markless/';
// Entries the pre-bundler reads; a package whose entry is source (.ts, .tsrx) is compiled by the dev server itself.
const BUNDLED_ENTRY_EXTENSIONS = ['.js', '.mjs', '.cjs'];

// Runs before the dev server starts its optimizer, which reads this list when it starts.
export function includeProjectPackages(server: ViteDevServer, clientEnvironment: string): void {
	// Test doubles of the server leave out the environment config despite the declared type.
	const optimizeDeps = server.environments?.[clientEnvironment]?.config?.optimizeDeps;
	if (!optimizeDeps) return;
	const include = optimizeDeps.include ?? [];
	const found = projectPackageImports(server.config.root, optimizeDeps.exclude ?? []);
	const added = optimizedDepsToInclude(found, server.config).filter((name) => !include.includes(name));
	if (added.length > 0) optimizeDeps.include = [...include, ...added];
}

export function projectPackageImports(root: string, excluded: ReadonlyArray<string>): string[] {
	const packages = new Set<string>();
	const read = new Set<string>();
	const pending = tsrxFiles(root);
	while (pending.length > 0) {
		const file = pending.pop()!;
		if (read.has(file)) continue;
		read.add(file);
		const specifiers = runtimeImports(file);
		// A module that imports a Node built-in never runs in the browser, so neither do the packages it imports.
		if (specifiers.some(isNodeBuiltinSpecifier)) continue;
		for (const specifier of specifiers) {
			if (specifier.startsWith('.')) {
				const target = localScript(file, specifier);
				if (target) pending.push(target);
			} else if (isPrebundledPackage(specifier, root) && !isExcluded(specifier, excluded))
				packages.add(specifier);
		}
	}
	return [...packages].sort();
}

function tsrxFiles(directory: string): string[] {
	return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		if (entry.name === 'node_modules' || entry.name.startsWith('.')) return [];
		const path = join(directory, entry.name);
		if (entry.isDirectory()) return tsrxFiles(path);
		return entry.name.endsWith('.tsrx') ? [path] : [];
	});
}

function runtimeImports(file: string): string[] {
	try {
		return analyzeModule(readFileSync(file, 'utf8'))
			.imports.filter((record) => !record.typeOnly && RUNTIME_IMPORT_KINDS.has(record.kind))
			.map((record) => record.specifier);
	} catch {
		// A module the analyzer cannot read adds nothing; the page still finds its packages when it asks for them.
		return [];
	}
}

function localScript(importer: string, specifier: string): string | undefined {
	if (specifier.includes('?')) return undefined;
	const base = resolve(dirname(importer), specifier);
	const path = ['', ...IMPLIED].map((suffix) => base + suffix).find(isFile);
	return path && SCRIPT_EXTENSIONS.includes(extname(path)) ? path : undefined;
}

function isFile(path: string): boolean {
	return existsSync(path) && statSync(path).isFile();
}

function isExcluded(specifier: string, excluded: ReadonlyArray<string>): boolean {
	return excluded.some((name) => specifier === name || specifier.startsWith(`${name}/`));
}

function isPrebundledPackage(specifier: string, root: string): boolean {
	if (specifier.startsWith('/') || specifier.includes(':') || specifier.includes('?')) return false;
	if (specifier.startsWith(FRAMEWORK_SCOPE)) return false;
	if (installedPackage(specifier, root) === undefined) return false;
	const entry = packageEntry(specifier, root);
	return entry === undefined || BUNDLED_ENTRY_EXTENSIONS.includes(extname(entry));
}

// Undefined when only an `import` condition leads in; Vite still resolves those for the browser.
function packageEntry(specifier: string, root: string): string | undefined {
	try {
		return createRequire(join(root, 'package.json')).resolve(specifier);
	} catch {
		return undefined;
	}
}
