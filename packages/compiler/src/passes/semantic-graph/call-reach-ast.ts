import type { Node } from '@markless/yuku/yuku';
import { unwrap } from '@markless/yuku/yuku/utils';
import { isNode } from '../../ast/nodes.ts';
import type { AnalyzedModule } from '../../js-ast.ts';

/** A property key as written: an identifier, a string or a number. */
export function keyName(node: Node | null | undefined): string | null {
	if (node?.type === 'Identifier' || node?.type === 'PrivateIdentifier') return node.name;
	if (node?.type !== 'Literal') return null;
	return typeof node.value === 'string' || typeof node.value === 'number'
		? String(node.value)
		: null;
}

/** Every child of a node, names and tags included, in the parser's order. */
export function childrenOf(node: Node): Node[] {
	const children: Node[] = [];
	for (const key in node) {
		const value: unknown = node[key as keyof Node];
		if (Array.isArray(value)) children.push(...value.filter(isNode));
		else if (isNode(value)) children.push(value);
	}
	return children;
}

/** `node` is the global `name` (no local of that name in scope). */
export const isGlobal = (module: AnalyzedModule, node: Node, name: string): boolean =>
	node.type === 'Identifier' &&
	node.name === name &&
	module.referenceOf(node)?.binding === null;

/** For `Global.method(...)`: the global's and the method's names; null for any other callee. */
export function globalMethodOf(
	module: AnalyzedModule,
	callee: Node,
): { global: string; method: string } | null {
	if (callee.type !== 'MemberExpression' || callee.computed) return null;
	const object = unwrap(callee.object);
	if (object.type !== 'Identifier' || module.referenceOf(object)?.binding !== null) return null;
	const method = keyName(callee.property);
	return method ? { global: object.name, method } : null;
}

/** How `changing` names a value a function keeps between its calls. */
export function closureKey(name: string, declaredAt: number): string {
	return `${name}@${declaredAt}`;
}
