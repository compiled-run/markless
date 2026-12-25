import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NOTHING, said, SNAPPED } from './model.ts';
import { drawing } from './scene.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_elements-gone2-3.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./wish-packet-anatomy.tsrx', import.meta.url), 'utf8');

describe('a stick taped to the packet that is on the page only while it is whole', () => {
	it('snaps a whole stick, and says a press on a broken one does nothing', () => {
		expect(said(true)).toBe(SNAPPED);
		expect(said(false)).toBe(NOTHING);
	});

	it('binds the stick inside @if and calls it through its variable with ?.', () => {
		expect(piece).toContain('const stick = element<SVGGElement | undefined>();');
		expect(piece).toMatch(/@if \(whole\) \{\s*<g el=\{stick\}/);
		expect(piece).toContain('stick?.animate(');
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain("event.key !== 'Escape'");
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toMatch(/<h[1-6]|:hover|!important|<text/);
	});

	it('draws the same every time, with the print, the stick and both halves inked', () => {
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(art.stick.grain.length).toBeGreaterThan(2000);
		expect(art.halves.endInk.length).toBeGreaterThan(300);
		expect(art.banner.word.body.length).toBeGreaterThan(2000);
		expect(JSON.stringify(art).length).toBeLessThan(380_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import WishPacketAnatomy from '../components/figures/elements2/wish-packet/wish-packet-anatomy.tsrx';");
		expect(page).toContain('<WishPacketAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by wish-packet.test.ts from scene.ts. Run the figure tests with -u to refresh.
import type { drawing } from './scene.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./wish-packet.art.ts');
	});
});
