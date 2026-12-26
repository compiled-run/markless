import type {
	ArrayExpression,
	Expression,
	Identifier,
	Literal,
	MemberExpression,
	Node,
	ObjectExpression,
	Program,
	Property,
} from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { getIdentifierName, staticKey, unwrapTypeAssertion, walkNode } from '../../ast/nodes.ts';
import { parseModule } from '../../js-ast.ts';

/**
 * Build-time evaluation of plain data: literals, object and array literals, and
 * static member or index reads of other constants. Every value this produces is
 * JSON data (plus a top-level `undefined` from a missing property), so it can be
 * written into a module or the page as-is.
 */
export type ConstantValue = { readonly ok: true; readonly value: unknown } | { readonly ok: false };

const NOT_CONSTANT: ConstantValue = { ok: false };

export type ConstantNameResolver = (identifier: Identifier) => ConstantValue;

/** Evaluates node kinds plain data has no rule for; `undefined` leaves the node to the plain rules. */
export type ConstantExtension = (
	node: Node,
	evaluate: (node: Node) => ConstantValue,
) => ConstantValue | undefined;

export function evaluateConstantExpression(
	rawNode: Node,
	resolveName: ConstantNameResolver,
	extend?: ConstantExtension,
): ConstantValue {
	const node: Node = unwrapTypeAssertion(rawNode);
	if (extend) {
		const extended = extend(node, (child) => evaluateConstantExpression(child, resolveName, extend));
		if (extended) return extended;
	}
	switch (node.type) {
		case 'ChainExpression':
			return evaluateConstantExpression(node.expression, resolveName, extend);
		case 'Literal':
			return literalValue(node);
		case 'TemplateLiteral': {
			const cooked = node.expressions.length > 0 ? null : node.quasis[0]?.value.cooked;
			return typeof cooked === 'string' ? { ok: true, value: cooked } : NOT_CONSTANT;
		}
		case 'Identifier':
			return node.name === 'undefined' ? { ok: true, value: undefined } : resolveName(node);
		case 'UnaryExpression': {
			const argument = evaluateConstantExpression(node.argument, resolveName, extend);
			if (!argument.ok) return NOT_CONSTANT;
			if (node.operator === '!') return { ok: true, value: !argument.value };
			if (typeof argument.value !== 'number') return NOT_CONSTANT;
			if (node.operator === '-') return { ok: true, value: -argument.value };
			if (node.operator === '+') return { ok: true, value: argument.value };
			return NOT_CONSTANT;
		}
		case 'ArrayExpression':
			return arrayValue(node, resolveName, extend);
		case 'ObjectExpression':
			return objectValue(node, resolveName, extend);
		case 'MemberExpression':
			return memberValue(node, resolveName, extend);
		default:
			return NOT_CONSTANT;
	}
}

function literalValue(node: Literal): ConstantValue {
	if (is.RegExpLiteral(node) || is.BigIntLiteral(node)) return NOT_CONSTANT;
	const { value } = node;
	if (typeof value === 'number')
		return Number.isFinite(value) ? { ok: true, value } : NOT_CONSTANT;
	if (typeof value === 'string' || typeof value === 'boolean' || value === null) {
		return { ok: true, value };
	}
	return NOT_CONSTANT;
}

function arrayValue(
	node: ArrayExpression,
	resolveName: ConstantNameResolver,
	extend?: ConstantExtension,
): ConstantValue {
	const values: unknown[] = [];
	for (const element of node.elements) {
		if (!element) return NOT_CONSTANT;
		if (element.type === 'SpreadElement') {
			const spread = evaluateConstantExpression(element.argument, resolveName, extend);
			if (!spread.ok || !Array.isArray(spread.value)) return NOT_CONSTANT;
			values.push(...(spread.value as unknown[]));
			continue;
		}
		const value = evaluateConstantExpression(element, resolveName, extend);
		// JSON has no undefined array slot; the page would read null instead.
		if (!value.ok || value.value === undefined) return NOT_CONSTANT;
		values.push(value.value);
	}
	return { ok: true, value: values };
}

