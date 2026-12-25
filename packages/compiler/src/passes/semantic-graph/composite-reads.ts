import { GLOBAL_CONVERSION_FUNCTIONS } from '../../ast/globals.ts';
import {
	asNodes,
	childNodes,
	getIdentifierName,
	unwrapTypeAssertion,
	walkNode,
	type AnyNode,
} from '../../ast/nodes.ts';
import { expressionSource } from '../../ast/source.ts';
import type {
	SemanticGraphAlias,
	SemanticGraphBinding,
	SemanticGraphDependency,
	SemanticGraphReadLocal,
} from '../../artifacts.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
} from '../../artifact-helpers/graph-paths.ts';
import {
	expressionReadNames,
	hasOptionalLink,
	rootBindsInsideRegion,
	rootIdentifierOffset,
	resolvedSymbolAt,
} from './collect-expressions.ts';
import { repeatRowBindsName } from './collect-repeat.ts';
import { resolveSharedInstanceGraphPath } from './collect-shared.ts';
import {
	armShownGuard,
	collectDefinitionReads,
	markArmGuardDependencies,
	spliceNestedRenames,
} from './render-local-inline.ts';
import type { WalkState } from './types.ts';
import { rememberComputedBody } from './storage-lookup.ts';
import { NATIVE_FACTS, nativeCollectors } from './native-facts-flag.ts';

/**
 * One recombined expression - a ternary, a comparison, a template literal, a
 * method call on a read value - and the graph reads inside it. Both the element
 * collector (attribute and text positions) and the component collector (props
 * written on a child tag) mint the same synthetic computed from what is here, so
 * the two positions agree about what is reactive.
 */
export type GraphReadScope = {
	readonly bindings: ReadonlyMap<string, SemanticGraphBinding>;
	readonly aliases: ReadonlyMap<string, SemanticGraphAlias>;
	/** A `@catch (error)` name resolves here to the boundary's error cell. */
	readonly catchErrors?: true;
};

/**
 * Whether a method call on a read value counts as part of the read.
 *
 * Both positions say yes. A component edge needs it for
 * `checked={group.value.includes(item.value)}`, the only way to say "this item's
 * membership"; a template position needs it because `{list.value.join('|')}` in
 * markup otherwise renders once and never moves. A props-only call counts too: a
 * parent that passes state moves the prop.
 */
/**
 * Whether a unary operator standing over the whole expression counts as part of
 * the read.
 *
 * A component edge says yes: `tall={!board.wide}` is the plainest way to write an
 * inverted flag, and the reads under the operator are already decomposed exactly
 * as `board.wide === false` decomposes them. Left out, the negation missed the
 * lift and fell through to the refusal, so the prop never reached the child. A
 * template position says yes for the same reason.
 */
export type CompositeReadOptions = {
	readonly methodCalls?: boolean;
	readonly unaryOperators?: boolean;
	/** A component prop says yes: `rows ?? []` falls back to a literal that reads only what it is built from. */
	readonly literalBranches?: boolean;
	/** A branch condition says yes: it is lowered even when it reads into nothing but a page's own props. */
	readonly readsIntoProps?: boolean;
	/** A call may take an expression-bodied arrow, `opened.some((id) => id === post.id)`; names it binds are not reads. */
	readonly arrowArguments?: boolean;
	/** A branch condition and a recombined expression say yes: `(a as T).b` reads `a.b`. Alone in a text such a read stays with
	 * the server, which `{(http.locals as Locals).id}` depends on. */
	readonly throughTypeAssertions?: boolean;
};

type ArrowReadOptions = CompositeReadOptions & {
	readonly arrowRegions?: ReadonlyArray<{ readonly start: number; readonly end: number }>;
};

function bindsInsideArrow(node: AnyNode, state: WalkState, options: ArrowReadOptions): boolean {
	return (options.arrowRegions ?? []).some((region) => rootBindsInsideRegion(node, state, region));
}

