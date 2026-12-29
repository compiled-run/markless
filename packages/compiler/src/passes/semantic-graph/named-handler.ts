import type { Expression, Identifier, Node } from '@markless/yuku/yuku';
import { isFunctionNode, memberKey, unwrapTypeAssertion, type FunctionNode } from '../../ast/nodes.ts';
import { expressionSource } from '../../ast/source.ts';
import { resolvedSymbolAt } from './collect-expressions.ts';
import { callsSharedInstanceMethod } from './collect-shared.ts';
import { bindingDeclaredAt, declaredValue, type ModuleSemantics } from './shared-ast.ts';
import {
	firstDetachedSyncPolicyReference,
	hasSyncEventPolicyCandidate,
} from './collect-sync-policy.ts';
import type { WalkState } from './types.ts';

/** Why a handler named by a body local has no browser route, and the rewrite that has one. */
export type UnroutableHandler = { readonly why: string; readonly rewrite: string };

/** What a handler's name holds: a function of the component body or of the module, through `const` aliases, or a factory's returned function; null for any other name. */
export type NamedHandler =
	/** `moduleName` for a function of the module, whose body reads the module's names: the handler calls it, never copies it. */
	| { readonly kind: 'function'; readonly node: FunctionNode; readonly moduleName?: string }
	| { readonly kind: 'factory'; readonly returned: FunctionNode }
	| ({ readonly kind: 'unroutable' } & UnroutableHandler);

export function namedHandler(node: Node,state: WalkState, label: string): NamedHandler | null {
	return resolveNamed(node, state, label, new Set());
}

/** The handler that calls a function of the module, handing on what it is given. */
export function moduleHandlerCall(
	moduleName: string,
	handed: number,
): { readonly source: string; readonly parameters: string[] } {
	const parameters = Array.from({ length: handed }, (_, at) => `marklessArg${at}`);
	return { source: `(${parameters.join(', ')}) => ${moduleName}(${parameters.join(', ')})`, parameters };
}

/** The same for a method of a shared state named without a call, `onClick={cart.clear}`, also through a `const`; null for any other expression. */
export function sharedMethodCall(
	node: Node,
	handed: number,
	state: WalkState,
	seen = new Set<number>(),
): ReturnType<typeof moduleHandlerCall> | null {
	const named = unwrapTypeAssertion(node);
	if (named.type === 'Identifier') {
		const local = bodyLocal(named, state);
		if (!local?.init || local.writes > 1 || seen.has(local.start)) return null;
		return sharedMethodCall(local.init, handed, state, seen.add(local.start));
	}
	if (named.type !== 'MemberExpression') return null;
	const receiver = unwrapTypeAssertion(named.object);
	const method = memberKey(named);
	return receiver.type === 'Identifier' && method !== null && callsSharedInstanceMethod(receiver, method, state)
		? moduleHandlerCall(`${receiver.name}.${method}`, handed)
		: null;
}

