import type { ForInStatement, ForOfStatement, Identifier, Node, VariableDeclarator } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { memberStep } from '../../artifact-helpers/names.ts';
import { asNodes, isFunctionNode, memberKey, unwrapTypeAssertion, type FunctionNode } from '../../ast/nodes.ts';
import { expressionSource } from '../../ast/source.ts';
import { codeBlockOf } from '../../ast/tsrx.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
	splitStaticGraphPath,
} from '../../artifact-helpers/graph-paths.ts';
import type { SemanticWriteThrough } from '../../artifacts.ts';
import { COPYING_METHODS, ELEMENT_CALLBACK_METHODS, ELEMENT_RETURNING_METHODS } from './array-methods.ts';
import { readRoot, resolvedSymbolAt } from './collect-expressions.ts';
import type { ModuleBinding as Binding, ModuleSemantics } from './shared-ast.ts';
import { stateValueShape, type ValueShape } from './state-value-shape.ts';
import type { WalkState } from './types.ts';

/** What a local declared inside a handler, callback or attach body holds. */
type LocalOrigin =
	| { readonly kind: 'plain' }
	| { readonly kind: 'path'; readonly target: string }
	| ElementOrigin
	| {
			readonly kind: 'untracked';
			readonly reason: UntrackedReason;
			readonly source: string;
			readonly warns?: true;
	  }
	// A new array or object whose members may still be state objects.
	| {
			readonly kind: 'container';
			readonly reason: 'copy' | 'flattened' | 'object-member';
			readonly source: string;
	  };

// `anchorId` is the binding `anchor` names, or -1 while the element has no name yet.
type ElementOrigin = {
	readonly kind: 'element';
	readonly anchor: string;
	readonly anchorId: number;
	readonly collection: string;
	readonly itemPath: ReadonlyArray<string>;
	readonly enclosing: ReadonlyArray<EnclosingElement>;
};

// An element of an enclosing array the local's own array is found under, outermost first.
type EnclosingElement = {
	readonly anchor: string;
	readonly anchorId: number;
	readonly path: ReadonlyArray<string>;
};

// `warns` is set once the value was reached in a way builds used to pass over, so a refusal only warns.
type Trail = { readonly seen: Set<number>; warns?: true };

type UntrackedReason = Extract<SemanticWriteThrough, { readonly kind: 'untracked' }>['reason'];

// Decided by the binding the root resolves to; undefined leaves component-scoped and module names to the name-based rules.
export function writeThroughLocal(
	target: Node,
	state: WalkState,
	operation: 'assign' | 'update' | 'call' | 'delete',
): SemanticWriteThrough | undefined {
	const trail: Trail = { seen: new Set() };
	const through = heldByLocal(target, state, operation, trail);
	return through && trail.warns && through.kind !== 'local' ? { ...through, warns: true } : through;
}

