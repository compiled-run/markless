import type { AnalyzedModule } from '../../js-ast.ts';
import { globalMethodOf, parentOf, unwrap, type Ast, type Binding } from './call-reach-ast.ts';

const NUMBER_OPERATORS = new Set(['-', '*', '/', '%', '**', '|', '&', '^', '<<', '>>', '>>>']);
// Read-only number properties of the platform's own objects.
const NUMBER_CONSTANTS = new Set([
	...['E', 'LN10', 'LN2', 'LOG10E', 'LOG2E', 'PI', 'SQRT1_2', 'SQRT2'].map((name) => `Math.${name}`),
	...['EPSILON', 'MAX_SAFE_INTEGER', 'MAX_VALUE', 'MIN_SAFE_INTEGER', 'MIN_VALUE', 'NaN', 'NEGATIVE_INFINITY', 'POSITIVE_INFINITY'].map(
		(name) => `Number.${name}`,
	),
]);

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
		case 'MemberExpression': {
			const read = globalMethodOf(module, node);
			return read !== null && NUMBER_CONSTANTS.has(`${read.global}.${read.method}`);
		}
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