export function isCompositeTemplateExpression(
	node: AnyNode,
	options: CompositeReadOptions = {},
): boolean {
	// Parentheses only group; what they wrap answers for its own reads.
	if (node.type === 'ParenthesizedExpression') return true;
	return (
		node.type === 'ConditionalExpression' ||
		node.type === 'BinaryExpression' ||
		node.type === 'LogicalExpression' ||
		node.type === 'TemplateLiteral' ||
		(node.type === 'ChainExpression' &&
			((hasOptionalLink(node.expression as AnyNode) &&
				!isDottedPath(node.expression as AnyNode)) ||
				isCompositeTemplateExpression(node.expression as AnyNode, options))) ||
		readsThroughDynamicKey(node) ||
		(options.methodCalls === true &&
			(isMethodCallExpression(node) || isNamedFunctionCall(node))) ||
		// `delete` mutates rather than reads; the read collector already refuses it,
		// so an operator that is not a pure value still reaches the loud refusal.
		(options.unaryOperators === true && node.type === 'UnaryExpression')
	);
}

// `a?.b.c` is the plain graph read `a.b.c` (memberReadPath); only other chains need a computed.
export function isDottedPath(node: AnyNode | undefined): boolean {
	if (node?.type === 'Identifier') return true;
	if (node?.type === 'TSNonNullExpression') return isDottedPath(node.expression as AnyNode);
	return (
		node?.type === 'MemberExpression' &&
		node.computed !== true &&
		isDottedPath(node.object as AnyNode | undefined)
	);
}

/** What `a!` asserts about, and with `throughTypeAssertions` what `a as T` does. */
function unwrapAssertion(
	node: AnyNode | undefined,
	options: CompositeReadOptions,
): AnyNode | undefined {
	if (options.throughTypeAssertions === true) return unwrapTypeAssertion(node);
	let cursor = node;
	while (cursor?.type === 'TSNonNullExpression') cursor = cursor.expression as AnyNode | undefined;
	return cursor;
}

/** The graph path `a.b[0]` that `a?.b[0]`, `a.b![0]`, `(a).b[0]` or, where asked for, `(a as T).b[0]` reads: a graph read through a missing value is already undefined. */
export function memberReadPath(
	node: AnyNode | undefined,
	options: CompositeReadOptions = {},
): string | null {
	const segments: string[] = [];
	let cursor = node;
	while ((cursor = unwrapAssertion(cursor, options))) {
		if (
			cursor.type === 'ChainExpression' ||
			cursor.type === 'ParenthesizedExpression'
		) {
			cursor = cursor.expression as AnyNode | undefined;
			continue;
		}
		if (cursor.type === 'MemberExpression') {
			const name = staticMemberName(cursor);
			if (!name) return null;
			segments.unshift(cursor.computed === true ? `[${JSON.stringify((cursor.property as AnyNode).value)}]` : `.${name}`);
			cursor = cursor.object as AnyNode | undefined;
			continue;
		}
		const root = cursor.type === 'Identifier' ? getIdentifierName(cursor) : null;
		return root ? root + segments.join('') : null;
	}
	return null;
}

/** The name a static read starts from and the member names it reads on it: `a?.b['c'][0]` is `a` with `b`, `c`, `0`. */
export function readLocal(node: AnyNode | undefined): SemanticGraphReadLocal | null {
	const members: string[] = [];
	let cursor = node;
	while ((cursor = unwrapTypeAssertion(cursor))) {
		if (cursor.type === 'ChainExpression' || cursor.type === 'ParenthesizedExpression') {
			cursor = cursor.expression as AnyNode | undefined;
			continue;
		}
		if (cursor.type === 'MemberExpression') {
			const member = staticMemberName(cursor);
			if (member === null) return null;
			members.unshift(member);
			cursor = cursor.object as AnyNode | undefined;
			continue;
		}
		const name = cursor.type === 'Identifier' ? getIdentifierName(cursor) : null;
		return name ? { name, members } : null;
	}
	return null;
}

