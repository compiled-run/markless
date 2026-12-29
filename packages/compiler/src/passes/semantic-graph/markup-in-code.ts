import type { JSXCodeBlock } from '@markless/yuku';
import {
	walk,
	type ArrowFunctionExpression,
	type CallExpression,
	type Node,
	type Program,
} from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import type { SemanticGraphDiagnostic } from '../../artifacts.ts';
import { isFunctionNode, memberKey } from '../../ast/nodes.ts';
import { expressionSource } from '../../ast/source.ts';
import { isIgnorableStaticTextNode, isStaticTextNode, moduleComponents } from '../../ast/tsrx.ts';
import { findAll } from '../../js-ast.ts';
import {
	controlFlowSpellingDiagnostic,
	markupOutsideComponentDiagnostic,
	templateAsValueDiagnostic,
} from './diagnostics.ts';

type Place = { readonly parent: Node | null; ancestors(): Node[]; skip(): void };

/** The `@` block markup was meant to stand in, spelled with the author's own condition or list; null when nothing around it says. */
type Meant = string | null;

/**
 * Refuses markup in a component's code, where no template holds it: under a condition or a list it is told
 * the `@` block to write, anywhere else that a template is not a value.
 */
export function collectMarkupInCode(input: {
	readonly block: JSXCodeBlock;
	readonly source: string;
	readonly filename: string;
	/** Markup another rule has already reported. */
	readonly reported: WeakSet<object>;
}): SemanticGraphDiagnostic[] {
	const { filename, reported, source } = input;
	const diagnostics: SemanticGraphDiagnostic[] = [];
	const sites = new Set<Node>();
	const visit = (markup: Node, place: Place): void => {
		if (place.parent && HOLDS_MARKUP.has(place.parent.type)) return;
		const above = place.ancestors();
		if (isArm(above, above.length - 1)) return;
		place.skip();
		const found = siteOf(markup, above, source);
		if (!found || sites.has(found.site)) return;
		sites.add(found.site);
		if (reported.has(markup)) return;
		diagnostics.push(
			found.meant === null
				? templateAsValueDiagnostic({
						siteSource: brief(found.shown, source),
						node: markup,
						filename,
					})
				: controlFlowSpellingDiagnostic({
						spelled: found.meant,
						node: found.shown,
						filename,
					}),
		);
	};
	walk(input.block, { JSXElement: visit, JSXFragment: visit, JSXStyleElement: visit });
	return diagnostics;
}

/** Markup in the file's own code, outside every component: one report for each constant or statement that holds some. */
export function collectMarkupOutsideComponents(input: {
	readonly program: Program;
	readonly source: string;
	readonly filename: string;
}): SemanticGraphDiagnostic[] {
	const { filename, program, source } = input;
	const components = new Set<Node>(moduleComponents(program).map(({ block }) => block));
	const diagnostics: SemanticGraphDiagnostic[] = [];
	const holders = new Set<Node>();
	const visit = (markup: Node, place: Place): void => {
		place.skip();
		if (components.has(markup)) return;
		const above = place.ancestors();
		const constant = above.find((node) => node.type === 'VariableDeclarator');
		const holder = constant ?? above[1];
		// Elements that stand alone as a statement are in no value.
		if (!holder || holder.type === 'ExpressionStatement' || holders.has(holder)) return;
		holders.add(holder);
		const id = constant?.type === 'VariableDeclarator' ? constant.id : undefined;
		diagnostics.push(
			markupOutsideComponentDiagnostic({
				...(id?.type === 'Identifier' ? { name: id.name } : {}),
				whole: constant?.type === 'VariableDeclarator' && !!constant.init && bareMarkup(constant.init),
				elements: brief(markup, source),
				node: markup,
				filename,
			}),
		);
	};
	walk(program, {
		JSXElement: visit,
		JSXFragment: visit,
		JSXStyleElement: visit,
		JSXCodeBlock: visit,
	});
	return diagnostics;
}

