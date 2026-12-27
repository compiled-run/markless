import type { ClassDeclaration, ClassExpression, NewExpression, Node } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import {
	asNodes,
	childNodes,
	getIdentifierName,
	isFunctionNode,
	memberKey,
	staticKey,
	unwrapTypeAssertion,
} from '../../ast/nodes.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import type { SemanticGraphBinding, SemanticStateClassInstance } from '../../artifacts.ts';
import {
	importedExport,
	importedExportFacts,
	isMutatingCollectionMethod,
	resolvedSymbolAt,
} from './collect-expressions.ts';
import { isClassInstanceValue } from './collect-state.ts';
import { rowItemRead } from './row-item-read.ts';
import { bindingDeclaredAt, declaredClass, soleDefinition, type ModuleBinding, type ModuleSemantics } from './shared-ast.ts';
import type { AssignedClassInstance, ImportedExport, WalkState } from './types.ts';

export type ClassNode = ClassDeclaration | ClassExpression;

/** The class instances a state() initializer spells: the whole value, root array elements, and object fields. */
export function stateClassInstances(
	initial: Node | undefined,
	state: WalkState,
): SemanticStateClassInstance[] {
	return initial ? instancesIn(initial, state).map(({ instance }) => instance) : [];
}

type FoundInstance = {
	readonly instance: SemanticStateClassInstance;
	readonly value: NewExpression;
};

function instancesIn(
	spelled: Node,
	state: WalkState,
	at: ReadonlyArray<string> = [],
): FoundInstance[] {
	const found: FoundInstance[] = [];
	const visit = (node: Node, path: ReadonlyArray<string>, element: boolean) => {
		const value = constantInitializer(unwrapTypeAssertion(node), state);
		if (value.type === 'NewExpression' && isClassInstanceValue(value, state.semantic)) {
			found.push({
				value,
				instance: {
					path,
					...(element ? { element: true as const } : {}),
					constructorName: constructorName(value, state),
					source: expressionSource(value, state.source),
					sourceSpan: sourceSpan(value, state.filename),
				},
			});
			return;
		}
		if (value.type === 'ArrayExpression' && !element) {
			for (const item of asNodes(value.elements)) {
				if (item.type !== 'SpreadElement') visit(item, path, true);
			}
			return;
		}
		if (value.type !== 'ObjectExpression' || element) return;
		for (const property of value.properties) {
			if (property.type !== 'Property') continue;
			const key = staticKey(property.key, property.computed);
			if (key !== null) visit(property.value, [...path, key], false);
		}
	};
	visit(spelled, at, false);
	return found;
}

/** The state binding and class instance a receiver names: a state path, or the item of a row over a state array. */
export function stateClassInstanceAt(
	receiver: Node,
	state: WalkState,
): { readonly binding: SemanticGraphBinding; readonly instance: SemanticStateClassInstance } | null {
	return instanceAt(receiver, state, (binding) => binding.classInstances);
}

/**
 * The instance a handler put in state, when calling `method` on it cannot work: the method changes it through `this`,
 * or is named like a collection's and so is written as a change to one.
 */
export function assignedInstanceMethodCall(
	receiver: Node,
	method: string | null,
	state: WalkState,
): { readonly binding: SemanticGraphBinding; readonly instance: SemanticStateClassInstance } | null {
	if (method === null) return null;
	return instanceAt(receiver, state, (binding) =>
		state.assignedClassInstances
			.get(binding.id)
			?.filter(
				({ declaration }) =>
					isMutatingCollectionMethod(method) ||
					(declaration?.type === 'ImportedExport'
						? importedMethodChangesInstance(declaration, method, state)
						: declaration !== null && methodChangesInstance(declaration, method, state.semantic())),
			),
	);
}

function importedMethodChangesInstance(
	declaration: ImportedExport,
	method: string,
	state: WalkState,
): boolean {
	const facts = importedExportFacts(declaration, state);
	return !!facts && 'changingMethods' in facts && facts.changingMethods?.includes(method) === true;
}

type InstancesOf<Instance> = (binding: SemanticGraphBinding) => ReadonlyArray<Instance> | undefined;

function instanceAt<Instance extends SemanticStateClassInstance>(
	receiver: Node,
	state: WalkState,
	instancesOf: InstancesOf<Instance>,
): { readonly binding: SemanticGraphBinding; readonly instance: Instance } | null {
	const held = stateClassValueAt(receiver, state, instancesOf);
	if (!held || held.member.length > 0) return null;
	const instance = instancesOf(held.binding)?.find(
		(candidate) => (candidate.element === true) === held.row && samePath(candidate.path, held.path),
	);
	return instance ? { binding: held.binding, instance } : null;
}

/**
 * The state binding an expression reads, with its path, when that binding holds a class instance.
 * The receiver is resolved through the analyzer's scopes, so a parameter that shadows the state
 * name is not the state. `row` marks the item of a `@for` over the binding's array at `path`;
 * `member` is what the expression reads below the value at `path` (or below the row item).
 */
