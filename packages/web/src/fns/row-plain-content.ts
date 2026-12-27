import { PROTOCOL_PROPS_GRAPH_NODE_ID as PROPS } from '../../../serializer/src/protocol/constants.ts';
import type {
	ResumeDomComment,
	ResumeDomElement,
	ResumeDomNode,
	ResumeKeyedRepeatRecord,
	ResumeRowRoot,
} from '../resume-types.ts';
import { replaceArm } from './row-branch-mint.ts';
import { parseRowNodes, rowComments, type renderComponentRow } from './row-component-mint.ts';

type Render = Awaited<ReturnType<typeof renderComponentRow>>;
type Nodes = ReadonlyArray<ResumeDomNode>;
type Content = { readonly start: ResumeDomComment; readonly nodes: Nodes; readonly end: ResumeDomNode };
type Page = ReturnType<typeof readPage>;

const START = 'markless:branch:';

/**
 * Two renders of one row without the @if content that differs and holds nothing the page wired:
 * that content is swapped by itself, so nothing else in the row has to be built again.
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
			readonly swap: () => void;
	  }
	| undefined {
	if (renders.some(({ rendered }) => rendered.view.asyncBoundaries.length > 0)) return undefined;
	const [old, next] = renders.map((render) => readPage(render, parseRowNodes(parent, repeat, render.rendered.html))) as [Page, Page],
		coming = contents(next.nodes),
		shown: ResumeDomNode[] = [],
		swaps: Array<readonly [id: string, at: Content]> = [];
	let shows: Map<string, Content> | undefined;
	// Innermost first, so content around it that is otherwise the same stays.
	for (const [id, was] of [...contents(old.nodes)].reverse()) {
		const now = coming.get(id);
		if (!now || shape(was.nodes) === shape(now.nodes) || !old.plain(was) || !next.plain(now)) continue;
		const at = (shows ??= contents([live])).get(id);
		if (!at) continue;
		shown.push(...at.nodes);
		swaps.push([id, at]);
		for (const node of [...was.nodes, ...now.nodes]) (node as { remove?: () => void }).remove?.();
	}
	const cut = swaps.length > 0;
	return {
		renders: [old.render(cut), next.render(cut)],
		shown,
		swap: () => {
			if (!cut) return;
			const incoming = contents(parseRowNodes(parent, repeat, renders[1].rendered.html)),
				current = contents([live]);
			for (const [id, at] of swaps)
				// An @if on page state may have been flipped by the list itself since.
				if (current.get(id)?.nodes.length === at.nodes.length && at.nodes.every((node, index) => node === current.get(id)!.nodes[index]))
					replaceArm(at.start.parentElement!, { childNodes: at.nodes, end: at.end }, incoming.get(id)!.nodes);
		},
	};
}

function readPage(render: Render, nodes: Nodes) {
	const { state, view } = render.rendered,
		elements = elementsOf(nodes),
		comments = rowComments(nodes);
	let marks: { readonly wired: ReadonlySet<ResumeDomNode | undefined>; readonly written: ReadonlySet<ResumeDomNode | undefined> } | undefined;
	const marked = () => {
		if (marks) return marks;
		const hosts = new Map(view.locators.map(({ hostNodeId, index }) => [hostNodeId, elements[index]]));
		return (marks = {
			wired: new Set<ResumeDomNode | undefined>([
				...hosts.values(),
				...(view.branches ?? []).flatMap(({ startAnchor, endAnchor }) => [comments[startAnchor.index], comments[endAnchor.index]]),
			]),
			written: new Set(view.domUpdates.flatMap(({ hostNodeId, target }) => (target?.kind === 'text' ? [hosts.get(hostNodeId)] : []))),
		});
	};
	return {
		nodes,
		plain({ start, nodes: held }: Content): boolean {
			const { wired, written } = marked();
			return (
				!wired.has(start) &&
				!written.has(start.parentElement as ResumeDomElement) &&
				![...elementsOf(held), ...rowComments(held)].some((node) => wired.has(node))
			);
		},
		/** The render without the props nothing reads and, when content was cut from its nodes, with every place counted again. */
		render(cut: boolean): Render {
			const kept = { ...state, cells: state.cells.filter(({ graphNodeId }) => !isUnreadProps(render, graphNodeId)) };
			if (!cut) return { ...render, nodes, rendered: { ...render.rendered, state: kept } };
			const left = elementsOf(nodes),
				leftComments = rowComments(nodes),
				anchor = <A extends { readonly index: number }>(at: A) => ({ ...at, index: leftComments.indexOf(comments[at.index]!) });
			return {
				...render,
				nodes,
				rendered: {
					html: render.rendered.html,
					state: kept,
					view: {
						...view,
						locators: view.locators.map((locator) => ({ ...locator, index: left.indexOf(elements[locator.index]!) })),
						...(view.branches && {
							branches: view.branches.map((branch) => ({
								...branch,
								startAnchor: anchor(branch.startAnchor),
								endAnchor: anchor(branch.endAnchor),
							})),
						}),
					},
				},
			};
		},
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
		!state.computed.some((node) => node.dependencies?.some((read) => read.graphNodeId === id))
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

// What a text or attribute write cannot bring about: the elements, and the text beside them; a node already cut out does not count.
function shape(nodes: Nodes): string {
	return nodes
		.filter((node) => (node as { readonly parentNode?: unknown }).parentNode)
		.map((node) =>
			node.nodeType === 3
				? JSON.stringify((node as { readonly data?: string }).data)
				: node.nodeType === 1
					? `${(node as ResumeDomElement).tagName}(${shape(Array.from(node.childNodes ?? []).filter((child) => child.nodeType !== 3))})`
					: '',
		)
		.join();
}

function elementsOf(nodes: Nodes): ResumeDomNode[] {
	return nodes.flatMap((node) => [
		...(node.nodeType === 1 ? [node] : []),
		...elementsOf(Array.from(node.childNodes ?? [])),
	]);
}
