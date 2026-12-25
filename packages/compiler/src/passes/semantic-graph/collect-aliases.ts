import { asNodes, isNode, unwrapTypeAssertion, type AnyNode } from '../../ast/nodes.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import {
	graphBindingMap,
	graphMemberSource,
	graphPathSource,
	resolveGraphPath,
	semanticAliasMap,
	splitStaticGraphPath,
} from '../../artifact-helpers/graph-paths.ts';
import type { SemanticGraphBinding } from '../../artifacts.ts';
import { collectCalledSharedInstance, resolveSharedInstanceGraphPath } from './collect-shared.ts';
import { collectGraphDependencies } from './collect-async.ts';
import { graphDestructureDefaultUnsupportedDiagnostic } from './diagnostics.ts';
import type { SourceSpan } from '../../diagnostics.ts';
import type { WalkState } from './types.ts';

export function collectDestructuredAliases(
	id: AnyNode | undefined,
	init: AnyNode,
	declarationKind: SemanticGraphBinding['declarationKind'],
	state: WalkState,
): void {
	if (id?.type !== 'ObjectPattern' && id?.type !== 'ArrayPattern') return;

	const resolved = resolveGraphPath(
		expressionSource(init, state.source),
		graphBindingMap(state.graph, currentGraphScope(state), state.currentComponentName ?? undefined),
		semanticAliasMap(state.graph, currentGraphScope(state), state.currentComponentName ?? undefined),
	);
	if (!resolved) {
		const base = sharedInstanceSource(init, state);
		if (base && id.type === 'ObjectPattern' && declarationKind === 'const')
			collectSharedInstancePatternAliases(id, base, state);
		return;
	}
	// Inside a handler, `let { b } = obj; b++` changes that handler's copy, never obj.b.
	if (
		declarationKind !== 'const' &&
		state.currentFunctionSite &&
		patternNameIsReassigned(id, state)
	)
		return;

	const targetBase = graphPathSource(resolved.binding, resolved.path);
	if (id.type === 'ObjectPattern') {
		collectObjectPatternAliases(id, targetBase, declarationKind, state);
		return;
	}

	collectArrayPatternAliases(id, targetBase, declarationKind, state);
}

export function patternIdentifiers(pattern: AnyNode): ReadonlyArray<AnyNode> {
	const names: AnyNode[] = [];
	const visit = (node: AnyNode | undefined) => {
		if (!node) return;
		if (node.type === 'Identifier') names.push(node);
		else if (node.type === 'ObjectPattern')
			for (const property of asNodes(node.properties))
				visit(
					(property.type === 'RestElement'
						? property.argument
						: property.value) as AnyNode,
				);
		else if (node.type === 'ArrayPattern')
			for (const element of asNodes(node.elements)) visit(element);
		else if (node.type === 'RestElement') visit(node.argument as AnyNode);
		else if (node.type === 'AssignmentPattern') visit(node.left as AnyNode);
	};
	visit(pattern);
	return names;
}

function patternNameIsReassigned(pattern: AnyNode, state: WalkState): boolean {
	const starts = new Set(patternIdentifiers(pattern).map((name) => name.start));
	const semantic = state.semantic();
	return semantic.references.some(
		(reference) =>
			reference.isWrite &&
			reference.binding !== null &&
			reference.binding !== undefined &&
			starts.has(semantic.bindings[reference.binding.id]!.declarations[0]?.start ?? -1) &&
			reference.node.start !==
				semantic.bindings[reference.binding.id]!.declarations[0]?.start,
	);
}

export function collectWholeBindingAlias(
	id: AnyNode | undefined,
	init: AnyNode,
	declarationKind: SemanticGraphBinding['declarationKind'],
	state: WalkState,
): void {
	const local = localAliasIdentifier(id);
	if (!local) return;

	const initSource = expressionSource(init, state.source);
	const resolved = resolveGraphPath(
		initSource,
		graphBindingMap(state.graph, currentGraphScope(state), state.currentComponentName ?? undefined),
		semanticAliasMap(state.graph, currentGraphScope(state), state.currentComponentName ?? undefined),
	);
	if (!resolved) {
		collectSharedInstancePathAlias(local, initSource, declarationKind, state);
		return;
	}
	// A `let` naming a path can be reassigned to something off the graph, and a
	// name declared inside a nested callback is that callback's local, not the
	// component's - so only a `const` in the body itself is the path it names.
	if (resolved.path.length > 0 && (declarationKind !== 'const' || state.currentFunctionSite)) {
		return;
	}
	// Inside a handler, `let next = count; next = !next` changes that handler's copy, never count.
	if (
		declarationKind !== 'const' &&
		state.currentFunctionSite &&
		patternNameIsReassigned(local, state)
	)
		return;

	state.graph.aliases.push({
		name: local.name,
		target: graphPathSource(resolved.binding, resolved.path),
		...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
		...sharedScope(state),
		declarationKind,
		sourceSpan: sourceSpan(local, state.filename),
	});
}

