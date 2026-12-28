import { markupNodes } from '../markup-nodes.ts';
import { marklessElementAt } from '../resume-anchor-census.ts';
import type { ResumeDomElement, ResumeDomNode, ResumeKeyedRepeatRecord } from '../resume-types.ts';
import type { ArmPatch } from './row-arm-mint.ts';
import { nodeAtPath, patchRow } from './row-mint.ts';
import { rowRangeNodes } from './served-row-ranges.ts';

/** What a row with text beside other nodes, or of several parts with something to keep, adds to the mint. Only a page with such a row loads it. */
export function marklessRowTextRuns() {
	return { patchRow: patchTextRuns };
}

type TextSlot = { readonly path: ReadonlyArray<number>; readonly fromEnd?: ReadonlyArray<number> };
type TextNode = ResumeDomNode & { data?: string; remove?: () => void };

// A node's children as an address counts them: each element, and each block by its start comment.
function marklessSteps(node: ResumeDomNode | undefined): ResumeDomNode[] {
	const steps: ResumeDomNode[] = [];
	marklessElementAt(node, [0], steps);
	return steps;
}

const patchTextRuns = function (
	this: ArmPatch | void,
	...[row, repeat, before, after, rewire]: Parameters<typeof patchRow>
): ReturnType<typeof patchRow> {
	// A row of several parts is handed over by the comment it starts with.
	if (repeat.rowTemplate!.parts) return patchRowRange.call(this, row, repeat, before, after);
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
	if (!(this?.patchArms ?? patchRow)(row, repeat, others, after, rewire)) return false;
	for (const write of writes) write();
	return true;
};

// The live parent of the text, and how many of its steps follow the text.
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
		row.parentNode,
	);
	// The component, and each @if, stands in the markup as a marker.
	const markers = [
		repeat.rowComponent?.slotPath ?? [],
		...(repeat.rowTemplate!.branchSlots ?? []).map((branch) => branch.path),
	].map((at) => nodeAtPath(markup, at));
	const elements = (nodes: ArrayLike<ResumeDomNode> | null | undefined) =>
		Array.from(nodes ?? []).filter((node) => node.nodeType === 1 || markers.includes(node));
	let source: ResumeDomNode | undefined = markup[path[0]!],
		live: ResumeDomNode | undefined = row;
	for (const [at, step] of path.slice(1, -1).entries()) {
		const kids = elements(source?.childNodes);
		source = source?.childNodes?.[step];
		const index = kids.indexOf(source!);
		if (index < 0) return;
		live = marklessSteps(live).at(fromEnd!.includes(at + 1) ? index - kids.length : index);
	}
	return live && [live, elements(Array.from(source?.childNodes ?? []).slice(path.at(-1)! + 1)).length];
}

// Served text is one node, a minted row may hold several, and an empty value has none.
function writeText(parent: ResumeDomNode, following: number, text: string): void {
	const kids = Array.from(parent.childNodes ?? []) as TextNode[],
		steps = marklessSteps(parent),
		next = steps[steps.length - following],
		end = next ? kids.indexOf(next as TextNode) : kids.length;
	let from = end;
	while (kids[from - 1]?.nodeType === 3) from--;
	const [first, ...rest] = kids.slice(from, end);
	if (first) first.data = text;
	else if (text) {
		const owner = parent;
		owner.insertBefore?.(owner.ownerDocument!.createTextNode!(text), next ?? null);
	}
	for (const node of rest) node.remove?.();
}

type Template = NonNullable<ResumeKeyedRepeatRecord['rowTemplate']>;
type LiveNode = ResumeDomNode & { remove?: () => void; before?: (text: string) => void };
type ElementPart = readonly [template: Template, values: ReadonlyArray<number>];
const elementParts = new WeakMap<Template, ElementPart[]>();

/** Writes moved values onto a row's live nodes, element by element and text by text; false means rebuild the row. */
function patchRowRange(
	this: ArmPatch | void,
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
				patchTextRuns.call(
					this,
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