function heldByLocal(
	target: Node,
	state: WalkState,
	operation: 'assign' | 'update' | 'call' | 'delete',
	trail: Trail,
): SemanticWriteThrough | undefined {
	if (state.currentSharedDefinitionId || !state.currentComponentName) return undefined;
	const root = rootIdentifier(target);
	if (!root) return undefined;

	const semantic = state.semantic();
	const binding = bindingAt(semantic, root.start);
	if (!binding || !isNestedFunctionLocal(binding, state)) return undefined;
	// Naming a local again changes no value it was read from.
	if (target.type === 'Identifier' && (operation === 'assign' || operation === 'update'))
		return { kind: 'local', local: binding.name };

	const origin = originOfBinding(binding, state, trail);
	const segments = staticMemberSegments(target);
	if (origin.kind === 'plain') return { kind: 'local', local: binding.name };
	if (origin.kind === 'container') {
		const ownMember = (segments?.length ?? 0) <= (operation === 'call' ? 0 : 1);
		if (ownMember) return { kind: 'local', local: binding.name };
		return {
			kind: 'untracked',
			local: binding.name,
			reason: origin.reason,
			source: origin.source,
		};
	}
	if (origin.kind === 'untracked') {
		return {
			kind: 'untracked',
			local: binding.name,
			reason: origin.reason,
			source: origin.source,
			...(origin.warns ? { warns: true as const } : {}),
		};
	}
	if (!segments) {
		return {
			kind: 'untracked',
			local: binding.name,
			reason: 'dynamic-key',
			source: expressionSource(target, state.source),
		};
	}
	if (origin.kind === 'path') {
		return { kind: 'path', local: binding.name, target: origin.target, path: segments };
	}
	const lost = lostEnclosingStep(origin.enclosing, root, state);
	if (lost) {
		return {
			kind: 'untracked',
			local: binding.name,
			reason: 'enclosing-rebound',
			source: lost.path.length
				? [lost.anchor, ...lost.path].reduce(appendSegment)
				: lost.anchor,
			enclosingLocal: lost.anchor,
		};
	}
	return {
		kind: 'element',
		local: origin.anchor,
		collection: origin.collection,
		path: [...origin.itemPath, ...segments],
		...(origin.enclosing.length
			? {
					enclosing: origin.enclosing.map((step) => ({
						local: step.anchor,
						path: step.path,
					})),
				}
			: {}),
	};
}

// The write finds each enclosing element again by name, so the name must still mean that unreassigned local there.
function lostEnclosingStep(
	enclosing: ReadonlyArray<EnclosingElement>,
	writeRoot: Node,
	state: WalkState,
): EnclosingElement | undefined {
	if (enclosing.length === 0) return undefined;
	const semantic = state.semantic();
	const node = semantic.nodeAt(writeRoot.start);
	const from = node ? semantic.scopeOf(node) : null;
	return enclosing.find((step) => {
		const binding = from && from.lookup(step.anchor);
		return binding?.id !== step.anchorId || isReassigned(binding);
	});
}

function rootIdentifier(target: Node): Identifier | null {
	const root = readRoot(target);
	return root.type === 'Identifier' ? root : null;
}

// The property names after the root, or null when one of them is computed at runtime.
function staticMemberSegments(target: Node): string[] | null {
	const segments: string[] = [];
	let cursor = unwrapExpression(target);
	while (cursor.type === 'MemberExpression') {
		const key = memberKey(cursor);
		if (key === null) return null;
		segments.unshift(key);
		cursor = unwrapExpression(cursor.object);
	}
	return cursor.type === 'Identifier' ? segments : null;
}

function bindingAt(semantic: ModuleSemantics, offset: number): Binding | null {
	const symbolId = resolvedSymbolAt(semantic, offset);
	return symbolId === null ? null : (semantic.bindings[symbolId] ?? null);
}

// A handler, attach body or callback local: declared in a function nested inside a component.
function isNestedFunctionLocal(binding: Binding, state: WalkState): boolean {
	let innermost = true;
	for (const scope of binding.scope.ancestors()) {
		if (scope.kind !== 'function') continue;
		const component = isComponentFunction(scope.node);
		if (innermost) {
			if (component) return false;
			innermost = false;
			continue;
		}
		if (component) return !isRecordedAlias(binding, state);
	}
	return false;
}

export function isComponentFunction(node: Node): boolean {
	return isFunctionNode(node) && codeBlockOf(node) !== null;
}

// A destructured alias recorded for this very declaration already resolves through the graph.
function isRecordedAlias(binding: Binding, state: WalkState): boolean {
	const start = binding.declarations[0]?.start;
	return state.graph.aliases.some(
		(alias) => alias.name === binding.name && alias.sourceSpan?.start === start,
	);
}