export function staticMemberName(node: AnyNode): string | null {
	const property = node.property as AnyNode | undefined;
	if (node.computed !== true)
		return property?.type === 'Identifier' ? getIdentifierName(property) : null;
	const value = property?.value;
	return typeof value === 'string' || typeof value === 'number' ? String(value) : null;
}

// A call belongs to a read only when it is a method ON a read value, the way
// `ticked.includes(value)` is. A bare `format(value)` names a function whose body
// this pass cannot see, so nothing says what would move its result.
function isMethodCallExpression(node: AnyNode): boolean {
	if (node.type !== 'CallExpression') return false;
	const callee = node.callee as AnyNode | undefined;
	return callee?.type === 'MemberExpression' && callee.computed !== true;
}

// `fullName(user)` names a function by itself; methodCallReadSources decides whose it is.
function isNamedFunctionCall(node: AnyNode): boolean {
	if (node.type !== 'CallExpression' || node.optional === true) return false;
	return (node.callee as AnyNode | undefined)?.type === 'Identifier';
}

export function pureCompositeReadSources(
	node: AnyNode | undefined,
	state: WalkState,
	options: ArrowReadOptions = {},
): ReadonlyArray<GraphReadSource> | null {
	if (!node) return [];
	const asserted = unwrapAssertion(node, options);
	if (asserted !== node) return pureCompositeReadSources(asserted, state, options);
	if (node.type === 'ChainExpression' || node.type === 'ParenthesizedExpression') {
		return pureCompositeReadSources(node.expression as AnyNode | undefined, state, options);
	}
	if (isLiteralExpression(node)) return [];
	if (
		(node.type === 'Identifier' || node.type === 'MemberExpression') &&
		bindsInsideArrow(node, state, options)
	)
		return [];
	if (node.type === 'Identifier') {
		// `undefined` is an Identifier to the parser but a value here, like false
		// or null; reporting it as a read source kills the computed mint.
		const source = expressionSource(node, state.source);
		return source === 'undefined' || readsModuleValue(node, source, state)
			? []
			: [graphReadSource(node, source)];
	}
	if (node.type === 'MemberExpression') return memberReadSources(node, state, options);
	if (node.type === 'CallExpression') {
		return options.methodCalls === true ? methodCallReadSources(node, state, options) : null;
	}
	if (node.type === 'ConditionalExpression') {
		return joinReadSources([
			pureCompositeReadSources(node.test as AnyNode | undefined, state, options),
			branchReadSources(node.consequent as AnyNode | undefined, state, options),
			branchReadSources(node.alternate as AnyNode | undefined, state, options),
		]);
	}
	if (node.type === 'LogicalExpression') {
		return joinReadSources([
			branchReadSources(node.left as AnyNode | undefined, state, options),
			branchReadSources(node.right as AnyNode | undefined, state, options),
		]);
	}
	if (node.type === 'BinaryExpression') {
		return joinReadSources([
			pureCompositeReadSources(node.left as AnyNode | undefined, state, options),
			pureCompositeReadSources(node.right as AnyNode | undefined, state, options),
		]);
	}
	if (node.type === 'UnaryExpression') {
		if (node.operator === 'delete') return null;
		return pureCompositeReadSources(node.argument as AnyNode | undefined, state, options);
	}
	if (node.type === 'TemplateLiteral') {
		return joinReadSources(
			asNodes(node.expressions).map((part) => pureCompositeReadSources(part, state, options)),
		);
	}
	return null;
}

function branchReadSources(
	node: AnyNode | undefined,
	state: WalkState,
	options: CompositeReadOptions,
): ReadonlyArray<GraphReadSource> | null {
	return options.literalBranches === true &&
		(node?.type === 'ArrayExpression' || node?.type === 'ObjectExpression')
		? callOperandReadSources(node, state, options)
		: pureCompositeReadSources(node, state, options);
}

