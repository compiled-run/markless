import { elementsOf, pageNodes } from '../resume-anchor-census.ts';
import { renderEmptyArm, servedEmptyArm } from './row-mint.ts';
import type { ResumeDomElement, ResumeDomNode, ResumeKeyedRepeatRecord } from '../resume-types.ts';

/** Keeps a list that text follows in its place once it has no rows; only a page with such a list loads this. */
export function marklessTextBesideRows() {
	return { servedEmptyArm: servedBesideText, firstRowPlace };
}

/** Text around the list shares its parent, so `@empty` content with an element is found by that element. */
function servedBesideText(parent: ResumeDomElement, repeat: ResumeKeyedRepeatRecord): ReadonlyArray<ResumeDomNode> {
	const shape = renderEmptyArm(parent, repeat),
		lead = shape.findIndex((node) => node.nodeType === 1),
		nodes = pageNodes(parent),
		elements = elementsOf(nodes),
		own = elements[
			repeat.rowEndOffset === undefined
				? (repeat.rowStartOffset ?? 0)
				: elements.length - repeat.rowEndOffset - elementsOf(shape).length
		];
	return servedEmptyArm(parent, repeat, lead >= 0 && own ? nodes.indexOf(own) - lead : undefined);
}

/** What follows the list. Asked while its rows are on the page, but after the comments of those that leave are gone. Between two texts, a list that no row stays in gets the mark that a list served empty has. */
function firstRowPlace(
	parent: ResumeDomElement,
	{ rowStartOffset, rowEndOffset, textBeside }: ResumeKeyedRepeatRecord,
	last: ResumeDomNode | undefined,
	staying: unknown,
): ResumeDomNode | undefined {
	if (!textBeside) return undefined;
	if (last) {
		const next = (last as { readonly nextSibling?: ResumeDomNode | null }).nextSibling;
		if (staying || textBeside !== 'around' || next?.nodeType !== 3) return next ?? undefined;
		const mark = (parent as MarkedParent).ownerDocument.createComment('');
		(parent as MarkedParent).insertBefore(mark, next);
		return mark;
	}
	const nodes = pageNodes(parent);
	let at = nodes.length;
	if (rowEndOffset === undefined) {
		if (textBeside === 'around') return undefined;
		const before = nodes.filter((node) => node.nodeType === 1)[(rowStartOffset ?? 0) - 1];
		return nodes[before ? nodes.indexOf(before) + 1 : 0];
	}
	for (let left = rowEndOffset; at--; ) {
		const { nodeType } = nodes[at]!;
		if (nodeType === 1 && left-- > 0) continue;
		if (left <= 0 && nodeType !== 3) break;
	}
	return nodes[textBeside === 'around' ? at : at + 1];
}

type MarkedParent = ResumeDomElement & {
	readonly ownerDocument: { readonly createComment: (data: string) => ResumeDomNode };
	readonly insertBefore: (node: ResumeDomNode, before: ResumeDomNode) => unknown;
};
