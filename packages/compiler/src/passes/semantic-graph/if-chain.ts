import type { JSXIfExpression } from '@markless/yuku';
import type { Expression, Node } from '@markless/yuku/yuku';
import { tsrxNode } from '../../ast/tsrx.ts';

// The parser nests each `@else if` in the previous link's `alternate`; the whole chain is one branch site.
export type IfChain = {
	readonly tests: ReadonlyArray<Expression>;
	// `tests.length + 1` entries; the last is the final @else or undefined.
	readonly arms: ReadonlyArray<Node | undefined>;
	// The nested JSXIfExpression links, which are not branch sites of their own.
	readonly links: ReadonlyArray<JSXIfExpression>;
};

/** The `@else if` after a link, or null when its `alternate` is a final `@else` or nothing. */
export function elseIfLink({ alternate }: JSXIfExpression): JSXIfExpression | null {
	const link = alternate && tsrxNode(alternate);
	return link?.type === 'JSXIfExpression' ? link : null;
}

export function ifChainOf(node: JSXIfExpression): IfChain {
	const all: JSXIfExpression[] = [];
	for (let link: JSXIfExpression | null = node; link; link = elseIfLink(link)) all.push(link);
	return {
		tests: all.map((link) => link.test),
		arms: [...all.map((link) => link.consequent), all.at(-1)!.alternate ?? undefined],
		links: all.slice(1),
	};
}

/** An arm body's statements: a block's body, or the one node the arm is. */
export function armStatements(arm: Node | undefined): Node[] {
	if (!arm) return [];
	return arm.type === 'BlockStatement' ? arm.body : [arm];
}