export function stateClassValueAt(
	expression: Node,
	state: WalkState,
	instancesOf: InstancesOf<SemanticStateClassInstance> = (binding) => binding.classInstances,
): {
	readonly binding: SemanticGraphBinding;
	readonly path: ReadonlyArray<string>;
	readonly row: boolean;
	readonly member: ReadonlyArray<string>;
} | null {
	if (state.stateClassBindings.size === 0) return null;
	const value = unwrapTypeAssertion(expression);
	if (value.type !== 'Identifier' && value.type !== 'MemberExpression') return null;
	const row = rowItemRead(value, state);
	if (row) {
		if (row.index) return null;
		const repeat = state.graph.keyedRepeats.find((candidate) => candidate.id === row.repeatId);
		const binding = stateBindingWithId(repeat?.collectionGraphNodeId, state);
		if (!binding || !instancesOf(binding)) return null;
		return { binding, path: repeat?.collectionPath ?? [], row: true, member: row.path };
	}
	const path: string[] = [];
	let root: Node = value;
	while (root.type === 'MemberExpression') {
		if (root.computed) return null;
		const property = getIdentifierName(root.property);
		if (!property) return null;
		path.unshift(property);
		root = root.object;
	}
	if (root.type !== 'Identifier') return null;
	const symbol = resolvedSymbolAt(state.semantic(), root.start);
	const bindingId = symbol === null ? undefined : state.stateClassBindings.get(symbol);
	const binding = stateBindingWithId(bindingId, state);
	if (!binding) return null;
	const at = instancesOf(binding)?.find(
		(candidate) => !candidate.element && samePath(candidate.path, path.slice(0, candidate.path.length)),
	)?.path.length;
	return at === undefined
		? { binding, path, row: false, member: [] }
		: { binding, path: path.slice(0, at), row: false, member: path.slice(at) };
}

/** Records the analyzer symbol a state() declaration binds, when its initializer holds a class instance. */
export function rememberStateClassBinding(
	declared: Node,
	binding: SemanticGraphBinding,
	state: WalkState,
): void {
	if (!binding.classInstances) return;
	const symbol = bindingDeclaredAt(state.semantic(), declared.start);
	if (symbol) state.stateClassBindings.set(symbol.id, binding.id);
}

/** Records every class instance the module writes to a state() declaration, wherever the write stands. */
export function rememberAssignedClassInstances(
	declared: Node,
	binding: SemanticGraphBinding,
	state: WalkState,
): void {
	const semantic = state.semantic();
	const symbol = bindingDeclaredAt(semantic, declared.start);
	if (!symbol) return;
	const assigned = symbol.references.flatMap((reference) =>
		writtenInstances(reference.node, state).map(({ instance, value }) => ({
			...instance,
			declaration: instanceClass(value, state),
		})),
	);
	if (assigned.length === 0) return;
	state.assignedClassInstances.set(binding.id, assigned);
	state.stateClassBindings.set(symbol.id, binding.id);
}

// The instances one use of a state name writes: `cart = new Cart()`, `box.cart = new Cart()`, `carts.push(new Cart())`.
function writtenInstances(name: Node, state: WalkState): FoundInstance[] {
	const semantic = state.semantic();
	const path: string[] = [];
	let target = outsideWrappers(name, semantic);
	for (;;) {
		const parent = semantic.parentOf(target);
		if (parent?.type === 'AssignmentExpression' && parent.left === target)
			return instancesIn(parent.right, state, path);
		if (parent?.type !== 'MemberExpression' || parent.object !== target) return [];
		const key = memberKey(parent);
		if (key === null) return [];
		const outer = outsideWrappers(parent, semantic);
		const call = semantic.parentOf(outer);
		if (call?.type === 'CallExpression' && call.callee === outer)
			return key === 'push' || key === 'unshift'
				? call.arguments.flatMap((argument) =>
						instancesIn(argument, state, path).flatMap(({ instance, value }) =>
							samePath(instance.path, path) && !instance.element
								? [{ value, instance: { ...instance, element: true as const } }]
								: [],
						),
					)
				: [];
		path.push(key);
		target = outer;
	}
}

function outsideWrappers(node: Node, semantic: ModuleSemantics): Node {
	let outer = node;
	for (;;) {
		const parent = semantic.parentOf(outer);
		if (!parent || !(is.Wrapper(parent) || parent.type === 'ChainExpression')) return outer;
		outer = parent;
	}
}

// The class `new X()` names, or the export it is imported as.
function instanceClass({ callee }: NewExpression, state: WalkState): AssignedClassInstance['declaration'] {
	const semantic = state.semantic();
	const binding = callee.type === 'Identifier' ? semantic.referenceOf(callee)?.binding : null;
	return (binding && classOfBinding(binding, semantic)) ?? importedExport(callee, state);
}