/** Whether any markup stands inside an expression. */
export const holdsMarkup = (expression: Node): boolean => findAll(expression, MARKUP).length > 0;

const HOLDS_MARKUP: ReadonlySet<string> = new Set(['JSXElement', 'JSXFragment', 'JSXCodeBlock']);

/** Whether `above[at]` is the body of an `@` block. */
function isArm(above: readonly Node[], at: number): boolean {
	const body = above[at];
	let owner = above[at - 1];
	if (body?.type === 'SwitchCase') return owner?.type === 'JSXSwitchExpression';
	if (body?.type !== 'BlockStatement') return false;
	if (owner?.type === 'SwitchCase') return above[at - 2]?.type === 'JSXSwitchExpression';
	if (owner?.type === 'CatchClause') return above[at - 2]?.type === 'JSXTryExpression';
	// An `@else if` is an `if` in the alternate of the one before it.
	for (let up = at - 1; owner?.type === 'IfStatement'; up--) {
		const before = above[up - 1];
		if (before?.type !== 'IfStatement' && before?.type !== 'JSXIfExpression') return false;
		if (before.alternate !== owner) return false;
		owner = before;
	}
	return (
		owner?.type === 'JSXIfExpression' ||
		owner?.type === 'JSXForExpression' ||
		owner?.type === 'JSXTryExpression'
	);
}

/** The braces or the statement the markup stands in, one report each; null where a component returns it, which has a rule of its own. */
function siteOf(
	markup: Node,
	above: readonly Node[],
	source: string,
): { readonly site: Node; readonly shown: Node; readonly meant: Meant } | null {
	let meant: Meant = null;
	let inFunction = false;
	let returned = false;
	for (let at = above.length - 1; at >= 0; at--) {
		const node = above[at]!;
		const child = above[at + 1] ?? markup;
		if (node.type === 'JSXExpressionContainer') {
			const holder = above[at - 1];
			if (holder?.type === 'JSXAttribute') return { site: node, shown: node, meant: null };
			// What an `if` or a `for` without its `@` leaves: its words as text, then its block as braces.
			if (
				meant === null &&
				bareMarkup(node.expression) &&
				followsText(node, holder) &&
				holder
			)
				return {
					site: holder,
					shown: node,
					meant: '`@if (...) { ... }` or `@for (...) { ... }`',
				};
			return { site: node, shown: node, meant };
		}
		if (node.type === 'JSXCodeBlock' || isArm(above, at)) {
			if (returned && !inFunction) return null;
			return { site: child, shown: child, meant };
		}
		if (node.type.startsWith('JSX')) return { site: node, shown: node, meant: null };
		if (node.type === 'ReturnStatement') returned = true;
		meant = meantAt(node, child, above[at - 1], markup, source) ?? meant;
		if (isFunctionNode(node)) inFunction = true;
	}
	return null;
}

const bareMarkup = (node: Node): boolean =>
	node.type === 'ParenthesizedExpression' ? bareMarkup(node.expression) : is.oneOf(node, MARKUP);

const MARKUP = ['JSXElement', 'JSXFragment', 'JSXStyleElement'] as const;

function followsText(node: Node, holder: Node | undefined): boolean {
	if (holder?.type !== 'JSXElement' && holder?.type !== 'JSXFragment') return false;
	const before = holder.children
		.slice(
			0,
			holder.children.findIndex((child) => child === node),
		)
		.findLast((child) => !isIgnorableStaticTextNode(child));
	return !!before && isStaticTextNode(before);
}