function originOfBinding(binding: Binding, state: WalkState, trail: Trail): LocalOrigin {
	if (trail.seen.has(binding.id)) return { kind: 'plain' };
	trail.seen.add(binding.id);
	const semantic = state.semantic();
	const declaration = binding.declarations[0];
	if (!declaration) return { kind: 'plain' };
	const parent = semantic.parentOf(declaration);
	if (!parent) return { kind: 'plain' };
	if (is.oneOf(parent, PATTERN_NODES)) return destructuredOrigin(parent, binding, state, trail);

	if (parent.type === 'VariableDeclarator' && parent.id === declaration) {
		const { init } = parent;
		const loop = loopDeclaring(parent, semantic);
		if (loop?.type === 'ForInStatement') return { kind: 'plain' };
		if (loop) return elementOrigin(loop.right, binding, state, trail);
		if (!init) return { kind: 'plain' };
		const origin = originOfExpression(init, state, trail);
		if (origin.kind === 'plain') return storedStateOrigin(binding, state, trail);
		if (origin.kind !== 'container' && isReassigned(binding)) {
			return { kind: 'untracked', reason: 'reassigned', source: binding.name };
		}
		if (origin.kind === 'element' && origin.anchor === '') {
			return { ...origin, anchor: binding.name, anchorId: binding.id };
		}
		return origin;
	}

	if (isFunctionNode(parent)) {
		const called = methodCallingBack(parent, semantic);
		if (!called) return { kind: 'plain' };
		const { method, receiver } = called;
		const elementIndex = method === 'reduce' || method === 'reduceRight' ? 1 : 0;
		if (parent.params[elementIndex] !== declaration) return { kind: 'plain' };
		if (!ELEMENT_CALLBACK_METHODS.has(method) && elementIndex === 0) return { kind: 'plain' };
		return elementOrigin(receiver, binding, state, trail);
	}

	return { kind: 'plain' };
}

/** The `for (const x of ...)` or `for (const x in ...)` whose head holds this declarator. */
function loopDeclaring(
	declarator: VariableDeclarator,
	semantic: ModuleSemantics,
): ForOfStatement | ForInStatement | null {
	const declaration = semantic.parentOf(declarator);
	const loop = declaration && semantic.parentOf(declaration);
	return is.oneOf(loop, ['ForOfStatement', 'ForInStatement']) && loop.left === declaration
		? loop
		: null;
}

/** `rows` and `map` for the function `fn` of `rows.map(fn)`. */
function methodCallingBack(
	fn: FunctionNode,
	semantic: ModuleSemantics,
): { readonly receiver: Node; readonly method: string } | null {
	const call = semantic.parentOf(fn);
	if (call?.type !== 'CallExpression' || call.arguments[0] !== fn) return null;
	const callee: Node = unwrapTypeAssertion(call.callee);
	return is.StaticMemberExpression(callee)
		? { receiver: callee.object, method: callee.property.name }
		: null;
}

const PATTERN_NODES = [
	'ArrayPattern',
	'AssignmentPattern',
	'ObjectPattern',
	'Property',
	'RestElement',
] as const;

// A name destructured out of state holds a piece of it no write-through path follows.
function destructuredOrigin(
	pattern: Node,
	binding: Binding,
	state: WalkState,
	trail: Trail,
): LocalOrigin {
	const semantic = state.semantic();
	let cursor: Node | null = pattern;
	let child: Node = pattern;
	while (is.oneOf(cursor, PATTERN_NODES)) {
		child = cursor;
		cursor = semantic.parentOf(cursor);
	}
	let holder: LocalOrigin = { kind: 'plain' };
	if (cursor?.type === 'VariableDeclarator' && cursor.id === child) {
		const loop = loopDeclaring(cursor, semantic);
		if (loop?.type === 'ForOfStatement') {
			holder = elementOrigin(loop.right, binding, state, trail);
			const listed = holder.kind !== 'plain' && entryValueOf(pattern, child, binding, loop.right);
			if (listed) return elementOrigin(listed, binding, state, { seen: new Set() });
		}
		else if (cursor.init) holder = originOfExpression(cursor.init, state, trail);
	} else if (isFunctionNode(cursor) && cursor.params[0] === child) {
		const called = methodCallingBack(cursor, semantic);
		if (called && ELEMENT_CALLBACK_METHODS.has(called.method))
			holder = elementOrigin(called.receiver, binding, state, trail);
	}
	if (holder.kind === 'plain') return holder;
	return { kind: 'untracked', reason: 'destructured', source: originSource(holder) };
}

