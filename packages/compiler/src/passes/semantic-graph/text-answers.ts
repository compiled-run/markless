import type { Node } from '@markless/yuku/yuku';
import type { SourceSpan } from '../../artifacts.ts';
import { isFunctionNode, memberKey, returnedExpressions, staticKey, unwrapTypeAssertion } from '../../ast/nodes.ts';
import { soleDefinition, type ModuleSemantics } from './shared-ast.ts';

// Only a string has these, and each answers with one.
const TEXT_METHODS: ReadonlySet<string> = new Set([
	'charAt',
	'normalize',
	'padEnd',
	'padStart',
	'repeat',
	'replace',
	'replaceAll',
	'substring',
	'toLocaleLowerCase',
	'toLocaleUpperCase',
	'toLowerCase',
	'toUpperCase',
	'trim',
	'trimEnd',
	'trimStart',
]);
// A list has these too, and then they answer with a list.
const TEXT_METHODS_OF_TEXT: ReadonlySet<string> = new Set(['concat', 'slice']);

/** The outermost expression written at `span`. */
export function expressionAt(semantic: ModuleSemantics, { start, end }: SourceSpan): Node | undefined {
	let node: Node | null = semantic.nodeAt(start);
	while (node && (node.start !== start || node.end < end)) node = semantic.parentOf(node);
	return node && node.end === end ? node : undefined;
}

/** Whether an expression always gives text. `isTextState` answers for a name, or a path from one, that reads graph state. */
export function answersText(semantic: ModuleSemantics, expression: Node | undefined, isTextState: (path: ReadonlyArray<string>) => boolean): boolean {
	const seen = new Set<Node>();
	const answers = (value: Node | null | undefined): boolean => {
		const node = unwrapTypeAssertion(value);
		if (!node || seen.has(node)) return false;
		seen.add(node);
		switch (node.type) {
			case 'Literal':
				return typeof node.value === 'string';
			case 'TemplateLiteral':
				return true;
			case 'ChainExpression':
				return answers(node.expression);
			case 'BinaryExpression':
				return node.operator === '+' && (answers(node.left) || answers(node.right));
			case 'ConditionalExpression':
				return answers(node.consequent) && answers(node.alternate);
			case 'LogicalExpression':
				return answers(node.left) && answers(node.right);
			case 'CallExpression': {
				const { callee } = node;
				if (callee.type === 'Identifier') return callee.name === 'String' && !semantic.referenceOf(callee)?.binding;
				const method = callee.type === 'MemberExpression' ? memberKey(callee) : null;
				if (callee.type !== 'MemberExpression' || method === null) return false;
				return method === 'join' || TEXT_METHODS.has(method) || (TEXT_METHODS_OF_TEXT.has(method) && answers(callee.object));
			}
			case 'Identifier': {
				const binding = semantic.referenceOf(node)?.binding;
				const defined = binding && unwrapTypeAssertion(soleDefinition(binding, semantic));
				if (defined?.type !== 'CallExpression') return isTextState([node.name]) || (!!defined && !isFunctionNode(defined) && answers(defined));
				const derive = isComputedCall(semantic, defined) ? unwrapTypeAssertion(defined.arguments[0]) : undefined;
				if (!isFunctionNode(derive)) return isTextState([node.name]) || answers(defined);
				const returned = derive.async ? [] : returnedExpressions(derive);
				return returned.length > 0 && returned.every(answers);
			}
			case 'MemberExpression': {
				if (memberKey(node) === 'value' && isEventField(semantic, node.object)) return true;
				const path = staticPath(node);
				return !!path && isTextState(path);
			}
			default:
				return false;
		}
	};
	return answers(expression);
}

// `event.target` and `event.currentTarget` of a handler, also taken apart or behind a const.
function isEventField(semantic: ModuleSemantics, value: Node): boolean {
	const node = unwrapTypeAssertion(value);
	if (node?.type === 'ChainExpression') return isEventField(semantic, node.expression);
	const isField = (key: string | null) => key === 'target' || key === 'currentTarget';
	const isParameter = (declared: Node | undefined) => {
		const owner = declared && semantic.parentOf(declared);
		return isFunctionNode(owner) && owner.params[0] === declared;
	};
	const declared = (name: Node | undefined) => {
		const [only, ...others] = (name?.type === 'Identifier' && semantic.referenceOf(name)?.binding?.declarations) || [];
		return others.length === 0 ? only : undefined;
	};
	if (node?.type === 'MemberExpression') return isField(memberKey(node)) && isParameter(declared(unwrapTypeAssertion(node.object)));
	const own = declared(node);
	const parent = own && semantic.parentOf(own);
	if (parent?.type === 'VariableDeclarator') return parent.id === own && !!parent.init && isEventField(semantic, parent.init);
	return parent?.type === 'Property' && parent.value === own && isField(staticKey(parent.key, parent.computed)) && isParameter(semantic.parentOf(parent) ?? undefined);
}

function isComputedCall(semantic: ModuleSemantics, { callee }: Extract<Node, { type: 'CallExpression' }>): boolean {
	const imported = callee.type === 'Identifier' && semantic.referenceOf(callee)?.binding?.import;
	return !!imported && imported.name === 'computed' && imported.specifier === '@markless/core';
}

function staticPath(node: Node): ReadonlyArray<string> | undefined {
	if (node.type === 'Identifier') return [node.name];
	if (node.type !== 'MemberExpression') return undefined;
	const key = memberKey(node),
		path = key === null ? undefined : staticPath(node.object);
	return path && [...path, key!];
}