function objectValue(
	node: ObjectExpression,
	resolveName: ConstantNameResolver,
	extend?: ConstantExtension,
): ConstantValue {
	const output: Record<string, unknown> = {};
	for (const property of node.properties) {
		if (property.type === 'SpreadElement') {
			const spread = evaluateConstantExpression(property.argument, resolveName, extend);
			if (!spread.ok || !isPlainObject(spread.value)) return NOT_CONSTANT;
			for (const [key, value] of Object.entries(spread.value)) setOwn(output, key, value);
			continue;
		}
		if (property.kind !== 'init' || property.method) return NOT_CONSTANT;
		const key = propertyKey(property, resolveName, extend);
		if (key === null || key === '__proto__') return NOT_CONSTANT;
		const value = evaluateConstantExpression(property.value, resolveName, extend);
		if (!value.ok || value.value === undefined) return NOT_CONSTANT;
		setOwn(output, key, value.value);
	}
	return { ok: true, value: output };
}

function propertyKey(
	{ key, computed }: Property,
	resolveName: ConstantNameResolver,
	extend?: ConstantExtension,
): string | null {
	if (computed) {
		const value = evaluateConstantExpression(key, resolveName, extend);
		return value.ok && (typeof value.value === 'string' || typeof value.value === 'number')
			? String(value.value)
			: null;
	}
	return is.NumericLiteral(key) ? String(key.value) : staticKey(key, false);
}

