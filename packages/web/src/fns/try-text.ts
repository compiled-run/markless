import { marklessTextNode } from './text-node.ts';

type TryHost = {
	readonly childNodes: ArrayLike<{ readonly marklessTryAway?: boolean }>;
	readonly ownerDocument?: { createTextNode(data: string): unknown } | null;
};

/**
 * The text node a write owns straight inside a @try. While the block does not
 * show its content this is a node off the page: the content is drawn with the
 * newest value when it lands.
 */
export function marklessTryText(host: unknown, at: number): unknown {
	const { childNodes: nodes, ownerDocument } = host as TryHost;
	const index = at < 0 ? nodes.length + at : at;
	let edge = at < 0 ? nodes.length - 1 : 0;
	while (edge !== index && nodes[edge] && nodes[edge]!.marklessTryAway === undefined) edge += at < 0 ? -1 : 1;
	return edge !== index && nodes[edge]?.marklessTryAway ? ownerDocument!.createTextNode('') : marklessTextNode(host, at);
}
