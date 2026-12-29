import type { CallExpression, Node } from '@markless/yuku/yuku';
import { isFunctionNode, staticKey, type FunctionNode } from '../../ast/nodes.ts';
import { sourceSpan } from '../../ast/source.ts';
import { getComponentFunction } from '../../ast/tsrx.ts';
import type { SemanticGraphDiagnostic } from '../../artifacts.ts';
import { EVERY_PROP, propBindings } from './handler-props.ts';
import { usedAs, type ModuleSemantics } from './shared-ast.ts';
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
	for (const statement of semantic.program.body) {
		const component = getComponentFunction(statement);
		if (!component) continue;
		for (const { local, prop, call } of renderPropCalls(component.node, state)) {
			diagnostics.push(
				renderPropCallDiagnostic({
					componentName: component.name,
					local,
					prop,
					call,
					filename: state.filename,
				}),
			);
		}
	}
	return diagnostics;
}

/** The calls of a prop a component makes while it renders, which the build refuses. */
export const renderPropCalls = (component: FunctionNode, state: WalkState) =>
	propCalls(component, state.semantic()).filter(({ call }) => rendersAt(call, component, state));

/** Every call of a prop in a component, with the name it is called through. */
export function propCalls(
	component: FunctionNode,
	semantic: ModuleSemantics,
): ReadonlyArray<{ readonly local: string; readonly prop: string; readonly call: CallExpression }> {
	return propReads(component, semantic).flatMap(({ local, prop, read }) => {
		const call = callOf(read, semantic);
		return call ? [{ local, prop, call }] : [];
	});
}

/** The props a component's body reads while it renders without calling them: `const has = Boolean(onPick)`. */
export function bodyPropReads(component: FunctionNode, semantic: ModuleSemantics): ReadonlyArray<string> {
	return propReads(component, semantic).flatMap(({ prop, read }) => {
		if (callOf(read, semantic)) return [];
		for (const node of semantic.ancestors(read)) {
			if (node.type === 'VariableDeclarator') return [prop];
			if (isFunctionNode(node)) return [];
		}
		return [];
	});
}

function propReads(
	component: FunctionNode,
	semantic: ModuleSemantics,
): ReadonlyArray<{ readonly local: string; readonly prop: string; readonly read: Node }> {
	return [...propBindings(component, semantic)].flatMap(([bindingId, prop]) =>
		(semantic.bindings[bindingId]?.references ?? []).flatMap((reference) => {
			if (reference.isWrite || reference.inTypePosition) return [];
			const read = readProp(
				reference.node,
				wholeProps(bindingId, component, semantic)
					? EVERY_PROP
					: prop === EVERY_PROP
						? reference.name
						: prop,
				semantic,
			);
			return read ? [{ local: reference.name, ...read }] : [];
		}),
	);
}

// `isPicked` reads the prop a local holds; `props.isPicked` reads one member of the props object.
function readProp(
	reference: Node,
	prop: string,
	semantic: ModuleSemantics,
): { readonly read: Node; readonly prop: string } | null {
	if (prop !== EVERY_PROP) return { read: reference, prop };
	const { value, parent } = usedAs(semantic, reference);
	if (parent?.type !== 'MemberExpression' || parent.object !== value) return null;
	const member = staticKey(parent.property, parent.computed);
	// `props.hasOwnProperty('label')` is the object's own method, not a prop.
	return member && !(member in Object.prototype) ? { read: parent, prop: member } : null;
}

// The call whose callee a node is: `(isPicked)` and `isPicked!` are still `isPicked`.
function callOf(callee: Node, semantic: ModuleSemantics): CallExpression | null {
	const { value, parent } = usedAs(semantic, callee);
	return parent?.type === 'CallExpression' && parent.callee === value ? parent : null;
}

// The local is the props object itself, `props` or `...rest`, not one prop a destructure names.
function wholeProps(bindingId: number, component: FunctionNode, semantic: ModuleSemantics): boolean {
	const declared = semantic.bindings[bindingId]?.declarations[0];
	let parent = declared ? semantic.parentOf(declared) : null;
	if (parent?.type === 'AssignmentPattern') parent = semantic.parentOf(parent);
	return parent === component || parent?.type === 'RestElement';
}

// The call runs while the component renders: nothing stands between them but
// a computed() derive, which the render evaluates, or a function called where it
// is written, never a handler or a callback the component hands on.
function rendersAt(call: CallExpression, component: FunctionNode, state: WalkState): boolean {
	const semantic = state.semantic();
	for (const node of semantic.ancestors(call)) {
		if (node === component) return true;
		if (isFunctionNode(node) && !isComputedDerive(node, state) && !callOf(node, semantic))
			return false;
	}
	return false;
}

// `computed(() => ...)`, with `computed` the framework's own import.
function isComputedDerive(fn: FunctionNode, state: WalkState): boolean {
	const semantic = state.semantic();
	const call = semantic.parentOf(fn);
	if (call?.type !== 'CallExpression' || call.arguments[0] !== fn) return false;
	const { callee } = call;
	if (callee.type !== 'Identifier' || state.frameworkApiImports.get(callee.name) !== 'computed')
		return false;
	const declared = semantic.referenceOf(callee)?.binding?.declarations[0];
	return !!declared && semantic.parentOf(declared)?.type === 'ImportSpecifier';
}

function renderPropCallDiagnostic(input: {
	readonly componentName: string;
	readonly local: string;
	readonly prop: string;
	readonly call: CallExpression;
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
