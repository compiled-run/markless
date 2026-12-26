import { readFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'rolldown';

const TABLE_FILE = 'packed-modules.js';

/** Writes which source modules each packed file holds into the package's own `packed-modules` entry. */
export function packedModulesPlugin(srcDir: string): Plugin {
	const sourceName = (id: string | null) => {
		const path = id && relative(srcDir, id);
		if (!path || path.startsWith('..') || !path.endsWith('.ts')) return [];
		return [path.slice(0, -'.ts'.length).split(sep).join('/')];
	};
	return {
		name: 'markless:packed-modules',
		generateBundle(_options, bundle) {
			const table = bundle[TABLE_FILE];
			if (table?.type !== 'chunk') return;
			const chunks = Object.values(bundle).filter(
				(file) => file.type === 'chunk' && file.fileName.endsWith('.js'),
			);
			const files: Record<string, string[]> = {};
			for (const chunk of chunks)
				if (chunk.type === 'chunk')
					files[chunk.fileName] = Object.entries(chunk.modules).flatMap(([id, module]) =>
						module.renderedLength > 0 ? sourceName(id) : [],
					);
			const withCode = new Set(Object.values(files).flat());
			// A file that only passes names on stands for its own module, or for what it passes on when that module has no code.
			for (const chunk of chunks) {
				if (chunk.type !== 'chunk' || files[chunk.fileName]!.length > 0) continue;
				const own = sourceName(chunk.facadeModuleId).filter((name) => withCode.has(name));
				files[chunk.fileName] =
					own.length > 0
						? own
						: [...new Set(chunk.imports.flatMap((file) => files[file] ?? []))];
			}
			table.code = `export const PACKED_MODULES = ${JSON.stringify(files)};\n`;
		},
	};
}

type Manifest = {
	readonly name: string;
	readonly dependencies?: Record<string, string>;
	readonly exports?: Record<string, unknown>;
};

/**
 * Inside the repository a package may import a source file of a package it depends on. Where that file is one the
 * dependency publishes, the packed package imports it from there: a copy of its own would ship to browsers twice.
 */
export function publishedDependencyFilesPlugin(packageDir: string): Plugin {
	const manifestOf = (dir: string) =>
		JSON.parse(readFileSync(resolve(dir, 'package.json'), 'utf8')) as Manifest;
	const published = new Map<string, string>();
	for (const dependency of Object.keys(manifestOf(packageDir).dependencies ?? {})) {
		if (!dependency.startsWith('@markless/')) continue;
		const dir = resolve(packageDir, '..', dependency.slice('@markless/'.length));
		for (const [subpath, target] of Object.entries(manifestOf(dir).exports ?? {}))
			if (typeof target === 'string' && target.endsWith('.ts') && !target.includes('*'))
				published.set(resolve(dir, target), `${dependency}${subpath.slice(1)}`);
	}
	return {
		name: 'markless:published-dependency-files',
		resolveId(source, importer) {
			if (!importer || !source.startsWith('.')) return null;
			const id = published.get(resolve(dirname(importer), source));
			return id ? { id, external: true } : null;
		},
	};
}