// The receiver and the arguments are the whole dependency set of a method call:
// what the method does with them is opaque, but nothing else can move its answer.
function methodCallReadSources(
	node: AnyNode,
	state: WalkState,
	options: CompositeReadOptions,
): ReadonlyArray<GraphReadSource> | null {
	const callee = node.callee as AnyNode;
	// A function this file imports or declares at module scope sees only its arguments,
	// exactly as `ns.fn(arg)` does; a body-local one can close over state, and a
	// global is trusted only when it is a plain conversion.
	const offset = isNamedFunctionCall(node) ? rootIdentifierOffset(callee, state.source) : null;
	if (offset !== null && !callsModuleFunction(callee, offset, state)) return null;
	if (offset === null && !isMethodCallExpression(node)) return null;
	const receiver =
		offset === null
			? callOperandReadSources(callee.object as AnyNode | undefined, state, options)
			: [];
	if (!receiver) return null;
	return joinReadSources([
		receiver,
		...asNodes(node.arguments).map((argument) =>
			callOperandReadSources(argument, state, options),
		),
	]);
}

// A call's receiver or argument may be an object or array literal built from reads (`hrefFor('/a/[id]', { id: item.id })`); elsewhere a literal is a value the caller would stringify wrongly.
function callOperandReadSources(
	operand: AnyNode | undefined,
	state: WalkState,
	options: CompositeReadOptions,
): ReadonlyArray<GraphReadSource> | null {
	// `({ live }).live(item.label)` stays an expression the render runs, with its imports.
	const node = operand?.type === 'ParenthesizedExpression' ? operand : unwrapTypeAssertion(operand);
	if (node?.type === 'ObjectExpression') {
		return joinReadSources(
			asNodes(node.properties).map((property) => {
				if (property.type === 'SpreadElement')
					return callOperandReadSources(property.argument as AnyNode | undefined, state, options);
				if (property.type !== 'Property' || property.kind !== 'init' || property.method === true)
					return null;
				return joinReadSources([
					property.computed === true
						? pureCompositeReadSources(property.key as AnyNode | undefined, state, options)
						: [],
					callOperandReadSources(property.value as AnyNode | undefined, state, options),
				]);
			}),
		);
	}
	if (node?.type === 'ArrayExpression') {
		return joinReadSources(
			asNodes(node.elements).map((element) =>
				callOperandReadSources(
					element.type === 'SpreadElement' ? (element.argument as AnyNode | undefined) : element,
					state,
					options,
				),
			),
		);
	}
	if (node?.type === 'ArrowFunctionExpression') return arrowReadSources(node, state, options);
	return pureCompositeReadSources(node, state, options);
}

/** The reads an arrow argument makes, or null when its body is not one expression this collector can read. */
export function arrowReadSources(
	node: AnyNode,
	state: WalkState,
	options: ArrowReadOptions,
): ReadonlyArray<GraphReadSource> | null {
	const body = node.body as AnyNode | undefined;
	if (
		options.arrowArguments !== true ||
		node.async === true ||
		!body ||
		body.type === 'BlockStatement' ||
		typeof node.start !== 'number' ||
		typeof node.end !== 'number'
	)
		return null;
	const region = { start: node.start, end: node.end };
	return pureCompositeReadSources(body, state, {
		...options,
		arrowRegions: [...(options.arrowRegions ?? []), region],
	});
}

function callsModuleFunction(callee: AnyNode, offset: number, state: WalkState): boolean {
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, offset);
	if (symbolId === null) return GLOBAL_CONVERSION_FUNCTIONS.has(String(callee.name));
	return semantic.scopes[semantic.bindings[symbolId]!.scope.id]!.kind === 'module';
}

// A member chain with a `[key]` whose key is not a literal: `LABELS[tone]`, `rows[index].label`.
function readsThroughDynamicKey(node: AnyNode | undefined): boolean {
	for (
		let current = node;
		current?.type === 'MemberExpression';
		current = current.object as AnyNode
	)
		if (
			current.computed === true &&
			!isLiteralExpression(current.property as AnyNode | undefined)
		)
			return true;
	return false;
}