function memberValue(
	node: MemberExpression,
	resolveName: ConstantNameResolver,
	extend?: ConstantExtension,
): ConstantValue {
	const object = evaluateConstantExpression(node.object, resolveName, extend);
	if (!object.ok) return NOT_CONSTANT;
	let key: string | number | null = null;
	if (node.computed) {
		const computed = evaluateConstantExpression(node.property, resolveName, extend);
		if (
			computed.ok &&
			(typeof computed.value === 'string' || typeof computed.value === 'number')
		)
			key = computed.value;
	} else if (node.property.type === 'Identifier') {
		key = node.property.name;
	}
	if (key === null) return NOT_CONSTANT;
	const holder = object.value;
	if (holder === null || holder === undefined) {
		return node.optional ? { ok: true, value: undefined } : NOT_CONSTANT;
	}
	if (Array.isArray(holder)) {
		if (key === 'length') return { ok: true, value: holder.length };
		const index = typeof key === 'number' ? key : /^(0|[1-9]\d*)$/.test(key) ? Number(key) : -1;
		if (!Number.isInteger(index) || index < 0) return NOT_CONSTANT;
		return { ok: true, value: holder[index] };
	}
	if (isPlainObject(holder)) {
		const name = String(key);
		return { ok: true, value: Object.hasOwn(holder, name) ? holder[name] : undefined };
	}
	if (typeof holder === 'string' && key === 'length') return { ok: true, value: holder.length };
	return NOT_CONSTANT;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function setOwn(target: Record<string, unknown>, key: string, value: unknown): void {
	Object.defineProperty(target, key, {
		value,
		enumerable: true,
		writable: true,
		configurable: true,
	});
}

const MUTATING_METHODS = new Set([
	'push',
	'pop',
	'shift',
	'unshift',
	'splice',
	'sort',
	'reverse',
	'fill',
	'copyWithin',
	'set',
	'add',
	'delete',
	'clear',
]);

const MUTATING_STATIC_CALLS = new Set([
	'Object.assign',
	'Object.defineProperty',
	'Object.defineProperties',
	'Object.setPrototypeOf',
	'Reflect.set',
	'Reflect.defineProperty',
	'Reflect.deleteProperty',
	'Reflect.setPrototypeOf',
]);

/**
 * Names whose value some statement in this module writes through: `X.a = ...`,
 * `X[0].b++`, `delete X.c`, `X.push(...)`, `Object.assign(X, ...)`. Matched by
 * name, so a shadowing local only ever makes the answer more cautious.
 */
export function namesMutatedInModule(program: Program): ReadonlySet<string> {
	const mutated = new Set<string>();
	const mutates = (root: string | null) => root && mutated.add(root);
	walkNode(program, (node) => {
		if (node.type === 'AssignmentExpression') mutates(memberChainRoot(node.left));
		else if (node.type === 'UpdateExpression') mutates(memberChainRoot(node.argument));
		else if (node.type === 'UnaryExpression' && node.operator === 'delete')
			mutates(memberChainRoot(node.argument));
		else if (node.type === 'CallExpression') {
			const callee = unwrapTypeAssertion(node.callee);
			if (!is.StaticMemberExpression(callee)) return;
			const method = callee.property.name;
			if (MUTATING_METHODS.has(method)) mutates(rootIdentifierName(callee.object));
			if (
				callee.object.type === 'Identifier' &&
				MUTATING_STATIC_CALLS.has(`${callee.object.name}.${method}`)
			)
				mutates(rootIdentifierName(node.arguments[0]));
		}
	});
	return mutated;
}

// Only a write THROUGH the name counts; `const` already forbids rebinding it.
function memberChainRoot(node: Node): string | null {
	const target = unwrapTypeAssertion(node);
	return target.type === 'MemberExpression' ? rootIdentifierName(target) : null;
}

function rootIdentifierName(node: Node | undefined): string | null {
	const current = unwrapTypeAssertion(node);
	switch (current?.type) {
		case 'Identifier':
			return current.name;
		case 'MemberExpression':
			return rootIdentifierName(current.object);
		case 'ChainExpression':
			return rootIdentifierName(current.expression);
		case 'CallExpression': {
			const callee = unwrapTypeAssertion(current.callee);
			return callee.type === 'MemberExpression' ? rootIdentifierName(callee.object) : null;
		}
		default:
			return null;
	}
}

/**
 * The exported `const` values of a plain script module that are plain data and
 * that no statement in the module writes through. Anything else - a call, a
 * reference to an import, a value the module mutates - is left out, and a
 * component prop that reads it keeps its refusal.
 */
export function evaluateModuleConstants(input: {
	readonly filename: string;
	readonly source: string;
}): Readonly<Record<string, unknown>> {
	const module = moduleConstants(input);
	const constants: Record<string, unknown> = {};
	if (!module) return constants;
	for (const [exportedName, local] of module.exportedLocals) {
		const value = module.evaluate(local);
		if (value.ok) setOwn(constants, exportedName, value.value);
	}
	return constants;
}

/** The same rule over every top-level `const`, exported or not, by its local name. */
export function evaluateModuleLocalConstants(input: {
	readonly filename: string;
	readonly source: string;
}): Readonly<Record<string, unknown>> {
	const module = moduleConstants(input);
	const constants: Record<string, unknown> = {};
	if (!module) return constants;
	for (const local of module.locals) {
		const value = module.evaluate(local);
		if (value.ok) setOwn(constants, local, value.value);
	}
	return constants;
}

function moduleConstants(input: { readonly filename: string; readonly source: string }): {
	readonly exportedLocals: ReadonlyMap<string, string>;
	readonly locals: Iterable<string>;
	readonly evaluate: (local: string) => ConstantValue;
} | null {
	let program: Program;
	try {
		program = parseModule(input.source, input.filename);
	} catch {
		return null;
	}
	const initializers = new Map<string, Expression | null>();
	const exportedLocals = new Map<string, string>();
	for (const statement of program.body) {
		const exported = statement.type === 'ExportNamedDeclaration';
		const declaration = exported ? statement.declaration : statement;
		if (declaration?.type === 'VariableDeclaration' && declaration.kind === 'const') {
			for (const { id, init } of declaration.declarations) {
				if (id.type !== 'Identifier') continue;
				initializers.set(id.name, init);
				if (exported) exportedLocals.set(id.name, id.name);
			}
		}
		if (exported && !statement.source && statement.exportKind !== 'type') {
			for (const specifier of statement.specifiers) {
				if (specifier.exportKind === 'type') continue;
				const local = getIdentifierName(specifier.local);
				const exportedName = staticKey(specifier.exported, false);
				if (local && exportedName) exportedLocals.set(exportedName, local);
			}
		}
		if (statement.type === 'ExportDefaultDeclaration') {
			const { declaration } = statement;
			if (declaration.type === 'Identifier') exportedLocals.set('default', declaration.name);
		}
	}
	const mutated = namesMutatedInModule(program);
	const values = new Map<string, ConstantValue>();
	const evaluateLocal = (name: string, visiting: ReadonlySet<string>): ConstantValue => {
		const known = values.get(name);
		if (known) return known;
		const initializer = initializers.get(name);
		if (visiting.has(name) || mutated.has(name) || !initializer) return NOT_CONSTANT;
		const nextVisiting = new Set(visiting).add(name);
		const value = evaluateConstantExpression(initializer, (identifier) =>
			evaluateLocal(identifier.name, nextVisiting),
		);
		values.set(name, value);
		return value;
	};
	return {
		exportedLocals,
		locals: initializers.keys(),
		evaluate: (local) => evaluateLocal(local, new Set()),
	};
}