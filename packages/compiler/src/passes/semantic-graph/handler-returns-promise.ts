import type { Node, NodeType } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { isFunctionNode, returnedExpressions } from '../../ast/nodes.ts';

// Expressions whose value is never a promise, whatever their operands are.
const NEVER_PROMISE = [
	'Literal',
	'TemplateLiteral',
	'UpdateExpression',
	'UnaryExpression',
	'BinaryExpression',
	'ObjectExpression',
	'ArrayExpression',
	'ArrowFunctionExpression',
	'FunctionExpression',
	'AssignmentExpression',
] as const satisfies readonly NodeType[];

const WRAPPERS = [
	'ParenthesizedExpression',
	'TSAsExpression',
	'TSSatisfiesExpression',
	'TSNonNullExpression',
] as const satisfies readonly NodeType[];

/** Whether a handler can hand a promise back: an async function, or one that returns a value that may be one. A promise it starts and does not return is not its result. */
export const handlerMayReturnPromise = (node: Node | undefined): boolean =>
	isFunctionNode(node) && (node.async || returnedExpressions(node).some(mayBePromise));

function mayBePromise(expression: Node): boolean {
	if (is.oneOf(expression, WRAPPERS)) return mayBePromise(expression.expression);
	return !is.oneOf(expression, NEVER_PROMISE);
}
