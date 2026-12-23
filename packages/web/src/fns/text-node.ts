type TextChild = {
	readonly nodeType?: number;
	readonly localName?: string;
	readonly nextSibling?: TextChild | null;
	data?: string;
	remove?: () => void;
};
type TextHost = {
	readonly childNodes: ArrayLike<TextChild>;
	readonly __marklessNodes?: () => ArrayLike<TextChild>;
	readonly ownerDocument?: { createTextNode(data: string): unknown } | null;
	insertBefore(node: unknown, before: unknown): unknown;
};

// Page translation puts each text in a <font>, and may split one text in several.
const isText = (node: TextChild | undefined) => node?.nodeType === 3 || node?.localName === 'font';

/**
 * The one child text node a text write owns when its element holds other
 * children too. `at` counts child nodes from the start, or back from the end
 * when negative. An empty value renders no node, so the first write puts one there.
 * Served text is one node between two others, so what stands there now is written as one.
 */
export function marklessTextNode(host: unknown, at: number): unknown {
	const parent = host as TextHost;
	const nodes = Array.from(parent.__marklessNodes?.() ?? parent.childNodes);
	const runs: TextChild[][] = [];
	for (const [index, node] of nodes.entries())
		if (isText(node) && isText(nodes[index - 1])) runs.at(-1)!.push(node);
		else runs.push([node]);
	const index = at < 0 ? runs.length + at : at;
	const [found, ...rest] = runs[index] ?? [];
	if (isText(found)) for (const node of rest) node.remove?.();
	if (found?.nodeType === 3) return found;
	const text = parent.ownerDocument!.createTextNode('');
	parent.insertBefore(text, (at < 0 ? runs[index + 1]?.[0] : found) ?? null);
	if (isText(found)) found!.remove?.();
	return text;
}
