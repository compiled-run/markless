// A shared() call is followed only through the name it is bound to, and its methods only from a handler.
import type { CallExpression, Node } from '@markless/yuku/yuku';
import { childNodes, getIdentifierName, isFunctionNode } from '../../ast/nodes.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import { getComponentFunction, getElementAttributes } from '../../ast/tsrx.ts';
import { findSharedInstance, resolveSharedCall } from './collect-shared.ts';
import { sharedCallUnnamedDiagnostic, sharedMethodInMarkupDiagnostic } from './diagnostics.ts';
import { methodWritesState } from './method-writes.ts';
import type { WalkState } from './types.ts';

const KEEPS_VALUE: ReadonlySet<Node['type']> = new Set(['TSAsExpression', 'TSSatisfiesExpression', 'TSNonNullExpression']);
// A bound call, a helper's result, or a statement `collectUnboundSharedCall` already refused.
const NAMED_BY: ReadonlySet<Node['type']> = new Set(['VariableDeclarator', 'ReturnStatement', 'ArrowFunctionExpression', 'ExpressionStatement']);

export function reportSharedCallSites(statements: ReadonlyArray<Node>, state: WalkState): void {
	for (const statement of statements) {
		const component = getComponentFunction(statement);
		if (component) visit(component.node.body, component.node, component.name, 'body', state);
	}
}

function visit(
	node: Node | null | undefined,
	parent: Node,
	componentName: string,
	rendering: 'body' | 'markup' | null,
	state: WalkState,
): void {
	if (!node) return;
	const rendersHere = isFunctionNode(node)
		? null
		: node.type === 'JSXExpressionContainer'
			? 'markup'
			: rendering;
	if (node.type === 'CallExpression') {
		if (!NAMED_BY.has(parent.type)) {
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
		if (rendersHere) reportMethodWhileRendering(node, parent, componentName, rendersHere, state);
	}
	const within = KEEPS_VALUE.has(node.type) ? parent : node;
	for (const child of childNodes(node)) visit(child, within, componentName, rendersHere, state);
	if ('openingElement' in node)
		for (const attribute of getElementAttributes(node))
			visit(attribute.type === 'JSXSpreadAttribute' ? attribute.argument : attribute.value, attribute, componentName, 'markup', state);
}

function reportMethodWhileRendering(
	call: CallExpression,
	parent: Node,
	componentName: string,
	where: 'body' | 'markup',
	state: WalkState,
): void {
	const { callee } = call;
	if (callee.type !== 'MemberExpression' || callee.computed) return;
	const instance = getIdentifierName(callee.object);
	const method = getIdentifierName(callee.property);
	if (!instance || !method) return;
	const found = findSharedInstance(instance, state.graph, componentName);
	const called = found?.definition.returnProperties?.find(({ kind, name }) => kind === 'method' && name === method);
	if (called?.kind !== 'method') return;
	const action = parent.type === 'ExpressionStatement' || methodWritesState(called);
	state.graph.diagnostics.push(
		sharedMethodInMarkupDiagnostic(
			instance,
			method,
			where,
			action ? { runs: expressionSource(call, state.source) } : { takesValues: call.arguments.length > 0 },
			sourceSpan(call, state.filename),
		),
	);
}
