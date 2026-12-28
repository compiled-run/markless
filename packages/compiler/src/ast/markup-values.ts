import type { Expression, Node } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';

/**
 * Takes `as`, `satisfies`, `!`, type arguments and parentheses off a whole value written in markup: text, an
 * attribute, prop or spread, the condition of an `@if`, what an `@switch` compares, and the list and key of an `@for`.
 * They change nothing as the page runs, so `{count as number}` is `{count}` for every pass after the parse.
 */
export function takeOffTypes(node: Node): void {
	switch (node.type) {
		case 'JSXExpressionContainer':
			if (node.expression.type !== 'JSXEmptyExpression') node.expression = plainValue(node.expression);
			break;
		case 'JSXSpreadAttribute':
			node.argument = plainValue(node.argument);
			break;
		case 'JSXIfExpression':
			node.test = plainValue(node.test);
			break;
		case 'JSXSwitchExpression':
			node.discriminant = plainValue(node.discriminant);
			for (const switchCase of node.cases) if (switchCase.test) switchCase.test = plainValue(switchCase.test);
			break;
		case 'JSXForExpression':
			node.right = plainValue(node.right);
			if (node.key) node.key = plainValue(node.key);
			break;
	}
}

// `(a, b)` keeps its parentheses: without them its text is two arguments or two list items wherever it is copied.
export function plainValue(value: Expression): Expression;
export function plainValue(value: Node | undefined): Node | undefined;
export function plainValue(value: Node | undefined): Node | undefined {
	if (!value) return undefined;
	let current: Node = value;
	while (
		(is.Wrapper(current) && current.expression.type !== 'SequenceExpression') ||
		current.type === 'TSInstantiationExpression'
	)
		current = current.expression;
	return current;
}