/** The class a name of its own module stands for. */
export function classOfBinding(binding: ModuleBinding, semantic: ModuleSemantics): ClassNode | null {
	const definition = declaredClass(binding, semantic) ?? soleDefinition(binding, semantic);
	return definition?.type === 'ClassDeclaration' || definition?.type === 'ClassExpression'
		? definition
		: null;
}

/** The methods of a class, and of the classes it extends in the same module, that change their instance. */
export function changingMethods(declaration: ClassNode, semantic: ModuleSemantics): string[] {
	const names = new Set<string>();
	const classes = new Set<ClassNode>();
	for (let at: ClassNode | null = declaration; at && !classes.has(at); at = parentClass(at, semantic)) {
		classes.add(at);
		for (const entry of at.body.body)
			if (
				(entry.type === 'MethodDefinition' && entry.kind !== 'constructor') ||
				entry.type === 'PropertyDefinition'
			) {
				const name = staticKey(entry.key, entry.computed);
				if (name !== null) names.add(name);
			}
	}
	return [...names].filter((name) => methodChangesInstance(declaration, name, semantic));
}

function parentClass({ superClass }: ClassNode, semantic: ModuleSemantics): ClassNode | null {
	const inherited =
		superClass?.type === 'Identifier' ? semantic.referenceOf(superClass)?.binding : undefined;
	return inherited ? declaredClass(inherited, semantic) : null;
}

// Whether a method of a class writes below `this`, itself or through another method it calls.
function methodChangesInstance(
	declaration: ClassNode,
	name: string,
	semantic: ModuleSemantics,
	seen: Set<Node> = new Set(),
): boolean {
	const member = declaration.body.body.find(
		(entry) =>
			(entry.type === 'MethodDefinition' || entry.type === 'PropertyDefinition') &&
			!entry.static &&
			staticKey(entry.key, entry.computed) === name,
	);
	const method =
		member?.type === 'MethodDefinition' || member?.type === 'PropertyDefinition' ? member.value : null;
	if (!isFunctionNode(method)) {
		const parent = parentClass(declaration, semantic);
		return !!parent && parent !== declaration && methodChangesInstance(parent, name, semantic, seen);
	}
	if (seen.has(method)) return false;
	seen.add(method);
	const changes = (node: Node): boolean => {
		if (node.type === 'ThisExpression') return changesThrough(node);
		// Only an arrow keeps the method's `this`.
		if (node.type === 'FunctionDeclaration' || node.type === 'FunctionExpression' || is.Class(node))
			return false;
		return childNodes(node).some(changes);
	};
	const changesThrough = (self: Node): boolean => {
		let target = outsideWrappers(self, semantic);
		for (let depth = 0; ; depth += 1) {
			const parent = semantic.parentOf(target);
			if (parent?.type === 'AssignmentExpression') return parent.left === target;
			if (parent?.type === 'UpdateExpression') return true;
			if (parent?.type === 'UnaryExpression') return parent.operator === 'delete';
			if (parent?.type !== 'MemberExpression' || parent.object !== target) return false;
			const outer = outsideWrappers(parent, semantic);
			const call = semantic.parentOf(outer);
			if (call?.type === 'CallExpression' && call.callee === outer) {
				const called = memberKey(parent);
				if (called === null) return false;
				return depth === 0
					? methodChangesInstance(declaration, called, semantic, seen)
					: isMutatingCollectionMethod(called);
			}
			target = outer;
		}
	};
	return [...method.params, ...(method.body ? [method.body] : [])].some(changes);
}

// `const inst = new Cart(); state(inst)`: a name declared once and never reassigned stands for its initializer.
function constantInitializer(node: Node, state: WalkState): Node {
	if (node.type !== 'Identifier') return node;
	const semantic = state.semantic();
	const symbol = resolvedSymbolAt(semantic, node.start);
	const binding = symbol === null ? undefined : semantic.bindings[symbol];
	if (!binding || binding.declarations.length !== 1) return node;
	if (binding.references.some((reference) => reference.isWrite)) return node;
	const declarator = semantic.parentOf(binding.declarations[0]!);
	if (declarator?.type !== 'VariableDeclarator' || declarator.id !== binding.declarations[0]) return node;
	const init = unwrapTypeAssertion(declarator.init);
	return init?.type === 'NewExpression' ? init : node;
}

function stateBindingWithId(
	id: string | undefined,
	state: WalkState,
): SemanticGraphBinding | undefined {
	if (id === undefined) return undefined;
	return state.graph.graphBindings.find(
		(binding) => binding.id === id && binding.kind === 'state',
	);
}

function samePath(left: ReadonlyArray<string>, right: ReadonlyArray<string>): boolean {
	return left.length === right.length && left.every((segment, index) => segment === right[index]);
}

function constructorName({ callee }: NewExpression, state: WalkState): string {
	return getIdentifierName(callee) ?? expressionSource(callee, state.source);
}
