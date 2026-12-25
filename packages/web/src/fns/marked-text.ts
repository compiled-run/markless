type MarkedNode = { readonly nodeType?: number; readonly data?: string; textContent?: string | null };
type MarkedHost = {
	readonly childNodes: ArrayLike<MarkedNode>;
	readonly ownerDocument?: { createTextNode(data: string): MarkedNode } | null;
	insertBefore(node: unknown, before: unknown): unknown;
};

/**
 * The text node behind the comment that names it, for a text nothing beside it
 * can find. An empty value renders no node, so the first write puts one there.
 * A component that shows its children twice shows the comment twice, and a
 * write to what this answers reaches each.
 */
export function marklessMarkedText(host: unknown, mark: string): unknown {
	const parent = host as MarkedHost;
	const nodes = Array.from(parent.childNodes);
	const texts = nodes.flatMap((node, at) => {
		if (node.nodeType !== 8 || node.data !== mark) return [];
		const found = nodes[at + 1];
		if (found?.nodeType === 3) return [found];
		const text = parent.ownerDocument!.createTextNode('');
		parent.insertBefore(text, found ?? null);
		return [text];
	});
	if (texts.length === 0) throw new Error(`MARKLESS_TEXT_MARK_MISSING: ${mark}`);
	return texts.length === 1
		? texts[0]
		: {
				get textContent() {
					return texts[0]!.textContent;
				},
				set textContent(value) {
					for (const text of texts) text.textContent = value;
				},
			};
}
