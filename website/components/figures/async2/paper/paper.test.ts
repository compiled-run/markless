import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeFresh, describeWait, headline, next, PULL, RESET, STORIES, stretch, STRETCH, WAIT } from './model.ts';
import { drawing } from './paper.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_async-first-3.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./paper-anatomy.tsui', import.meta.url), 'utf8');

describe('a front page printed at the press, and every later headline written on the phone', () => {
	it('brings the headlines in order, round again, and gives the screen less the further it is pulled', () => {
		expect(STORIES.map((_, i) => next(i))).toEqual([1, 2, 3, 0]);
		expect(headline(0)).toBe('Man finds other sock');
		expect(stretch(-20)).toBe(0);
		expect(stretch(10)).toBe(5);
		expect(stretch(500)).toBe(STRETCH);
		expect(PULL).toBeLessThan(STRETCH);
		expect(WAIT).toBe(1500);
	});

	it('says where each headline was written', () => {
		expect(describeWait(0)).toBe("You pulled down. The reporter's notepad is on the phone now, and the phone is writing the next headline. Man finds other sock stays until it is done.");
		expect(describeFresh(1)).toBe('After a short wait the phone shows Toast lands butter up. It was written on the phone, from the same notepad.');
		expect(RESET).toBe('Back to the morning: the headline Man finds other sock came with the paper, written at the press before it was sent.');
	});

	it('waits for a fixed time in both motion settings, and moves only under no-preference', () => {
		expect(piece).toContain('onAnimationEnd={arrive}');
		expect(piece).toContain(`animation: paper-wait ${WAIT}ms`);
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toContain('prefers-reduced-motion: reduce');
		for (const name of piece.match(/@keyframes [\w-]+/g) ?? []) expect(name).toMatch(/^@keyframes paper-/);
	});

	it('draws one notepad, used at the press and on the phone', () => {
		expect(piece.match(/class="notepad"/g)).toHaveLength(1);
		expect(art.slip.press).not.toBe(art.slip.phone);
		expect(piece).toContain('art.slip.press');
		expect(piece).toContain('art.slip.phone');
	});

	it('is accessible, still at rest, and keeps Tab free', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('role="button"');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
		expect(piece).not.toMatch(/hydrat/i);
		expect(piece).not.toMatch(/else return;\s*event\.preventDefault/);
	});

	it('draws one photo per headline, the same every time, and stays small', () => {
		expect(art.photos).toHaveLength(STORIES.length);
		for (const photo of art.photos) expect(photo.ink.length).toBeGreaterThan(1500);
		expect(art.press.ink.length).toBeGreaterThan(3000);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(JSON.stringify(art).length).toBeLessThan(130_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import PaperAnatomy from '../components/figures/async2/paper/paper-anatomy.tsui';");
		expect(page).toContain('<PaperAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by paper.test.ts from paper.ts. Run the figure tests with -u to refresh.
import type { drawing } from './paper.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./paper.art.ts');
	});
});