function meantAt(
	node: Node,
	child: Node,
	parent: Node | undefined,
	markup: Node,
	source: string,
): Meant {
	const code = (part: Node) => brief(part, source);
	switch (node.type) {
		case 'ConditionalExpression': {
			if (child === node.test) return null;
			if (isNothing(node.consequent))
				return `\`@if (${negated(node.test, source)}) { ... }\``;
			return `\`@if (${code(node.test)}) { ... }${isNothing(node.alternate) ? '' : ' @else { ... }'}\``;
		}
		case 'LogicalExpression':
			if (child === node.left) return null;
			if (node.operator === '&&') return `\`@if (${code(node.left)}) { ... }\``;
			return `\`@if (${node.operator === '??' ? `${code(node.left)} == null` : negated(node.left, source)}) { ... }\``;
		case 'IfStatement':
			if (child === node.test) return null;
			return `\`@if (${code(node.test)}) { ... }${node.alternate ? ' @else { ... }' : ''}\``;
		case 'SwitchCase':
			return parent?.type === 'SwitchStatement'
				? `\`@switch (${code(parent.discriminant)}) { @case ...: { ... } }\``
				: null;
		case 'ForOfStatement':
			return child === node.body
				? `\`@for (${code(node.left)} of ${code(node.right)}; key ${keyOf(markup, loopItem(node.left), source)}) { ... }\``
				: null;
		case 'ForStatement':
		case 'ForInStatement':
		case 'WhileStatement':
		case 'DoWhileStatement':
			return child === node.body ? '`@for (const item of items; key item.id) { ... }`' : null;
		case 'ArrowFunctionExpression':
		case 'FunctionExpression':
			return parent?.type === 'CallExpression' && parent.arguments[0] === node
				? mappedList(parent, node.params, markup, source)
				: null;
		default:
			return null;
	}
}

/** `items.map((item) => <li/>)` as the `@for` over the same list. */
function mappedList(
	call: CallExpression,
	params: ArrowFunctionExpression['params'],
	markup: Node,
	source: string,
): Meant {
	const { callee } = call;
	if (callee.type !== 'MemberExpression' || !LIST_METHODS.has(memberKey(callee) ?? ''))
		return null;
	const [item, index] = params;
	const name = item ? brief(item, source) : 'item';
	const at = index ? `; index ${brief(index, source)}` : '';
	return `\`@for (const ${name} of ${brief(callee.object, source)}${at}; key ${keyOf(markup, item, source)}) { ... }\``;
}

const LIST_METHODS: ReadonlySet<string> = new Set(['map', 'flatMap']);

/** The `key` the author gave the markup; without one the item's `id`, or the item itself where the markup reads no field of it. */
function keyOf(markup: Node, item: Node | undefined, source: string): string {
	const attributes = markup.type === 'JSXElement' ? markup.openingElement.attributes : [];
	for (const attribute of attributes)
		if (
			attribute.type === 'JSXAttribute' &&
			attribute.name.type === 'JSXIdentifier' &&
			attribute.name.name === 'key' &&
			attribute.value?.type === 'JSXExpressionContainer'
		)
			return brief(attribute.value.expression, source);
	if (item?.type !== 'Identifier') return '...';
	const readsField = findAll(markup, 'MemberExpression').some(
		(read) =>
			read.type === 'MemberExpression' &&
			read.object.type === 'Identifier' &&
			read.object.name === item.name,
	);
	return readsField ? `${item.name}.id` : item.name;
}

const loopItem = (left: Node): Node | undefined =>
	left.type === 'VariableDeclaration' ? left.declarations[0]?.id : left;

function isNothing(node: Node): boolean {
	if (node.type === 'ParenthesizedExpression') return isNothing(node.expression);
	if (node.type === 'Identifier') return node.name === 'undefined';
	return (
		node.type === 'Literal' &&
		(node.value === null || node.value === false || node.value === '')
	);
}

const negated = (node: Node, source: string): string =>
	is.oneOf(node, STANDS_ALONE) ? `!${brief(node, source)}` : `!(${brief(node, source)})`;

const STANDS_ALONE = [
	'Identifier',
	'MemberExpression',
	'CallExpression',
	'ParenthesizedExpression',
] as const;

/** Short code as it was written, or `...` where a message has no room for it. */
function brief(node: Node, source: string): string {
	const written = expressionSource(node, source);
	return written.length > 60 || written.includes('\n') ? '...' : written;
}
