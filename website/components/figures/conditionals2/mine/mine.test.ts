import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeRoute, routeOf } from './model.ts';
import { drawing } from './mine.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_conditionals-figure-variants.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./mine-anatomy.tsui', import.meta.url), 'utf8');

describe('a mine-cart track where the first thrown lever wins', () => {
	it('asks lever one before lever two, and runs to the end with neither', () => {
		expect(routeOf(false, false)).toBe('rocks');
		expect(routeOf(true, false)).toBe('gold');
		expect(routeOf(false, true)).toBe('gems');
		expect(routeOf(true, true)).toBe('gold');
		expect(describeRoute('gold', false)).toBe('Lever two moved, but the cart already turns off at the first points, so it still goes to the gold.');
		expect(describeRoute('rocks', true)).toBe('Neither lever is thrown, so the cart runs to the end of the line, to the rocks.');
	});

	it('lays each route in its own arm of one @if chain, with its own cart', () => {
		expect(piece).toMatch(/@if \(route === 'gold'\) \{[\s\S]*\} @else if \(route === 'gems'\) \{[\s\S]*\} @else \{/);
		expect(piece.match(/<g class="laid"/g)).toHaveLength(3);
		expect(piece.match(/<g class="cart"/g)).toHaveLength(3);
		expect(art.runs.gold).toEqual(['start', 'toGold']);
		expect(art.runs.gems).toEqual(['start', 'middle', 'toGems']);
		expect(art.runs.rocks).toEqual(['start', 'middle', 'end']);
	});

	it('has the track, the cart and two levers, and stays accessible', () => {
		expect(art.levers).toHaveLength(2);
		expect(piece).toContain('role="switch"');
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: reduce');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/else return;\s*event\.preventDefault/);
	});

	it('draws the same scene every time, and stays small', () => {
		for (const name of ['start', 'middle', 'end', 'toGold', 'toGems']) expect(art.track.ink[name]!.rails.length).toBeGreaterThan(300);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(JSON.stringify(art).length).toBeLessThan(60_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import MineAnatomy from '../components/figures/conditionals2/mine/mine-anatomy.tsui';");
		expect(page).toContain('<MineAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by mine.test.ts from mine.ts. Run the figure tests with -u to refresh.
import type { drawing } from './mine.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./mine.art.ts');
	});
});
