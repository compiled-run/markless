import type { Node } from '@markless/yuku/yuku';
import { isFunctionNode, walkNode } from '../../ast/nodes.ts';
import type { SemanticGraphDependency } from '../../artifacts.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
} from '../../artifact-helpers/graph-paths.ts';
import { collectGraphDependencies } from './collect-async.ts';
import { resolvedSymbolAt } from './collect-expressions.ts';
import { findSharedInstance, resolveSharedInstanceGraphPath } from './collect-shared.ts';
import { rowValueLocalUnfollowedDiagnostic } from './diagnostics.ts';
import type { ModuleSemantics } from './shared-ast.ts';
import { readsHidingName } from './row-body-names.ts';
import type { WalkState } from './types.ts';

/**
 * Records, for each component-body local a @for row value names, the graph reads
 * behind it: its definition's reads plus those of every local that definition
 * names, so a helper, a helper chain or a factory's closure wakes the row.
 * A condition leaves a local it cannot follow unrecorded: the row still draws its branch once.
 */
export function collectRowLocalReads(
	expression: Node,
	state: WalkState,
	position: 'value' | 'condition' | 'component-prop' = 'value',
	followed = new Set<number>(),
): void {
	const componentName = state.currentComponentName;
	if (state.currentKeyedRepeatScopeIds.length === 0 || !componentName) return;
	if (state.currentSharedDefinitionId) return;
	const entries = (state.graph.rowLocalReads ??= []);
	const semantic = state.semantic();
	for (const { name, symbolId } of bodyLocalsNamed(expression, state)) {
		if (followed.has(symbolId)) continue;
		followed.add(symbolId);
		// A const of the row is replaced by its definition, so what that names needs entries of its own.
		const [declared] = semantic.bindings[symbolId]!.declarations;
		const definition = declared && definitionOf(declared, semantic);
		const spliced = definition && definition !== 'row' && insideRowBody(definition, semantic);
		if (spliced) collectRowLocalReads(definition, state, position, followed);
		const recorded = (state.recordedRowLocals ??= new Map());
		if (recorded.has(symbolId)) continue;
		const reads: SemanticGraphDependency[] = [];
		const unfollowed = followLocal(symbolId, state, new Set([symbolId]), reads);
		if (!unfollowed || position !== 'condition') {
			recorded.set(symbolId, {
				componentName,
				name,
				reads,
				...(unfollowed ? { unfollowed: true as const } : {}),
				...(spliced ? { inRow: true as const } : {}),
			});
			// Rows look names up by text; a row's own const is written out in place, so a local outside the row decides for both.
			const alike = [...recorded.values()].filter(
				(local) => local.componentName === componentName && local.name === name,
			);
			const outside = alike.filter((local) => !local.inRow);
			const at = entries.findIndex((entry) => entry.componentName === componentName && entry.name === name);
			entries.splice(at < 0 ? entries.length : at, 1, {
				componentName,
				name,
				reads: unique(alike.flatMap((local) => local.reads)),
				...((outside.length > 0 ? outside : alike).some((local) => local.unfollowed)
					? { unfollowed: true as const }
					: {}),
				...(outside.length < alike.length ? { inRow: true as const } : {}),
			});
		}
		if (unfollowed && position !== 'component-prop' && !spliced)
			state.graph.diagnostics.push(
				rowValueLocalUnfollowedDiagnostic({
					localName: unfollowed,
					expression,
					source: state.source,
					filename: state.filename,
				}),
			);
	}
}

// The name of the first local in the chain with no definition to read, or null when every one was followed.
function followLocal(
	symbolId: number,
	state: WalkState,
	seen: Set<number>,
	reads: SemanticGraphDependency[],
): string | null {
	const semantic = state.semantic();
	const binding = semantic.bindings[symbolId]!;
	const value =
		binding.declarations.length === 1
			? definitionOf(binding.declarations[0]!, semantic)
			: null;
	if (!value) return binding.name;
	if (value === 'row') return null;
	const componentName = state.currentComponentName ?? undefined;
	// A definition outside every row sees no row's names: a row item spelled like a state must not hide it.
	const active = state.currentKeyedRepeatScopeIds;
	if (!insideRowBody(value, semantic)) state.currentKeyedRepeatScopeIds = [];
	try {
		reads.push(...collectGraphDependencies(value, state, componentName));
		walkNode(value, (node) => {
			for (const fallback of parameterDefaults(node))
				reads.push(...collectGraphDependencies(fallback, state, componentName));
		});
	} finally {
		state.currentKeyedRepeatScopeIds = active;
	}
	for (const local of bodyLocalsNamed(value, state)) {
		if (seen.has(local.symbolId)) continue;
		seen.add(local.symbolId);
		const unfollowed = followLocal(local.symbolId, state, seen, reads);
		if (unfollowed) return unfollowed;
	}
	return null;
}

