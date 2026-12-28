import type { RuntimeGraph } from '@markless/runtime';
import { PROTOCOL_PROPS_GRAPH_NODE_ID as PROPS, protocolInstancePath } from '../../../serializer/src/protocol/constants.ts';
import type {
	ResumeDomComment,
	ResumeDomElement,
	ResumeDomNode,
	ResumeKeyedRepeatRecord,
	ResumeRowRoot,
} from '../resume-types.ts';
import { replaceArm } from './row-branch-mint.ts';
import {
	parseRowNodes,
	resolveRowBranches,
	resolveRowHosts,
	rowComments,
	type renderComponentRow,
} from './row-component-mint.ts';

type Render = Awaited<ReturnType<typeof renderComponentRow>>;
type Nodes = ReadonlyArray<ResumeDomNode>;
type Content = { readonly start: ResumeDomComment; readonly nodes: Nodes; readonly end: ResumeDomNode };
type Taken = { readonly takenArm?: number } | undefined;
type Page = ReturnType<typeof readPage>;

const START = 'markless:branch:';

/** What a render registers for one content it brings in, or for what the page shows of it now when it brings nothing. */
export type SwappedContent = {
	readonly id: string;
	readonly rowSegment: string;
	readonly nodes: Nodes;
	readonly outgoing: Nodes;
	readonly comments: ReturnType<typeof rowComments>;
	readonly state: Render['rendered']['state'];
	readonly view: Render['rendered']['view'];
	readonly elementsByHostId: ReturnType<typeof resolveRowHosts>;
	readonly branches: ReturnType<typeof resolveRowBranches>;
};

/**
 * Two renders of one row without the @if content that differs and that no part of the page changes by itself:
 * that content is swapped alone, so nothing else in the row has to be built again.
 */
export function withoutPlainContent(
	parent: ResumeDomElement,
	repeat: ResumeKeyedRepeatRecord,
	renders: readonly [before: Render, after: Render],
	live: ResumeRowRoot,
):
	| {
			readonly renders: readonly [before: Render, after: Render];
			/** The nodes the row shows now in place of the content left out. */
			readonly shown: Nodes;
			/** Hands over what each swapped content holds that has to be registered or released. */
			readonly swap: (graph: RuntimeGraph, register: (content: SwappedContent) => void) => void;
	  }
	| undefined {
	if (renders.some(({ rendered }) => rendered.view.asyncBoundaries.length > 0)) return undefined;
	const [old, next] = renders.map((render) => readPage(render, parseRowNodes(parent, repeat, render.rendered.html))) as [Page, Page],
		coming = contents(next.nodes),
		shown: ResumeDomNode[] = [],
		swaps: string[] = [];
	let shows: Map<string, Content> | undefined;
	// Innermost first, so content around it that is otherwise the same stays.
	for (const [id, was] of [...contents(old.nodes)].reverse()) {
		const now = coming.get(id);
		if (!now) continue;
		const [from, to] = [old.branchAt(was.start), next.branchAt(now.start)];
		if (from?.testReads?.length && to?.testReads?.length) continue;
		if (shape(was.nodes) === shape(now.nodes) && (from as Taken)?.takenArm === (to as Taken)?.takenArm) continue;
		const at = (shows ??= contents([live])).get(id);
		if (!at) continue;
		shown.push(...at.nodes);
		swaps.push(id);
		old.cut(was);
		next.cut(now);
	}
	const wired = old.cutsWired() || next.cutsWired();
	return {
		renders: [old.render(wired ? next.ids : undefined), next.render(wired ? old.ids : undefined)],
		shown,
		swap: (graph, register) => {
			if (swaps.length === 0) return;
			const nodes = parseRowNodes(parent, repeat, renders[1].rendered.html),
				{ view, state } = renders[1].rendered,
				comments = rowComments(nodes),
				incoming = contents(nodes),
				standing = contents([live]),
				// An @if on page state may have been flipped by the list itself since.
				due = swaps.filter((id) => {
					const [was, is] = [shows!.get(id)!.nodes, standing.get(id)?.nodes];
					return was.length === is?.length && was.every((node, index) => node === is[index]);
				}),
				hosts = resolveRowHosts(repeat, nodes, view),
				branches = resolveRowBranches(repeat, comments, view),
				brings = next.brings(old.ids, graph),
				// A row that had nothing to follow until now registers its own texts and attributes with what the content brings.
				follows = view.domUpdates.filter(
					({ hostNodeId, graphNodeId }) => brings.unheld.has(graphNodeId) && hosts.has(hostNodeId),
				),
				beside = follows.length > 0 ? besides(nodes, comments, hosts) : undefined;
			for (const id of due) {
				const { start, end, nodes: outgoing } = standing.get(id)!;
				replaceArm(start.parentElement!, { childNodes: outgoing, end }, incoming.get(id)!.nodes);
			}
			if (!wired) return;
			for (const [at, id] of due.entries()) {
				const { start, end, nodes: outgoing } = standing.get(id)!,
					brought = incoming.get(id)!,
					within = new Set<unknown>([...elementsOf(brought.nodes), ...rowComments(brought.nodes)]),
					elementsByHostId = new Map([...hosts].filter(([, element]) => within.has(element))),
					own = at === 0 ? follows.filter(({ hostNodeId }) => !elementsByHostId.has(hostNodeId)) : [];
				register({
					id,
					rowSegment: renders[1].rowSegment,
					nodes: brought.nodes,
					outgoing,
					comments: rowComments(brought.nodes),
					// The first one brings the state of all of them, which nothing else on the page holds yet.
					state: at === 0 ? brings.state : { ...state, cells: [], computed: [] },
					view: {
						...recordsOf(view, elementsByHostId),
						domUpdates: view.domUpdates.filter((update) => elementsByHostId.has(update.hostNodeId) || own.includes(update)),
					},
					elementsByHostId: new Map([...elementsByHostId, ...own.map(({ hostNodeId }) => [hostNodeId, beside!(hostNodeId, live, start)] as const)]),
					branches: branches.flatMap((branch) =>
						(branch.startAnchor as unknown) === brought.start
							? [{ ...branch, startAnchor: start, endAnchor: end as ResumeDomComment }]
							: within.has(branch.startAnchor)
								? [branch]
								: [],
					),
				});
			}
		},
	};
}