function memberReadSources(
	node: AnyNode,
	state: WalkState,
	options: CompositeReadOptions,
): ReadonlyArray<GraphReadSource> | null {
	const object = node.object as AnyNode | undefined;
	// An optional link can short-circuit, so the read stops at the value before it, as a computed() body's does.
	if (hasOptionalLink(node)) {
		return node.computed === true
			? joinReadSources([
					pureCompositeReadSources(object, state, options),
					pureCompositeReadSources(node.property as AnyNode, state, options),
				])
			: pureCompositeReadSources(object, state, options);
	}
	if (node.computed === true && !isLiteralExpression(node.property as AnyNode | undefined)) {
		if (object?.type === 'CallExpression' || object?.type === 'NewExpression') return null;
		// The receiver and the key are each read whole; `LABELS[tone]` over a module value reads only its key.
		return joinReadSources([
			pureCompositeReadSources(object, state, options),
			pureCompositeReadSources(node.property as AnyNode, state, options),
		]);
	}
	if (readsThroughDynamicKey(object)) return pureCompositeReadSources(object, state, options);
	// `opened.filter((id) => id <= post.id).length`: a member of a call's answer reads what the call reads.
	if (object?.type === 'CallExpression' && options.arrowArguments === true)
		return pureCompositeReadSources(object, state, options);
	if (object?.type === 'CallExpression' || object?.type === 'NewExpression') return null;
	// The authored text of `a!.b`, `(a).b` and `(a as T).b` names no path the graph has.
	if (readsThroughAssertion(object, options)) {
		const path = memberReadPath(node, options);
		if (!path) return pureCompositeReadSources(object, state, options);
		return readsModuleValue(node, path, state) ? [] : [graphReadSource(node, path)];
	}
	const source = expressionSource(node, state.source);
	if (!source) return null;
	return readsModuleValue(node, source, state) ? [] : [graphReadSource(node, source)];
}

function readsThroughAssertion(
	node: AnyNode | undefined,
	options: CompositeReadOptions,
): boolean {
	let cursor = node;
	let grouped = false;
	while (cursor?.type === 'MemberExpression' || cursor?.type === 'ParenthesizedExpression') {
		grouped ||= cursor.type === 'ParenthesizedExpression';
		cursor = (cursor.type === 'MemberExpression' ? cursor.object : cursor.expression) as
			| AnyNode
			| undefined;
	}
	if (cursor === undefined) return false;
	return (grouped && cursor.type === 'Identifier') || unwrapAssertion(cursor, options) !== cursor;
}

// A module binding or a global is the same value for every render: the derive
// symbol imports it, and no write moves it. Graph bindings declared at module
// scope - a `shared()` definition - still resolve as reads.
function readsModuleValue(node: AnyNode, source: string, state: WalkState): boolean {
	const offset = rootIdentifierOffset(node, state.source);
	if (offset === null) return false;
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, offset);
	if (
		symbolId !== null &&
		semantic.scopes[semantic.bindings[symbolId]!.scope.id]!.kind !== 'module'
	)
		return false;
	if (repeatRowBindsName(source, state)) return false;
	return (
		!resolveGraphPath(
			source,
			graphBindingMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
			semanticAliasMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
		) && !resolveSharedInstanceGraphPath(source, state.graph, state.currentComponentName)
	);
}

export function joinReadSources(
	parts: ReadonlyArray<ReadonlyArray<GraphReadSource> | null>,
): ReadonlyArray<GraphReadSource> | null {
	const joined = new Map<string, GraphReadSource>();
	for (const part of parts) {
		if (!part) return null;
		for (const read of part) if (!joined.has(read.source)) joined.set(read.source, read);
	}
	return [...joined.values()];
}

/** A graph read's source, and the name and members its syntax reads; `local` is null when the read is not a static member chain. */
export type GraphReadSource = {
	readonly source: string;
	readonly local: SemanticGraphReadLocal | null;
};

