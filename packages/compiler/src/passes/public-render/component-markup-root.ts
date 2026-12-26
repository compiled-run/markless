import type { Node, NodeType } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { childNodes, type FunctionNode } from '../../ast/nodes.ts';
import { codeBlockOf } from '../../ast/tsrx.ts';
import { implicitFragmentRoot } from './template.ts';

const MARKUP_ROOTS = [
	'JSXElement',
	'JSXFragment',
	'JSXIfExpression',
	'JSXSwitchExpression',
	'JSXForExpression',
	'JSXTryExpression',
] as const satisfies readonly NodeType[];

// The one markup root per component: markup collection, scope-class minting,
// and style shipping must all agree on it or a component's CSS goes nowhere.
export function componentMarkupRoot(component: FunctionNode): Node | null {
	const implicit = implicitFragmentRoot(component);
	if (implicit) return implicit;
	const block = codeBlockOf(component);
	for (const node of block ? childNodes(block) : []) {
		if (is.oneOf(node, MARKUP_ROOTS)) return node;
		if (node.type === 'ReturnStatement' && node.argument) return node.argument;
	}
	return null;
}
