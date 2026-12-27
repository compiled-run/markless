import type { JSXIfExpression } from '@markless/yuku';
import type { Expression, Node, NodeType, Program } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { isEventAttribute } from './event-attribute.ts';
import { fragmentAround } from './fragment.ts';
import { isNode } from './nodes.ts';
import { takeOffTypes } from './markup-values.ts';
import { expressionSource } from './source.ts';
import {
	getDynamicTagExpression,
	getElementTagName,
	isHostTagName,
	unwrapExpressionContainer,
} from './tsrx.ts';

type Fields = Record<string, unknown>;

/** Settles markup once for every later pass: types and parentheses around a whole value come off, as {@link takeOffTypes} says, and `@for (...) {...} @empty { arm }` whose arm holds a component, control flow or an element the list cannot finish by itself becomes the list followed by `@if (!list?.length) { arm }`. */
export function settleMarkup(program: Program, source: string): void {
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
					takeOffTypes(child);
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
				takeOffTypes(child);
				if (tried) inTry.add(child);
				const arm = tried ? undefined : emptyArmOf(child, source);
				if (!arm) continue;
				pending.push(arm);
				fields[key] = fragmentAround([child, arm]);
			}
		}
	}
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

function holds(node: Node, wanted: (node: Node) => boolean): boolean {
	if (wanted(node)) return true;
	const fields = node as Node & Fields;
	for (const key in fields) {
		const value = fields[key];
		for (const child of Array.isArray(value) ? value : [value])
			if (isNode(child) && holds(child as Node, wanted)) return true;
	}
	return false;
}

const CHOSEN_VALUES = [
	'ArrayExpression',
	'ConditionalExpression',
	'LogicalExpression',
	'ObjectExpression',
] as const satisfies readonly NodeType[];

// An element with a handler, or with a class or style that is worked out as it renders.
function isWired(node: Node): boolean {
	if (node.type !== 'JSXAttribute' || node.name.type !== 'JSXIdentifier') return false;
	const { name } = node.name;
	if (isEventAttribute(name) || name === 'attach') return true;
	const value = (name === 'class' || name === 'style') && unwrapExpressionContainer(node.value);
	return !!value && is.oneOf(value, CHOSEN_VALUES);
}

const isSpread = (node: Node): boolean => node.type === 'JSXSpreadAttribute';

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
	// The list renders an arm of plain markup and live values itself; an @if refuses to rebuild a spread.
	const constructs = holds(empty, isConstruct);
	if (!constructs && (!holds(empty, isWired) || holds(empty, isSpread))) return undefined;
	node.empty = null;
	const authored = expressionSource(collection, source);
	const grouped = !is.oneOf(collection, MEMBER_OBJECTS);
	const list = grouped ? `(${authored})` : authored;
	const at = (syntheticSource: string) => ({
		start: collection.start,
		end: collection.start,
		syntheticSource,
	});
	const read = (): Expression => {
		const copy: Expression = structuredClone(collection);
		return grouped ? { type: 'ParenthesizedExpression', expression: copy, ...at(list) } : copy;
	};
	const count = (name: 'length' | 'size'): Expression => {
		const spelled = at(`${list}?.${name}`);
		return {
			type: 'ChainExpression',
			expression: {
				type: 'MemberExpression',
				object: read(),
				property: { type: 'Identifier', name, ...at(name) },
				computed: false,
				optional: true,
				...spelled,
			},
			...spelled,
		};
	};
	const either = (left: Expression, right: Expression, spelled: string): Expression => ({
		type: 'LogicalExpression',
		operator: '??',
		left,
		right,
		...at(spelled),
	});
	const sized = `${list}?.length ?? ${list}?.size`;
	// A Set counts by size; what counts by neither shows its rows, as a list whose arm is not lowered does.
	const filled: Expression = constructs
		? count('length')
		: {
				type: 'ParenthesizedExpression',
				expression: either(either(count('length'), count('size'), sized), read(), `${sized} ?? ${list}`),
				...at(`(${sized} ?? ${list})`),
			};
	return {
		type: 'JSXIfExpression',
		start: empty.start,
		end: empty.end,
		statementType: 'IfStatement',
		test: {
			type: 'UnaryExpression',
			operator: '!',
			prefix: true,
			argument: filled,
			...at(constructs ? `!${list}?.length` : `!(${sized} ?? ${list})`),
		},
		consequent: empty,
		alternate: null,
	};
}
