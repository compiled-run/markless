import { chunkDynamicImports } from './chunk-ast.ts';
import { dirname, join } from 'pathe';

// Code rewrites can add import edges absent from Rolldown's chunk metadata.
export function scanEmittedDynamicImports(code: string, chunkFileName: string): string[] {
	if (!code.includes('import(')) return [];

	let recorded;
	try {
		recorded = chunkDynamicImports(chunkFileName, code);
	} catch {
		return [];
	}
	const specifiers = new Set<string>();
	for (const { specifier } of recorded ?? [])
		if (specifier?.startsWith('.')) specifiers.add(join(dirname(chunkFileName), specifier));
	return [...specifiers];
}
