import { markupNodes, type MarkupParent } from '../markup-nodes.ts';
import type { ResumeDomElement, ResumeDomNode, ResumeKeyedRepeatRecord } from '../resume-types.ts';
import { nodeAtPath, patchRow } from './row-mint.ts';

/** What a row with text beside other nodes adds to the mint. Only a page with such a row loads it. */
export function marklessRowTextRuns() {
	return { patchRow: patchTextRuns };
}

type TextSlot = { readonly path: ReadonlyArray<number>; readonly fromEnd?: ReadonlyArray<number> };
type TextNode = ResumeDomNode & { data?: string; remove?: () => void };
type TextParent = {
	readonly ownerDocument?: { createTextNode?: (data: string) => ResumeDomNode };
	insertBefore?: (node: ResumeDomNode, before: ResumeDomNode | null) => unknown;
};

// Page translation puts each text in a <font>, which stands for that text.
const isTranslated = (node: ResumeDomNode) => (node as { localName?: string }).localName === 'font';

function childElements(node: ResumeDomNode | undefined): ResumeDomNode[] {
	return Array.from(node?.childNodes ?? []).filter(
		(child) => child.nodeType === 1 && !isTranslated(child),
	);
}

const patchTextRuns: typeof patchRow = (row, repeat, before, after, rewire) => {
	const slots: ReadonlyArray<TextSlot> = repeat.rowTemplate!.textSlots ?? [];
	const besideNodes = (at: number) => slots[at]?.fromEnd?.includes(slots[at]!.path.length - 1);
	const writes: Array<() => void> = [];
	for (const [at, value] of after.entries()) {
		if (!besideNodes(at) || Object.is(value, before[at])) continue;
		const place = textPlace(row, repeat, slots[at]!);
		if (!place) return false;
		writes.push(() => writeText(...place, String(value ?? '')));
	}
	const others = before.map((value, at) => (besideNodes(at) ? after[at] : value));
	if (!patchRow(row, repeat, others, after, rewire)) return false;
	for (const write of writes) write();
	return true;
};

// The live parent of the text, and how many of its elements follow the text.
function textPlace(
	row: ResumeDomElement,
	repeat: ResumeKeyedRepeatRecord,
	{ path, fromEnd }: TextSlot,
): readonly [ResumeDomNode, number] | undefined {
	const host = row.ownerDocument?.createElement?.('template');
	if (!host) return;
	const markup = markupNodes<ResumeDomNode>(
		host,
		repeat.rowTemplate!.html,
		(row as { readonly parentNode?: MarkupParent }).parentNode,
	);
	// The component stands in the markup as a marker, and in the row as one element.
	const component = nodeAtPath(markup, repeat.rowComponent?.slotPath ?? []);
	const elements = (nodes: ArrayLike<ResumeDomNode> | null | undefined) =>
		Array.from(nodes ?? []).filter((node) => node.nodeType === 1 || node === component);
	let source: ResumeDomNode | undefined = markup[path[0]!],
		live: ResumeDomNode | undefined = row;
	for (const [at, step] of path.slice(1, -1).entries()) {
		const kids = elements(source?.childNodes);
		source = source?.childNodes?.[step];
		const index = kids.indexOf(source!);
		if (index < 0) return;
		live = childElements(live).at(fromEnd!.includes(at + 1) ? index - kids.length : index);
	}
	return (
		live && [
			live,
			elements(Array.from(source?.childNodes ?? []).slice(path.at(-1)! + 1)).length,
		]
	);
}

// Served text is one node, a minted row may hold several, and an empty value has none.
function writeText(parent: ResumeDomNode, following: number, text: string): void {
	const elements = childElements(parent),
		kids = Array.from(parent.childNodes ?? []),
		at = elements.length - following,
		next = elements[at];
	const [first, ...rest] = kids
		.slice(
			at > 0 ? kids.indexOf(elements[at - 1]!) + 1 : 0,
			next ? kids.indexOf(next) : undefined,
		)
		.filter((kid) => kid.nodeType === 3 || isTranslated(kid)) as TextNode[];
	if (first && isTranslated(first)) (first as { textContent?: string }).textContent = text;
	else if (first) first.data = text;
	else if (text) {
		const owner = parent as unknown as TextParent;
		owner.insertBefore?.(owner.ownerDocument!.createTextNode!(text), next ?? null);
	}
	for (const node of rest) node.remove?.();
}
