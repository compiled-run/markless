import { expressionSource, SYNTHETIC_SOURCE } from './source.ts';
import type { AnyNode } from './nodes.ts';
import { getDynamicTagExpression, getElementTagName, isHostTagName } from './tsrx.ts';

type Node = { type?: unknown; start?: unknown; end?: unknown; [key: string]: unknown };

/** Lowers `@for (...) {...} @empty { arm }` whose arm holds a component or control flow to the list followed by `@if (!list?.length) { arm }`, so every later pass treats the arm as an `@if` arm. */
export function lowerEmptyArms(program: object, source: string): void {
	const pending: Node[] = [program as Node];
	const armBodies = new Set<unknown>();
	const inTry = new Set<Node>();
	while (pending.length > 0) {
		const node = pending.pop()!;
		const tried = inTry.has(node) || node.type === 'JSXTryExpression';
		if (node.type === 'JSXIfExpression')
			for (const arm of [node.consequent, node.alternate] as Array<Node | null>)
				if (arm?.type === 'BlockStatement') armBodies.add(arm.body);
		if (node.type === 'JSXSwitchExpression')
			for (const switchCase of node.cases as Node[]) armBodies.add(switchCase.consequent);
		for (const key in node) {
			const value = node[key];
			if (!value || typeof value !== 'object') continue;
			if (Array.isArray(value)) {
				// Rows that are a whole @if or @switch arm rebuild with that arm, @empty included.
				const wholeArm = armBodies.has(value) && value.filter(rendersNode).length === 1;
				for (let index = value.length - 1; index >= 0; index -= 1) {
					const child = value[index] as Node | null;
					if (!child || typeof child.type !== 'string') continue;
					pending.push(child);
					if (tried) inTry.add(child);
					// An @if reading a @try's value does not render in its pending shell, so lists there keep @empty.
					const arm = wholeArm || tried ? undefined : emptyArmOf(child, source);
					if (arm) {
						// Rows need one side of plain elements to be placed, so the arm joins the side already holding a construct.
						const before =
							value.slice(0, index).some(isConstruct) && !value.slice(index + 1).some(isConstruct);
						value.splice(before ? index : index + 1, 0, arm);
						pending.push(arm);
					}
				}
			} else if (typeof (value as Node).type === 'string') {
				const child = value as Node;
				pending.push(child);
				if (tried) inTry.add(child);
				const arm = tried ? undefined : emptyArmOf(child, source);
				if (!arm) continue;
				pending.push(arm);
				node[key] = {
					type: 'JSXFragment',
					start: child.start,
					end: arm.end,
					openingFragment: null,
					children: [child, arm],
					closingFragment: null,
				};
			}
		}
	}
}

const CONSTRUCTS = new Set(['JSXIfExpression', 'JSXForExpression', 'JSXSwitchExpression', 'JSXTryExpression']);

function isConstruct(node: Node | null): boolean {
	if (!node || typeof node.type !== 'string') return false;
	if (CONSTRUCTS.has(node.type)) return true;
	if (node.type !== 'JSXElement' && node.type !== 'Element') return false;
	const element = node as AnyNode;
	const name = getElementTagName(element);
	return getDynamicTagExpression(element) !== undefined || !name || !isHostTagName(name);
}

function holdsConstruct(node: Node): boolean {
	if (isConstruct(node)) return true;
	for (const key in node) {
		const value = node[key];
		if (!value || typeof value !== 'object') continue;
		for (const child of (Array.isArray(value) ? value : [value]) as Node[])
			if (child && typeof child.type === 'string' && holdsConstruct(child)) return true;
	}
	return false;
}

function rendersNode(node: Node | null): boolean {
	return !!node && !(node.type === 'JSXText' && String(node.value).trim() === '');
}

// A collection written as one of these reads `.length` without parentheses around it.
const MEMBER_OBJECTS = new Set([
	'Identifier',
	'MemberExpression',
	'CallExpression',
	'ParenthesizedExpression',
	'TSNonNullExpression',
	'ThisExpression',
]);

function emptyArmOf(node: Node, source: string): Node | undefined {
	const empty = node.empty as Node | null | undefined;
	const collection = node.right as Node | null | undefined;
	if (node.type !== 'JSXForExpression' || !empty || !collection) return undefined;
	// The list renders a plain arm itself; only an arm holding a construct needs a branch site.
	if (!holdsConstruct(empty)) return undefined;
	node.empty = null;
	const at = collection.start;
	const authored = expressionSource(collection as AnyNode, source);
	const grouped = !MEMBER_OBJECTS.has(collection.type as string);
	const list = grouped ? `(${authored})` : authored;
	const synthetic = (text: string, shape: Node): Node => ({
		...shape,
		start: at,
		end: at,
		[SYNTHETIC_SOURCE]: text,
	});
	return {
		type: 'JSXIfExpression',
		start: empty.start,
		end: empty.end,
		statementType: 'IfStatement',
		test: synthetic(`!${list}?.length`, {
			type: 'UnaryExpression',
			operator: '!',
			prefix: true,
			argument: synthetic(`${list}?.length`, {
				type: 'ChainExpression',
				expression: synthetic(`${list}?.length`, {
					type: 'MemberExpression',
					object: grouped
						? synthetic(list, {
								type: 'ParenthesizedExpression',
								expression: structuredClone(collection),
							})
						: structuredClone(collection),
					property: synthetic('length', { type: 'Identifier', name: 'length' }),
					computed: false,
					optional: true,
				}),
			}),
		}),
		consequent: empty,
		alternate: null,
	};
}
