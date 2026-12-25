export type AnyNode = {
	readonly type?: string;
	readonly start?: number;
	readonly end?: number;
	readonly [key: string]: unknown;
};

const ignoredWalkKeys = new Set([
	'closingElement',
	'comments',
	'id',
	'leadingComments',
	'loc',
	'metadata',
	'openingElement',
	'parent',
	'range',
	'trailingComments',
]);

export function walkNode(node: AnyNode | null | undefined, visit: (node: AnyNode) => void): void {
	if (!node || typeof node !== 'object') return;

	visit(node);

	// Same order as childNodes, without building its array at every node.
	for (const key in node) {
		if (ignoredWalkKeys.has(key)) continue;
		const value = node[key];
		if (Array.isArray(value)) {
			for (const item of value) if (isNode(item)) walkNode(item, visit);
		} else if (isNode(value)) walkNode(value, visit);
	}
}

export function childNodes(node: AnyNode): AnyNode[] {
	const children: AnyNode[] = [];

	// for-in over these plain parser objects skips the entry-pair arrays Object.entries allocates.
	for (const key in node) {
		if (ignoredWalkKeys.has(key)) continue;
		const value = node[key];

		if (Array.isArray(value)) {
			for (const item of value) {
				if (isNode(item)) children.push(item);
			}
			continue;
		}

		if (isNode(value)) children.push(value);
	}

	return children;
}

/** Calls `visit` on each child `childNodes` would list, in the same order, without building the list. */
export function forEachChildNode(node: AnyNode, visit: (child: AnyNode) => void): void {
	for (const key in node) {
		if (ignoredWalkKeys.has(key)) continue;
		const value = node[key];
		if (Array.isArray(value)) {
			for (const item of value) if (isNode(item)) visit(item);
		} else if (isNode(value)) visit(value);
	}
}

export function asNodes(value: unknown): AnyNode[] {
	return Array.isArray(value) ? value.filter(isNode) : [];
}

/** Whether an array leaves an index empty, as `[1, , 3]` does; `asNodes` drops those. */
export const hasHoles = (array: AnyNode): boolean =>
	Array.isArray(array.elements) && array.elements.includes(null);

/** The name an object writes a value under, or a pattern takes it from; null for a key known only as it runs. */
export function propertyKey(property: AnyNode): string | null {
	const key = property.key as AnyNode | undefined;
	if (key?.type === 'Identifier') return property.computed === true ? null : (key.name as string);
	return typeof key?.value === 'string' || typeof key?.value === 'number'
		? String(key.value)
		: null;
}

export function isNode(value: unknown): value is AnyNode {
	return (
		typeof value === 'object' && value !== null && typeof (value as AnyNode).type === 'string'
	);
}

export function getIdentifierName(node: AnyNode | undefined | null): string | null {
	if (node?.type === 'JSXNamespacedName') {
		const namespace = getIdentifierName(node.namespace as AnyNode | undefined);
		const name = getIdentifierName(node.name as AnyNode | undefined);
		return namespace && name ? `${namespace}:${name}` : null;
	}
	return typeof node?.name === 'string' ? node.name : null;
}

const typeAssertionTypes = new Set([
	'TSAsExpression',
	'TSSatisfiesExpression',
	'TSNonNullExpression',
	'TSTypeAssertion',
	'TSInstantiationExpression',
	// The yuku parser keeps authored parentheses as nodes, so `(x satisfies T)`
	// hides its cast behind one.
	'ParenthesizedExpression',
]);

// `false as boolean | 'mixed'` is the value `false` wearing a type. Every pass
// that reads a value out of the AST must see through the assertion, or the
// value looks unknowable and its lowering silently degrades.
export function unwrapTypeAssertion(node: AnyNode | undefined): AnyNode | undefined {
	let current = node;
	while (current && typeAssertionTypes.has(current.type ?? '')) {
		current = current.expression as AnyNode | undefined;
	}
	return current;
}