/** `rows` for the `row` of `for (const [index, row] of rows.entries())`. */
function entryValueOf(pattern: Node, declared: Node, binding: Binding, iterated: Node): Node | null {
	if (pattern !== declared || pattern.type !== 'ArrayPattern') return null;
	if (pattern.elements[1] !== binding.declarations[0]) return null;
	const call = unwrapExpression(iterated);
	const callee = call.type === 'CallExpression' ? unwrapExpression(call.callee) : null;
	return callee && is.StaticMemberExpression(callee) && callee.property.name === 'entries'
		? callee.object
		: null;
}

const STORING_METHODS = new Set(['push', 'unshift', 'splice', 'set', 'add', 'fill']);

// A local array, Map or object that later has a state object put into it holds state from then on.
function storedStateOrigin(binding: Binding, state: WalkState, trail: Trail): LocalOrigin {
	const semantic = state.semantic();
	for (const reference of binding.references) {
		const member = semantic.parentOf(reference.node);
		if (member?.type !== 'MemberExpression' || member.object !== reference.node) continue;
		const outer = semantic.parentOf(member);
		const stored =
			outer?.type === 'CallExpression' &&
			outer.callee === member &&
			is.StaticMemberExpression(member) &&
			STORING_METHODS.has(member.property.name)
				? outer.arguments
				: outer?.type === 'AssignmentExpression' && outer.left === member
					? [outer.right]
					: [];
		for (const value of stored) {
			const origin = originOfExpression(
				value.type === 'SpreadElement' ? value.argument : value,
				state,
				trail,
			);
			if (origin.kind !== 'plain')
				return { kind: 'container', reason: 'copy', source: originSource(origin) };
		}
	}
	return { kind: 'plain' };
}

function originSource(origin: Exclude<LocalOrigin, { readonly kind: 'plain' }>): string {
	if (origin.kind === 'path') return origin.target;
	if (origin.kind === 'element') return origin.collection;
	return origin.source;
}

function isReassigned(binding: Binding): boolean {
	return binding.references.some((reference) => reference.isWrite);
}

// The local holds one element of the collection `collectionNode` evaluates to.
function elementOrigin(
	collectionNode: Node | undefined,
	binding: Binding,
	state: WalkState,
	trail: Trail,
): LocalOrigin {
	if (!collectionNode) return { kind: 'plain' };
	const copied = copiedByArrayFrom(collectionNode, state);
	if (copied) {
		const element = elementOrigin(copied, binding, state, trail);
		if (element.kind === 'plain') return element;
		trail.warns = true;
		// Array.from also takes a value with a length, which has no list to write in.
		if (element.kind !== 'element' || element.enclosing.length > 0 || shapeAt(element.collection, copied, state) === 'array')
			return element;
		return { kind: 'untracked', reason: 'nested-unknown', source: element.collection };
	}
	const collection = originOfExpression(collectionNode, state, trail);
	if (collection.kind === 'plain') return collection;
	if (collection.kind === 'untracked') return collection;
	if (collection.kind === 'container') {
		return { kind: 'untracked', reason: collection.reason, source: collection.source };
	}
	if (collection.kind === 'element') {
		const notArray = innerNotArray(collection, collectionNode, state);
		if (notArray) return notArray;
		return (
			innerElement(collection, binding.name, binding.id) ?? {
				kind: 'untracked',
				reason: 'nested-element',
				source: expressionSource(collectionNode, state.source),
			}
		);
	}
	if (isMapOrSetPath(collection.target, state)) {
		return { kind: 'untracked', reason: 'map-entry', source: collection.target };
	}
	if (pathShape(collection.target, collectionNode, state) === 'keyed') {
		return { kind: 'untracked', reason: 'map-entry', source: collection.target, warns: true };
	}
	return {
		kind: 'element',
		anchor: binding.name,
		anchorId: binding.id,
		collection: collection.target,
		itemPath: [],
		enclosing: [],
	};
}