function readPage(render: Render, nodes: Nodes) {
	const { state, view } = render.rendered,
		elements = elementsOf(nodes),
		comments = rowComments(nodes),
		cutStarts = new Set<unknown>(),
		ids = new Set([...state.cells, ...state.computed].map(({ graphNodeId }) => graphNodeId));
	const standing = () => {
		const left = new Set<unknown>([...elementsOf(nodes), ...rowComments(nodes)]);
		return {
			locators: view.locators.filter(({ index }) => left.has(elements[index])),
			branches: view.branches?.filter(({ startAnchor }) => left.has(comments[startAnchor.index]) && !cutStarts.has(comments[startAnchor.index])),
		};
	};
	// What only this render holds and nothing outside the cut content stands for.
	const brought = (other: ReadonlySet<string>) => {
		const { locators, branches = [] } = standing(),
			outside = [...locators, ...branches.flatMap((branch) => branch.servedArmRecords?.locators ?? [])].map(({ hostNodeId }) => hostNodeId);
		return ({ graphNodeId }: { readonly graphNodeId: string }) => {
			if (other.has(graphNodeId)) return false;
			const instance = protocolInstancePath(graphNodeId);
			return instance !== '' && ![...outside, ...branches.map(({ id }) => id)].some((id) => id.startsWith(instance));
		};
	};
	return {
		nodes,
		ids,
		branchAt: (start: ResumeDomComment) => view.branches?.find(({ startAnchor }) => comments[startAnchor.index] === start),
		cut({ start, nodes: held }: Content): void {
			cutStarts.add(start);
			for (const node of held) (node as { remove?: () => void }).remove?.();
		},
		cutsWired(): boolean {
			const { locators, branches } = standing();
			return locators.length !== view.locators.length || branches?.length !== view.branches?.length;
		},
		/** The state the cut content comes with, and what the page never held of the row. */
		brings(other: ReadonlySet<string>, graph: RuntimeGraph) {
			const own = brought(other),
				unheld = new Set(state.cells.flatMap(({ graphNodeId }) => (graph.read(graphNodeId, []) === undefined ? [graphNodeId] : [])));
			for (const { graphNodeId, dependencies } of state.computed)
				if (dependencies?.some((read) => unheld.has(read.graphNodeId))) unheld.add(graphNodeId);
			const comes = (node: { readonly graphNodeId: string }) => own(node) || unheld.has(node.graphNodeId);
			return { unheld, state: { ...state, cells: state.cells.filter(comes), computed: state.computed.filter(comes) } };
		},
		/** The render without the props nothing reads and, when content was cut from its nodes, with every place counted again. */
		render(other: ReadonlySet<string> | undefined): Render {
			const own = other && brought(other),
				cells = state.cells.filter((cell) => !isUnreadProps(render, cell.graphNodeId) && !own?.(cell)),
				kept = { ...state, cells, ...(own && { computed: state.computed.filter((node) => !own(node)) }) };
			if (cutStarts.size === 0) return { ...render, nodes, rendered: { ...render.rendered, state: kept } };
			const left = elementsOf(nodes),
				leftComments = rowComments(nodes),
				{ locators, branches } = standing(),
				anchor = <A extends { readonly index: number }>(at: A) => ({ ...at, index: leftComments.indexOf(comments[at.index]!) });
			return {
				...render,
				nodes,
				rendered: {
					html: render.rendered.html,
					state: kept,
					view: {
						...recordsOf(view, new Set(locators.map(({ hostNodeId }) => hostNodeId))),
						locators: locators.map((locator) => ({ ...locator, index: left.indexOf(elements[locator.index]!) })),
						branches: (branches ?? []).map((branch) => ({
							...branch,
							startAnchor: anchor(branch.startAnchor),
							endAnchor: anchor(branch.endAnchor),
						})),
					},
				},
			};
		},
	};
}

