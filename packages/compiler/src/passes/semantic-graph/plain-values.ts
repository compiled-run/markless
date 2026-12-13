import type { AnalyzedModule } from '../../js-ast.ts';
import { CLASSES, FUNCTIONS, childrenOf, isGlobal, keyName, unwrap, type Ast } from './call-reach-ast.ts';
import type { PlainShape } from './call-reach-types.ts';
import type { HeldValueUse } from './held-uses.ts';

/** Ends a path: the value is at or below what comes before it, and keys read further down are not followed. */
export const PATH_END = '...';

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
	fixedPrimitive: (expression: Ast) => boolean,
	spread?: (argument: Ast) => PlainShape | undefined,
	partial = false,
): PlainShape | undefined {
	const shape = literalShape(module, node, fixedPrimitive, spread, partial);
	return shape === undefined && partial ? '?' : shape;
}

function literalShape(
	module: AnalyzedModule,
	node: Ast,
	fixedPrimitive: (expression: Ast) => boolean,
	spread: ((argument: Ast) => PlainShape | undefined) | undefined,
	partial: boolean,
): PlainShape | undefined {
	const inner = (child: Ast) => plainShapeOf(module, child, fixedPrimitive, spread, partial);
	let value = node;
	while (WRAPPERS.has(value.type)) value = value.expression as Ast;
	switch (value.type) {
		case 'Literal': {
			const regex = value.regex as { flags: string } | undefined;
			if (!regex) return 0;
			return regex.flags.includes('g') || regex.flags.includes('y') ? undefined : 'r';
		}
		case 'Identifier':
			return PRIMITIVE_GLOBALS.has(String(value.name)) && isGlobal(module, value, String(value.name))
				? 0
				: fixedPrimitive(value)
					? 0
					: spread?.(value);
		case 'ArrowFunctionExpression':
			return 'f';
		case 'FunctionExpression':
			return readsThis(value) ? undefined : 'f';
		case 'ArrayExpression': {
			const shape: Record<string, PlainShape> = {};
			const elements = value.elements as (Ast | null)[];
			for (const [index, element] of elements.entries()) {
				if (!element || element.type === 'SpreadElement') return undefined;
				const each = inner(element);
				if (each === undefined) return undefined;
				shape[index] = each;
			}
			shape.length = 0;
			return shape;
		}
		case 'ObjectExpression': {
			const shape: Record<string, PlainShape> = Object.create(null);
			for (const property of value.properties as Ast[]) {
				if (property.type === 'SpreadElement' && spread) {
					const copied = spread(unwrap(property.argument as Ast));
					if (copied === undefined || typeof copied !== 'object') return undefined;
					Object.assign(shape, copied);
					continue;
				}
				if (property.type !== 'Property' || property.kind !== 'init') return undefined;
				const key = property.computed
					? (property.key as Ast).type === 'Literal'
						? keyName(property.key as Ast)
						: null
					: keyName(property.key as Ast);
				if (key === null || key === '__proto__') return undefined;
				const each = inner(property.value as Ast);
				if (each === undefined) return undefined;
				shape[key] = each;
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
				args.every((arg) => fixedPrimitive(arg))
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
				return inner(args[0]!);
			// A call's result has a known shape only in a value built while loading, whose reads include the function's.
			return fixedPrimitive(value) ? 0 : partial ? spread?.(value) : undefined;
		}
		default:
			return fixedPrimitive(value) ? 0 : undefined;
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

/** The shape once something is written at or below a key path: what was there is no longer known. */
export function forgetAt(shape: PlainShape | null, path: readonly string[]): PlainShape | null {
	if (shape === null || shape === 0) return shape;
	const known = path.findIndex((key) => key.startsWith('*'));
	const at = known === -1 ? path : path.slice(0, known);
	if (at.length === 0 || typeof shape !== 'object') return '?';
	const [key, ...rest] = at;
	const copy: Record<string, PlainShape> = Object.assign(Object.create(null), shape);
	copy[key!] = Object.hasOwn(shape, key!) ? (forgetAt(shape[key!]!, rest) ?? '?') : '?';
	return copy;
}

/** The shape at a key path (`*` any one key); null when the path leaves what the literal shows. */
export function plainShapeAt(shape: PlainShape | null, keys: readonly string[]): PlainShape | null {
	const end = keys.indexOf(PATH_END);
	const path = end === -1 ? keys : keys.slice(0, end);
	let current: PlainShape | null = shape;
	for (const [index, key] of path.entries()) {
		if (current === null || current === 'f' || current === 'r' || current === '?') return null;
		if (current === 0) return 0;
		if (key.startsWith('*')) {
			const replaced = key.split('!').slice(1);
			const each = Object.entries(current)
				.filter(([own]) => !replaced.includes(own))
				.map(([, inner]) => plainShapeAt(inner, path.slice(index + 1)));
			return each.every((inner) => inner === 0) ? 0 : each.every((inner) => inner === 'f') ? 'f' : null;
		}
		current = Object.hasOwn(current, key) ? current[key]! : Object.hasOwn(current, '*') ? current['*']! : null;
	}
	return current === '?' ? null : current;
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

/** What an imported function does with the value at an argument position, as uses relative to that value, and its module. */
/** What a function does with the value at `into.arg`, or with each element handed to the parameters from there. */
export function handedUses(
	params: ReadonlyArray<ReadonlyArray<HeldValueUse> | null>,
	into: { readonly arg: number; readonly spread?: true },
): ReadonlyArray<HeldValueUse> | null {
	if (!into.spread) return into.arg < params.length ? params[into.arg]! : params.at(-1) === null ? null : [];
	const from = params.slice(into.arg);
	return from.includes(null) ? null : from.flatMap((uses) => uses ?? []);
}

export type ParameterUsesOf = (
	module: string,
	into: NonNullable<HeldValueUse['into']>,
) => { readonly module: string; readonly uses: readonly HeldValueUse[] } | null;

/** `useKeepsLiteral`, following a value handed to an imported function into what that function does with it. */
export function useKeepsLiteralThrough(
	shape: PlainShape | null,
	use: HeldValueUse,
	module: string,
	parameterUsesOf: ParameterUsesOf,
	depth = 0,
): boolean {
	if (!use.into || useKeepsLiteral(shape, use)) return useKeepsLiteral(shape, use);
	const callee = depth > 16 ? null : parameterUsesOf(module, use.into);
	if (!callee) return false;
	// A function called while the module loads writes what it writes then.
	return callee.uses.every(
		(inner) =>
			(use.atLoad && inner.how === 'write') ||
			((use.exact || inner.how !== 'call') &&
				useKeepsLiteralThrough(
					shape,
					{
						...inner,
						path: use.exact ? [...use.path, ...inner.path] : use.path,
						exact: use.exact && inner.exact,
						...(use.atLoad ? { atLoad: true as const } : {}),
					},
					callee.module,
					parameterUsesOf,
					depth + 1,
				)),
	);
}
