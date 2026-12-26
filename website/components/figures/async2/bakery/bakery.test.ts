import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BAKE_MS, describeDone, describeStart, FIRST_CAKE, RESET, STILL_BAKING } from './model.ts';
import { drawing } from './bakery.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_async-first-1.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./bakery-anatomy.tsui', import.meta.url), 'utf8');

describe('a cake that comes baked from the bakery, and the next ones baked in your oven from the same card', () => {
	it('starts with the first cake already on the table and says what each press did', () => {
		expect(FIRST_CAKE).toBe(1);
		expect(BAKE_MS).toBe(1500);
		expect(describeStart(true)).toBe('The recipe card goes from the bakery to your oven, and your oven starts baking the next cake. Wait for it.');
		expect(describeStart(false)).toBe('Your oven starts baking the next cake from the same recipe card. Wait for it.');
		expect(describeDone(2)).toBe('Cake 2 is out of your oven and in the box on your table. You waited for this one.');
		expect(STILL_BAKING).toContain('still baking');
		expect(RESET).toContain('cake 1 came from the bakery');
	});

	it('draws one recipe card and one cake shape, used by both ovens', () => {
		expect(piece.match(/class="card"/g)).toHaveLength(1);
		expect(art.cake.ink).not.toBe(art.baking.ink);
		expect(piece).toContain('data-card={');
		expect(piece).toContain('onAnimationEnd={done}');
		expect(piece).not.toMatch(/setTimeout|setInterval/);
	});

	it('uses no word but the cake number in the drawing', () => {
		expect(piece.match(/<text/g)).toHaveLength(1);
		expect(piece).not.toMatch(/server|browser|hydrat/i);
	});

	it('is accessible and still until pressed', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
		expect(piece).toMatch(/event\.key !== 'Escape'\) return;/);
	});

	it('draws the same scene every time, and stays small', () => {
		expect(art.bakery.ink.length).toBeGreaterThan(3000);
		expect(art.oven.ink.length).toBeGreaterThan(3000);
		expect(art.cake.ink.length).toBeGreaterThan(1500);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(JSON.stringify(art).length).toBeLessThan(130_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import BakeryAnatomy from '../components/figures/async2/bakery/bakery-anatomy.tsui';");
		expect(page).toContain('<BakeryAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by bakery.test.ts from bakery.ts. Run the figure tests with -u to refresh.
import type { drawing } from './bakery.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./bakery.art.ts');
	});
});
