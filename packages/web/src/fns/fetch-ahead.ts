// Imported only by file modules the build announces (specs/framework/15-static-assets.md, "Interactions").
const added = new Set<string>();

/** Starts a low-priority fetch of a file the code being evaluated will use, once per address. */
export function fetchAhead(href: string, as: 'image' | 'fetch'): void {
	if (typeof document === 'undefined' || href.startsWith('data:') || added.has(href)) return;
	added.add(href);
	const link = document.createElement('link');
	link.rel = 'preload';
	link.as = as;
	link.href = href;
	link.fetchPriority = 'low';
	if (as === 'fetch') link.crossOrigin = 'anonymous';
	document.head.append(link);
}
