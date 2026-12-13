import type { AnalyzedModule } from '../../js-ast.ts';
import { CLASSES, FUNCTIONS, childrenOf, isGlobal, keyName, type Ast } from './call-reach-ast.ts';
import type { PlainShape } from './call-reach-types.ts';
import type { HeldValueUse } from './held-uses.ts';
import { isNumberExpression } from './number-expressions.ts';

const WRAPPERS = new Set([
	'ParenthesizedExpression',
	'TSAsExpression',
	'TSSatisfiesExpression',
	'TSNonNullExpression',
	'TSTypeAssertion',
]);
const PRIMITIVE_GLOBALS = new Set(['undefined', 'NaN', 'Infinity']);
const TYPED_ARRAYS = new Set([
	'Int8Array',
	'Uint8Array',
	'Uint8ClampedArray',
	'Int16Array',
	'Uint16Array',
	'Int32Array',
	'Uint32Array',
	'Float32Array',
	'Float64Array',
	'BigInt64Array',
	'BigUint64Array',
]);
// A typed array made with a length holds only numbers at every index, whatever its module writes there.
const TYPED_ARRAY: PlainShape = Object.freeze({ '*': 0, length: 0 });

/** A typed array keeps its shape through writes while its module loads: an index only ever holds a number. */
export function holdsOnlyNumbers(shape: PlainShape | null): boolean {
	return shape === TYPED_ARRAY;
}

/**
 * The shape of a value written as a literal, or undefined when it is not one: objects and arrays of primitives,
 * functions that cannot reach their holder through `this`, and other such literals, through `as const`, `satisfies`
 * and `Object.freeze`. No getter, setter, spread, computed key, `__proto__` or hole.
 */
export function plainShapeOf(
	module: AnalyzedModule,
	node: Ast,
	holdsPrimitive: (name: Ast) => boolean,
): PlainShape | undefined {
	let value = node;
	while (WRAPPERS.has(value.type)) value = value.expression as Ast;
	switch (value.type) {
		case 'Literal': {
			const regex = value.regex as { flags: string } | undefined;
			if (!regex) return 0;
			return regex.flags.includes('g') || regex.flags.includes('y') ? undefined : 'r';
		}
		case 'TemplateLiteral':
			return (value.expressions as Ast[]).every(
				(expression) => plainShapeOf(module, expression, holdsPrimitive) === 0,
			)
				? 0
				: undefined;
		case 'UnaryExpression':
			return value.operator !== 'delete' &&
				plainShapeOf(module, value.argument as Ast, holdsPrimitive) === 0
				? 0
				: undefined;
		case 'Identifier':
			return PRIMITIVE_GLOBALS.has(String(value.name)) && isGlobal(module, value, String(value.name))
				? 0
				: holdsPrimitive(value)
					? 0
					: undefined;
		case 'ArrowFunctionExpression':
			return 'f';
		case 'FunctionExpression':
			return readsThis(value) ? undefined : 'f';
		case 'ArrayExpression': {
			const shape: Record<string, PlainShape> = {};
			const elements = value.elements as (Ast | null)[];
			for (const [index, element] of elements.entries()) {
				if (!element || element.type === 'SpreadElement') return undefined;
				const inner = plainShapeOf(module, element, holdsPrimitive);
				if (inner === undefined) return undefined;
				shape[index] = inner;
			}
			shape.length = 0;
			return shape;
		}
		case 'ObjectExpression': {
			const shape: Record<string, PlainShape> = Object.create(null);
			for (const property of value.properties as Ast[]) {
				if (property.type !== 'Property' || property.kind !== 'init') return undefined;
				const key = property.computed
					? (property.key as Ast).type === 'Literal'
						? keyName(property.key as Ast)
						: null
					: keyName(property.key as Ast);
				if (key === null || key === '__proto__') return undefined;
				const inner = plainShapeOf(module, property.value as Ast, holdsPrimitive);
				if (inner === undefined) return undefined;
				shape[key] = inner;
			}
			return shape;
		}
		case 'NewExpression': {
			const callee = value.callee as Ast;
			const args = value.arguments as Ast[];
			return callee.type === 'Identifier' &&
				TYPED_ARRAYS.has(String(callee.name)) &&
				isGlobal(module, callee, String(callee.name)) &&
				args.length <= 1 &&
				args.every((arg) => isNumberExpression(module, arg))
				? TYPED_ARRAY
				: undefined;
		}
		case 'CallExpression': {
			const callee = value.callee as Ast;
			const args = value.arguments as Ast[];
			if (
				callee.type === 'MemberExpression' &&
				!callee.computed &&
				keyName(callee.property as Ast) === 'freeze' &&
				isGlobal(module, callee.object as Ast, 'Object') &&
				args.length === 1
			)
				return plainShapeOf(module, args[0]!, holdsPrimitive);
			return undefined;
		}
		default:
			return isNumberExpression(module, value) ? 0 : undefined;
	}
}

// A function body (outside nested functions and classes) that reads `this` can reach its holder.
function readsThis(fn: Ast): boolean {
	const visit = (node: Ast): boolean => {
		if (node.type === 'ThisExpression' || node.type === 'Super') return true;
		if (node !== fn && (CLASSES.has(node.type) || (FUNCTIONS.has(node.type) && node.type !== 'ArrowFunctionExpression')))
			return false;
		return childrenOf(node).some(visit);
	};
	return visit(fn);
}

/** The shape at a key path (`*` any one key); null when the path leaves what the literal shows. */
export function plainShapeAt(shape: PlainShape | null, path: readonly string[]): PlainShape | null {
	let current: PlainShape | null = shape;
	for (const [index, key] of path.entries()) {
		if (current === null || current === 'f' || current === 'r') return null;
		if (current === 0) return 0;
		if (key === '*') {
			const each = Object.values(current).map((inner) => plainShapeAt(inner, path.slice(index + 1)));
			return each.every((inner) => inner === 0) ? 0 : each.every((inner) => inner === 'f') ? 'f' : null;
		}
		current = Object.hasOwn(current, key) ? current[key]! : Object.hasOwn(current, '*') ? current['*']! : null;
	}
	return current;
}

/**
 * Whether a use of a literal leaves it as written: a write never does; handing on a primitive does; calling a function
 * the literal holds does, since it cannot reach the literal through `this` and its own body is analysed where it is.
 */
export function useKeepsLiteral(shape: PlainShape | null, use: HeldValueUse): boolean {
	// A name that holds only a copy of a primitive the literal has cannot reach the literal through it.
	if (!use.exact && plainShapeAt(shape, use.how === 'call' ? use.path.slice(0, -1) : use.path) === 0) return true;
	if (use.how === 'write') return false;
	const value = plainShapeAt(shape, use.path);
	if (use.how === 'call') {
		const method = use.path.at(-1);
		const holder = plainShapeAt(shape, use.path.slice(0, -1));
		const known = use.exact || use.path.includes('*');
		return known && (value === 'f' || (holder === 'r' && (method === 'test' || method === 'exec')));
	}
	return value === 0;
}