/**
 * `const days = cal.days` where `cal` is a shared-instance local.
 *
 * The instance local exists only inside the component function, so the target is
 * kept as the authored path and `resolveSharedInstanceGraphPath` walks it: the
 * shared graph is scoped to the definition, and its bindings are filtered out of
 * the component's own binding map, so the alias cannot name one directly.
 */
function collectSharedInstancePathAlias(
	local: { readonly name: string } & AnyNode,
	initSource: string,
	declarationKind: SemanticGraphBinding['declarationKind'],
	state: WalkState,
): void {
	if (declarationKind !== 'const' || state.currentFunctionSite) return;
	if (state.currentSharedDefinitionId) return;

	const segments = splitStaticGraphPath(initSource);
	if (segments.length < 2 || segments[0] === local.name) return;
	if (!resolveSharedInstanceGraphPath(initSource, state.graph, state.currentComponentName)) {
		return;
	}

	state.graph.aliases.push({
		name: local.name,
		target: initSource,
		...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
		declarationKind,
		sourceSpan: sourceSpan(local, state.filename),
	});
}

// The name a body reads the instance by: the local of `const s = session()`, or `session` for the call itself.
function sharedInstanceSource(init: AnyNode, state: WalkState): string | null {
	if (!state.currentComponentName || state.currentFunctionSite || state.currentSharedDefinitionId)
		return null;
	return init.type === 'CallExpression'
		? collectCalledSharedInstance(init, state)
		: expressionSource(init, state.source);
}

function collectSharedInstancePatternAliases(
	pattern: AnyNode,
	base: string,
	state: WalkState,
): void {
	for (const property of asNodes(pattern.properties)) {
		const key = objectPropertyKey(property.key as AnyNode | undefined);
		if (property.type !== 'Property' || !key) continue;
		const target = graphMemberSource(base, key);
		const value = property.value as AnyNode | undefined;
		if (value?.type === 'ObjectPattern') {
			collectSharedInstancePatternAliases(value, target, state);
			continue;
		}
		if (value?.type === 'AssignmentPattern') {
			if (resolveSharedInstanceGraphPath(target, state.graph, state.currentComponentName))
				diagnoseDefaultAlias(value, target, state);
			continue;
		}
		const local = localAliasIdentifier(value);
		if (local) collectSharedInstancePathAlias(local, target, 'const', state);
	}
}

export function collectObjectPatternAliases(
	pattern: AnyNode,
	targetBase: string,
	declarationKind: SemanticGraphBinding['declarationKind'],
	state: WalkState,
	propOwner?: PropAliasOwner,
): void {
	const excludedPaths = objectPatternExcludedPaths(pattern);

	for (const property of asNodes(pattern.properties)) {
		if (property.type === 'RestElement') {
			const local = localAliasIdentifier(property.argument as AnyNode | undefined);
			if (!local) continue;

			const span = sourceSpan(local, state.filename);
			if (!span) continue;
			const bindingId = sourceBindingId(span);
			state.graph.aliases.push({
				name: local.name,
				target: targetBase,
				...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
				...(propOwner
					? {
							bindingId,
							componentId: propOwner.componentId,
							componentName: propOwner.componentName,
							propPath: propOwner.propPath,
						}
					: {}),
				...sharedScope(state),
				excludedPaths,
				declarationKind,
				sourceSpan: span,
			});
			if (propOwner)
				recordComponentPropBinding(local.name, bindingId, span, propOwner, state);
			continue;
		}

		if (property.type !== 'Property') continue;

		const key = objectPropertyKey(property.key as AnyNode | undefined);
		if (!key) continue;

		const target = graphMemberSource(targetBase, key);
		const value = property.value as AnyNode | undefined;
		if (value?.type === 'AssignmentPattern') {
			const owned = propOwner && {
				...propOwner,
				propPath: [...propOwner.propPath, key],
			};
			if (!owned || !recordDefaultedPropAlias(value, targetBase, target, owned, state)) {
				diagnoseDefaultAlias(value, target, state);
			}
			continue;
		}

		const nested = nestedDestructuringPattern(value);
		if (nested?.type === 'ObjectPattern') {
			collectObjectPatternAliases(
				nested,
				target,
				declarationKind,
				state,
				propOwner && {
					...propOwner,
					propPath: [...propOwner.propPath, key],
				},
			);
			continue;
		}
		if (nested?.type === 'ArrayPattern') {
			collectArrayPatternAliases(
				nested,
				target,
				declarationKind,
				state,
				propOwner && {
					...propOwner,
					propPath: [...propOwner.propPath, key],
				},
			);
			continue;
		}

		const local = localAliasIdentifier(value);
		if (!local) continue;

		const span = sourceSpan(local, state.filename);
		if (!span) continue;
		const bindingId = sourceBindingId(span);
		const ownedProp = propOwner && {
			...propOwner,
			propPath: [...propOwner.propPath, key],
		};
		state.graph.aliases.push({
			name: local.name,
			target,
			...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
			...(ownedProp
				? {
						bindingId,
						componentId: ownedProp.componentId,
						componentName: ownedProp.componentName,
						propPath: ownedProp.propPath,
					}
				: {}),
			...sharedScope(state),
			declarationKind,
			sourceSpan: span,
		});
		if (ownedProp) recordComponentPropBinding(local.name, bindingId, span, ownedProp, state);
	}
}

