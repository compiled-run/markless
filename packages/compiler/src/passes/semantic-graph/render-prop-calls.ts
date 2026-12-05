import { asNodes, getIdentifierName, type AnyNode } from '../../ast/nodes.ts';
import { sourceSpan } from '../../ast/source.ts';
import { getComponentFunction } from '../../ast/tsrx.ts';
import type { SemanticGraphDiagnostic } from '../../artifacts.ts';
import { EVERY_PROP, propBindings } from './handler-props.ts';
import type { WalkState } from './types.ts';

/**
 * A component that calls a prop while it renders. The server renders from render
 * data, which holds a prop as the plain value the caller passed and never the
 * caller's function, so the call throws and the page renders nothing. A call
 * inside a function the component defines (a handler, a callback it hands on)
 * runs later, where callback props are carried as symbols, and is left alone.
 */
export function collectRenderPropCallDiagnostics(state: WalkState): SemanticGraphDiagnostic[] {
	const semantic = state.semantic();
	const diagnostics: SemanticGraphDiagnostic[] = [];
	for (const statement of asNodes(semantic.program.body as unknown)) {
		const component = getComponentFunction(statement);
		if (!component) continue;
		for (const [bindingId, prop] of propBindings(component.node, semantic)) {
			for (const reference of semantic.bindings[bindingId]?.references ?? []) {
				if (reference.isWrite || reference.inTypePosition) continue;
				const called = calledProp(
					reference.node as unknown as AnyNode,
					wholeProps(bindingId, component.node, semantic)
						? EVERY_PROP
						: prop === EVERY_PROP
							? reference.name
							: prop,
					semantic,
				);
				if (!called || !rendersAt(called.call, component.node, state)) continue;
				diagnostics.push(
					renderPropCallDiagnostic({
						componentName: component.name,
						local: reference.name,
						prop: called.prop,
						call: called.call,
						filename: state.filename,
					}),
				);
			}
		}
	}
	return diagnostics;
}

type Semantics = ReturnType<WalkState['semantic']>;

// `isPicked(ink)` calls the prop a local holds; `props.isPicked(ink)` calls one member of the props object.
function calledProp(
	reference: AnyNode,
	prop: string,
	semantic: Semantics,
): { readonly call: AnyNode; readonly prop: string } | null {
	const callee = grouped(reference, semantic);
	if (prop !== EVERY_PROP) {
		const call = semantic.parentOf(callee as never) as unknown as AnyNode | null;
		return call?.type === 'CallExpression' && call.callee === callee ? { call, prop } : null;
	}
	const parent = semantic.parentOf(callee as never) as unknown as AnyNode | null;
	if (parent?.type !== 'MemberExpression' || parent.object !== callee) return null;
	const member = memberName(parent);
	// `props.hasOwnProperty('label')` is the object's own method, not a prop.
	if (!member || member in Object.prototype) return null;
	const memberCallee = grouped(parent, semantic);
	const call = semantic.parentOf(memberCallee as never) as unknown as AnyNode | null;
	return call?.type === 'CallExpression' && call.callee === memberCallee
		? { call, prop: member }
		: null;
}

// `(isPicked)` and `isPicked!` are still `isPicked`: the outermost wrapper that only groups or retypes it.
function grouped(node: AnyNode, semantic: Semantics): AnyNode {
	let current = node;
	for (;;) {
		const parent = semantic.parentOf(current as never) as unknown as AnyNode | null;
		if (
			!parent ||
			!(
				parent.type === 'ParenthesizedExpression' ||
				parent.type === 'TSNonNullExpression' ||
				parent.type === 'TSAsExpression' ||
				parent.type === 'TSSatisfiesExpression'
			) ||
			parent.expression !== current
		)
			return current;
		current = parent;
	}
}

