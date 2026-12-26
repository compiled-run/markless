import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clampStop, describeLamp, moved, NOTHING_TO_HOLD, shadowOf, START, STOPS } from './model.ts';
import { drawing } from './lamp.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_computed-figure-variants.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./lamp-anatomy.tsui', import.meta.url), 'utf8');

describe('a lamp, a mug and its shadow', () => {
	it('works the shadow out from where the lamp stands', () => {
		expect(START).toBe(1);
		expect(shadowOf(0)).toEqual({ side: 'right', length: shadowOf(5).length });
		expect(shadowOf(2).side).toBe('right');
		expect(shadowOf(3).side).toBe('left');
		expect(shadowOf(0).length).toBeGreaterThan(shadowOf(2).length);
		expect(clampStop(-1)).toBe(0);
		expect(clampStop(99)).toBe(STOPS.length - 1);
		expect(moved(1, 100, 190)).toBe(3);
		expect(moved(1, 100, 1000)).toBe(STOPS.length - 1);
		expect(describeLamp(START)).toBe('The lamp is left of the mug, so the shadow falls a long way to the right.');
		expect(describeLamp(3)).toBe('The lamp is right of the mug, so the shadow falls a little to the left.');
		expect(NOTHING_TO_HOLD).toBe('A shadow has nothing to hold. It moves when the lamp moves.');
	});

	it('has three objects, only the lamp writes its place, and pressing the shadow changes nothing in it', () => {
		for (const part of ['class="lamp"', 'class="mug"', 'class="shadow"']) expect(piece).toContain(part);
		expect(piece.match(/^\s+stop = /gm)).toHaveLength(1);
		expect(piece).toMatch(/function poke\(\) \{(?:(?!stop = )[^}])*\}/s);
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: reduce');
		expect(piece).not.toMatch(/<h[1-6]|<text/);
	});

	it('casts a shadow for every stop, away from the lamp', () => {
		expect(art.cast).toHaveLength(STOPS.length);
		const centreX = (d: string) => {
			const xs = [...d.matchAll(/[ML](-?[\d.]+) /g)].map((m) => Number(m[1]));
			return xs.reduce((a, b) => a + b, 0) / xs.length;
		};
		const first = art.cast[0];
		const last = art.cast.at(-1);
		expect(first && last).toBeTruthy();
		if (!first || !last) return;
		expect(centreX(first.shade)).toBeGreaterThan(300);
		expect(centreX(last.shade)).toBeLessThan(260);
		for (const s of art.cast) expect(s.hatch.length).toBeGreaterThan(500);
	});

	it('draws the same scene every time', () => {
		expect(art.mug.ink.length).toBeGreaterThan(1000);
		expect(art.lamp.ink.length).toBeGreaterThan(1000);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
	});

	it('is on the trial page', () => {
		expect(page).toContain("import LampAnatomy from '../components/figures/computed/lamp/lamp-anatomy.tsui';");
		expect(page).toContain('<LampAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by lamp.test.ts from lamp.ts. Run the figure tests with -u to refresh.
import type { drawing } from './lamp.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./lamp.art.ts');
	});
});