export function collectArrayPatternAliases(
	pattern: AnyNode,
	targetBase: string,
	declarationKind: SemanticGraphBinding['declarationKind'],
	state: WalkState,
	propOwner?: PropAliasOwner,
): void {
	const elements = Array.isArray(pattern.elements) ? pattern.elements : [];

	elements.forEach((element, index) => {
		if (!isNode(element)) return;
		if (element.type === 'RestElement') return;

		const target = `${targetBase}.${index}`;
		if (element.type === 'AssignmentPattern') {
			diagnoseDefaultAlias(element, target, state);
			return;
		}

		const nested = nestedDestructuringPattern(element);
		if (nested?.type === 'ObjectPattern') {
			collectObjectPatternAliases(
				nested,
				target,
				declarationKind,
				state,
				propOwner && {
					...propOwner,
					propPath: [...propOwner.propPath, String(index)],
				},
			);
			return;
		}
		if (nested?.type === 'ArrayPattern') {
			collectArrayPatternAliases(
				nested,
				target,
				declarationKind,
				state,
				propOwner && {
					...propOwner,
					propPath: [...propOwner.propPath, String(index)],
				},
			);
			return;
		}

		const local = localAliasIdentifier(element);
		if (!local) return;

		const span = sourceSpan(local, state.filename);
		if (!span) return;
		const bindingId = sourceBindingId(span);
		const ownedProp = propOwner && {
			...propOwner,
			propPath: [...propOwner.propPath, String(index)],
		};
		state.graph.aliases.push({
			name: local.name,
			target,
			...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
			...(ownedProp
				? {
						bindingId,
						componentId: ownedProp.componentId,
						componentName: ownedProp.componentName,
						propPath: ownedProp.propPath,
					}
				: {}),
			...sharedScope(state),
			declarationKind,
			sourceSpan: span,
		});
		if (ownedProp) recordComponentPropBinding(local.name, bindingId, span, ownedProp, state);
	});
}

type PropAliasOwner = {
	readonly componentId: string;
	readonly componentName: string;
	readonly propPath: ReadonlyArray<string>;
	readonly bodyMaterializedReads?: ReadonlyArray<SourceSpan>;
};

export function sourceBindingId(span: { readonly start: number; readonly end: number }): string {
	return `binding:${span.start}:${span.end}`;
}

// A top-level prop default read anywhere is a derived node; the rest keep an alias that only a body seed may read.
function recordDefaultedPropAlias(
	pattern: AnyNode,
	targetBase: string,
	target: string,
	owner: PropAliasOwner,
	state: WalkState,
): boolean {
	const local = pattern.left as AnyNode | undefined;
	const fallback = pattern.right as AnyNode | undefined;
	if (local?.type !== 'Identifier' || typeof local.name !== 'string' || !fallback) return false;

	const span = sourceSpan(local, state.filename);
	if (!span) return false;

	const bindingId = sourceBindingId(span);
	const defaultSource = expressionSource(fallback, state.source);
	if (
		owner.propPath.length === 1 &&
		!state.currentSharedDefinitionId &&
		!OBJECT_VALUE_DEFAULTS.has(unwrapTypeAssertion(fallback)?.type ?? '') &&
		readOutsideRenderOnlyCode(local, owner, state)
	) {
		recordDefaultedPropComputed(
			{
				localName: local.name,
				propsName: targetBase,
				target,
				fallback,
				defaultSource,
				bindingId,
				span,
			},
			owner,
			state,
		);
		return true;
	}
	state.graph.aliases.push({
		name: local.name,
		target,
		bindingId,
		componentId: owner.componentId,
		componentName: owner.componentName,
		propPath: owner.propPath,
		defaultSource,
		...sharedScope(state),
		declarationKind: 'const',
		sourceSpan: span,
	});
	state.graph.componentPropBindings.push({
		componentId: owner.componentId,
		componentName: owner.componentName,
		bindingId,
		localName: local.name,
		propPath: owner.propPath,
		defaultSource,
		sourceSpan: span,
	});
	return true;
}

