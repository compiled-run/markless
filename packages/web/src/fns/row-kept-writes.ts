import { marklessElementAt } from '../resume-anchor-census.ts';
import type { RuntimeGraph } from '@markless/runtime';
import type { ProtocolViewPayload } from '@markless/serializer';
import type {
	ResumeArmBranchRecord,
	ResumeDomComment,
	ResumeDomElement,
	ResumeDomNode,
	ResumeKeyedRepeatRecord,
	ResumeRowRoot,
} from '../resume-types.ts';
import {
	PROTOCOL_PROPS_GRAPH_NODE_ID as PROPS,
	protocolBoundSymbolBase,
	protocolInstancePath,
} from '../../../serializer/src/protocol/constants.ts';
import {
	armNodes,
	comparedWrites,
	nestedRepeatParents,
	parsedRow,
	rowComments,
	rowElements,
	rowPropCell,
	rowUpdates,
	sameItem,
	type FollowedSites,
	type ParsedRow,
	type renderComponentRow,
	type TextsDiffer,
} from './row-component-mint.ts';
import { rowRangeNodes } from './served-row-ranges.ts';
import { marklessTextNode } from './text-node.ts';

type RenderedComponentRow = Awaited<ReturnType<typeof renderComponentRow>>;

const WHOLE_TEXT = '#text';

/** The row comparison for rows that hold a form field or an @if: text beside other nodes is written stretch by stretch, so what stands between stays. */
export function keptRowWrites(
	graph: RuntimeGraph,
	parent: ResumeDomElement,
	repeat: ResumeKeyedRepeatRecord,
	before: RenderedComponentRow,
	after: RenderedComponentRow,
	live: ResumeRowRoot,
	shown?: ReadonlyArray<ResumeDomNode>,
): Array<() => void> | undefined {
	// Two arms can look the same and hold different handlers.
	const arms = ({ rendered }: RenderedComponentRow) =>
		(rendered.view.branches as ReadonlyArray<ResumeArmBranchRecord> | undefined)?.map(({ testReads, takenArm }) => testReads?.length || takenArm).join();
	const { seeded, writes: seeds } = sharedSeedWrites(graph, before, after);
	if (before.rendered.html === after.rendered.html) return arms(before) === arms(after) ? seeds : undefined;
	const propCell = rowPropCell(graph, after);
	const { follows, misses } = propFollower(propCell, after, seeded);
	const updating = (lists: ProtocolViewPayload['keyedRepeats']) =>
		(lists ?? []).filter(({ collectionGraphNodeId }) => !collectionGraphNodeId || !misses(collectionGraphNodeId));
	const parsed = (render: RenderedComponentRow): ParsedRow => {
		const { view } = render.rendered,
			lists = updating(view.keyedRepeats),
			row = parsedRow(parent, repeat, { ...render, rendered: { ...render.rendered, view: { ...view, keyedRepeats: lists } } });
		const inArms = row.branches.flatMap((branch) => {
			const nodes = armNodes(branch),
				// An arm that draws a component keeps its lists in records of its own.
				own = branch.servedArmRecords as ProtocolViewPayload | undefined;
			return [
				...(branch.armRecords?.[branch.takenArm!]?.repeatParents ?? []).flatMap(({ repeatId, parentHostPath }) =>
					lists.some(({ id }) => id === repeatId) ? [marklessElementAt({ childNodes: nodes }, parentHostPath)!] : [],
				),
				...(own ? nestedRepeatParents(rowElements(nodes), { ...own, keyedRepeats: updating(own.keyedRepeats) }) : []),
			];
		});
		const { state } = render.rendered;
		return {
			...row,
			render: { ...render, rendered: { ...render.rendered, state: { ...state, cells: state.cells.filter((cell) => !seeded.has(cell.graphNodeId)) } } },
			repeatParents: new Set([...row.repeatParents, ...inArms]),
		};
	};
	const old = parsed(before),
		next = parsed(after);
	// An @if the child flips itself draws its new arm from the new item.
	const flipped = new Set<ResumeDomNode>(shown);
	if (propCell)
		for (const branch of next.branches) {
			const was = old.branches.find(({ id }) => id === branch.id);
			if (!was || was.takenArm === branch.takenArm || !branch.testReads.some((read) => follows(read.graphNodeId))) continue;
			for (const node of [...armNodes(was), ...armNodes(branch), ...shownBetween(live, branch)]) flipped.add(node);
		}
	const writes = comparedWrites(parent, repeat, live, old, next, followedSites(follows, next, flipped), flipped, stretchesDiffer);
	return writes && [...writes, ...seeds];
}

