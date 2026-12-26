import type { JSXCodeBlock } from '@markless/yuku';
import {
	walk,
	type ArrowFunctionExpression,
	type BlockStatement,
	type Expression,
	type FunctionDeclaration,
	type FunctionExpression,
	type MemberExpression,
	type Node,
	type Property,
	type ReturnStatement,
	type TSInstantiationExpression,
} from '@markless/yuku/yuku';
import { is, type Wrapper } from '@markless/yuku/yuku/utils';

type Maybe<T> = T | null | undefined;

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

export function walkNode(node: Maybe<Node>, visit: (node: Node) => void): void {
	if (!node) return;
	visit(node);
	forEachChildNode(node, (child) => walkNode(child, visit));
}

export function childNodes(node: Node): Node[] {
	const children: Node[] = [];
	forEachChildNode(node, (child) => children.push(child));
	return children;
}

/** Calls `visit` on each child `childNodes` would list, in the same order, without building the list. */
export function forEachChildNode(node: Node, visit: (child: Node) => void): void {
	// for-in over these plain parser objects skips the entry-pair arrays Object.entries allocates.
	for (const key in node) {
		if (ignoredWalkKeys.has(key)) continue;
		const value: unknown = node[key as keyof Node];
		if (Array.isArray(value)) {
			for (const item of value) if (isNode(item)) visit(item);
		} else if (isNode(value)) visit(value);
	}
}

/** A copy of a node with each child `childNodes` lists passed through `change`, which keeps a child of its field's type. */
export const mapChildNodes = <T extends Node>(node: T, change: (child: Node) => Node): T =>
	mapFields(node, change, ignoredWalkKeys);

/** As `mapChildNodes`, for every child: declared names and a tag's own parts too. */
export const mapEveryChild = <T extends Node>(node: T, change: (child: Node) => Node): T =>
	mapFields(node, change, new Set(['comments']));

function mapFields<T extends Node>(
	node: T,
	change: (child: Node) => Node,
	kept: ReadonlySet<string>,
): T {
	const copy: Record<string, unknown> = { ...node };
	for (const key in copy) {
		if (kept.has(key)) continue;
		const value = copy[key];
		if (Array.isArray(value))
			copy[key] = value.map((item: unknown) => (isNode(item) ? change(item) : item));
		else if (isNode(value)) copy[key] = change(value);
	}
	return copy as unknown as T;
}

/** Whether a node of the tree passes `test`, not looking inside one `closed` names. */
export function hasNode(
	root: Node,
	test: (node: Node, parent: Node | null) => boolean,
	closed?: (node: Node) => boolean,
): boolean {
	let found = false;
	walk(root, {
		enter(node, path) {
			if (test(node, path.parent)) {
				found = true;
				path.stop();
			} else if (closed?.(node)) path.skip();
		},
	});
	return found;
}

/** The nodes of a list field, without the holes of an array pattern. */
export const asNodes = <T extends Node>(value: Maybe<ReadonlyArray<T | null>>): T[] =>
	value?.filter((node) => node !== null) ?? [];

export function isNode(value: unknown): value is Node {
	return (
		typeof value === 'object' &&
		value !== null &&
		'type' in value &&
		typeof value.type === 'string'
	);
}

export function getIdentifierName(node: Maybe<Node>): string | null {
	if (node?.type === 'JSXNamespacedName') return `${node.namespace.name}:${node.name.name}`;
	return node && 'name' in node && typeof node.name === 'string' ? node.name : null;
}

/** The name a property or member is written under: `a`, `'a'` or `['a']`; null for any other key. */
export function staticKey(key: Node, computed: boolean): string | null {
	if (key.type === 'Identifier') return computed ? null : key.name;
	return is.StringLiteral(key) ? key.value : null;
}

/** As `staticKey`, with numbers too: `0` for `[0]`. */
function writtenKey(key: Node, computed: boolean): string | null {
	return is.NumericLiteral(key) ? String(key.value) : staticKey(key, computed);
}

/** The name a member is read by: `b` of `a.b` and `a['b']`, `0` of `a[0]`; null for a key known only as it runs. */
export const memberKey = ({ property, computed }: MemberExpression): string | null =>
	writtenKey(property, computed);

/** The name an object writes a value under, or a pattern takes it from; null for a key known only as it runs. */
export const propertyKey = ({
	key,
	computed,
}: Property): string | null =>
	writtenKey(key, computed);

export type FunctionExpressionNode = ArrowFunctionExpression | FunctionExpression;
/** A function with a body, which leaves out the overloads and `declare function`s `is.Function` takes in. */
export type FunctionNode = FunctionDeclaration | FunctionExpressionNode;

export function isFunctionExpressionNode(node: Maybe<Node>): node is FunctionExpressionNode {
	return node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression';
}

export function isFunctionNode(node: Maybe<Node>): node is FunctionNode {
	return node?.type === 'FunctionDeclaration' || isFunctionExpressionNode(node);
}

/** The `return`s that leave a function with this body, in source order: none of a function or class inside it. */
export function ownReturns(body: BlockStatement | JSXCodeBlock): ReturnStatement[] {
	const returns: ReturnStatement[] = [];
	walk(body, {
		enter(node, path) {
			if (node.type === 'ReturnStatement') returns.push(node);
			if (is.Function(node) || is.Class(node) || node.type === 'ReturnStatement') path.skip();
		},
	});
	return returns;
}

/** The expressions a function can return: those its own `return`s give, or the whole of a concise arrow's body. */
export function returnedExpressions({ body }: FunctionNode): Expression[] {
	if (!body) return [];
	return body.type === 'BlockStatement'
		? ownReturns(body).flatMap(({ argument }) => argument ?? [])
		: [body];
}

// `false as boolean | 'mixed'` is the value `false` wearing a type. Every pass
// that reads a value out of the AST must see through the assertion, or the
// value looks unknowable and its lowering silently degrades.
/** As Yuku's `unwrap`, and through the type arguments of `f<string>` too. */
export function unwrapTypeAssertion<T extends Maybe<Node>>(
	node: T,
): T extends Wrapper | TSInstantiationExpression ? Expression : T;
export function unwrapTypeAssertion(node: Maybe<Node>): Maybe<Node> {
	let current = node;
	while (is.Wrapper(current) || current?.type === 'TSInstantiationExpression')
		current = current.expression;
	return current;
}