// What a render registers on some of its hosts.
function recordsOf(view: Render['rendered']['view'], hosts: { has(hostNodeId: string): boolean }): Render['rendered']['view'] {
	const held = ({ hostNodeId }: { readonly hostNodeId: string }) => hosts.has(hostNodeId);
	return {
		...view,
		events: view.events.filter(held),
		domUpdates: view.domUpdates.filter(held),
		behaviors: view.behaviors.filter(held),
		elementHandles: view.elementHandles.filter(held),
		keyedRepeats: view.keyedRepeats?.filter(({ parentHostNodeId }) => hosts.has(parentHostNodeId)),
	};
}

// The live element a host of a render stands for, counted from content both hold.
function besides(nodes: Nodes, comments: ReadonlyArray<ResumeDomComment>, hosts: ReadonlyMap<string, ResumeDomElement>) {
	const drawn = everyNode(nodes).filter((node) => node.nodeType !== 3),
		starts = new Map(comments.map((comment) => [comment.data, comment]));
	return (hostNodeId: string, live: ResumeRowRoot, start: ResumeDomComment): ResumeDomElement => {
		const shown = everyNode([live]).filter((node) => node.nodeType !== 3),
			host = hosts.get(hostNodeId)!,
			element = shown[shown.indexOf(start) + drawn.indexOf(host) - drawn.indexOf(starts.get(start.data)!)] as ResumeDomElement | undefined;
		if (element?.tagName !== host.tagName) throw new Error(`Markless expected <${host.tagName}> beside the @if a row changed.`);
		return element;
	};
}

// The props of a component with no element, branch or value of its own to follow them.
function isUnreadProps({ rowSegment, rendered: { state, view } }: Render, id: string): boolean {
	if (!id.startsWith(rowSegment) || !id.endsWith(PROPS)) return false;
	const instance = id.slice(rowSegment.length, -PROPS.length),
		inside = (other: string) => other !== id && `:${other}`.includes(`:${instance}`);
	return (
		instance !== '' &&
		![
			...state.cells.flatMap((cell) => (cell.graphNodeId.endsWith(PROPS) ? [] : [cell.graphNodeId])),
			...state.computed.flatMap((node) => [node.graphNodeId, ...(node.dependencies ?? []).map((read) => read.graphNodeId)]),
			...view.locators.map((locator) => locator.hostNodeId),
			...(view.branches ?? []).map((branch) => branch.id),
		].some(inside) &&
		!state.computed.some((node) => node.dependencies?.some((read) => read.graphNodeId === id)) &&
		!view.domUpdates.some((update) => update.graphNodeId === id)
	);
}

// Every @if and @switch by its id, outer ones first.
function contents(nodes: Nodes): Map<string, Content> {
	const found = new Map<string, Content>(),
		comments = rowComments(nodes);
	for (const start of comments) {
		if (!start.data?.startsWith(START)) continue;
		const siblings = Array.from((start as { readonly parentNode?: ResumeDomNode | null }).parentNode?.childNodes ?? []),
			end = comments.find((comment) => comment.data === `/${start.data}`),
			from = siblings.indexOf(start) + 1,
			to = end ? siblings.indexOf(end) : -1;
		if (end && to >= from) found.set(start.data, { start, nodes: siblings.slice(from, to), end });
	}
	return found;
}

// What a text or attribute write cannot bring about; a node already cut out does not count.
function shape(nodes: Nodes): string {
	return nodes
		.filter((node) => node.nodeType === 1 && (node as { readonly parentNode?: unknown }).parentNode)
		.map((node) => `${(node as ResumeDomElement).tagName}(${shape(Array.from(node.childNodes ?? []))})`)
		.join();
}

function everyNode(nodes: Nodes): ResumeDomNode[] {
	return nodes.flatMap((node) => [node, ...everyNode(Array.from(node.childNodes ?? []))]);
}

const elementsOf = (nodes: Nodes): ResumeDomNode[] => everyNode(nodes).filter((node) => node.nodeType === 1);
