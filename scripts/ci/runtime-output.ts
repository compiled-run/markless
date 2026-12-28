// Compares what two runtimes built from one app.

/** A build's files by path, and the inline page scripts its `page-scripts` file lists. */
export type RuntimeOutput = {
	readonly files: ReadonlyMap<string, Uint8Array>;
	readonly inlineScripts?: { readonly file: string; readonly texts: readonly string[] };
};
export type Page = { readonly status: number; readonly html: string };

const same = (left: Uint8Array | undefined, right: Uint8Array | undefined) =>
	left !== undefined && right !== undefined && Buffer.compare(left, right) === 0;

/** The browser files that are missing on one side or have other bytes. */
export function differingFiles(left: RuntimeOutput, right: RuntimeOutput): string[] {
	const compared = ({ files, inlineScripts }: RuntimeOutput) =>
		new Map(
			[...files].filter(
				([path]) =>
					// Each runtime brings its own gzip and brotli, and the size report counts their bytes.
					!path.endsWith('.gz') &&
					!path.endsWith('.br') &&
					!path.endsWith('execution-sizes.json') &&
					// Bun reprints a function's text as it loads it, and these scripts are such texts.
					path !== inlineScripts?.file,
			),
		);
	const [a, b] = [compared(left), compared(right)];
	const differing = [...new Set([...a.keys(), ...b.keys()])].filter(
		(path) => !same(a.get(path), b.get(path)),
	);
	const [listed, relisted] = [left, right].map(({ inlineScripts }) => inlineScripts?.texts.length ?? 0);
	if (listed !== relisted) differing.push(`inline page scripts: ${listed} and ${relisted}`);
	return differing.sort();
}

/** Whether a page is the same from both builds, each inline script counted by its place in the build's own list. */
export function samePage(
	left: Page,
	leftBuild: RuntimeOutput,
	right: Page,
	rightBuild: RuntimeOutput,
): boolean {
	return (
		left.status === right.status && neutral(left.html, leftBuild) === neutral(right.html, rightBuild)
	);
}

function neutral(html: string, { inlineScripts }: RuntimeOutput): string {
	if (!inlineScripts) return html;
	const longestFirst = inlineScripts.texts
		.map((text, index) => ({ text, index }))
		.sort((a, b) => b.text.length - a.text.length);
	let page = html.replaceAll(inlineScripts.file, '[inline scripts]');
	for (const { text, index } of longestFirst)
		page = page.replaceAll(text, () => `[inline script ${index}]`);
	return page;
}
