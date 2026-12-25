import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BAYS, describeBay, freeOf, parked, START, toggled } from './model.ts';
import { drawing } from './carpark.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_computed-figure-variants.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./carpark-anatomy.tsrx', import.meta.url), 'utf8');

describe('a two-deck car park and its free sign', () => {
	it('works each deck’s free count out from that deck’s bays alone', () => {
		expect(START).toEqual({ upper: 'x.x.', lower: 'xx.x' });
		expect(freeOf(START.upper)).toBe(2);
		expect(freeOf(START.lower)).toBe(1);
		expect(toggled('x.x.', 1)).toBe('xxx.');
		expect(toggled('x.x.', 0)).toBe('..x.');
		expect(parked('x.x.', 2)).toBe(true);
		expect(describeBay('upper', 'x.x.', 'xxx.')).toBe('A car parked upstairs, so only the upstairs count was calculated again: 1 free. Downstairs did not change.');
		expect(describeBay('lower', 'xx.x', 'xxxx')).toBe('A car parked downstairs, so only the downstairs count was calculated again: full. Upstairs did not change.');
		expect(describeBay('lower', 'xx.x', '.x.x')).toBe('A car left downstairs, so only the downstairs count was calculated again: 2 free. Upstairs did not change.');
	});

	it('gives each deck its own state and its own computed value, and re-inks only the deck that changed', () => {
		expect(piece).toContain('const upperFree = computed(() => freeOf(upper));');
		expect(piece).toContain('const lowerFree = computed(() => freeOf(lower));');
		expect(piece.match(/class="bay"/g)).toHaveLength(2 * BAYS);
		expect(piece.match(/class="free"/g)).toHaveLength(2);
		expect(piece).toContain('data-beat={upperBeat}');
		expect(piece).toContain('data-beat={lowerBeat}');
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: reduce');
		expect(piece).not.toMatch(/<h[1-6]/);
	});

	it('draws a car and a bay for every bay on both decks', () => {
		for (const deck of [art.upper, art.lower]) {
			expect(deck).toHaveLength(BAYS);
			for (const bay of deck) expect(bay.car.ink.length).toBeGreaterThan(800);
		}
		expect(art.sign.upper.y).toBeLessThan(art.sign.lower.y);
	});

	it('draws the same scene every time', () => {
		expect(art.building.ink.length).toBeGreaterThan(1000);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
	});

	it('is on the trial page', () => {
		expect(page).toContain("import CarparkAnatomy from '../components/figures/computed/carpark/carpark-anatomy.tsrx';");
		expect(page).toContain('<CarparkAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by carpark.test.ts from carpark.ts. Run the figure tests with -u to refresh.
import type { drawing } from './carpark.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./carpark.art.ts');
	});
});
