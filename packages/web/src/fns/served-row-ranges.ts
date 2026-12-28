import { PROTOCOL_ROW_COMMENT } from '../../../serializer/src/protocol/page-markers.ts';
import { markupNodes } from '../markup-nodes.ts';
import { pageNodes } from '../resume-anchor-census.ts';
import type {
	ResumeDomComment,
	ResumeDomElement,
	ResumeDomNode,
	ResumeKeyedRepeatRecord,
	ResumeRowContent,
} from '../resume-types.ts';
import type { patchRow } from './row-mint.ts';

// Loaded only by a page with a list whose rows are not one element each.

const ROW_END = `/${PROTOCOL_ROW_COMMENT}`;

type Sibling = ResumeDomNode & { readonly nextSibling?: Sibling | null; readonly data?: string };

/** The row's nodes in order, both of its comments included. */
export function rowRangeNodes(start: ResumeDomNode): ResumeDomNode[] {
	const nodes: ResumeDomNode[] = [start];
	let depth = 0;
	for (let at = (start as Sibling).nextSibling; at; at = at.nextSibling) {
		nodes.push(at);
		if (at.nodeType !== 8) continue;
		if (at.data === PROTOCOL_ROW_COMMENT) depth++;
		else if (at.data === ROW_END && !depth--) break;
	}
	return nodes;
}

/** What the row renders between its comments, shaped as the element an address walks from: a list straight in the row has it as its parent. */
export function rowRangeContent(start: ResumeDomNode): ResumeRowContent {
	return { nodeType: 1, childNodes: rowRangeNodes(start).slice(1, -1) };
}

/** The served rows of a repeat whose rows are ranges, by start comment, found from the elements around them. */
export function servedRowRanges(
	parent: ResumeDomElement,
	repeat: ResumeKeyedRepeatRecord,
	count: number,
): ResumeDomComment[] {
	const starts: Array<readonly [ResumeDomComment, number]> = [];
	let elements = 0,
		depth = 0;
	for (const node of pageNodes(parent)) {
		const data = node.nodeType === 8 ? (node as ResumeDomComment).data : undefined;
		if (data === PROTOCOL_ROW_COMMENT) {
			if (depth++ === 0) starts.push([node as ResumeDomComment, elements]);
		} else if (data === ROW_END) depth--;
		else if (depth === 0 && node.nodeType === 1) elements++;
	}
	const placed =
		repeat.rowEndOffset === undefined
			? starts.filter(([, before]) => before >= (repeat.rowStartOffset ?? 0))
			: starts.filter(([, before]) => elements - before >= repeat.rowEndOffset!);
	return (
		repeat.rowEndOffset === undefined
			? placed.slice(0, count)
			: placed.slice(placed.length - count)
	).map(([start]) => start);
}

/** A built row's nodes between a fresh pair of row comments, siblings in a fragment until the row is placed. */
export function wrapRowRange(
	parent: ResumeDomElement,
	nodes: ReadonlyArray<ResumeDomNode>,
): ResumeDomNode[] {
	const document = parent.ownerDocument as {
		createComment?: (data: string) => ResumeDomNode;
		createDocumentFragment?: () => { append: (...nodes: ResumeDomNode[]) => void };
	};
	const wrapped = [
		document.createComment!(PROTOCOL_ROW_COMMENT),
		...nodes,
		document.createComment!(ROW_END),
	];
	document.createDocumentFragment!().append(...wrapped);
	return wrapped;
}

type Template = NonNullable<ResumeKeyedRepeatRecord['rowTemplate']>;
type LiveNode = ResumeDomNode & { remove?: () => void; before?: (text: string) => void };
type ElementPart = readonly [template: Template, values: ReadonlyArray<number>];
const elementParts = new WeakMap<Template, ElementPart[]>();

/** Writes moved values onto a row's live nodes, element by element and text by text; false means rebuild the row. */
export function patchRowRange(
	mint: { readonly patchRow?: typeof patchRow },
	start: ResumeDomNode,
	repeat: ResumeKeyedRepeatRecord,
	before: ReadonlyArray<unknown>,
	after: ReadonlyArray<unknown>,
): boolean {
	const template = repeat.rowTemplate,
		nodes = rowRangeNodes(start) as LiveNode[],
		live = nodes.filter((node) => node.nodeType === 1),
		same = (value: string | number) =>
			typeof value === 'string' || Object.is(before[value], after[value]);
	let at = 0;
	return !!template?.parts?.every((part) => {
		if (typeof part === 'number') {
			const element = live[at++] as ResumeDomElement,
				[rowTemplate, values] = elementPart(element, template, part);
			return (
				values.every(same) ||
				mint.patchRow?.(
					element,
					{ ...repeat, rowTemplate },
					values.map((value) => before[value]),
					values.map((value) => after[value]),
				)
			);
		}
		if (part.every(same)) return true;
		const end = live[at] ?? nodes.at(-1)!;
		for (const node of nodes.slice(nodes.indexOf(live[at - 1] ?? start) + 1, nodes.indexOf(end))) node.remove?.();
		end.before?.(part.map((piece) => (typeof piece === 'string' ? piece : (after[piece] ?? ''))).join(''));
		return true;
	});
}

// The template of one element of the row, and which of the row's values it shows.
function elementPart(element: ResumeDomElement, template: Template, index: number): ElementPart {
	let parts = elementParts.get(template);
	if (!parts) elementParts.set(template, (parts = []));
	if (parts[index]) return parts[index];
	const texts = template.textSlots ?? [],
		values: number[] = [],
		own = <S extends { readonly path: ReadonlyArray<number> }>(slots: ReadonlyArray<S>, from: number) =>
			slots.flatMap((slot, at) =>
				slot.path[0] === index ? (values.push(from + at), [{ ...slot, path: [0, ...slot.path.slice(1)] }]) : [],
			),
		textSlots = own(texts, 0),
		attributeSlots = own(template.attributeSlots ?? [], texts.length),
		markup = markupNodes<{ readonly outerHTML: string }>(
			element.ownerDocument!.createElement!('template'),
			template.html,
			element.parentNode,
		);
	return (parts[index] = [{ html: markup[index]!.outerHTML, textSlots, attributeSlots }, values]);
}
