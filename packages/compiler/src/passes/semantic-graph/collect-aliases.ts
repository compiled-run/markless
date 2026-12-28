import type {
	ArrayPattern,
	AssignmentPattern,
	Expression,
	Identifier,
	Node,
	ObjectPattern,
} from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { propertyKey, unwrapTypeAssertion } from '../../ast/nodes.ts';
import { patternIdentifiers } from '../../ast/patterns.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import {
	graphBindingMap,
	graphMemberSource,
	graphPathSource,
	resolveGraphPath,
	semanticAliasMap,
	splitStaticGraphPath,
	type ResolvedGraphPath,
} from '../../artifact-helpers/graph-paths.ts';
import type { SemanticGraphBinding } from '../../artifacts.ts';
import { collectCalledSharedInstance, resolveSharedInstanceGraphPath } from './collect-shared.ts';
import { collectGraphDependencies } from './collect-async.ts';
import { graphDestructureDefaultUnsupportedDiagnostic } from './diagnostics.ts';
import type { SourceSpan } from '../../diagnostics.ts';
import type { ModuleBinding } from './shared-ast.ts';
import { declaresHidingName } from './row-body-names.ts';
import type { WalkState } from './types.ts';

type DeclarationKind = SemanticGraphBinding['declarationKind'];

export function collectDestructuredAliases(
	id: Node,
	init: Expression,
	declarationKind: DeclarationKind,
	state: WalkState,
): void {
	if (id.type !== 'ObjectPattern' && id.type !== 'ArrayPattern') return;

	const resolved = resolveInScope(expressionSource(init, state.source), state);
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

	collectValueAliases(id, graphPathSource(resolved.binding, resolved.path), declarationKind, state);
}

function resolveInScope(source: string, state: WalkState): ResolvedGraphPath | null {
	const componentName = state.currentComponentName ?? undefined;
	return resolveGraphPath(
		source,
		graphBindingMap(state.graph, state.currentSharedDefinitionId, componentName),
		semanticAliasMap(state.graph, state.currentSharedDefinitionId, componentName),
	);
}

const declarationStart = (binding: ModuleBinding | null): number | undefined =>
	binding?.declarations[0]?.start;

function patternNameIsReassigned(pattern: Node, state: WalkState): boolean {
	const starts = new Set(patternIdentifiers(pattern).map((name) => name.start));
	return state.semantic().references.some(({ isWrite, binding, node }) => {
		const declared = declarationStart(binding);
		return isWrite && declared !== undefined && starts.has(declared) && node.start !== declared;
	});
}

export function collectWholeBindingAlias(
	id: Node,
	init: Expression,
	declarationKind: DeclarationKind,
	state: WalkState,
): void {
	if (id.type !== 'Identifier') return;

	const initSource = expressionSource(init, state.source);
	const resolved = resolveInScope(initSource, state);
	if (!resolved) {
		collectSharedInstancePathAlias(id, initSource, declarationKind, state);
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
		patternNameIsReassigned(id, state)
	)
		return;

	recordAlias(id, graphPathSource(resolved.binding, resolved.path), declarationKind, state);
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
	local: Identifier,
	initSource: string,
	declarationKind: DeclarationKind,
	state: WalkState,
): void {
	if (declarationKind !== 'const' || state.currentFunctionSite) return;
	if (state.currentSharedDefinitionId) return;

	const segments = splitStaticGraphPath(initSource);
	if (segments.length < 2 || segments[0] === local.name) return;
	if (!resolveSharedInstanceGraphPath(initSource, state.graph, state.currentComponentName)) {
		return;
	}

	recordAlias(local, initSource, declarationKind, state);
}

// The name a body reads the instance by: the local of `const s = session()`, or `session` for the call itself.
function sharedInstanceSource(init: Expression, state: WalkState): string | null {
	if (!state.currentComponentName || state.currentFunctionSite || state.currentSharedDefinitionId)
		return null;
	return init.type === 'CallExpression'
		? collectCalledSharedInstance(init, state)
		: expressionSource(init, state.source);
}

function collectSharedInstancePatternAliases(
	pattern: ObjectPattern,
	base: string,
	state: WalkState,
): void {
	for (const property of pattern.properties) {
		const key = property.type === 'Property' ? propertyKey(property) : null;
		if (property.type !== 'Property' || !key) continue;
		const target = graphMemberSource(base, key);
		const { value } = property;
		if (value.type === 'ObjectPattern') {
			collectSharedInstancePatternAliases(value, target, state);
		} else if (value.type === 'AssignmentPattern') {
			if (resolveSharedInstanceGraphPath(target, state.graph, state.currentComponentName))
				diagnoseDefaultAlias(value, target, state);
		} else if (value.type === 'Identifier') {
			collectSharedInstancePathAlias(value, target, 'const', state);
		}
	}
}

export function collectObjectPatternAliases(
	pattern: ObjectPattern,
	targetBase: string,
	declarationKind: DeclarationKind,
	state: WalkState,
	propOwner?: PropAliasOwner,
): void {
	for (const property of pattern.properties) {
		if (property.type === 'RestElement') {
			const { argument } = property;
			if (argument.type !== 'Identifier') continue;
			const excludedPaths = objectPatternExcludedPaths(pattern);
			recordAlias(argument, targetBase, declarationKind, state, propOwner, excludedPaths);
			continue;
		}

		const key = propertyKey(property);
		if (!key) continue;

		const target = graphMemberSource(targetBase, key);
		const { value } = property;
		const owned = memberOwner(propOwner, key);
		if (value.type !== 'AssignmentPattern')
			collectValueAliases(value, target, declarationKind, state, owned);
		else if (!owned || !recordDefaultedPropAlias(value, targetBase, target, owned, state))
			diagnoseDefaultAlias(value, target, state);
	}
}

