import { walk, type Node, type Program } from '@markless/yuku/yuku';
import type { SemanticGraphDiagnostic } from '../../artifacts.ts';
import { moduleExportName } from '../../ast/component-exports.ts';
import { getIdentifierName, isFunctionNode, type FunctionNode } from '../../ast/nodes.ts';
import { codeBlockOf, moduleComponents } from '../../ast/tsrx.ts';
import { componentBlockSpellingDiagnostic } from './diagnostics.ts';

type PlainFunction = {
	readonly node: FunctionNode;
	readonly name: string | null;
	readonly statement: Node;
};

/**
 * Refuses a component written as a plain function, `{` where `@{` belongs. One that nothing exports, in a
 * file without a component, never reaches a build and is left alone.
 */
export function collectComponentsWithoutBlock(
	program: Program,
	source: string,
	filename: string,
): { readonly names: ReadonlySet<string>; readonly diagnostics: SemanticGraphDiagnostic[] } {
	const names = new Set<string>();
	let exported: ReadonlySet<string> | undefined;
	let besideComponent: boolean | undefined;
	const diagnostics = plainFunctions(program).flatMap(({ node, name, statement }) => {
		const { body } = node;
		if (!body || !showsElement(node)) return [];
		const reachesBuild =
			statement.type !== 'FunctionDeclaration' && statement.type !== 'VariableDeclaration'
				? true
				: (besideComponent ??= moduleComponents(program).length > 0) ||
					(name !== null && (exported ??= exportedNames(program)).has(name));
		if (!reachesBuild) return [];
		if (name) names.add(name);
		const head = source.slice(statement.start, body.start).trim();
		// A tag in lower case is an HTML element, so a component's name starts with a capital.
		const tag = name && name[0]!.toUpperCase() + name.slice(1);
		const asWritten =
			name !== null && tag === name && head.length <= 80 && !head.includes('\n');
		const exports =
			statement.type === 'ExportDefaultDeclaration'
				? 'export default '
				: statement.type === 'ExportNamedDeclaration'
					? 'export '
					: '';
		return [
			componentBlockSpellingDiagnostic({
				name,
				spelled: `${asWritten ? head : `${exports}function ${tag ?? 'Page'}()`} @{ ... }`,
				tag: tag === name ? null : tag,
				node: body,
				filename,
			}),
		];
	});
	return { names, diagnostics };
}

/** The functions a module declares or exports that have no `@{ }`. */
function plainFunctions(program: Program): PlainFunction[] {
	return program.body.flatMap((statement): PlainFunction[] => {
		const declaration =
			statement.type === 'ExportNamedDeclaration' ||
			statement.type === 'ExportDefaultDeclaration'
				? statement.declaration
				: statement;
		if (!declaration) return [];
		if (isFunctionNode(declaration))
			return codeBlockOf(declaration)
				? []
				: [{ node: declaration, name: getIdentifierName(declaration.id), statement }];
		if (declaration.type !== 'VariableDeclaration') return [];
		const [declarator] = declaration.declarations;
		const init = declarator?.init;
		return isFunctionNode(init) && !codeBlockOf(init)
			? [{ node: init, name: getIdentifierName(declarator?.id), statement }]
			: [];
	});
}

/** Whether a function's own code holds an element, as `return <main/>` does. */
function showsElement(fn: FunctionNode): boolean {
	let found = false;
	walk(fn, {
		enter(node, path) {
			if (node !== fn && isFunctionNode(node)) return path.skip();
			if (node.type !== 'JSXElement' && node.type !== 'JSXFragment') return;
			found = true;
			path.stop();
		},
	});
	return found;
}

/** The local names a module exports in a list or as `export default Name`. */
function exportedNames(program: Program): ReadonlySet<string> {
	const names = new Set<string>();
	for (const statement of program.body) {
		if (statement.type === 'ExportDefaultDeclaration') {
			const name = getIdentifierName(statement.declaration);
			if (name) names.add(name);
		}
		if (statement.type === 'ExportNamedDeclaration' && !statement.source)
			for (const { local } of statement.specifiers) names.add(moduleExportName(local));
	}
	return names;
}