// `row.seats` inside `for (const row of rows)`: its elements are found through the named element `row`.
function innerElement(
	outer: ElementOrigin,
	anchor: string,
	anchorId: number,
): ElementOrigin | null {
	if (outer.anchorId < 0) return null;
	return {
		kind: 'element',
		anchor,
		anchorId,
		collection: outer.collection,
		itemPath: [],
		enclosing: [
			...outer.enclosing,
			{ anchor: outer.anchor, anchorId: outer.anchorId, path: outer.itemPath },
		],
	};
}

// The array a nested element is found in must be an array by its starting value or its type: a Map, a Set or an unknown value has no index to write at.
function innerNotArray(
	outer: ElementOrigin,
	innerNode: Node,
	state: WalkState,
): LocalOrigin | null {
	if (outer.anchorId < 0) return null;
	const semantic = state.semantic();
	const outermost = semantic.bindings[outer.enclosing[0]?.anchorId ?? outer.anchorId];
	const [root, ...properties] = splitStaticGraphPath(outer.collection);
	const property = (name: string) => ({ property: name });
	const steps = [
		...properties.map(property),
		...outer.enclosing.flatMap((step) => [
			{ element: true as const },
			...step.path.map(property),
		]),
		{ element: true as const },
		...outer.itemPath.map(property),
	];
	const shape =
		outermost && root ? stateValueShape(semantic, root, outermost.scope, steps) : 'unknown';
	if (shape === 'array') return null;
	const source = expressionSource(innerNode, state.source);
	return shape === 'keyed'
		? { kind: 'untracked', reason: 'map-entry', source }
		: { kind: 'untracked', reason: 'nested-unknown', source };
}

function copyReason(method: string): 'copy' | 'flattened' {
	return method === 'flat' ? 'flattened' : 'copy';
}

