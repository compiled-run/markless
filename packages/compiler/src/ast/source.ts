import type { SourceSpan } from '../artifacts.ts';
import type { AnyNode } from './nodes.ts';

/** The text of a node the compiler wrote rather than the author, such as an `@empty` arm's test. */
export const SYNTHETIC_SOURCE = 'syntheticSource';

export function expressionSource(node: AnyNode, source: string): string {
	const synthetic = node[SYNTHETIC_SOURCE];
	if (typeof synthetic === 'string') return synthetic;
	if (typeof node.start !== 'number' || typeof node.end !== 'number') return '';

	return source.slice(node.start, node.end).trim();
}

/**
 * A function parameter as the target of a `const` that binds it. An optional
 * parameter (`ink?: string`) is spelled without its `?`, which only a parameter
 * may carry, and its type gains the `undefined` the `?` stood for.
 */
export function parameterBindingSource(parameter: AnyNode, source: string): string {
	if (parameter.type !== 'Identifier' || parameter.optional !== true) {
		return expressionSource(parameter, source);
	}
	const annotation = (parameter.typeAnnotation as AnyNode | null | undefined)?.typeAnnotation as
		| AnyNode
		| undefined;
	const type = annotation ? expressionSource(annotation, source) : '';
	return type ? `${String(parameter.name)}: (${type}) | undefined` : String(parameter.name);
}

export function expressionSourceOrFallback(
	node: AnyNode | undefined,
	source: string,
	fallback: string,
): string {
	if (!node) return fallback;

	return expressionSource(node, source) || fallback;
}

export function sourceSpan(node: AnyNode, filename: string): SourceSpan | undefined {
	if (typeof node.start !== 'number' || typeof node.end !== 'number') return undefined;

	return {
		filename,
		start: node.start,
		end: node.end,
	};
}
