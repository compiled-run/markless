import type { Identifier, Node } from '@markless/yuku/yuku';
import { resolvedSymbolAt } from './collect-expressions.ts';
import {
	evaluateConstantExpression,
	namesMutatedInModule,
	type ConstantValue,
} from './constant-values.ts';
import { constInitializer, ownedProgram } from './shared-ast.ts';
import type { WalkState } from './types.ts';

const NOT_CONSTANT: ConstantValue = { ok: false };

export type ConstantPropValue = {
	readonly value: ConstantValue;
	readonly importedConstants: ReadonlyArray<{
		readonly source: string;
		readonly exportName: string;
	}>;
};

/**
 * The build-time value of a component prop written as module constant data -
 * `node={TREE[0]}`, `items={LINKS}` - read from this file's own `const`
 * declarations and from the imported constants the bundler supplied. An import
 * whose value was not supplied is named in `importedConstants`.
 */
export function constantPropValue(expression: Node, state: WalkState): ConstantPropValue {
	const importedConstants: Array<{ readonly source: string; readonly exportName: string }> = [];
	const resolveName = (identifier: Identifier, visiting: ReadonlySet<string>): ConstantValue => {
		const { name } = identifier;
		if (visiting.has(name)) return NOT_CONSTANT;
		const semantic = state.semantic();
		const symbolId = resolvedSymbolAt(semantic, identifier.start);
		if (symbolId === null) return NOT_CONSTANT;
		const binding = semantic.bindings[symbolId]!;

		const moduleImport =
			binding.scope.kind === 'module' &&
			state.graph.moduleImports.find(
				(candidate) => candidate.localName === name && candidate.typeOnly !== true,
			);
		if (moduleImport) {
			if (moduleImport.kind === 'namespace') return NOT_CONSTANT;
			const exportName = moduleImport.importedName ?? 'default';
			const constants = state.importedModuleConstants[moduleImport.source];
			if (constants && Object.hasOwn(constants, exportName)) {
				return { ok: true, value: constants[exportName] };
			}
			if (!constants) importedConstants.push({ source: moduleImport.source, exportName });
			return NOT_CONSTANT;
		}

		// A `const` in a component body is as fixed as a module one when its initializer is constant data.
		if (mutatedModuleNames(state).has(name)) return NOT_CONSTANT;
		const initializer = constInitializer(binding, semantic);
		if (!initializer) return NOT_CONSTANT;
		const nextVisiting = new Set(visiting).add(name);
		return evaluateConstantExpression(initializer, (next) => resolveName(next, nextVisiting));
	};
	const value = evaluateConstantExpression(expression, (identifier) =>
		resolveName(identifier, new Set()),
	);
	return { value, importedConstants: value.ok ? [] : importedConstants };
}

const mutatedNamesByState = new WeakMap<WalkState, ReadonlySet<string>>();

export function mutatedModuleNames(state: WalkState): ReadonlySet<string> {
	let names = mutatedNamesByState.get(state);
	if (!names) {
		names = namesMutatedInModule(ownedProgram(state, state.source, state.filename));
		mutatedNamesByState.set(state, names);
	}
	return names;
}
