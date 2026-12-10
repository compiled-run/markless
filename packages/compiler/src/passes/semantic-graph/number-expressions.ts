import type { AnalyzedModule } from '../../js-ast.ts';
import { globalMethodOf, parentOf, unwrap, type Ast, type Binding } from './call-reach-ast.ts';

const NUMBER_OPERATORS = new Set(['-', '*', '/', '%', '**', '|', '&', '^', '<<', '>>', '>>>']);

/** Whether an expression always yields a number: arithmetic, a counter, a `Math` call, or a local only ever set to numbers. */
export function isNumberExpression(
	module: AnalyzedModule,
	expression: Ast,
	seen = new Set<Binding>(),
): boolean {
	const node = unwrap(expression);
	switch (node.type) {
		case 'Literal':
			return typeof node.value === 'number';
		case 'UpdateExpression':
			return true;
		case 'UnaryExpression':
			return node.operator === '-' || node.operator === '+' || node.operator === '~';
		case 'BinaryExpression':
			if (node.operator !== '+') return NUMBER_OPERATORS.has(String(node.operator));
			return (
				isNumberExpression(module, node.left as Ast, seen) &&
				isNumberExpression(module, node.right as Ast, seen)
			);
		case 'ConditionalExpression':
			return (
				isNumberExpression(module, node.consequent as Ast, seen) &&
				isNumberExpression(module, node.alternate as Ast, seen)
			);
		case 'CallExpression':
			return globalMethodOf(module, unwrap(node.callee as Ast))?.global === 'Math';
		case 'Identifier':
			return isNumberLocal(module, module.referenceOf(node as never)?.binding ?? null, seen);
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
	for (const declaration of binding.declarations) {
		const declarator = parentOf(module, declaration as unknown as Ast);
		if (declarator?.type !== 'VariableDeclarator' || declarator.id !== (declaration as unknown))
			return false;
		if (!declarator.init || !isNumberExpression(module, declarator.init as Ast, seen))
			return false;
	}
	for (const reference of binding.references) {
		if (!reference.isWrite) continue;
		const write = parentOf(module, reference.node as unknown as Ast);
		if (write?.type === 'UpdateExpression') continue;
		if (write?.type !== 'AssignmentExpression' || write.left !== (reference.node as unknown))
			return false;
		if (write.operator !== '=' && write.operator !== '+=') continue;
		if (!isNumberExpression(module, write.right as Ast, seen)) return false;
	}
	return true;
}
