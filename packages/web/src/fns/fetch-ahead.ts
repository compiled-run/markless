// Imported only by file modules the build announces (docs/specs/framework/15-static-assets.md, "Interactions").
const added = new Set<string>();

/** Starts a low-priority fetch of a file the code being evaluated will read, once per address. */
export function fetchAhead(href: string): void {
	if (typeof document === 'undefined' || added.has(href)) return;
	added.add(href);
	const link = document.createElement('link');
	link.rel = 'preload';
	link.as = 'fetch';
	link.href = href;
	link.crossOrigin = 'anonymous';
	link.fetchPriority = 'low';
	document.head.append(link);
}
