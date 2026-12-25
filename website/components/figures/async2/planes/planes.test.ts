import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeBounced, describeLanded, describeThrow, flightMs, fly, GAP_MS, LOOP_MS, planesOf, STRAIGHT_MS } from './model.ts';
import { drawing } from './planes.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_async-newest-3.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./planes-anatomy.tsrx', import.meta.url), 'utf8');

describe('two paper planes, and a window that keeps only the newest', () => {
	it('numbers each throw as a looping plane then a straight one, with fixed flight times', () => {
		expect(planesOf(1)).toEqual({ loop: 1, straight: 2 });
		expect(planesOf(3)).toEqual({ loop: 5, straight: 6 });
		expect(flightMs(0)).toBe(0);
		expect(flightMs(1)).toBe(LOOP_MS);
		expect(flightMs(2)).toBe(STRAIGHT_MS);
		expect(GAP_MS + STRAIGHT_MS).toBeLessThan(LOOP_MS);
	});

	it('lands each plane with its own number', async () => {
		await expect(fly(0)).resolves.toBe(0);
	});

	it('says what each moment shows', () => {
		expect(describeThrow(1)).toBe('You threw plane 1, which loops the long way, then plane 2, straight across. The window across the street opens.');
		expect(describeLanded(1)).toBe('Plane 2 got there first. It is pinned up in the window, and the window shuts.');
		expect(describeBounced(2)).toBe('Plane 3 arrived late, bounced off the shut window and fell to the street. The window still shows plane 4.');
	});

	it('shows the window from a real async value, inside @try', () => {
		expect(piece).toContain('computed(async () => fly(thrown))');
		expect(piece).toMatch(/@try \{[\s\S]*data-pinned=\{pinned\}[\s\S]*\} @pending \{/);
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
	});

	it('draws the same every time, and stays small', () => {
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(art.plane.ink.length).toBeGreaterThan(800);
		expect(JSON.stringify(art).length).toBeLessThan(115_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import PlanesAnatomy from '../components/figures/async2/planes/planes-anatomy.tsrx';");
		expect(page).toContain('<PlanesAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by planes.test.ts from planes.ts. Run the figure tests with -u to refresh.
import type { drawing } from './planes.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./planes.art.ts');
	});
});