/** The shared() state a component in the row fills from its props: it takes the new item's values, as it follows a prop outside a list. */
function sharedSeedWrites(graph: RuntimeGraph, before: RenderedComponentRow, after: RenderedComponentRow) {
	const seeded = new Set<string>(),
		writes: Array<() => void> = [];
	const old = new Map(before.rendered.state.cells.map((cell) => [cell.graphNodeId, fieldsOf(cell)]));
	for (const cell of after.rendered.state.cells) {
		const id = cell.graphNodeId,
			was = old.get(id),
			value = fieldsOf(cell);
		if (!id.slice(protocolInstancePath(id).length).startsWith('shared:') || !was || !value || graph.read(id, []) === undefined) continue;
		const changed = [...new Set([...was.keys(), ...value.keys()])].filter((name) => !sameItem(was.get(name), value.get(name), 0));
		if (changed.length === 0) continue;
		seeded.add(id);
		writes.push(() => {
			for (const name of changed)
				if (!sameItem(graph.read(id, [name]), value.get(name), 0)) graph.write({ graphNodeId: id, path: [name], value: value.get(name) });
		});
	}
	return { seeded, writes };
}

function fieldsOf(cell: RenderedComponentRow['rendered']['state']['cells'][number]): ReadonlyMap<string, unknown> | undefined {
	const value = 'directValue' in cell ? cell.directValue : undefined;
	return value && typeof value === 'object' && !Array.isArray(value) ? new Map(Object.entries(value)) : undefined;
}

// The nodes the live row shows for a rendered @if.
function shownBetween(live: ResumeRowRoot, { startAnchor, endAnchor }: ResumeArmBranchRecord): ResumeDomNode[] {
	const comments = rowComments(live.nodeType === 1 ? [live] : rowRangeNodes(live));
	const [start, end] = [startAnchor, endAnchor].map((anchor) =>
		comments.find((comment) => comment.data === (anchor as ResumeDomComment).data),
	);
	return start && end ? armNodes({ startAnchor: start, endAnchor: end } as ResumeArmBranchRecord) : [];
}

// A site counts when what it reads derives from the prop cell, or from shared state that takes the new item with it.
function propFollower(cell: ReturnType<typeof rowPropCell>, render: RenderedComponentRow, seeded: ReadonlySet<string>) {
	const computed = new Map(render.rendered.state.computed.map((node) => [node.graphNodeId, node]));
	const takesItem = (graphNodeId: string): boolean =>
		seeded.has(graphNodeId) || !!computed.get(graphNodeId)?.dependencies?.some((dependency) => takesItem(dependency.graphNodeId));
	const reads = (graphNodeId: string, live: boolean): boolean => {
		if (graphNodeId === cell?.graphNodeId || takesItem(graphNodeId)) return true;
		const node = computed.get(graphNodeId);
		return (
			(!live || !node?.deriveSymbolId || finds(node.graphNodeId, node.deriveSymbolId)) &&
			!!node?.dependencies?.some((dependency) => reads(dependency.graphNodeId, live))
		);
	};
	// A component further down finds the cell only through a bound symbol; its own symbol looks for props of its own.
	const finds = (graphNodeId: string, symbolId: string) =>
		protocolBoundSymbolBase(symbolId.slice(protocolInstancePath(symbolId).length)) !== undefined || protocolInstancePath(graphNodeId) + PROPS === cell?.graphNodeId;
	return {
		follows: (graphNodeId: string) => reads(graphNodeId, true),
		misses: (graphNodeId: string) => reads(graphNodeId, false) && !reads(graphNodeId, true),
	};
}

