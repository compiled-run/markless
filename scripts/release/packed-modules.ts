import { relative, sep } from 'node:path';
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
			const files: Record<string, string[]> = {};
			for (const chunk of Object.values(bundle)) {
				if (chunk.type !== 'chunk' || !chunk.fileName.endsWith('.js')) continue;
				const held = Object.keys(chunk.modules).flatMap(sourceName);
				files[chunk.fileName] = held.length > 0 ? held : sourceName(chunk.facadeModuleId);
			}
			table.code = `export const PACKED_MODULES = ${JSON.stringify(files)};\n`;
		},
	};
}
