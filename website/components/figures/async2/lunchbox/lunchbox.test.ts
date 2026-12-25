import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeCooking, describeServed, heldOut, LIFT, ordinal, reach, RESET, WAIT } from './model.ts';
import { drawing } from './lunchbox.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_async-first-4.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./lunchbox-anatomy.tsrx', import.meta.url), 'utf8');

describe('a lunch cooked at home, and every helping after it cooked at the canteen counter', () => {
	it('counts a lifted or tapped plate as held out, and keeps a dragged plate inside the drawing', () => {
		expect(heldOut(0, -LIFT)).toBe(true);
		expect(heldOut(0, 0)).toBe(true);
		expect(heldOut(10, -4)).toBe(false);
		expect(heldOut(0, 8)).toBe(false);
		expect(reach(-500, -500)).toEqual({ x: -70, y: -60 });
		expect(reach(3.4, 40)).toEqual({ x: 3, y: 12 });
		expect(WAIT).toBe(1500);
	});

	it('says where each helping was cooked', () => {
		expect(ordinal(2)).toBe('second');
		expect(ordinal(11)).toBe('number 11');
		expect(describeCooking(2)).toBe('You held out your plate. The recipe card is at the canteen counter now, and your second helping is cooking there. Wait a moment.');
		expect(describeServed(3)).toBe('Your third helping is on your plate. It was cooked at the counter, from the same recipe card.');
		expect(RESET).toBe('Back to lunchtime: the lunch packed at home is in the lunchbox, and the recipe card is back on the fridge at home.');
	});

	it('waits for a fixed time in both motion settings, and moves only under no-preference', () => {
		expect(piece).toContain('onAnimationEnd={cooked}');
		expect(piece).toContain(`animation: lunch-wait ${WAIT}ms`);
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toContain('prefers-reduced-motion: reduce');
		for (const name of piece.match(/@keyframes [\w-]+/g) ?? []) expect(name).toMatch(/^@keyframes lunch-/);
	});

	it('draws one recipe card, used in the kitchen and at the counter', () => {
		expect(piece.match(/class="card"/g)).toHaveLength(1);
		expect(art.card.fridge).not.toBe(art.card.rail);
		expect(piece).toContain('art.card.fridge');
		expect(piece).toContain('art.card.rail');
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

	it('draws the same scene every time, and stays small', () => {
		expect(art.plate.helpingInk.length).toBeGreaterThan(1500);
		expect(art.canteen.fryerInk.length).toBeGreaterThan(3000);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(JSON.stringify(art).length).toBeLessThan(120_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import LunchboxAnatomy from '../components/figures/async2/lunchbox/lunchbox-anatomy.tsrx';");
		expect(page).toContain('<LunchboxAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by lunchbox.test.ts from lunchbox.ts. Run the figure tests with -u to refresh.
import type { drawing } from './lunchbox.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./lunchbox.art.ts');
	});
});
