import type { Node } from '@markless/yuku/yuku';
import type { PlainExportsArtifact, PublicRenderModuleInput } from '../../artifacts.ts';
import { moduleSemantics } from '../semantic-graph/shared-ast.ts';
import { valueModuleImports } from '../semantic-graph/imports.ts';
import { authoredPlace } from './authored-place.ts';
import { stripAuthoredStatements } from './authored-strip.ts';
import {
	emitValueImport,
	exportedSharedResolvingFunctions,
	moduleScopeDeclarations,
} from './shared.ts';

// A `.tsui` file's exported functions, constants and classes, with the module-scope code they reach, from the analyzer's exports and references.
export function collectPlainExports(
	input: PublicRenderModuleInput,
): PlainExportsArtifact | undefined {
	const { source, filename } = input.source;
	const declarations = moduleScopeDeclarations(source, filename);
	const declarationOf = new Map(
		declarations.flatMap((declaration) =>
			declaration.names.map((name) => [name, declaration] as const),
		),
	);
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
			!declarationOf.has(localName) ||
			graphExports.has(localName) ||
			refused.has(localName)
		)
			return [];
		return [{ exportName: entry.name, localName }];
	});
	if (names.length === 0) return undefined;

	const statementOf = (name: string): Node | undefined => {
		const declared = module.rootScope.find(name)?.declarations[0];
		return declared
			? module.program.body.find(
					(statement) =>
						statement.start <= declared.start && declared.end <= statement.end,
				)
			: undefined;
	};
	const imports = valueModuleImports(input.semanticGraph.moduleImports);
	const keptDeclarations = new Set<(typeof declarations)[number]>();
	const keptImports = new Set<(typeof imports)[number]>();
	const exportsReaching = new Map<string, Set<string>>();
	for (const { exportName, localName } of names) {
		const pending = [localName];
		const visited = new Set<string>();
		while (pending.length > 0) {
			const name = pending.pop()!;
			if (visited.has(name)) continue;
			visited.add(name);
			const declaration = declarationOf.get(name);
			const statement = statementOf(name);
			if (!declaration || !statement) continue;
			keptDeclarations.add(declaration);
			for (const reference of module.references) {
				const binding = reference.binding;
				if (
					!binding ||
					binding.scope !== module.rootScope ||
					reference.inTypePosition ||
					reference.node.start < statement.start ||
					reference.node.end > statement.end
				)
					continue;
				if (binding.import) {
					const moduleImport = imports.find(
						(candidate) => candidate.localName === binding.name,
					);
					if (moduleImport) {
						keptImports.add(moduleImport);
						const reaching = exportsReaching.get(moduleImport.source) ?? new Set();
						exportsReaching.set(moduleImport.source, reaching.add(exportName));
					}
					continue;
				}
				pending.push(binding.name);
			}
		}
	}
	return {
		names,
		imports: imports
			.filter((moduleImport) => keptImports.has(moduleImport))
			.map(emitValueImport),
		importSources: [...exportsReaching].map(([source, exportNames]) => ({
			source,
			exportNames: [...exportNames],
		})),
		declarations: declarations
			.filter((declaration) => keptDeclarations.has(declaration))
			.map((declaration) =>
				stripAuthoredStatements(declaration.source, {
					filename,
					what: 'a module-scope declaration an export of the file reaches',
					...authoredPlace(input, declaration.start),
				}),
			),
	};
}