// Identifiers in `node` that resolve to a local of an enclosing function, not a graph binding, a row binding or a module value.
function bodyLocalsNamed(
	node: Node,
	state: WalkState,
): ReadonlyArray<{ readonly name: string; readonly symbolId: number }> {
	const semantic = state.semantic();
	const found: Array<{ readonly name: string; readonly symbolId: number }> = [];
	walkNode(node, (candidate) => {
		if (candidate.type !== 'Identifier') return;
		const { name } = candidate;
		const symbolId = resolvedSymbolAt(semantic, candidate.start);
		if (symbolId === null || found.some((local) => local.symbolId === symbolId)) return;
		const { scope, declarations } = semantic.bindings[symbolId]!;
		if (scope.kind === 'module') return;
		if (scope.node.start >= node.start && scope.node.end <= node.end) return;
		if (!readsHidingName(candidate, state) && readsGraph(name, state)) return;
		if (declarations.length === 1 && definitionOf(declarations[0]!, semantic) === 'row') return;
		found.push({ name, symbolId });
	});
	return found;
}

function readsGraph(name: string, state: WalkState): boolean {
	const componentName = state.currentComponentName ?? undefined;
	return Boolean(
		resolveGraphPath(
			name,
			graphBindingMap(state.graph, null, componentName),
			semanticAliasMap(state.graph, null, componentName),
		) ??
		resolveSharedInstanceGraphPath(name, state.graph, componentName) ??
		findSharedInstance(name, state.graph, componentName),
	);
}

function insideRowBody(value: Node, semantic: ModuleSemantics): boolean {
	let node = value;
	for (const parent of semantic.ancestors(value)) {
		if (parent.type === 'JSXForExpression' && parent.body === node) return true;
		node = parent;
	}
	return false;
}

// What a declared name stands for: its declarator's initializer, the function it names, or a row of the @for whose header it is in.
function definitionOf(name: Node, semantic: ModuleSemantics): Node | 'row' | null {
	let node = name;
	for (const parent of semantic.ancestors(name)) {
		switch (parent.type) {
			case 'JSXForExpression':
				return 'row';
			case 'FunctionDeclaration':
				return parent.id === node ? parent : null;
			case 'VariableDeclarator':
				if (parent.init) return parent.init;
				break;
			case 'ArrayPattern':
			case 'AssignmentPattern':
			case 'Identifier':
			case 'ObjectPattern':
			case 'Property':
			case 'RestElement':
			case 'VariableDeclaration':
				break;
			default:
				return null;
		}
		node = parent;
	}
	return null;
}

// A parameter's default value runs with the call, so its reads are the helper's too.
export function parameterDefaults(value: Node): ReadonlyArray<Node> {
	if (!isFunctionNode(value)) return [];
	const defaults: Node[] = [];
	const visit = (pattern: Node | null): void => {
		if (pattern?.type === 'AssignmentPattern') {
			defaults.push(pattern.right);
			visit(pattern.left);
		} else if (pattern?.type === 'ObjectPattern')
			for (const property of pattern.properties)
				visit(property.type === 'RestElement' ? property.argument : property.value);
		else if (pattern?.type === 'ArrayPattern') pattern.elements.forEach(visit);
		else if (pattern?.type === 'RestElement') visit(pattern.argument);
	};
	value.params.forEach(visit);
	return defaults;
}

function unique(
	dependencies: ReadonlyArray<SemanticGraphDependency>,
): ReadonlyArray<SemanticGraphDependency> {
	const seen = new Set<string>();
	return dependencies.filter((dependency) => {
		const key = `${dependency.graphNodeId}:${JSON.stringify(dependency.path)}`;
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}
