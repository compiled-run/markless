import { pageNodes } from '../resume-anchor-census.ts';
import type { ResumeDomElement, ResumeDomNode, ResumeKeyedRepeatRecord } from '../resume-types.ts';

/** Keeps a list that text follows in its place once it has no rows; only a page with such a list loads this. */
export function marklessTextBesideRows() {
	return { firstRowPlace };
}

/** Where the first row goes when no row stays. Between two texts, an emptied list leaves the mark that a list served empty has. Asked for each row that leaves, once the row's own comments are gone; the last one has the answer. */
function firstRowPlace(
	parent: ResumeDomElement,
	{ rowStartOffset, rowEndOffset, textBeside }: ResumeKeyedRepeatRecord,
	last: ResumeDomNode | undefined,
): ResumeDomNode | undefined {
	if (!textBeside) return undefined;
	if (last) {
		const next = (last as { readonly nextSibling?: ResumeDomNode | null }).nextSibling;
		if (textBeside !== 'around' || next?.nodeType !== 3) return next ?? undefined;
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
