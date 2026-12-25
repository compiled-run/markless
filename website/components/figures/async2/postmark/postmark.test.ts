import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deliver, describeKept, describePost, describeReturned, describeRoad, GAP_MS, lettersOf, other, ROAD_MS, roadAfterDrag } from './model.ts';
import { drawing } from './postmark.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_async-newest-4.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./postmark-anatomy.tsrx', import.meta.url), 'utf8');

describe('two letters, and a doormat that keeps the newest postmark', () => {
	it('numbers each posting and gives each road a fixed time', () => {
		expect(lettersOf(1)).toEqual({ first: 1, second: 2 });
		expect(lettersOf(2)).toEqual({ first: 3, second: 4 });
		expect(ROAD_MS.short).toBeLessThan(ROAD_MS.long);
		expect(GAP_MS + ROAD_MS.short).toBeLessThan(ROAD_MS.long);
		expect(other('short')).toBe('long');
	});

	it('moves a dragged letter to the road it was dropped nearer', () => {
		expect(roadAfterDrag('short', -90, 100)).toBe('long');
		expect(roadAfterDrag('short', -30, 100)).toBe('short');
		expect(roadAfterDrag('long', 80, 100)).toBe('short');
	});

	it('delivers an empty mat at once', async () => {
		await expect(deliver(0, 'long')).resolves.toBe(0);
	});

	it('says what each moment shows', () => {
		expect(describeRoad(1, 'long')).toBe('Letter 1 will go by the long road.');
		expect(describePost(1, 'long', 'short')).toBe('You posted letter 1 by the long road, then letter 2 by the short road.');
		expect(describeKept(2)).toBe('Letter 2 lands on the mat and stays there.');
		expect(describeReturned(1, 2)).toBe('Letter 1 lands on the mat, but letter 2 was posted after it, so it is stamped Return to sender and goes back to the post box.');
	});

	it('shows the mat from a real async value, inside @try', () => {
		expect(piece).toContain('computed(async () => deliver(sent.letter, sent.road))');
		expect(piece).toMatch(/@try \{[\s\S]*data-mat=\{onMat\}[\s\S]*\} @pending \{/);
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
	});

	it('routes every letter to the letterbox before the mat', () => {
		for (const road of ['short', 'long'] as const) {
			const older = art.journeys.first[road];
			expect(older.slot).toBeGreaterThan(0);
			expect(older.land).toBeGreaterThan(older.slot);
			expect(older.land).toBeLessThan(100);
			expect(art.journeys.second[road].slot).toBeLessThan(100);
		}
		expect(art.journeys.first.long.slot).toBeGreaterThan(0);
	});

	it('draws the same every time, and stays small', () => {
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(art.letter.ink.length).toBeGreaterThan(800);
		expect(JSON.stringify(art).length).toBeLessThan(115_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import PostmarkAnatomy from '../components/figures/async2/postmark/postmark-anatomy.tsrx';");
		expect(page).toContain('<PostmarkAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by postmark.test.ts from postmark.ts. Run the figure tests with -u to refresh.
import type { drawing } from './postmark.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./postmark.art.ts');
	});
});
