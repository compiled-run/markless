import type { BinaryOperator, Binding, Node } from '@markless/yuku/yuku';
import { is, unwrap } from '@markless/yuku/yuku/utils';
import type { AnalyzedModule } from '../../js-ast.ts';
import { globalMethodOf } from './call-reach-ast.ts';

const NUMBER_OPERATORS = new Set<BinaryOperator>([
	'-',
	'*',
	'/',
	'%',
	'**',
	'|',
	'&',
	'^',
	'<<',
	'>>',
	'>>>',
]);

/** Whether an expression always yields a number: arithmetic, a counter, a `Math` call, or a local only ever set to numbers. */
export function isNumberExpression(
	module: AnalyzedModule,
	expression: Node,
	seen = new Set<Binding>(),
): boolean {
	const isNumber = (node: Node) => isNumberExpression(module, node, seen);
	const node = unwrap(expression);
	switch (node.type) {
		case 'Literal':
			return is.NumericLiteral(node);
		case 'UpdateExpression':
			return true;
		case 'UnaryExpression':
			return node.operator === '-' || node.operator === '+' || node.operator === '~';
		case 'BinaryExpression':
			return node.operator === '+'
				? isNumber(node.left) && isNumber(node.right)
				: NUMBER_OPERATORS.has(node.operator);
		case 'ConditionalExpression':
			return isNumber(node.consequent) && isNumber(node.alternate);
		case 'CallExpression':
			return globalMethodOf(module, unwrap(node.callee))?.global === 'Math';
		case 'Identifier':
			return isNumberLocal(module, module.referenceOf(node)?.binding ?? null, seen);
		default:
			return false;
	}
}

function isNumberLocal(
	module: AnalyzedModule,
	binding: Binding | null,
	seen: Set<Binding>,
): boolean {
	if (!binding) return false;
	if (seen.has(binding)) return true;
	if (binding.import || binding.scope.kind === 'module') return false;
	seen.add(binding);
	return (
		binding.declarations.every((declaration) => {
			const declarator = module.parentOf(declaration);
			return (
				declarator?.type === 'VariableDeclarator' &&
				declarator.id === declaration &&
				declarator.init !== null &&
				isNumberExpression(module, declarator.init, seen)
			);
		}) &&
		binding.references.every(({ isWrite, node }) => {
			const write = isWrite ? module.parentOf(node) : null;
			if (!isWrite || write?.type === 'UpdateExpression') return true;
			if (write?.type !== 'AssignmentExpression' || write.left !== node) return false;
			return (
				(write.operator !== '=' && write.operator !== '+=') ||
				isNumberExpression(module, write.right, seen)
			);
		})
	);
}
