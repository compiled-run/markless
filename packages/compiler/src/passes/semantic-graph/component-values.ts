import type { ModuleSemantics } from './shared-ast.ts';
import { renamedComponent } from '../../ast/component-exports.ts';
import type { AnyNode } from '../../ast/nodes.ts';
import { getComponentFunction } from '../../ast/tsrx.ts';

/** Each name of this module's components, `const Row = Card` included, with the component it stands for. */
export function moduleComponentNames(module: ModuleSemantics): ReadonlyMap<string, string> {
	const statements = module.program.body as unknown as ReadonlyArray<AnyNode>;
	const names = new Map<string, string>();
	for (const statement of statements) {
		const component = getComponentFunction(statement)?.name;
		if (component) names.set(component, component);
	}
	const components = new Set(names.keys());
	for (const statement of statements) {
		const declaration =
			statement.type === 'ExportNamedDeclaration'
				? (statement.declaration as AnyNode | undefined)
				: statement;
		const renamed = declaration && renamedComponent(declaration, components);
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
			(node as unknown as AnyNode).type !== 'JSXIdentifier',
	);
	if (reads.length === 0) return { inModuleCode, inComponents };
	const kept = [...moduleCode].flatMap((name) => module.rootScope.find(name)?.declarations[0] ?? []);
	for (const statement of module.program.body) {
		const target = getComponentFunction(statement as unknown as AnyNode)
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