const isText = (node: ResumeDomNode): boolean => node.nodeType === 3;
// The attributes and texts, by element, a row child writes itself once its prop cell holds the new item. A text is named by how many nodes stand before it.
function followedSites(
	follows: (graphNodeId: string) => boolean,
	row: ParsedRow,
	without: ReadonlySet<ResumeDomNode>,
): FollowedSites {
	const between = (nodes: ReadonlyArray<ResumeDomNode>) =>
		nodes.filter((node) => !isText(node) && !without.has(node)).length;
	const sites = new Map<ResumeDomNode, Set<string | number>>();
	for (const [element, { graphNodeId, target }] of rowUpdates(row)) {
		if (!element || !target || !follows(graphNodeId)) continue;
		const host = target.kind === 'text' && target.sibling ? element.parentElement : element;
		if (!host) continue;
		const nodes = Array.from(host.childNodes ?? []);
		const mark = target.kind === 'text' && target.mark ? nodes.findIndex((node) => (node as Partial<ResumeDomComment>).data === target.mark) : undefined;
		if (mark === -1) continue;
		const site =
			target.kind !== 'text'
				? 'name' in target
					? target.name.toLowerCase()
					: target.kind
				: mark !== undefined
					? between(nodes.slice(0, mark + 1))
					: target.sibling
						? between(nodes.slice(0, nodes.indexOf(element) + (target.sibling === 'next' ? 1 : 0)))
						: target.textNode === undefined
							? WHOLE_TEXT
							: target.textNode < 0
								? between(nodes) - between(nodes.slice(nodes.length + target.textNode + 1))
								: between(nodes.slice(0, target.textNode));
		const held = (sites.get(host) ?? new Set()).add(site);
		// A textarea is drawn with its value as its text.
		if (site === 'value' && host.tagName === 'TEXTAREA') held.add(WHOLE_TEXT);
		sites.set(host, held);
	}
	return sites;
}

// The text before, between and after an element's other nodes.
function textRuns(element: ResumeDomElement, without: ReadonlySet<ResumeDomNode>): string[] {
	const runs = [''];
	for (const node of element.childNodes ?? [])
		if (without.has(node)) continue;
		else if (isText(node)) runs[runs.length - 1] += (node as { readonly data?: string }).data ?? '';
		else runs.push('');
	return runs;
}

function writeTextRun(element: ResumeDomElement, at: number, text: string, without: ReadonlySet<ResumeDomNode>): void {
	const all = Array.from(element.childNodes ?? []),
		nodes = all.filter((node) => !without.has(node));
	let passed = 0;
	const run = nodes.filter((node) => (isText(node) ? passed === at : (passed++, false)));
	if (run.length === 0) {
		const next = nodes.filter((node) => !isText(node))[at];
		run.push(marklessTextNode(element, next ? all.indexOf(next) : all.length) as ResumeDomNode);
	}
	for (const [index, node] of run.entries()) (node as { data?: string }).data = index === 0 ? text : '';
}

const stretchesDiffer: TextsDiffer = (sites, written, flipped, writes, listed) => {
	const [oldTexts, texts, shownTexts] = sites.map((element) => (element ? textRuns(element, flipped) : [])) as [string[], string[], string[]];
	// A list that gained or lost a row has more or fewer stretches, and its own text is the same.
	if (listed && oldTexts.join('') === texts.join('')) return false;
	for (let at = 0; at < texts.length || at < oldTexts.length; at++) {
		const text = texts[at];
		if (oldTexts[at] === text || shownTexts[at] === text || written?.has(WHOLE_TEXT) || written?.has(at)) continue;
		if (text === undefined || oldTexts.length !== texts.length || shownTexts.length !== texts.length || shownTexts[at] !== oldTexts[at]) return true;
		writes.push(() => writeTextRun(sites[2]!, at, text, flipped));
	}
	return false;
};
