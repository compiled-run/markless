// Serialized into the inline boots as text: keep it free of imports and outer names; the serializer fills the marker names.
declare const __MARKLESS_PAGE_START__: string;
declare const __MARKLESS_PAGE_END__: string;

/**
 * Pins the container's elements in DOM order as its census and returns them,
 * between the page start and end markers an author's element carries. They come from the list
 * the boot took as the page was parsed, so what a script outside Markless does later moves none.
 * When their count or the order of their tags differs from what the server measured, a
 * script changed the page before that: the root is flagged for the resume module to renumber
 * the census, and no elements are returned, so nothing is matched by a shifted index.
 */
export function marklessServedCensus(
	root: Element & {
		__marklessCensus?: Array<Element | null>;
		__marklessShifted?: number;
		__marklessServed?: Iterable<Element> & ArrayLike<Element>;
	},
	attribute: string,
): Element[] {
	const live: Element[] = [root, ...(root.__marklessServed ||= root.querySelectorAll('*'))];
	for (const node of root.childNodes) {
		const start = (node as Comment).data === __MARKLESS_PAGE_START__;
		if (!start && (node as Comment).data !== __MARKLESS_PAGE_END__) continue;
		// The nearest element after the marker that the list holds.
		let next: Node | null = node;
		let at = 0;
		do next = next.nextSibling;
		while (next && (at = live.indexOf(next as Element)) < 0);
		if (!next) continue;
		if (start) live.splice(1, at - 1);
		else live.length = at;
	}
	root.__marklessCensus ||= live;
	const value = root.getAttribute?.(attribute);
	const order = value?.split('|')[3];
	let signature = 0;
	if (order)
		for (const element of live.slice(1)) {
			const name = element.localName;
			signature = (signature * 31 + name.length * 32 + (name.charCodeAt(0) | 32)) | 0;
		}
	return value &&
		(parseInt(value) !== live.length || (order && order !== (signature >>> 0).toString(36)))
		? ((root.__marklessShifted = 1), [])
		: live;
}
