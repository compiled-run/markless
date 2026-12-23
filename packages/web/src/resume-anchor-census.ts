import {
	PROTOCOL_BLOCK_START_COMMENT,
	PROTOCOL_CONTAINER_END_COMMENT,
	PROTOCOL_CONTAINER_START_COMMENT,
	PROTOCOL_UNCOUNTED_COMMENT,
} from '../../serializer/src/protocol-page-markers.ts';
import type { ResumeDomComment, ResumeDomElement, ResumeDomNode } from './resume-types.ts';

export const isUncountedComment = (comment: ResumeDomComment): boolean =>
	PROTOCOL_UNCOUNTED_COMMENT.test(
		comment.data ?? (comment as { readonly textContent?: string }).textContent ?? '',
	);

// The page's children: between the markers an author's element as the container carries.
export function pageNodes<N extends { nodeType?: number }>(root: {
	childNodes?: ArrayLike<N>;
}): N[] {
	let nodes: N[] = [];
	for (const child of Array.from(servedNodes(root) as unknown as ArrayLike<N>)) {
		const data = child.nodeType === 8 ? (child as { data?: string }).data : undefined;
		if (data === PROTOCOL_CONTAINER_START_COMMENT) nodes = [];
		else if (data === PROTOCOL_CONTAINER_END_COMMENT) break;
		else nodes.push(child);
	}
	return nodes;
}

// Indexes count the served page: a streamed arm's comments are skipped unless `live` asks for them.
export function pageCommentCensus(root: ResumeDomNode, live?: boolean): ResumeDomComment[] {
	const comments: ResumeDomComment[] = [];
	(function visit(nodes: ArrayLike<ResumeDomNode>): void {
		for (const node of Array.from(nodes)) {
			if (node.nodeType === 8 && !isUncountedComment(node as ResumeDomComment))
				comments.push(node as ResumeDomComment);
			visit(servedNodes(node, true));
		}
	})((!live && (root as ResumeDomElement).__marklessComments) || pageNodes(root));
	return comments;
}

type ServedNodes = { readonly __marklessNodes?: (removed?: boolean) => ArrayLike<ResumeDomNode> };

/** An element's child nodes as served: on a page changed from outside, the repair leaves out what was added. */
export const servedNodes = (node: unknown, removed?: boolean): ArrayLike<ResumeDomNode> =>
	(node as ServedNodes | undefined)?.__marklessNodes?.(removed) ??
	(node as ResumeDomNode | undefined)?.childNodes ??
	[];

/** The served nodes between a block's comments, on a page whose repair knows them. */
export function servedBetween(start: unknown, end: unknown): ResumeDomNode[] | undefined {
	const parent = (start as { readonly parentNode?: ServedNodes | null }).parentNode;
	if (!parent?.__marklessNodes) return;
	const nodes = Array.from(parent.__marklessNodes(true));
	return nodes.slice(nodes.indexOf(start as never) + 1, nodes.indexOf(end as never));
}

type Block = { readonly id: string; readonly startAnchor: { readonly index?: number } };

/** The text of a block's start comment. An MDX island's comments leave out the island's own prefix. */
export const blockName = (kind: 'branch' | 'arm-branch' | 'async', id: string): string =>
	`markless:${kind}:${id.replace(/^m\d+:/, '')}`;

/**
 * Finds the blocks' comments. Two islands can carry the same name, so a served place counts only while
 * every block's name stands at its own: on the page as it is, or without the comments code outside
 * Markless added. After that a name must be the only one of its kind, never a guess between equals.
 */
export function blockComments(
	root: ResumeDomNode,
	kind: 'branch' | 'async',
	blocks: ReadonlyArray<Block>,
): (id: string, index: number, end?: boolean) => ResumeDomComment | undefined {
	const live = pageCommentCensus(root);
	const stands = (comment: ResumeDomComment | undefined, name: string) =>
		!!comment && (comment.data === undefined || comment.data === name);
	const fits = (list: ReadonlyArray<ResumeDomComment>) =>
		blocks.every(
			({ id, startAnchor: { index } }) =>
				index === undefined || stands(list[index], blockName(kind, id)),
		);
	let placed: ReadonlyArray<ResumeDomComment> | undefined = live;
	if (!fits(live)) {
		const own = live.filter((comment) => /^\/?markless:/.test(comment.data ?? ''));
		placed = fits(own) ? own : undefined;
	}
	return (id, index, end) => {
		const name = (end ? '/' : '') + blockName(kind, id);
		if (stands(placed?.[index], name)) return placed![index];
		const named = live.filter((comment) => comment.data === name);
		return named.length === 1 ? named[0] : undefined;
	};
}

export const elementsOf = (nodes: readonly ResumeDomNode[]) =>
	nodes.filter((node): node is ResumeDomElement => node.nodeType === 1);

export function marklessElementAt(from: unknown, address: ReadonlyArray<number>) {
	let node = from as ResumeDomNode | undefined;
	for (const step of address) {
		const steps: ResumeDomNode[] = [];
		let end: string | undefined;
		for (const child of Array.from(servedNodes(node, true))) {
			const data = child.nodeType === 8 ? (child as ResumeDomComment).data : undefined;
			if (end) end = data === end ? undefined : end;
			else if (child.nodeType === 1 || (data && PROTOCOL_BLOCK_START_COMMENT.test(data))) {
				steps.push(child);
				if (data) end = `/${data}`;
			}
		}
		node = steps.at(step);
	}
	return node?.nodeType === 1 ? (node as ResumeDomElement) : undefined;
}
