import type { ModuleSemantics } from './shared-ast.ts';
import { renamedComponent } from '../../ast/component-exports.ts';
import { declarationOf, getComponentFunction, moduleComponents } from '../../ast/tsrx.ts';

/** Each name of this module's components, `const Row = Card` included, with the component it stands for. */
export function moduleComponentNames(module: ModuleSemantics): ReadonlyMap<string, string> {
	const names = new Map(moduleComponents(module.program).map(({ name }) => [name, name]));
	const components = new Set(names.keys());
	for (const statement of module.program.body) {
		const declaration = declarationOf(statement);
		if (declaration.type !== 'VariableDeclaration') continue;
		const renamed = renamedComponent(declaration, components);
		if (renamed) names.set(renamed.name, renamed.component);
	}
	return names;
}

/** Which of `names` code reads other than as a tag: in the module's own declarations, and in component bodies. */
export function componentValueReads(
	module: ModuleSemantics,
	names: ReadonlyMap<string, string>,
	moduleCode: ReadonlySet<string>,
): { readonly inModuleCode: ReadonlySet<string>; readonly inComponents: ReadonlySet<string> } {
	const inModuleCode = new Set<string>();
	const inComponents = new Set<string>();
	if (names.size === 0) return { inModuleCode, inComponents };
	const reads = module.references.filter(
		({ binding, inTypePosition, node }) =>
			binding !== null &&
			names.has(binding.name) &&
			binding.scope === module.rootScope &&
			!inTypePosition &&
			node.type !== 'JSXIdentifier',
	);
	if (reads.length === 0) return { inModuleCode, inComponents };
	const kept = [...moduleCode].flatMap((name) => module.rootScope.find(name)?.declarations[0] ?? []);
	for (const statement of module.program.body) {
		const target = getComponentFunction(statement)
			? inComponents
			: kept.some(({ start, end }) => statement.start <= start && end <= statement.end)
				? inModuleCode
				: undefined;
		if (!target) continue;
		for (const { binding, node } of reads)
			if (statement.start <= node.start && node.end <= statement.end) target.add(binding!.name);
	}
	return { inModuleCode, inComponents };
}
