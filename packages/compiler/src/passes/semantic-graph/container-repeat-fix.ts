import type { DiagnosticFix, SourceEdit } from '../../diagnostics.ts';
import { asNodes, type AnyNode } from '../../ast/nodes.ts';
import { sourceSpan } from '../../ast/source.ts';
import { getElementTagName, isHostTagName, isIgnorableJsxTextNode } from '../../ast/tsrx.ts';

// HTML phrasing content: elements a <span> may hold.
const PHRASING = new Set([
	'a',
	'abbr',
	'b',
	'bdi',
	'bdo',
	'br',
	'button',
	'cite',
	'code',
	'data',
	'dfn',
	'em',
	'i',
	'img',
	'input',
	'kbd',
	'label',
	'mark',
	'meter',
	'output',
	'progress',
	'q',
	's',
	'samp',
	'select',
	'small',
	'span',
	'strong',
	'sub',
	'sup',
	'svg',
	'textarea',
	'time',
	'u',
	'var',
	'wbr',
]);

type RowShape = { readonly tags: Set<string>; text: boolean; components: boolean };

/** The edits that wrap a top-level `@for` in one element, picked from what its rows render. */
export function containerRepeatFix(input: {
	readonly node: AnyNode;
	readonly source: string;
	readonly filename: string;
}): DiagnosticFix | undefined {
	const span = sourceSpan(input.node, input.filename);
	if (!span) return undefined;
	const shape: RowShape = { tags: new Set(), text: false, components: false };
	for (const statement of asNodes((input.node.body as AnyNode | undefined)?.body))
		collectRowShape(statement, shape);
	const wrappers = wrapperChoices(shape);
	if (typeof wrappers === 'string') return { span, noEditReason: wrappers };
	return {
		span,
		choices: wrappers.map((tag) => ({
			label: `<${tag}>`,
			edits: wrapEdits(input.source, span.start, span.end, input.filename, tag),
		})),
	};
}

function collectRowShape(node: AnyNode | undefined, shape: RowShape): void {
	if (!node) return;
	switch (node.type) {
		case 'Element':
		case 'JSXElement': {
			const tag = getElementTagName(node);
			if (tag && isHostTagName(tag)) shape.tags.add(tag);
			else shape.components = true;
			return;
		}
		case 'JSXFragment':
			for (const child of asNodes(node.children)) collectRowShape(child, shape);
			return;
		case 'BlockStatement':
			for (const child of asNodes(node.body)) collectRowShape(child, shape);
			return;
		case 'IfStatement':
		case 'JSXIfExpression':
			collectRowShape(node.consequent as AnyNode | undefined, shape);
			collectRowShape(node.alternate as AnyNode | undefined, shape);
			return;
		case 'SwitchStatement':
		case 'JSXSwitchExpression':
			for (const branch of asNodes(node.cases))
				for (const child of asNodes(branch.consequent)) collectRowShape(child, shape);
			return;
		case 'ForOfStatement':
		case 'JSXForExpression':
			collectRowShape(node.body as AnyNode | undefined, shape);
			return;
		case 'JSXStyleElement':
			return;
		case 'JSXText':
			if (!isIgnorableJsxTextNode(node)) shape.text = true;
			return;
		default:
			shape.text = true;
	}
}

// A string is the reason no wrapper can be offered.
function wrapperChoices(shape: RowShape): ReadonlyArray<string> | string {
	const tags = [...shape.tags];
	const only = (allowed: ReadonlyArray<string>) =>
		tags.length > 0 &&
		!shape.text &&
		!shape.components &&
		tags.every((tag) => allowed.includes(tag));
	if (only(['li'])) return ['ul', 'ol'];
	if (only(['tr'])) return ['tbody'];
	if (only(['dt', 'dd', 'div']) && !tags.every((tag) => tag === 'div')) return ['dl'];
	if (
		tags.some((tag) => ['li', 'tr', 'td', 'th', 'dt', 'dd', 'option', 'optgroup'].includes(tag))
	)
		return 'The rows mix elements that each need a particular parent, so no one element fits them all.';
	if (shape.components) return tags.every((tag) => PHRASING.has(tag)) ? ['span', 'div'] : ['div'];
	return tags.every((tag) => PHRASING.has(tag)) ? ['span'] : ['div'];
}

function wrapEdits(
	source: string,
	start: number,
	end: number,
	filename: string,
	tag: string,
): ReadonlyArray<SourceEdit> {
	const lineStart = source.lastIndexOf('\n', start - 1) + 1;
	const indent = source.slice(lineStart, start);
	const insert = (at: number, text: string): SourceEdit => ({
		filename,
		start: at,
		end: at,
		text,
	});
	if (indent.trim() !== '') return [insert(start, `<${tag}>`), insert(end, `</${tag}>`)];
	const unit = indent.startsWith(' ') ? '  ' : '\t';
	const edits = [insert(start, `<${tag}>\n${indent}${unit}`)];
	for (
		let at = source.indexOf('\n', start);
		at !== -1 && at < end;
		at = source.indexOf('\n', at + 1)
	)
		if (source[at + 1] !== '\n') edits.push(insert(at + 1, unit));
	edits.push(insert(end, `\n${indent}</${tag}>`));
	return edits;
}
