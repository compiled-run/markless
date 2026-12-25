import type { Node } from 'yuku';
import type { SourceSpan } from '../artifacts.ts';
import type { AnyNode } from './nodes.ts';

declare module 'yuku' {
	interface BaseNode {
		/** The text of a node the compiler wrote rather than the author, such as an `@empty` arm's test. */
		syntheticSource?: string;
	}
}

type Spanned = Pick<Node, 'start' | 'end' | 'syntheticSource'>;

export function expressionSource(node: Node | AnyNode, source: string): string {
	const { start, end, syntheticSource } = node as Partial<Spanned>;
	if (typeof syntheticSource === 'string') return syntheticSource;
	if (typeof start !== 'number' || typeof end !== 'number') return '';

	return source.slice(start, end).trim();
}

/**
 * A function parameter as the target of a `const` that binds it. An optional
 * parameter (`ink?: string`) is spelled without its `?`, which only a parameter
 * may carry, and its type gains the `undefined` the `?` stood for.
 */
export function parameterBindingSource(parameter: Node | AnyNode, source: string): string {
	const node = parameter as Node;
	if (node.type !== 'Identifier' || node.optional !== true) return expressionSource(node, source);
	const type = node.typeAnnotation
		? expressionSource(node.typeAnnotation.typeAnnotation, source)
		: '';
	return type ? `${node.name}: (${type}) | undefined` : node.name;
}

export function expressionSourceOrFallback(
	node: Node | AnyNode | undefined,
	source: string,
	fallback: string,
): string {
	if (!node) return fallback;

	return expressionSource(node, source) || fallback;
}

export function sourceSpan(node: Node, filename: string): SourceSpan;
export function sourceSpan(node: AnyNode, filename: string): SourceSpan | undefined;
export function sourceSpan(node: Node | AnyNode, filename: string): SourceSpan | undefined {
	const { start, end } = node;
	if (typeof start !== 'number' || typeof end !== 'number') return undefined;

	return { filename, start, end };
}