function originOfExpression(node: Node, state: WalkState, trail: Trail): LocalOrigin {
	const expression = unwrapExpression(node);

	if (expression.type === 'Identifier' || expression.type === 'MemberExpression') {
		const member = memberOrigin(expression, state, trail);
		if (member) return member;
	}

	if (expression.type === 'CallExpression') {
		const callee = unwrapExpression(expression.callee);
		if (!is.StaticMemberExpression(callee)) return { kind: 'plain' };
		const method = callee.property.name;
		const listed = copiedByArrayFrom(expression, state) ?? membersListedBy(expression, state);
		if (listed) {
			const held = originOfExpression(listed, state, trail);
			if (held.kind === 'plain') return held;
			trail.warns = true;
			return {
				kind: 'container',
				reason: isGlobalNamed(callee.object, 'Array', state) ? 'copy' : 'object-member',
				source: originSource(held),
			};
		}
		const receiver = callee.object;
		const owner = originOfExpression(receiver, state, trail);
		if (owner.kind === 'path') {
			const keyed = isMapOrSetPath(owner.target, state);
			if (keyed && (method === 'get' || method === 'values' || method === 'entries')) {
				return { kind: 'untracked', reason: 'map-entry', source: owner.target };
			}
			if (!keyed && MAP_READS.has(method) && pathShape(owner.target, receiver, state) === 'keyed') {
				if (method !== 'entries') trail.warns = true;
				return { kind: 'untracked', reason: 'map-entry', source: owner.target };
			}
			if (!keyed && ELEMENT_RETURNING_METHODS.has(method)) {
				return {
					kind: 'element',
					anchor: '',
					anchorId: -1,
					collection: owner.target,
					itemPath: [],
					enclosing: [],
				};
			}
			if (!keyed && method === 'values') return owner;
			if (COPYING_METHODS.has(method) || method === 'entries') {
				return { kind: 'container', reason: copyReason(method), source: owner.target };
			}
		} else if (owner.kind !== 'plain') {
			if (ELEMENT_RETURNING_METHODS.has(method)) {
				const notArray =
					owner.kind === 'element' ? innerNotArray(owner, receiver, state) : null;
				if (notArray) return notArray;
				const inner = owner.kind === 'element' ? innerElement(owner, '', -1) : null;
				if (inner) return inner;
				return {
					kind: 'untracked',
					reason: owner.kind === 'element' ? 'nested-element' : owner.reason,
					source: originSource(owner),
				};
			}
			if (owner.kind === 'container' && (method === 'values' || method === 'entries')) {
				trail.warns = true;
				return owner;
			}
			if (owner.kind === 'element' && MAP_READS.has(method)) {
				const notArray = innerNotArray(owner, receiver, state);
				if (notArray || method !== 'get') trail.warns = true;
				if (notArray)
					return method === 'get'
						? { kind: 'untracked', reason: 'map-entry', source: expressionSource(receiver, state.source) }
						: notArray;
				if (method === 'values') return owner;
				if (method === 'entries')
					return { kind: 'container', reason: 'copy', source: expressionSource(receiver, state.source) };
			}
			if (COPYING_METHODS.has(method))
				return {
					kind: 'container',
					reason: copyReason(method),
					source: originSource(owner),
				};
		}
		return { kind: 'plain' };
	}

	if (expression.type === 'ArrayExpression' || expression.type === 'ObjectExpression') {
		const members =
			expression.type === 'ArrayExpression'
				? asNodes(expression.elements)
				: expression.properties.map((property) =>
						property.type === 'Property' ? property.value : property,
					);
		for (const member of members) {
			const value = member.type === 'SpreadElement' ? member.argument : member;
			const origin = originOfExpression(value, state, trail);
			if (origin.kind !== 'plain')
				return { kind: 'container', reason: 'copy', source: originSource(origin) };
		}
		return { kind: 'plain' };
	}

	if (expression.type === 'LogicalExpression' || expression.type === 'ConditionalExpression') {
		const branches =
			expression.type === 'LogicalExpression'
				? [expression.left, expression.right]
				: [expression.consequent, expression.alternate];
		for (const branch of branches) {
			const origin = originOfExpression(branch, state, trail);
			if (origin.kind !== 'plain') {
				return {
					kind: 'untracked',
					reason: 'conditional',
					source: expressionSource(expression, state.source),
				};
			}
		}
	}

	return { kind: 'plain' };
}

function unwrapExpression(node: Node): Node {
	let current: Node = unwrapTypeAssertion(node);
	while (current.type === 'ChainExpression') current = unwrapTypeAssertion(current.expression);
	return current;
}

// `user.profile`, `rows[i]`, `p.tags`, `r.items` - a name, then member steps.
function memberOrigin(node: Node, state: WalkState, trail: Trail): LocalOrigin | null {
	const root = rootIdentifier(node);
	if (!root) return null;
	const semantic = state.semantic();
	const binding = bindingAt(semantic, root.start);
	const segments = staticMemberSegments(node);

	if (binding && isNestedFunctionLocal(binding, state)) {
		const base = originOfBinding(binding, state, trail);
		if (base.kind === 'plain' || base.kind === 'untracked') return base;
		if (base.kind === 'container') {
			return segments?.length === 0
				? base
				: { kind: 'untracked', reason: base.reason, source: base.source };
		}
		if (!segments) {
			return dynamicElement(node, base, state, trail);
		}
		if (base.kind === 'path') {
			return { kind: 'path', target: [base.target, ...segments].reduce(appendSegment) };
		}
		return {
			...base,
			anchor: base.anchor || binding.name,
			anchorId: base.anchor ? base.anchorId : binding.id,
			itemPath: [...base.itemPath, ...segments],
		};
	}

	if (binding && isRowItem(binding, state)) {
		return { kind: 'untracked', reason: 'row-item', source: binding.name };
	}
	const text = expressionSource(node, state.source);
	if (segments) {
		if (resolvesToGraph(text, state)) return { kind: 'path', target: text };
		// `boxes[1]!.cells` is held at `boxes[1].cells`.
		const path = [root.name, ...segments].reduce(appendSegment);
		if (!resolvesToGraph(path, state)) return null;
		trail.warns = true;
		return { kind: 'path', target: path };
	}
	return dynamicElement(node, null, state, trail);
}

