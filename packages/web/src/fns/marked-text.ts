type MarkedNode = { readonly nodeType?: number; readonly data?: string };
type MarkedHost = {
	readonly childNodes: ArrayLike<MarkedNode>;
	readonly ownerDocument?: { createTextNode(data: string): unknown } | null;
	insertBefore(node: unknown, before: unknown): unknown;
};

/**
 * The text node behind the comment that names it, for a text nothing beside it
 * can find. An empty value renders no node, so the first write puts one there.
 */
export function marklessMarkedText(host: unknown, mark: string): unknown {
	const parent = host as MarkedHost;
	const nodes = Array.from(parent.childNodes);
	const at = nodes.findIndex((node) => node.nodeType === 8 && node.data === mark);
	if (at < 0) throw new Error(`MARKLESS_TEXT_MARK_MISSING: ${mark}`);
	const found = nodes[at + 1];
	if (found?.nodeType === 3) return found;
	const text = parent.ownerDocument!.createTextNode('');
	parent.insertBefore(text, found ?? null);
	return text;
}
