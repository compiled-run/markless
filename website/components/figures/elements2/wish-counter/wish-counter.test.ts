import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NOTHING, said, SNAPPED } from './model.ts';
import { drawing } from './scene.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_elements-gone2-2.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./wish-counter-anatomy.tsrx', import.meta.url), 'utf8');

describe('a wish packet on the counter whose stick is on the page only while it is whole', () => {
	it('snaps a whole stick, and says a press with no stick does nothing', () => {
		expect(said(true)).toBe(SNAPPED);
		expect(said(false)).toBe(NOTHING);
	});

	it('binds the stick inside @if and snaps it through the variable with ?.', () => {
		expect(piece).toContain('const stick = element<SVGGElement | undefined>();');
		expect(piece).toMatch(/@if \(whole\) \{\s*<g el=\{stick\}/);
		expect(piece).toContain('stick?.animate(');
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).toContain("if (event.key !== 'Escape') return;");
		expect(piece).not.toMatch(/<h[1-6]|:hover|!important/);
	});

	it('draws the same every time, and stays small', () => {
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(art.stick.ink.length).toBeGreaterThan(1000);
		expect(art.cat.upInk.length).toBeGreaterThan(1000);
		expect(JSON.stringify(art).length).toBeLessThan(220_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import WishCounterAnatomy from '../components/figures/elements2/wish-counter/wish-counter-anatomy.tsrx';");
		expect(page).toContain('<WishCounterAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by wish-counter.test.ts from scene.ts. Run the figure tests with -u to refresh.
import type { drawing } from './scene.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./wish-counter.art.ts');
	});
});
