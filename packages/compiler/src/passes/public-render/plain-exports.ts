import type { PlainExportsArtifact, PublicRenderModuleInput } from '../../artifacts.ts';
import { moduleSemantics } from '../semantic-graph/shared-ast.ts';
import { moduleScopeExports } from '../module-scope-kept.ts';
import {
	exportedSharedResolvingFunctions,
	moduleScopeDeclarations,
} from './shared.ts';

// A `.tsrx` file's exported functions, constants and classes, with the module-scope code they reach, from the analyzer's exports and references.
export function collectPlainExports(
	input: PublicRenderModuleInput,
): PlainExportsArtifact | undefined {
	const { source, filename } = input.source;
	const declarations = moduleScopeDeclarations(source, filename);
	const declared = new Set(declarations.flatMap((declaration) => declaration.names));
	const graphExports = new Set(
		input.semanticGraph.moduleGraphInterface.exports.map((entry) => entry.localName),
	);
	const refused = new Set(
		exportedSharedResolvingFunctions(source, filename).map((entry) => entry.name),
	);
	const module = moduleSemantics(source, filename);
	const names = module.exports.flatMap((entry) => {
		const localName = entry.local?.name;
		if (
			entry.kind !== 'named' ||
			entry.typeOnly ||
			!entry.name ||
			entry.name === 'default' ||
			!localName ||
			entry.local?.scope !== module.rootScope ||
			!declared.has(localName) ||
			graphExports.has(localName) ||
			refused.has(localName)
		)
			return [];
		return [{ exportName: entry.name, localName }];
	});
	if (names.length === 0) return undefined;

	return moduleScopeExports(source, filename, input.semanticGraph.moduleImports, names);
}