// `rows[i]` - the element of a state collection read under a key known only at runtime.
function dynamicElement(
	node: Node,
	base: LocalOrigin | null,
	state: WalkState,
	trail: Trail,
): LocalOrigin | null {
	const holdsState =
		node.type === 'MemberExpression' && node.computed
			? originOfExpression(node.object, state, trail).kind !== 'plain'
			: base !== null;
	return holdsState
		? { kind: 'untracked', reason: 'dynamic-key', source: expressionSource(node, state.source) }
		: null;
}

// The item a keyed @for row renders: a write through it lowers only under its own name.
function isRowItem(binding: Binding, state: WalkState): boolean {
	const declaration = binding.declarations[0];
	if (!declaration) return false;
	for (const span of state.keyedRepeatItemSpans.values()) {
		if (declaration.start >= span.start && declaration.end <= span.end) return true;
	}
	return false;
}

const appendSegment = (base: string, segment: string): string => base + memberStep(segment);

function resolvesToGraph(text: string, state: WalkState): boolean {
	const scope = state.currentSharedDefinitionId ?? null;
	const resolved = resolveGraphPath(
		text,
		graphBindingMap(state.graph, scope),
		semanticAliasMap(state.graph, scope),
	);
	return !!resolved && resolved.binding.kind !== 'element';
}

const MAP_READS = new Set(['get', 'values', 'entries']);

function isGlobalNamed(node: Node, name: string, state: WalkState): boolean {
	const owner = unwrapExpression(node);
	return owner.type === 'Identifier' && owner.name === name && bindingAt(state.semantic(), owner.start) === null;
}

/** `rows` for `Array.from(rows)`: a new array of the same elements. */
function copiedByArrayFrom(node: Node, state: WalkState): Node | null {
	return onlyArgumentOf(node, 'Array', FROM, state);
}

/** `byId` for `Object.values(byId)` and `Object.entries(byId)`. */
function membersListedBy(node: Node, state: WalkState): Node | null {
	return onlyArgumentOf(node, 'Object', LISTING, state);
}

const FROM = new Set(['from']);
const LISTING = new Set(['values', 'entries']);

function onlyArgumentOf(
	node: Node,
	owner: string,
	methods: ReadonlySet<string>,
	state: WalkState,
): Node | null {
	const call = unwrapExpression(node);
	if (call.type !== 'CallExpression' || call.arguments.length !== 1) return null;
	const callee = unwrapExpression(call.callee);
	if (!is.StaticMemberExpression(callee) || !methods.has(callee.property.name)) return null;
	return isGlobalNamed(callee.object, owner, state) ? call.arguments[0]! : null;
}

function pathShape(target: string, at: Node, state: WalkState): ValueShape {
	return splitStaticGraphPath(target).length > 1 ? shapeAt(target, at, state) : 'unknown';
}

function shapeAt(target: string, at: Node, state: WalkState): ValueShape {
	const semantic = state.semantic();
	const node = semantic.nodeAt(at.start);
	const [root, ...keys] = splitStaticGraphPath(target);
	if (!node || !root) return 'unknown';
	return stateValueShape(
		semantic,
		root,
		semantic.scopeOf(node),
		keys.map((key) => (/^\d+$/.test(key) ? { element: true as const, at: Number(key) } : { property: key })),
	);
}

function isMapOrSetPath(target: string, state: WalkState): boolean {
	const segments = splitStaticGraphPath(target);
	if (segments.length !== 1) return false;
	const binding = graphBindingMap(state.graph, state.currentSharedDefinitionId ?? null).get(
		segments[0]!,
	);
	const initializer = binding?.initializerSource?.trim() ?? '';
	return /^new\s+(Map|Set|WeakMap|WeakSet)\b/.test(initializer);
}