// `props.isPicked` and `props['isPicked']` name the same prop; a key worked out at run time names none.
function memberName(member: AnyNode): string | null {
	const property = member.property as AnyNode | undefined;
	if (member.computed !== true) return getIdentifierName(property);
	return property?.type === 'Literal' && typeof property.value === 'string'
		? property.value
		: null;
}

// The local is the props object itself, `props` or `...rest`, not one prop a destructure names.
function wholeProps(bindingId: number, component: AnyNode, semantic: Semantics): boolean {
	const declared = semantic.bindings[bindingId]?.declarations[0];
	let parent = declared ? (semantic.parentOf(declared) as unknown as AnyNode | null) : null;
	if (parent?.type === 'AssignmentPattern')
		parent = semantic.parentOf(parent as never) as unknown as AnyNode | null;
	return parent === component || parent?.type === 'RestElement';
}

// The call runs while the component renders: nothing stands between them but
// a computed() derive, which the render evaluates, or a function called where it
// is written, never a handler or a callback the component hands on.
function rendersAt(call: AnyNode, component: AnyNode, state: WalkState): boolean {
	const semantic = state.semantic();
	for (const ancestor of semantic.ancestors(call as never) as Iterable<unknown>) {
		const node = ancestor as AnyNode;
		if (node === component) return true;
		if (
			(node.type === 'ArrowFunctionExpression' ||
				node.type === 'FunctionExpression' ||
				node.type === 'FunctionDeclaration') &&
			!isComputedDerive(node, state) &&
			!calledInPlace(node, semantic)
		)
			return false;
	}
	return false;
}

// `(() => isPicked(label))()`: a function called where it is written runs right there.
function calledInPlace(fn: AnyNode, semantic: Semantics): boolean {
	const callee = grouped(fn, semantic);
	const call = semantic.parentOf(callee as never) as unknown as AnyNode | null;
	return call?.type === 'CallExpression' && call.callee === callee;
}

// `computed(() => ...)`, with `computed` the framework's own import.
function isComputedDerive(fn: AnyNode, state: WalkState): boolean {
	const semantic = state.semantic();
	const call = semantic.parentOf(fn as never) as unknown as AnyNode | null;
	if (call?.type !== 'CallExpression' || asNodes(call.arguments)[0] !== fn) return false;
	const callee = call.callee as AnyNode;
	const name = callee.type === 'Identifier' ? getIdentifierName(callee) : null;
	if (!name || state.frameworkApiImports.get(name) !== 'computed') return false;
	const declared = semantic.referenceOf(callee as never)?.binding?.declarations[0];
	return (
		!!declared &&
		(semantic.parentOf(declared) as unknown as AnyNode | null)?.type === 'ImportSpecifier'
	);
}

function renderPropCallDiagnostic(input: {
	readonly componentName: string;
	readonly local: string;
	readonly prop: string;
	readonly call: AnyNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	const callee =
		input.local === input.prop
			? `\`${input.prop}\``
			: `\`${input.prop}\` (through \`${input.local}\`)`;
	return {
		code: 'MARKLESS_COMPONENT_PROP_CALLED_IN_RENDER',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A component calls a function prop while it renders',
		message: `\`${input.componentName}\` calls its prop ${callee} while it renders. A component receives each prop as the plain value its caller passed, never the caller's function, so the call fails when the page renders and the page shows nothing.`,
		why: 'The server renders a component from render data, which holds strings, numbers, booleans and data, not functions. A function prop is carried only as a handler the browser runs later, so it can be called from an event handler or a function the component hands on, not from markup, an @if or @for, or the component body.',
		primarySpan: sourceSpan(input.call, input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message: `Read the value here instead of calling a function for it. State that several components use can live in shared(), which any component reads directly, for example \`{basket.inks.includes(ink) ? 'In basket' : ''}\` inside the row. Or have the caller work the value out with computed() and pass the result as a prop. Calling \`${input.prop}\` from an event handler, as \`onClick={() => ${input.prop}(...)}\`, stays allowed.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_COMPONENT_PROP_CALLED_IN_RENDER',
	};
}
