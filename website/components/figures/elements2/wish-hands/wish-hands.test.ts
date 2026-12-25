import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bendFrom, NOTHING, poseOf, said, SNAPPED } from './model.ts';
import { drawing } from './scene.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_elements-gone2-1.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./wish-hands-anatomy.tsrx', import.meta.url), 'utf8');

describe('a wish stick in your hands that is on the page only while it is whole', () => {
	it('snaps a whole stick, and says bending with no stick closes on nothing', () => {
		expect(said(true)).toBe(SNAPPED);
		expect(said(false)).toBe(NOTHING);
	});

	it('bends further the further you drag, and shows one of four drawn bends', () => {
		expect(bendFrom(-20, 100)).toBe(0);
		expect(bendFrom(42, 200)).toBe(0.5);
		expect(bendFrom(30, 50)).toBe(0.5);
		expect(bendFrom(200, 100)).toBe(1);
		expect([0, 0.2, 0.5, 0.9, 1].map(poseOf)).toEqual(['0', '1', '2', '3', '3']);
	});

	it('binds the stick inside @if and snaps it through the variable with ?.', () => {
		expect(piece).toContain('const stick = element<SVGGElement | undefined>();');
		expect(piece).toMatch(/@if \(whole\) \{\s*<g el=\{stick\}/);
		expect(piece).toContain('stick?.animate(');
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).toContain("if (event.key !== 'ArrowDown' && event.key !== ' ' && event.key !== 'Enter') return;");
		expect(piece).not.toMatch(/<h[1-6]|:hover|!important/);
	});

	it('draws the same every time, with four bends, two halves and two fists', () => {
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(art.poses).toHaveLength(4);
		expect(art.pieces).toHaveLength(2);
		expect(art.grips).toHaveLength(2);
		expect(JSON.stringify(art).length).toBeLessThan(280_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import WishHandsAnatomy from '../components/figures/elements2/wish-hands/wish-hands-anatomy.tsrx';");
		expect(page).toContain('<WishHandsAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by wish-hands.test.ts from scene.ts. Run the figure tests with -u to refresh.
import type { drawing } from './scene.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./wish-hands.art.ts');
	});
});
