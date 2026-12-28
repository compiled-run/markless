import type { RuntimeGraph } from '@markless/runtime';
import type {
	ResumeBranchArmEntry,
	ResumeDomElement,
	ResumeDomNode,
	ResumeKeyedRepeatRecord,
	ResumeRowRoot,
} from './resume-types.ts';
import type { renderEmptyArm } from './fns/row-mint.ts';

// Rows written straight into an arm share their parent with the other arm, so they follow the arm the branch painted.
export function followBranchArm(
	parent: ResumeDomElement,
	repeat: ResumeKeyedRepeatRecord,
	input: {
		readonly graph: Pick<RuntimeGraph, 'read'>;
		readonly root?: ResumeDomElement;
		readonly storeContainerSubscription: (release: () => void) => void;
	},
	arm: { mounted: boolean; nodes: ReadonlyArray<ResumeDomNode> },
	adopt: (rows: ReadonlyArray<ResumeDomNode>, items: ReadonlyArray<unknown>) => void,
	// The list's items, read by the caller so this module, loaded on its own, imports none of the repeat runtime.
	readItems: () => ReadonlyArray<unknown>,
	catchUp: () => unknown,
	rowRoots: ReadonlyMap<unknown, ResumeRowRoot> = new Map(),
): {
	readonly showing: (rows?: ReadonlyMap<unknown, ResumeRowRoot>) => boolean;
	readonly end: (mint?: { readonly renderEmptyArm: typeof renderEmptyArm }) => ResumeDomNode | undefined;
} | undefined {
	const shown = branchArmEntry(parent, repeat, input.root);
	if (!shown) return undefined;
	// Rows a re-commit of the arm replaced belong to the repeat it wired in their place; rows this repeat took out itself carry their parent.
	const replaced = (rows: ReadonlyArray<ResumeDomElement & { __marklessRowParent?: unknown }>) =>
		!rows.some((row) => row.parentElement === parent) &&
		rows.some((row) => row.__marklessRowParent !== parent);
	// A list straight in an arm never has ranged rows: the compiler keeps those to one element.
	const shows = (rows?: ReadonlyMap<unknown, ResumeRowRoot>) =>
		shown.arm === repeat.branchArm!.arm &&
		!(rows?.size && replaced([...rows.values()] as ResumeDomElement[]));
	// A refresh marks the rows busy, as it marks a list host inside the arm.
	const source = {
		graphNodeId: repeat.collectionGraphNodeId,
		rows: () => {
			const rows = new Set<unknown>(rowRoots.values());
			return shows() ? armContent(parent, shown, repeat).nodes.filter((node) => rows.has(node)) : [];
		},
	};
	const sources = ((shown as { rowSources?: Set<typeof source> }).rowSources ??= new Set()).add(source);
	// The list can move while an arm's code loads, and the arm still lands with the rows it was drawn with.
	let drawn: ReadonlyArray<unknown> | undefined;
	const holds = ((shown as { holds?: Set<typeof hold> }).holds ??= new Set());
	const hold = (arm: number | undefined) => {
		const items = arm === repeat.branchArm!.arm ? [...readItems()] : undefined;
		return () => void (drawn = items);
	};
	shown.hold ??= (arm) => {
		const held = [...holds].map((each) => each(arm));
		return () => held.forEach((give) => give());
	};
	const paint = () => {
		if (shown.start) (shown.start as ArmRowsAnchor).__marklessArmRows = sources;
		const showing = shows(),
			items = showing ? (drawn ?? readItems()) : [],
			{ nodes, elements, lead } = armContent(parent, shown, repeat, items.length);
		// Beside other content, the `@empty` nodes are found when a row first needs their place.
		arm.mounted = showing && items.length === 0 && (repeat.branchArm!.beside ? !!repeat.emptyArm : nodes.length > 0);
		arm.nodes = arm.mounted && !repeat.branchArm!.beside ? nodes : [];
		adopt(elements.slice(lead, lead + items.length), items);
		const now = drawn && readItems();
		drawn = undefined;
		if (now && (now.length !== items.length || now.some((item, index) => item !== items[index])))
			void Promise.resolve(catchUp()).then((commit) => typeof commit === 'function' && commit());
	};
	shown.listeners.add(paint);
	holds.add(hold);
	input.storeContainerSubscription(() => (shown.listeners.delete(paint), holds.delete(hold), sources.delete(source)));
	paint();
	// New rows go right after the last one, or where the first would stand: what follows them may be another list's.
	const end: NonNullable<ReturnType<typeof followBranchArm>>['end'] = (mint) => {
		const { nodes, elements, lead } = armContent(parent, shown, repeat),
			rows = new Set<unknown>(rowRoots.values()),
			fromEnd = repeat.rowEndOffset !== undefined;
		// Behind the text in front of the list and ahead of the text after it; between two texts an empty list has a mark.
		const place = (textRows: boolean, marked: boolean) => {
			const isText = (node: ResumeDomNode | undefined) => node?.nodeType === 3;
			let at = lead ? nodes.indexOf(elements[lead - 1]!) + 1 : 0;
			if (fromEnd) {
				at = elements[lead] ? nodes.indexOf(elements[lead]) : nodes.length;
				while (repeat.textBeside && isText(nodes[at - 1])) at--;
				if (marked && repeat.textBeside === 'around') at--;
			} else while (!textRows && repeat.textBeside !== 'after' && isText(nodes[at])) at++;
			return at;
		};
		let last = nodes.findLastIndex((node) => rows.has(node));
		if (last < 0 && arm.mounted) {
			if (!arm.nodes.length && mint && repeat.emptyArm && readItems().length) {
				const shape = mint.renderEmptyArm(parent, repeat),
					at = place(shape[0]!.nodeType === 3, false) - (fromEnd ? shape.length : 0);
				arm.nodes = nodes.slice(at, at + shape.length);
			}
			last = nodes.indexOf(arm.nodes.at(-1)!);
		}
		return nodes[last < 0 ? place(false, true) : last + 1] ?? shown.end;
	};
	// A list draws no row while its arm is hidden: that row would take over the events of the one the arm lands with.
	return { showing: (rows = rowRoots) => shows(rows), end };
}

