import type { ModuleExportName, Program, VariableDeclaration } from '@markless/yuku/yuku';
import { getIdentifierName } from './nodes.ts';
import { moduleComponents } from './tsrx.ts';

/** The component another constant only renames: `const Row = Card`. */
export function renamedComponent(
	declaration: VariableDeclaration,
	components: ReadonlySet<string>,
): { readonly name: string; readonly component: string } | undefined {
	const [declarator, ...more] = declaration.declarations;
	if (declaration.kind !== 'const' || more.length > 0) return undefined;
	const name = getIdentifierName(declarator?.id);
	const component = getIdentifierName(declarator?.init);
	return name && component && components.has(component) ? { name, component } : undefined;
}

/** The names a module exports each of its components under, `default` first and the declared name next. */
export function componentExportNames(
	program: Program,
): ReadonlyMap<string, ReadonlyArray<string>> {
	const names = new Map(
		moduleComponents(program).map(({ name, statement }) => {
			const exported =
				statement.type === 'ExportDefaultDeclaration'
					? ['default']
					: statement.type === 'ExportNamedDeclaration'
						? [name]
						: [];
			return [name, new Set(exported)] as const;
		}),
	);
	const components = new Set(names.keys());
	const add = (component: string | null | undefined, exported: string) => {
		if (component) names.get(component)?.add(exported);
	};
	for (const statement of program.body) {
		if (statement.type === 'ExportDefaultDeclaration')
			add(getIdentifierName(statement.declaration), 'default');
		if (statement.type !== 'ExportNamedDeclaration' || statement.source) continue;
		if (statement.declaration?.type === 'VariableDeclaration') {
			const renamed = renamedComponent(statement.declaration, components);
			if (renamed) add(renamed.component, renamed.name);
		}
		for (const { local, exported } of statement.specifiers)
			add(getIdentifierName(local), moduleExportName(exported));
	}
	return new Map(
		[...names].map(([component, exported]) => [
			component,
			exported.has('default') ? [...new Set(['default', ...exported])] : [...exported],
		]),
	);
}

/** A name of an import or export list: `a`, or `'a name'` in quotes. */
export const moduleExportName = (node: ModuleExportName): string =>
	node.type === 'Literal' ? node.value : node.name;