function collectArrayPatternAliases(
	pattern: ArrayPattern,
	targetBase: string,
	declarationKind: DeclarationKind,
	state: WalkState,
	propOwner?: PropAliasOwner,
): void {
	pattern.elements.forEach((element, index) => {
		if (!element || element.type === 'RestElement') return;

		const target = `${targetBase}.${index}`;
		if (element.type === 'AssignmentPattern') diagnoseDefaultAlias(element, target, state);
		else {
			const owned = memberOwner(propOwner, String(index));
			collectValueAliases(element, target, declarationKind, state, owned);
		}
	});
}

/** The names a pattern gives the value at `target`, or the parts of it. */
function collectValueAliases(
	value: Node,
	target: string,
	declarationKind: DeclarationKind,
	state: WalkState,
	owner?: PropAliasOwner,
): void {
	if (value.type === 'ObjectPattern')
		collectObjectPatternAliases(value, target, declarationKind, state, owner);
	else if (value.type === 'ArrayPattern')
		collectArrayPatternAliases(value, target, declarationKind, state, owner);
	else if (value.type === 'Identifier') recordAlias(value, target, declarationKind, state, owner);
}

type PropAliasOwner = {
	readonly componentId: string;
	readonly componentName: string;
	readonly propPath: ReadonlyArray<string>;
	readonly bodyMaterializedReads?: ReadonlyArray<SourceSpan>;
};

const memberOwner = (
	owner: PropAliasOwner | undefined,
	member: string,
): PropAliasOwner | undefined => owner && { ...owner, propPath: [...owner.propPath, member] };

function recordAlias(
	local: Identifier,
	target: string,
	declarationKind: DeclarationKind,
	state: WalkState,
	owner?: PropAliasOwner,
	excludedPaths?: ReadonlyArray<ReadonlyArray<string>>,
): void {
	// An alias holds for the whole component, where this name means something else.
	if (declaresHidingName(local, state)) return;
	const span = sourceSpan(local, state.filename);
	const bindingId = sourceBindingId(span);
	state.graph.aliases.push({
		name: local.name,
		target,
		...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
		...(owner
			? {
					bindingId,
					componentId: owner.componentId,
					componentName: owner.componentName,
					propPath: owner.propPath,
				}
			: {}),
		...sharedScope(state),
		...(excludedPaths ? { excludedPaths } : {}),
		declarationKind,
		sourceSpan: span,
	});
	if (owner)
		state.graph.componentPropBindings.push({
			componentId: owner.componentId,
			componentName: owner.componentName,
			bindingId,
			localName: local.name,
			propPath: owner.propPath,
			sourceSpan: span,
		});
}

export function sourceBindingId(span: { readonly start: number; readonly end: number }): string {
	return `binding:${span.start}:${span.end}`;
}

// A top-level prop default read anywhere is a derived node; the rest keep an alias that only a body seed may read.
function recordDefaultedPropAlias(
	{ left: local, right: fallback }: AssignmentPattern,
	targetBase: string,
	target: string,
	owner: PropAliasOwner,
	state: WalkState,
): boolean {
	if (local.type !== 'Identifier') return false;

	const span = sourceSpan(local, state.filename);
	const bindingId = sourceBindingId(span);
	const defaultSource = expressionSource(fallback, state.source);
	if (
		owner.propPath.length === 1 &&
		!state.currentSharedDefinitionId &&
		!is.oneOf(unwrapTypeAssertion(fallback), OBJECT_VALUE_DEFAULTS) &&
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
const OBJECT_VALUE_DEFAULTS = [
	'ArrowFunctionExpression',
	'FunctionExpression',
	'ObjectExpression',
	'ArrayExpression',
	'NewExpression',
] as const satisfies readonly Node['type'][];

// A local read only by seeds and state() initializers is materialized by the body, so it needs no derived node.
function readOutsideRenderOnlyCode(
	local: Identifier,
	owner: PropAliasOwner,
	state: WalkState,
): boolean {
	const values = owner.bodyMaterializedReads ?? [];
	return state.semantic().references.some(({ binding, node }) => {
		if (declarationStart(binding) !== local.start || node.start === local.start) return false;
		return !values.some((value) => value.start <= node.start && node.end <= value.end);
	});
}

function recordDefaultedPropComputed(
	prop: {
		readonly localName: string;
		readonly propsName: string;
		readonly target: string;
		readonly fallback: Expression;
		readonly defaultSource: string;
		readonly bindingId: string;
		readonly span: SourceSpan;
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

function sharedScope(state: WalkState): { readonly sharedDefinitionId?: string } {
	return state.currentSharedDefinitionId
		? { sharedDefinitionId: state.currentSharedDefinitionId }
		: {};
}

function diagnoseDefaultAlias(node: AssignmentPattern, target: string, state: WalkState): void {
	if (node.left.type !== 'Identifier') return;

	state.graph.diagnostics.push(
		graphDestructureDefaultUnsupportedDiagnostic({
			localName: node.left.name,
			target,
			source: expressionSource(node, state.source),
			sourceSpan: sourceSpan(node, state.filename),
		}),
	);
}

function objectPatternExcludedPaths(
	pattern: ObjectPattern,
): ReadonlyArray<ReadonlyArray<string>> {
	return pattern.properties.flatMap((property) => {
		const key = property.type === 'Property' ? propertyKey(property) : null;
		return key ? [[key]] : [];
	});
}