function resolveNamed(
	node: Node,
	state: WalkState,
	label: string,
	seen: Set<number>,
): NamedHandler | null {
	if (node.type !== 'Identifier') return null;
	const { name } = node;
	const local = bodyLocal(node, state);
	if (!local) {
		const declared = moduleFunction(node, state);
		return declared && { kind: 'function', node: declared, moduleName: name };
	}
	if (seen.has(local.start)) return null;
	seen.add(local.start);
	if (local.writes > 1 && (!local.init || isFunctionNode(local.init)))
		return {
			kind: 'unroutable',
			why: `\`${name}\` is a \`let\` the component body reassigns, so the function it holds depends on statements that run only during the initial render; the browser has no single definition to rebuild it from.`,
			rewrite: `Declare each function as its own const and choose between them where the event runs: ${label}={(event) => (condition ? first(event) : second(event))}.`,
		};
	const init = local.init;
	if (!init || local.writes > 1) return null;
	if (isFunctionNode(init)) return { kind: 'function', node: init };
	if (init.type === 'Identifier') return resolveNamed(init, state, label, seen);
	if (init.type !== 'CallExpression') return null;

	const callee = unwrapTypeAssertion(init.callee);
	const calleeSource = expressionSource(callee, state.source);
	const factory = calledFunction(callee, state);
	const returned = factory && returnedFunction(factory);
	if (
		returned &&
		(hasSyncEventPolicyCandidate(returned) || firstDetachedSyncPolicyReference(returned))
	)
		return {
			kind: 'unroutable',
			why: `\`${name}\` cancels the event inside the function \`${calleeSource}(…)\` returns. The browser has to cancel before the handler's code loads, and it only finds that cancel in a handler written inline or declared as a const function.`,
			rewrite: `Declare the handler as a const arrow in the component body, \`const ${name} = (event) => { event.preventDefault(); … }\`, or write it inline: ${label}={(event) => { event.preventDefault(); … }}.`,
		};
	if (returned) return { kind: 'factory', returned };
	const rewrite = `Write \`${name}\` as a const arrow in the component body that does the work itself, \`const ${name} = (event) => { … }\`, and keep anything it must remember between events in state().`;
	return {
		kind: 'unroutable',
		why: factory
			? `\`${name}\` is what \`${calleeSource}(…)\` returns, and \`${calleeSource}\` does more than return a function. The browser rebuilds \`${name}\` from its definition each time the event runs, so that work would run again on every event.`
			: `\`${name}\` is what \`${calleeSource}(…)\` returns, and that function is not declared in this file, so the compiler cannot see the function it returns.`,
		rewrite,
	};
}

type BodyLocal = { readonly start: number; readonly writes: number; readonly init: Expression | FunctionNode | null };

function bodyLocal(node: Identifier, state: WalkState): BodyLocal | null {
	const bindingId = state.resolvedComponentLocalBindingsBySpan.get(`${node.start}:${node.end}`);
	const declaration = bindingId ? state.componentLocalBindings.get(bindingId)?.declaration : null;
	const start = declaration?.declarationSpan?.start;
	if (!declaration || typeof start !== 'number') return null;
	const semantic = state.semantic();
	const name = bindingDeclaredAt(semantic, start)?.declarations[0];
	return {
		start,
		writes: declaration.writeCount ?? 0,
		init: name ? declaredFunctionOrInit(name, semantic) : null,
	};
}

// The function a call names: a body local through its aliases, or a function declared at module scope in this file.
function calledFunction(callee: Node, state: WalkState): FunctionNode | null {
	const named = resolveNamed(callee, state, '', new Set());
	return named?.kind === 'function' ? named.node : null;
}

// The function a name of this file's module holds, through `const` aliases: one that is assigned again has no single definition.
function moduleFunction(node: Node, state: WalkState, seen = new Set<number>()): FunctionNode | null {
	if (node.type !== 'Identifier') return null;
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, node.start);
	const binding = symbolId === null ? null : semantic.bindings[symbolId];
	if (!binding || binding.scope.kind !== 'module' || binding.declarations.length !== 1)
		return null;
	const declared = binding.declarations[0]!;
	if (seen.has(declared.start)) return null;
	seen.add(declared.start);
	const init = declaredFunctionOrInit(declared, semantic, true);
	if (!init) return null;
	return isFunctionNode(init) ? init : moduleFunction(init, state, seen);
}

function declaredFunctionOrInit(
	name: Node,
	semantic: ModuleSemantics,
	constOnly = false,
): Expression | FunctionNode | null {
	const declarator = semantic.parentOf(name);
	const list = declarator && semantic.parentOf(declarator);
	if (constOnly && list?.type === 'VariableDeclaration' && list.kind !== 'const') return null;
	return unwrapTypeAssertion(declaredValue(name, semantic));
}

// A factory whose only work is returning a function: rebuilding it per event cannot lose state it kept.
function returnedFunction(factory: FunctionNode): FunctionNode | null {
	if (factory.async || factory.generator) return null;
	let returned: Node | null = factory.body;
	if (returned?.type === 'BlockStatement') {
		const [only, ...others] = returned.body;
		if (only?.type !== 'ReturnStatement' || others.length > 0) return null;
		returned = only.argument;
	}
	const value = unwrapTypeAssertion(returned);
	return isFunctionNode(value) ? value : null;
}
