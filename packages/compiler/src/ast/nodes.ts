import type {} from '@tsrx/yuku';
import type {
	ArrowFunctionExpression,
	Expression,
	FunctionDeclaration,
	FunctionExpression,
	Node,
	TSInstantiationExpression,
} from 'yuku';
import { is, type Wrapper } from 'yuku/utils';

/** A node read without its type, in the files that do not use Yuku's `Node` yet. */
export type AnyNode = {
	readonly type?: string;
	readonly start?: number;
	readonly end?: number;
	readonly [key: string]: unknown;
};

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

export function walkNode(node: Maybe<Node>, visit: (node: Node) => void): void;
export function walkNode(node: Maybe<AnyNode>, visit: (node: AnyNode) => void): void;
export function walkNode(node: Maybe<Node | AnyNode>, visit: (node: never) => void): void {
	if (node && typeof node === 'object') walkFields(node as AnyNode, visit as (node: AnyNode) => void);
}

function walkFields(node: AnyNode, visit: (node: AnyNode) => void): void {
	visit(node);

	// Same order as childNodes, without building its array at every node.
	for (const key in node) {
		if (ignoredWalkKeys.has(key)) continue;
		const value = node[key];
		if (Array.isArray(value)) {
			for (const item of value) if (isNode(item)) walkFields(item, visit);
		} else if (isNode(value)) walkFields(value, visit);
	}
}

export function childNodes(node: Node): Node[];
export function childNodes(node: AnyNode): AnyNode[];
export function childNodes(node: Node | AnyNode): Array<Node | AnyNode> {
	const children: AnyNode[] = [];
	forEachChildNode(node as AnyNode, (child) => children.push(child));
	return children;
}

/** Calls `visit` on each child `childNodes` would list, in the same order, without building the list. */
export function forEachChildNode(node: Node, visit: (child: Node) => void): void;
export function forEachChildNode(node: AnyNode, visit: (child: AnyNode) => void): void;
export function forEachChildNode(node: Node | AnyNode, visit: (child: never) => void): void {
	const call = visit as (child: AnyNode) => void;
	const fields = node as AnyNode;
	// for-in over these plain parser objects skips the entry-pair arrays Object.entries allocates.
	for (const key in fields) {
		if (ignoredWalkKeys.has(key)) continue;
		const value = fields[key];
		if (Array.isArray(value)) {
			for (const item of value) if (isNode(item)) call(item);
		} else if (isNode(value)) call(value);
	}
}

/** The nodes of a list field, without the holes of an array pattern. */
export function asNodes<T extends Node>(value: Maybe<ReadonlyArray<T | null>>): T[];
export function asNodes(value: unknown): AnyNode[];
export function asNodes(value: unknown): unknown[] {
	return Array.isArray(value) ? value.filter(isNode) : [];
}

export function isNode(value: unknown): value is AnyNode {
	return (
		typeof value === 'object' && value !== null && typeof (value as AnyNode).type === 'string'
	);
}

export function getIdentifierName(node: Maybe<Node | AnyNode>): string | null {
	const named = node as Maybe<AnyNode>;
	if (named?.type === 'JSXNamespacedName') {
		const namespace = getIdentifierName(named.namespace as AnyNode | undefined);
		const name = getIdentifierName(named.name as AnyNode | undefined);
		return namespace && name ? `${namespace}:${name}` : null;
	}
	return typeof named?.name === 'string' ? named.name : null;
}

export type FunctionExpressionNode = ArrowFunctionExpression | FunctionExpression;
/** A function with a body, which leaves out the overloads and `declare function`s `is.Function` takes in. */
export type FunctionNode = FunctionDeclaration | FunctionExpressionNode;

export function isFunctionExpressionNode(node: Maybe<Node>): node is FunctionExpressionNode;
export function isFunctionExpressionNode(node: Maybe<AnyNode>): boolean;
export function isFunctionExpressionNode(node: Maybe<Node | AnyNode>): boolean {
	return node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression';
}

export function isFunctionNode(node: Maybe<Node>): node is FunctionNode;
export function isFunctionNode(node: Maybe<AnyNode>): boolean;
export function isFunctionNode(node: Maybe<Node | AnyNode>): boolean {
	return node?.type === 'FunctionDeclaration' || isFunctionExpressionNode(node as AnyNode);
}

// `false as boolean | 'mixed'` is the value `false` wearing a type. Every pass
// that reads a value out of the AST must see through the assertion, or the
// value looks unknowable and its lowering silently degrades.
/** As Yuku's `unwrap`, and through the type arguments of `f<string>` too. */
export function unwrapTypeAssertion<T extends Maybe<Node>>(
	node: T,
): T extends Wrapper | TSInstantiationExpression ? Expression : T;
export function unwrapTypeAssertion(node: AnyNode | undefined): AnyNode | undefined;
export function unwrapTypeAssertion(node: Maybe<Node | AnyNode>): Maybe<Node | AnyNode> {
	let current = node as Maybe<Node>;
	while (is.Wrapper(current) || current?.type === 'TSInstantiationExpression')
		current = current.expression;
	return current;
}
