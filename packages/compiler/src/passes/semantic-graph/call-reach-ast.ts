import type { AnalyzedModule } from '../../js-ast.ts';

export type Ast = { readonly type: string; readonly start: number; readonly end: number } & Record<
	string,
	unknown
>;
export type Binding = NonNullable<AnalyzedModule['references'][number]['binding']>;

export const FUNCTIONS = new Set([
	'FunctionDeclaration',
	'FunctionExpression',
	'ArrowFunctionExpression',
]);
export const CLASSES = new Set(['ClassDeclaration', 'ClassExpression']);
export const MEMBER_HOLDERS = new Set(['MethodDefinition', 'Property', 'PropertyDefinition']);

const WRAPPERS = new Set([
	'ParenthesizedExpression',
	'TSAsExpression',
	'TSSatisfiesExpression',
	'TSNonNullExpression',
]);

export function unwrap(node: Ast): Ast {
	let current = node;
	while (WRAPPERS.has(current.type)) current = current.expression as Ast;
	return current;
}

/** A property key as written: an identifier, a string or a number. */
export function keyName(node: Ast | null | undefined): string | null {
	if (!node) return null;
	if (node.type === 'Identifier' || node.type === 'PrivateIdentifier') return String(node.name);
	if (node.type !== 'Literal') return null;
	if (typeof node.value === 'string' || typeof node.value === 'number') return String(node.value);
	return null;
}

function isNode(value: unknown): value is Ast {
	return typeof value === 'object' && value !== null && typeof (value as Ast).type === 'string';
}

export function childrenOf(node: Ast): Ast[] {
	const children: Ast[] = [];
	for (const key in node) {
		const value = node[key];
		if (Array.isArray(value)) {
			for (const item of value) if (isNode(item)) children.push(item);
		} else if (isNode(value)) children.push(value);
	}
	return children;
}

export function parentOf(module: AnalyzedModule, node: Ast): Ast | null {
	return module.parentOf(node as never) as unknown as Ast | null;
}

/** `node` is the global `name` (no local of that name in scope). */
export function isGlobal(module: AnalyzedModule, node: Ast, name: string): boolean {
	return (
		node.type === 'Identifier' &&
		node.name === name &&
		module.referenceOf(node as never)?.binding === null
	);
}

/** For `Global.method(...)`: the global's and the method's names; null for any other callee. */
export function globalMethodOf(
	module: AnalyzedModule,
	callee: Ast,
): { global: string; method: string } | null {
	if (callee.type !== 'MemberExpression' || callee.computed) return null;
	const object = unwrap(callee.object as Ast);
	if (object.type !== 'Identifier' || module.referenceOf(object as never)?.binding !== null)
		return null;
	const method = keyName(callee.property as Ast);
	return method ? { global: String(object.name), method } : null;
}

/** How `changing` names a value a function keeps between its calls. */
export function closureKey(name: string, declaredAt: number): string {
	return `${name}@${declaredAt}`;
}