// A prop cell holds only the top-level value the parent passed, so a derived node over an object or callback prop would go stale.
const OBJECT_VALUE_DEFAULTS = new Set([
	'ArrowFunctionExpression',
	'FunctionExpression',
	'ObjectExpression',
	'ArrayExpression',
	'NewExpression',
]);

// A local read only by seeds and state() initializers is materialized by the body, so it needs no derived node.
function readOutsideRenderOnlyCode(
	local: AnyNode,
	owner: PropAliasOwner,
	state: WalkState,
): boolean {
	const semantic = state.semantic();
	const values = owner.bodyMaterializedReads ?? [];
	return semantic.references.some((reference) => {
		if (!reference.binding) return false;
		const declaration = semantic.bindings[reference.binding.id]?.declarations[0];
		if (declaration?.start !== local.start || reference.node.start === local.start)
			return false;
		return !values.some(
			(value) => value.start <= reference.node.start && reference.node.end <= value.end,
		);
	});
}

function recordDefaultedPropComputed(
	prop: {
		readonly localName: string;
		readonly propsName: string;
		readonly target: string;
		readonly fallback: AnyNode;
		readonly defaultSource: string;
		readonly bindingId: string;
		readonly span: NonNullable<ReturnType<typeof sourceSpan>>;
	},
	owner: PropAliasOwner,
	state: WalkState,
): void {
	const { localName, target, fallback, defaultSource, bindingId, span } = prop;
	const graphNodeId = `computed:${owner.componentName}.${localName}`;
	state.graph.graphBindings.push({
		id: graphNodeId,
		name: localName,
		kind: 'computed',
		bindingId,
		componentId: owner.componentId,
		componentName: owner.componentName,
		sourceSpan: span,
		declarationKind: 'const',
		writable: false,
		async: false,
		asyncCapable: false,
		dependencies: [
			{
				source: target,
				graphNodeId: 'prop:props',
				path: owner.propPath,
				local: { name: prop.propsName, members: owner.propPath },
			},
			...collectGraphDependencies(fallback, state),
		],
		functionSource: `() => ${target} === undefined ? (${defaultSource}) : ${target}`,
		writtenAt: span.start,
	});
	state.graph.componentPropBindings.push({
		componentId: owner.componentId,
		componentName: owner.componentName,
		bindingId,
		localName,
		propPath: owner.propPath,
		defaultSource,
		defaultedGraphNodeId: graphNodeId,
		sourceSpan: span,
	});
}

function recordComponentPropBinding(
	localName: string,
	bindingId: string,
	span: NonNullable<ReturnType<typeof sourceSpan>>,
	owner: PropAliasOwner,
	state: WalkState,
): void {
	state.graph.componentPropBindings.push({
		componentId: owner.componentId,
		componentName: owner.componentName,
		bindingId,
		localName,
		propPath: owner.propPath,
		sourceSpan: span,
	});
}

function currentGraphScope(state: WalkState): string | null {
	return state.currentSharedDefinitionId ?? null;
}

function sharedScope(state: WalkState): { readonly sharedDefinitionId?: string } {
	return state.currentSharedDefinitionId
		? { sharedDefinitionId: state.currentSharedDefinitionId }
		: {};
}

function diagnoseDefaultAlias(node: AnyNode, target: string, state: WalkState): void {
	const local = localAliasIdentifier(node);
	if (!local) return;

	state.graph.diagnostics.push(
		graphDestructureDefaultUnsupportedDiagnostic({
			localName: local.name,
			target,
			source: expressionSource(node, state.source),
			sourceSpan: sourceSpan(node, state.filename),
		}),
	);
}

function objectPatternExcludedPaths(pattern: AnyNode): ReadonlyArray<ReadonlyArray<string>> {
	return asNodes(pattern.properties).flatMap((property) => {
		if (property.type !== 'Property') return [];

		const key = objectPropertyKey(property.key as AnyNode | undefined);
		return key ? [[key]] : [];
	});
}

function nestedDestructuringPattern(node: AnyNode | undefined): AnyNode | null {
	if (!node) return null;
	if (node.type === 'ObjectPattern' || node.type === 'ArrayPattern') return node;

	if (node.type === 'AssignmentPattern') {
		return nestedDestructuringPattern(node.left as AnyNode | undefined);
	}

	return null;
}

function localAliasIdentifier(
	node: AnyNode | undefined,
): ({ readonly name: string } & AnyNode) | null {
	if (!node) return null;
	if (typeof node.name === 'string') return node as { readonly name: string } & AnyNode;

	if (node.type === 'AssignmentPattern') {
		return localAliasIdentifier(node.left as AnyNode | undefined);
	}

	return null;
}

function objectPropertyKey(node: AnyNode | undefined): string | null {
	if (!node) return null;
	if (typeof node.name === 'string') return node.name;
	if (typeof node.value === 'string' || typeof node.value === 'number') return String(node.value);
	return null;
}
