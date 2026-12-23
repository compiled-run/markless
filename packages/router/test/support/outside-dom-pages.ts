// Pages put together at random from the outside-dom fixture's parts, so a change lands on shapes nobody picked by hand.

/** A small seeded generator: the same seed gives the same pages and the same changes. */
export function seededRandom(seed: number): (below: number) => number {
	let state = seed >>> 0;
	return (below) => {
		state = (state + 0x6d2b79f5) >>> 0;
		let mixed = Math.imul(state ^ (state >>> 15), state | 1);
		mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
		return ((mixed ^ (mixed >>> 14)) >>> 0) % below;
	};
}

const PARTS = ['Counter', 'Toggle', 'Rows', 'OpenArm', 'RowState', 'Beside', 'Field'] as const;

export function generatedPage(random: (below: number) => number): string {
	let parts = 0;
	let wrappers = 0;
	const block = (depth: number, inTry: boolean): string => {
		const indent = '\t'.repeat(depth);
		const inner = (nested: boolean) =>
			Array.from({ length: 1 + random(3) }, () => block(depth + 1, nested)).join('\n');
		const kind = depth > 4 ? 4 : random(10);
		if (kind === 0)
			return `${indent}<div>\n${indent}\t<p>plain text</p>\n${inner(inTry)}\n${indent}</div>`;
		if (kind === 1)
			return `${indent}@if (shown) {\n${indent}\t<div data-part="wrapper${wrappers++}">\n${indent}\t<p>shown</p>\n${inner(inTry)}\n${indent}\t</div>\n${indent}}`;
		if (kind === 2 && !inTry)
			return `${indent}@try {\n${indent}\t<article data-part="wrapper${wrappers++}">\n${indent}\t<h1>{loaded.title}</h1>\n${inner(true)}\n${indent}\t</article>\n${indent}} @pending {\n${indent}\t<p data-pending>loading</p>\n${indent}}`;
		if (kind === 3) return `${indent}<aside data-static><p>a <b>static</b> note</p></aside>`;
		return `${indent}<${PARTS[random(PARTS.length)]} name="part${parts++}" />`;
	};
	const body = Array.from({ length: 4 + random(4) }, () => block(2, false)).join('\n');
	return `import { computed, state } from '@markless/core';
import { Link } from '@markless/router';
import { ${PARTS.join(', ')} } from '../src/parts.tsrx';

export default function Generated() @{
	let shown = state(true);
	let total = state(0);
	const loaded = computed(async () => ({ title: 'Loaded' }));

	<main>
		<Link href="/" data-go>home</Link>
${body}
		<section data-part="page">
			<p>total {total}</p>
			<button type="button" data-press onClick={() => total++}>sum</button>
			<button type="button" data-hide onClick={() => { shown = !shown; }}>hide</button>
		</section>
	</main>
}
`;
}
