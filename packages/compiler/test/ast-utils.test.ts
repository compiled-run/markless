import { expect, test } from 'vitest';
import { asNodes, walkNode } from '../src/ast/nodes.ts';
import { expressionSource, sourceSpan } from '../src/ast/source.ts';
import { parsedNodes } from './parsed-nodes.ts';

test('AST helpers expose raw traversal and source-span utilities', () => {
	const source = 'count + menu.title';
	const [ast] = parsedNodes(source, 'BinaryExpression');
	const visited: string[] = [];

	walkNode(ast, (node) => visited.push(node.type));

	expect(asNodes([ast.left, null, ast.right]).map((node) => node.type)).toEqual([
		'Identifier',
		'MemberExpression',
	]);
	expect(visited).toEqual([
		'BinaryExpression',
		'Identifier',
		'MemberExpression',
		'Identifier',
		'Identifier',
	]);
	expect(expressionSource(ast.right, source)).toBe('menu.title');
	expect(sourceSpan(ast.left, 'src/App.tsrx')).toEqual({
		filename: 'src/App.tsrx',
		start: 0,
		end: 5,
	});
});
