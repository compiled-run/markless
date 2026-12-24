// A shared() call is followed only through the name it is bound to, and its methods only from a handler.
import { asNodes, childNodes, getIdentifierName, type AnyNode } from '../../ast/nodes.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import { getComponentFunction } from '../../ast/tsrx.ts';
import { findSharedInstance, resolveSharedCall } from './collect-shared.ts';
import { sharedCallUnnamedDiagnostic, sharedMethodInMarkupDiagnostic } from './diagnostics.ts';
import type { WalkState } from './types.ts';

const FUNCTIONS = new Set(['ArrowFunctionExpression', 'FunctionExpression', 'FunctionDeclaration']);
const KEEPS_VALUE = new Set(['TSAsExpression', 'TSSatisfiesExpression', 'TSNonNullExpression']);
// A bound call, a helper's result, or a statement `collectUnboundSharedCall` already refused.
const NAMED_BY = new Set(['VariableDeclarator', 'ReturnStatement', 'ArrowFunctionExpression', 'ExpressionStatement']);

export function reportSharedCallSites(statements: ReadonlyArray<AnyNode>, state: WalkState): void {
	for (const statement of statements) {
		const component = getComponentFunction(statement);
		if (component) visit(component.node.body as AnyNode, component.node, component.name, 'body', state);
	}
}

function visit(
	node: AnyNode | undefined,
	parent: AnyNode,
	componentName: string,
	rendering: 'body' | 'markup' | null,
	state: WalkState,
): void {
	if (!node) return;
	const rendersHere = FUNCTIONS.has(node.type ?? '')
		? null
		: node.type === 'JSXExpressionContainer'
			? 'markup'
			: rendering;
	if (node.type === 'CallExpression') {
		if (!NAMED_BY.has(parent.type ?? '')) {
			const definition = resolveSharedCall(node, state)?.definition;
			if (definition)
				state.graph.diagnostics.push(
					sharedCallUnnamedDiagnostic(
						definition.name,
						expressionSource(node, state.source),
						sourceSpan(node, state.filename),
					),
				);
		}
		if (rendersHere) reportMethodWhileRendering(node, componentName, rendersHere, state);
	}
	const within = KEEPS_VALUE.has(node.type ?? '') ? parent : node;
	for (const child of childNodes(node)) visit(child, within, componentName, rendersHere, state);
}

function reportMethodWhileRendering(
	call: AnyNode,
	componentName: string,
	where: 'body' | 'markup',
	state: WalkState,
): void {
	const callee = call.callee as AnyNode | undefined;
	if (callee?.type !== 'MemberExpression' || callee.computed === true) return;
	const instance = getIdentifierName(callee.object as AnyNode | undefined);
	const method = getIdentifierName(callee.property as AnyNode | undefined);
	if (!instance || !method) return;
	const found = findSharedInstance(instance, state.graph, componentName);
	if (!found?.definition.returnProperties?.some(({ kind, name }) => kind === 'method' && name === method)) return;
	state.graph.diagnostics.push(
		sharedMethodInMarkupDiagnostic(
			instance,
			method,
			where,
			asNodes(call.arguments).length > 0,
			sourceSpan(call, state.filename),
		),
	);
}
