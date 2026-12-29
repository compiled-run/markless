import type { JSXIfExpression } from '@markless/yuku';
import { walk, type JSXChild, type JSXFragment, type Node, type Program, type Statement } from '@markless/yuku/yuku';
import { fragmentAround } from './fragment.ts';
import { childNodes } from './nodes.ts';
import { patternIdentifiers } from './patterns.ts';
import { isProjectedChildren } from './projected-children.ts';
import { isConstantTextNode, moduleComponents, tsrxNode, type ModuleComponent } from './tsrx.ts';

/**
 * Text that can change needs an element to be found by, and at the root of a component there is none:
 * `@{ <>{count}</> }` becomes `@{ <>@if (true) { <>{count}</> }</> }`, whose comments place it wherever the component stands.
 */
export function placeRootText(program: Program): void {
	for (const component of moduleComponents(program)) {
		const names = changingNames(component);
		if (names.size === 0) continue;
		for (const statement of childNodes(component.block)) {
			const root = statement.type === 'ReturnStatement' ? statement.argument : tsrxNode(statement);
			if (root) placeAt(root, names);
		}
	}
}

// The parts of a @try stand straight in the root as well; an @if or @switch there draws its own text again.
function placeAt(node: Node, names: ReadonlySet<string>): void {
	if (node.type === 'JSXFragment') placeIn(node, names);
	if (node.type !== 'JSXTryExpression') return;
	for (const part of [node.block, node.pending, node.handler?.body])
		for (const statement of part?.body ?? []) placeAt(tsrxNode(statement), names);
}

function placeIn(fragment: JSXFragment, names: ReadonlySet<string>): void {
	const children: Node[] = [];
	let run: Node[] = [];
	const close = () => {
		children.push(...placeTextRun(run, (child) => isChangingText(child, names)));
		run = [];
	};
	for (const child of fragment.children) {
		if (isConstantTextNode(child) || isChangingText(child, names)) {
			run.push(child);
			continue;
		}
		close();
		placeAt(child, names);
		children.push(child);
	}
	close();
	fragment.children = children as JSXChild[];
}

function isChangingText(child: Node, names: ReadonlySet<string>): boolean {
	if (child.type !== 'JSXExpressionContainer' || isConstantTextNode(child) || isProjectedChildren(child.expression)) return false;
	return !holdsMarkup(child) && readsAny(child, names);
}

// What a component reads from outside itself never changes on the page.
function changingNames({ node, block }: ModuleComponent): ReadonlySet<string> {
	const locals = childNodes(block).flatMap((statement) =>
		statement.type === 'VariableDeclaration' ? statement.declarations.map(({ id }) => id) : [],
	);
	return new Set([...node.params, ...locals].flatMap(patternIdentifiers).map(({ name }) => name));
}

function readsAny(expression: Node, names: ReadonlySet<string>): boolean {
	let found = false;
	walk(expression, {
		Identifier: ({ name }) => {
			found ||= names.has(name);
		},
	});
	return found;
}

export function holdsMarkup(expression: Node): boolean {
	let found = false;
	const seen = () => {
		found = true;
	};
	walk(expression, { JSXElement: seen, JSXFragment: seen, JSXCodeBlock: seen });
	return found;
}

const placed = new WeakSet<Node>();

/** Whether a node is the block this step put around text, and so text to whoever asks what the author wrote. */
export const isPlacedText = (node: Node): boolean => placed.has(node);

/** A run of text with what changes in it in one block that always shows, for the comments a block is found by. */
export function placeTextRun(run: readonly Node[], changes: (child: Node) => boolean): readonly Node[] {
	const first = run.findIndex(changes);
	const last = run.findLastIndex(changes);
	return first < 0 ? run : [...run.slice(0, first), alwaysShown(run.slice(first, last + 1)), ...run.slice(last + 1)];
}

function alwaysShown(children: readonly Node[]): JSXIfExpression {
	const { start } = children[0]!;
	const { end } = children[children.length - 1]!;
	const block: JSXIfExpression = {
		type: 'JSXIfExpression',
		start,
		end,
		statementType: 'IfStatement',
		test: { type: 'Literal', value: true, raw: 'true', start, end: start, syntheticSource: 'true' },
		consequent: { type: 'BlockStatement', start, end, body: [tsrxNode(fragmentAround(children)) as Statement] },
		alternate: null,
	};
	placed.add(block);
	return block;
}