export function graphReadSource(node: AnyNode, source: string): GraphReadSource {
	return { source, local: readLocal(node) };
}

function isLiteralExpression(node: AnyNode | undefined): boolean {
	return (
		node?.type === 'Literal' ||
		node?.type === 'StringLiteral' ||
		node?.type === 'NumericLiteral' ||
		node?.type === 'BooleanLiteral' ||
		node?.type === 'NullLiteral'
	);
}

export function collectCompositeTemplateExpression(
	node: AnyNode,
	state: WalkState,
	options: CompositeReadOptions & {
		readonly scope?: GraphReadScope;
	} = {},
): { readonly graphNodeId: string } | null {
	if (!isCompositeTemplateExpression(node, options)) return null;

	const readSources = pureCompositeReadSources(node, state, options);
	if (!readSources) return null;

	const spliced = spliceNestedRenames(node, state);
	return mintTemplateExpressionComputed(
		spliced?.source ?? expressionSource(node, state.source),
		spliced ? joinReadSources([readSources, spliced.reads])! : readSources,
		state,
		options.scope,
		false,
		memberRoots(node),
		false,
		options.readsIntoProps,
		node,
	);
}

/** An array or object literal built from graph reads (`chart([points, max])`), lifted like a composite expression. */
export function collectLiteralTemplateExpression(
	node: AnyNode,
	state: WalkState,
	options: CompositeReadOptions = {},
): { readonly graphNodeId: string } | null {
	if (node.type !== 'ArrayExpression' && node.type !== 'ObjectExpression') return null;
	const readSources = callOperandReadSources(node, state, options);
	if (!readSources) return null;
	const spliced = spliceNestedRenames(node, state);
	return mintTemplateExpressionComputed(
		spliced?.source ?? expressionSource(node, state.source),
		spliced ? joinReadSources([readSources, spliced.reads])! : readSources,
		state,
		undefined,
		false,
		memberRoots(node),
		false,
		options.readsIntoProps,
		node,
	);
}

// An arrow body that opens with `{` is a block, not a value.
function opensWithObjectLiteral(node: AnyNode): boolean {
	let first: AnyNode | undefined = node;
	while (first && first.type !== 'ObjectExpression')
		first = childNodes(first).find((child) => child.start === first!.start);
	return first !== undefined;
}

function armRebuildsFromGraph(state: WalkState): boolean {
	return !!state.currentArmScope && state.currentKeyedRepeatScopeIds.length === 0;
}

function memberRoots(node: AnyNode): ReadonlySet<string> {
	const roots = new Set<string>();
	walkNode(node, (child) => {
		if (child.type !== 'MemberExpression') return;
		const name = getIdentifierName(child.object as AnyNode | undefined);
		if (name) roots.add(name);
	});
	return roots;
}

// A flipped arm rebuilds from graph reads alone, so a module value it shows rides a constant computed.
export function liftArmModuleValue(
	expression: AnyNode,
	state: WalkState,
): { readonly graphNodeId: string } | null {
	if (!state.currentArmScope || state.currentKeyedRepeatScopeIds.length > 0) return null;
	const readSources = pureCompositeReadSources(expression, state, {
		methodCalls: true,
		unaryOperators: true,
	});
	if (readSources?.length !== 0 || isLiteralExpression(expression)) return null;
	return mintTemplateExpressionComputed(
		expressionSource(expression, state.source),
		[],
		state,
		undefined,
		true,
	);
}

/**
 * Mints the synthetic computed that stands behind one recombined expression, so
 * every graph read inside it wakes a single DOM update instead of none. Inside an
 * arm it is computed only while every enclosing test holds: a computed derives
 * whenever its reads move, shown or not.
 */
