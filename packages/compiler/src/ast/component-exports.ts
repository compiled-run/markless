import { getComponentFunction } from './tsrx.ts';
import { asNodes, getIdentifierName, type AnyNode } from './nodes.ts';

/** The component another constant only renames: `const Row = Card`. */
export function renamedComponent(
	declaration: AnyNode,
	components: ReadonlySet<string>,
): { readonly name: string; readonly component: string } | undefined {
	const [declarator, ...more] = asNodes(declaration.declarations);
	if (declaration.type !== 'VariableDeclaration' || declaration.kind !== 'const' || more.length > 0)
		return undefined;
	const name = getIdentifierName(declarator?.id as AnyNode | undefined);
	const component = getIdentifierName(declarator?.init as AnyNode | undefined);
	return name && component && components.has(component) ? { name, component } : undefined;
}

/** The names a module exports each of its components under, `default` first and the declared name next. */
export function componentExportNames(
	statements: ReadonlyArray<AnyNode>,
): ReadonlyMap<string, ReadonlyArray<string>> {
	const names = new Map<string, Set<string>>(
		statements.flatMap((statement) => {
			const component = getComponentFunction(statement);
			if (!component) return [];
			const exported =
				statement.type === 'ExportDefaultDeclaration'
					? ['default']
					: statement.type === 'ExportNamedDeclaration'
						? [component.name]
						: [];
			return [[component.name, new Set(exported)] as const];
		}),
	);
	const components = new Set(names.keys());
	const add = (component: string | null | undefined, exported: string | null | undefined) => {
		if (component && exported) names.get(component)?.add(exported);
	};
	for (const statement of statements) {
		const declaration = statement.declaration as AnyNode | undefined;
		if (statement.type === 'ExportDefaultDeclaration') add(getIdentifierName(declaration), 'default');
		if (statement.type !== 'ExportNamedDeclaration' || statement.source) continue;
		const renamed = declaration && renamedComponent(declaration, components);
		add(renamed?.component, renamed?.name);
		for (const specifier of asNodes(statement.specifiers))
			add(
				getIdentifierName(specifier.local as AnyNode | undefined),
				exportSpecifierName(specifier.exported as AnyNode | undefined),
			);
	}
	return new Map(
		[...names].map(([component, exported]) => [
			component,
			exported.has('default') ? [...new Set(['default', ...exported])] : [...exported],
		]),
	);
}

export function exportSpecifierName(node: AnyNode | undefined): string | null {
	if (!node) return null;
	return typeof node.value === 'string'
		? node.value
		: (getIdentifierName(node) ?? (node.name === 'default' ? 'default' : null));
}
