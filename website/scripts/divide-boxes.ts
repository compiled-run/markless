// Seconds on CI (merge-queue run 52148903458; the how-it-works pages were in `others` then, its time is split by a local run). A box not listed takes about OTHER_SECONDS.
const SECONDS: Readonly<Record<string, number>> = {
	'boxes/press-sounds-concepts.box.ts': 159,
	'boxes/press-sounds-build.box.ts': 132,
	'boxes/navbar.box.ts': 129,
	'boxes/press-sounds-others.box.ts': 102,
	'boxes/built-site.box.ts': 100,
	'boxes/press-sounds-router.box.ts': 97,
	'boxes/press-sounds-how-it-works.box.ts': 64,
	'boxes/docs-search.box.ts': 43,
};
const OTHER_SECONDS = 20;
/** The first part also runs the website's tooling tests. */
const TOOLING_SECONDS = 77;

/** Every box in exactly one of `count` parts, the longest first, each to the part with the least work so far. */
export function divideBoxes(files: readonly string[], count: number): string[][] {
	const parts = Array.from({ length: count }, (_, i) => ({ files: [] as string[], seconds: i === 0 ? TOOLING_SECONDS : 0 }));
	const seconds = (file: string) => SECONDS[file] ?? OTHER_SECONDS;
	const longestFirst = [...files].sort((a, b) => seconds(b) - seconds(a) || (a < b ? -1 : 1));
	for (const file of longestFirst) {
		const least = parts.reduce((a, b) => (b.seconds < a.seconds ? b : a));
		least.files.push(file);
		least.seconds += seconds(file);
	}
	return parts.map((part) => part.files);
}