export function mintTemplateExpressionComputed(
	expression: string,
	readSources: ReadonlyArray<GraphReadSource>,
	state: WalkState,
	scope?: GraphReadScope,
	// A collection lifted for its row handlers is a graph node even when nothing moves it.
	allowConstant = false,
	// Names the expression reads members of, which count as reads into a page's props.
	propObjectRoots?: ReadonlySet<string>,
	joinsText = false,
	readsIntoProps = false,
	/** The expression itself, whose tree a native build lowers (`nativeFacts`). */
	node?: AnyNode,
	/** The tree the value is worked out from, when `node` does not stand for it. */
	lookupBody: AnyNode | undefined = node,
): { readonly graphNodeId: string } | null {
	const dependencies = graphReadDependencies(readSources, state, scope);
	if (!dependencies) return null;
	if (dependencies.length === 0 && !allowConstant) return null;
	if (
		!allowConstant &&
		!readsIntoProps &&
		!armRebuildsFromGraph(state) &&
		readsIntoPageProps(dependencies, state, propObjectRoots)
	)
		return null;

	// A value reading only module constants never goes stale under a test that stopped holding.
	const guard = scope?.catchErrors || dependencies.length === 0 ? null : armShownGuard(state, dependencies);
	const index = state.graph.graphBindings.filter((binding) =>
		binding.id.startsWith('computed:templateExpression:'),
	).length;
	const graphNodeId = `computed:templateExpression:${index}`;
	const nativeExpression =
		NATIVE_FACTS && node && state.nativeFacts ? nativeCollectors(state.nativeFacts).expression(node as never) : undefined;
	const binding: SemanticGraphBinding = {
		id: graphNodeId,
		name: `marklessTemplateExpression${index}`,
		kind: 'computed',
		writable: false,
		async: false,
		asyncCapable: false,
		functionSource: guard
			? `() => (${guard.source}) ? ${expression} : undefined`
			: `() => ${node && opensWithObjectLiteral(node) ? `(${expression})` : expression}`,
		...writtenAtField((node?.start as number | undefined) ?? state.currentComponentBodyStart),
		dependencies: uniqueDependencies(guard ? [...dependencies, ...guard.reads] : dependencies),
		...(nativeExpression ? { nativeExpression } : {}),
		...(joinsText ? { joinsText: true as const } : {}),
		...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
	};
	state.graph.graphBindings.push(binding);
	if (lookupBody) rememberComputedBody(state, binding, lookupBody, dependencies);
	if (guard) {
		for (const definition of new Set(guard.definitions)) collectDefinitionReads(definition, state);
		markArmGuardDependencies(graphNodeId, dependencies, guard.reads, state);
	}
	return { graphNodeId };
}

function writtenAtField(offset: number | null): { readonly writtenAt?: number } {
	return offset === null ? {} : { writtenAt: offset };
}

function graphReadDependencies(
	readSources: ReadonlyArray<GraphReadSource>,
	state: WalkState,
	scope?: GraphReadScope,
): SemanticGraphDependency[] | null {
	const component = state.currentComponentName ?? undefined;
	const bindings =
		scope?.bindings ?? graphBindingMap(state.graph, state.currentSharedDefinitionId, component);
	const aliases =
		scope?.aliases ?? semanticAliasMap(state.graph, state.currentSharedDefinitionId, component);
	const dependencies: SemanticGraphDependency[] = [];
	for (const { source, local } of readSources) {
		// Component scope first: a factory local and the instance local routinely collide.
		// An enclosing row binding outranks both - it is the name's real declaration.
		// ...and only THIS component's instance locals; a sibling component's
		// same-named local is not in scope here.
		const resolved = repeatRowBindsName(source, state)
			? null
			: (resolveGraphPath(source, bindings, aliases) ??
				resolveSharedInstanceGraphPath(source, state.graph, state.currentComponentName));
		if (!resolved) return null;
		if (
			resolved.binding.kind !== 'state' &&
			resolved.binding.kind !== 'computed' &&
			resolved.binding.kind !== 'prop'
		) {
			return null;
		}
		if (!local)
			throw new Error(
				`A graph read of ${source} resolved to ${resolved.binding.id} without a static name and members.`,
			);
		dependencies.push({ source, graphNodeId: resolved.binding.id, path: resolved.path, local });
	}
	return dependencies;
}