export type ArmRowsAnchor = {
	__marklessArmRows?: ReadonlySet<{
		readonly graphNodeId?: string;
		readonly rows: () => ReadonlyArray<ResumeDomNode>;
	}>;
};

export function hiddenBranchArm(
	parent: ResumeDomElement,
	repeat: ResumeKeyedRepeatRecord,
): boolean {
	const shown = branchArmEntry(parent, repeat);
	return shown?.arm !== undefined && shown.arm !== repeat.branchArm!.arm;
}

// Composition prefixes a record's id and its branch's id alike.
function branchArmEntry(
	parent: ResumeDomElement,
	repeat: ResumeKeyedRepeatRecord,
	root?: ResumeDomElement,
): ResumeBranchArmEntry | undefined {
	const branchId =
		repeat.id.slice(0, repeat.id.lastIndexOf('repeat:')) + repeat.branchArm!.branchId;
	let arms: Map<string, ResumeBranchArmEntry> | undefined;
	for (
		let node: ResumeDomElement | null | undefined = parent;
		node && !arms;
		node = node.parentElement
	)
		arms = node.__marklessBranchArms;
	if (!arms && root) arms = root.__marklessBranchArms ??= new Map();
	let shown = arms?.get(branchId);
	if (arms && !shown) arms.set(branchId, (shown = { listeners: new Set() }));
	return shown;
}

// The record counts from the parent's edge, so the elements around the arm come off first.
function armContent(
	parent: ResumeDomElement,
	shown: ResumeBranchArmEntry,
	repeat: ResumeKeyedRepeatRecord,
	rows = 0,
) {
	const children = Array.from(parent.childNodes ?? []),
		from = children.indexOf(shown.start!),
		to = children.indexOf(shown.end!),
		only = (nodes: ReadonlyArray<ResumeDomNode>) => nodes.filter((node) => node.nodeType === 1),
		nodes = from < 0 ? [] : children.slice(from + 1, to),
		elements = only(nodes);
	return {
		nodes,
		elements,
		lead: Math.max(
			0,
			repeat.rowEndOffset === undefined
				? (repeat.rowStartOffset ?? 0) - only(children.slice(0, from)).length
				: elements.length - rows - repeat.rowEndOffset + only(children.slice(to)).length,
		),
	};
}
