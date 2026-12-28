import type { Node } from '@markless/yuku/yuku';
import { importedModule } from './ast/tsrx.ts';
import type { SourceSpan } from './diagnostics.ts';
import { parseModule } from './js-ast.ts';
import { moduleSemantics } from './passes/semantic-graph/shared-ast.ts';

/**
 * Where a module's text names each file it imports or re-exports: the first time, its quotes included.
 * With `usedAsValue`, only the imports that load something when the module runs: one for its effect alone, or one
 * that binds a name the code reads outside its types. A re-export loads its file unless it is marked as a type.
 */
export function importSpecifierSpans(
	source: string,
	filename: string,
	{ usedAsValue = false }: { readonly usedAsValue?: boolean } = {},
): ReadonlyMap<string, SourceSpan> {
	const read = usedAsValue ? importedNamesRead(source, filename) : undefined;
	const spans = new Map<string, SourceSpan>();
	for (const statement of parseModule(source, filename).body) {
		if (statement.type !== 'ImportDeclaration') {
			const from = reexportedFrom(statement);
			if (from && !spans.has(from.value)) spans.set(from.value, { filename, start: from.start, end: from.end });
			continue;
		}
		const loads =
			!read ||
			statement.specifiers.length === 0 ||
			statement.specifiers.some((specifier) => read.has(specifier.local.name));
		const specifier = importedModule(statement);
		const { start, end } = statement.source;
		if (loads && specifier && !spans.has(specifier)) spans.set(specifier, { filename, start, end });
	}
	return spans;
}

function reexportedFrom(statement: Node) {
	if (statement.type !== 'ExportNamedDeclaration' && statement.type !== 'ExportAllDeclaration') return null;
	if (statement.exportKind === 'type') return null;
	const names = statement.type === 'ExportNamedDeclaration' ? statement.specifiers : [];
	if (names.length > 0 && names.every(({ exportKind }) => exportKind === 'type')) return null;
	return statement.source;
}

function importedNamesRead(source: string, filename: string): ReadonlySet<string> {
	const { references, rootScope } = moduleSemantics(source, filename);
	return new Set(
		references.flatMap(({ binding, inTypePosition, name }) =>
			!inTypePosition && binding?.scope === rootScope ? [name] : [],
		),
	);
}