// The router renders a page anew rather than changing its props, so an expression reading into them alone needs no computed.
function readsIntoPageProps(
	dependencies: ReadonlyArray<SemanticGraphDependency>,
	state: WalkState,
	propObjectRoots?: ReadonlySet<string>,
): boolean {
	if (
		!state.routeRoot ||
		state.graph.pageQueryInPlace === true ||
		!dependencies.every((dependency) => dependency.graphNodeId.startsWith('prop:'))
	)
		return false;
	if (
		state.graph.components.find((component) => component.name === state.currentComponentName)
			?.exportName !== 'default'
	)
		return false;
	return dependencies.some(
		(dependency) =>
			propObjectRoots?.has(dependency.source) ||
			dependency.path.length > (dependency.graphNodeId === 'prop:props' ? 1 : 0),
	);
}

/**
 * True when the expression reads a state cell or a computed value - the reads
 * that a later write can move. A props-only expression is settled by the render
 * that produced it, so it owes no reactive route.
 */
export function readsWritableGraphCell(
	readSources: ReadonlyArray<string>,
	state: WalkState,
	scope: GraphReadScope,
): boolean {
	return readSources.some((source) => {
		if (repeatRowBindsName(source, state)) return false;
		const resolved =
			resolveGraphPath(source, scope.bindings, scope.aliases) ??
			resolveSharedInstanceGraphPath(source, state.graph, state.currentComponentName);
		return resolved?.binding.kind === 'state' || resolved?.binding.kind === 'computed';
	});
}

function uniqueDependencies(
	dependencies: ReadonlyArray<SemanticGraphDependency>,
): ReadonlyArray<SemanticGraphDependency> {
	const seen = new Set<string>();
	const unique: SemanticGraphDependency[] = [];
	for (const dependency of dependencies) {
		const key = `${dependency.graphNodeId}:${dependency.path.join('.')}:${dependency.source}`;
		if (seen.has(key)) continue;
		seen.add(key);
		unique.push(dependency);
	}
	return unique;
}

/**
 * True when an expression reads a state cell or a computed value but no reactive
 * route was built for it: rendered once, it would never move again.
 */
export function readsUnroutedGraphCell(
	expression: AnyNode,
	state: WalkState,
	scope: GraphReadScope,
	options: CompositeReadOptions = { methodCalls: true },
	// Bare names count too; a component prop has only ever refused on member paths.
	identifiers = false,
): boolean {
	const readSources = pureCompositeReadSources(expression, state, options);
	if (readSources)
		return readsWritableGraphCell(
			readSources.map(({ source }) => source),
			state,
			scope,
		);
	return readsWritableGraphCell(freeReadSources(expression, state, identifiers), state, scope);
}

// Every member chain (and, when asked, bare name) in an expression that is not bound inside it.
export function freeReadSources(
	expression: AnyNode,
	state: WalkState,
	identifiers: boolean,
): ReadonlyArray<string> {
	const region =
		typeof expression.start === 'number' && typeof expression.end === 'number'
			? { start: expression.start, end: expression.end }
			: null;
	const sources: string[] = [];
	const visit = (node: AnyNode, parent: AnyNode | null): void => {
		const isName =
			parent &&
			((parent.type === 'MemberExpression' &&
				parent.property === node &&
				parent.computed !== true) ||
				((parent.type === 'Property' || parent.type === 'ObjectProperty') &&
					parent.key === node &&
					parent.computed !== true));
		if (!isName && node.type === 'MemberExpression' && !rootBindsInsideRegion(node, state, region))
			sources.push(expressionSource(node, state.source));
		for (const child of childNodes(node)) visit(child, node);
	};
	visit(expression, null);
	if (identifiers) sources.push(...expressionReadNames(expression, state));
	return sources;
}
