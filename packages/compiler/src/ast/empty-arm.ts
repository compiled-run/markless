import type { JSXIfExpression } from '@tsrx/yuku';
import type { Expression, JSXChild, JSXFragment, Node, NodeType, Program } from 'yuku';
import { is } from 'yuku/utils';
import { isNode } from './nodes.ts';
import { expressionSource } from './source.ts';
import { getDynamicTagExpression, getElementTagName, isHostTagName } from './tsrx.ts';

type Fields = Record<string, unknown>;

/** Lowers `@for (...) {...} @empty { arm }` whose arm holds a component or control flow to the list followed by `@if (!list?.length) { arm }`, so every later pass treats the arm as an `@if` arm. */
export function lowerEmptyArms(program: Program, source: string): void {
	const pending: Node[] = [program];
	const armBodies = new Set<unknown>();
	const inTry = new Set<Node>();
	while (pending.length > 0) {
		const node = pending.pop()!;
		const tried = inTry.has(node) || node.type === 'JSXTryExpression';
		if (node.type === 'JSXIfExpression')
			for (const arm of [node.consequent, node.alternate])
				if (arm?.type === 'BlockStatement') armBodies.add(arm.body);
		if (node.type === 'JSXSwitchExpression')
			for (const switchCase of node.cases) armBodies.add(switchCase.consequent);
		const fields = node as Node & Fields;
		for (const key in fields) {
			const value = fields[key];
			if (!value || typeof value !== 'object') continue;
			if (Array.isArray(value)) {
				const list: Array<Node | null> = value;
				// Rows that are a whole @if or @switch arm rebuild with that arm, @empty included.
				const wholeArm = armBodies.has(list) && list.filter(rendersNode).length === 1;
				for (let index = list.length - 1; index >= 0; index -= 1) {
					const child = list[index];
					if (!child || typeof child.type !== 'string') continue;
					pending.push(child);
					if (tried) inTry.add(child);
					// An @if reading a @try's value does not render in its pending shell, so lists there keep @empty.
					const arm = wholeArm || tried ? undefined : emptyArmOf(child, source);
					if (arm) {
						// Rows need one side of plain elements to be placed, so the arm joins the side already holding a construct.
						const before =
							list.slice(0, index).some(isConstruct) && !list.slice(index + 1).some(isConstruct);
						list.splice(before ? index : index + 1, 0, arm);
						pending.push(arm);
					}
				}
			} else if (isNode(value)) {
				const child = value as Node;
				pending.push(child);
				if (tried) inTry.add(child);
				const arm = tried ? undefined : emptyArmOf(child, source);
				if (!arm) continue;
				pending.push(arm);
				fields[key] = fragmentOf(child, arm);
			}
		}
	}
}

function fragmentOf(list: Node, arm: Node): JSXFragment {
	const { start } = list;
	const { end } = arm;
	return {
		type: 'JSXFragment',
		start,
		end,
		openingFragment: { type: 'JSXOpeningFragment', start, end: start },
		children: [list, arm] as JSXChild[],
		closingFragment: { type: 'JSXClosingFragment', start: end, end },
	};
}

const CONSTRUCTS = [
	'JSXIfExpression',
	'JSXForExpression',
	'JSXSwitchExpression',
	'JSXTryExpression',
] as const satisfies readonly NodeType[];

function isConstruct(node: Node | null): boolean {
	if (is.oneOf(node, CONSTRUCTS)) return true;
	if (node?.type !== 'JSXElement') return false;
	const name = getElementTagName(node);
	return getDynamicTagExpression(node) !== undefined || !name || !isHostTagName(name);
}

function holdsConstruct(node: Node): boolean {
	if (isConstruct(node)) return true;
	const fields = node as Node & Fields;
	for (const key in fields) {
		const value = fields[key];
		for (const child of Array.isArray(value) ? value : [value])
			if (isNode(child) && holdsConstruct(child as Node)) return true;
	}
	return false;
}

function rendersNode(node: Node | null): boolean {
	return !!node && !(node.type === 'JSXText' && node.value.trim() === '');
}

// A collection written as one of these reads `.length` without parentheses around it.
const MEMBER_OBJECTS = [
	'Identifier',
	'MemberExpression',
	'CallExpression',
	'ParenthesizedExpression',
	'TSNonNullExpression',
	'ThisExpression',
] as const satisfies readonly NodeType[];

function emptyArmOf(node: Node, source: string): JSXIfExpression | undefined {
	if (node.type !== 'JSXForExpression' || !node.empty) return undefined;
	const { empty, right: collection } = node;
	// The list renders a plain arm itself; only an arm holding a construct needs a branch site.
	if (!holdsConstruct(empty)) return undefined;
	node.empty = null;
	const authored = expressionSource(collection, source);
	const grouped = !is.oneOf(collection, MEMBER_OBJECTS);
	const list = grouped ? `(${authored})` : authored;
	const at = (syntheticSource: string) => ({
		start: collection.start,
		end: collection.start,
		syntheticSource,
	});
	const copy: Expression = structuredClone(collection);
	return {
		type: 'JSXIfExpression',
		start: empty.start,
		end: empty.end,
		statementType: 'IfStatement',
		test: {
			type: 'UnaryExpression',
			operator: '!',
			prefix: true,
			argument: {
				type: 'ChainExpression',
				expression: {
					type: 'MemberExpression',
					object: grouped
						? { type: 'ParenthesizedExpression', expression: copy, ...at(list) }
						: copy,
					property: { type: 'Identifier', name: 'length', ...at('length') },
					computed: false,
					optional: true,
					...at(`${list}?.length`),
				},
				...at(`${list}?.length`),
			},
			...at(`!${list}?.length`),
		},
		consequent: empty,
		alternate: null,
	};
}
