import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clampSnow, describeSnow, shaken, shownSnow } from './model.ts';
import { drawing } from './snow-globe.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_styling-inside-2.mdx', import.meta.url), 'utf8');
const globe = readFileSync(new URL('./snow-globe-anatomy.tsui', import.meta.url), 'utf8');
const santa = readFileSync(new URL('./santa.tsui', import.meta.url), 'utf8');
const shake = readFileSync(new URL('./shake.ts', import.meta.url), 'utf8');

describe('a snow globe whose snow reaches Santa while its blue roof paint does not', () => {
	it('turns sideways shaking into snow, up to a full globe', () => {
		expect(shaken(0, 0)).toBe(0);
		expect(shaken(0, -160)).toBe(0.1);
		expect(shaken(0.95, 400)).toBe(1);
		expect(clampSnow(-1)).toBe(0);
		expect(shownSnow(0.4)).toBe('0.40');
	});

	it('says what each shake did', () => {
		expect(describeSnow(0)).toBe('The snow is gone. The house roof is blue and the workshop roof is still bare wood.');
		expect(describeSnow(0.2)).toBe('A light dusting of snow lands on the house, Santa and his workshop.');
		expect(describeSnow(1)).toContain('the blue paint is still only on the house roof');
	});

	it('is two real files: the globe sets --snow around Santa and paints only its own .roof', () => {
		expect(globe).toContain("import Santa from './santa.tsui';");
		expect(globe).toContain("style={'--snow:' + snow}");
		expect(globe).toMatch(/\.roof \{\n\t+fill: color-mix\(in srgb, color-mix\(in oklch, var\(--purple\)/);
		expect(santa).toMatch(/\.roof,\n\t+\.hut,\n\t+\.stand \{\n\t+fill: var\(--wood\);/);
		expect(santa).toContain('var(--snow, 0)');
		expect(santa).not.toContain('@markless/core');
		expect(globe).toContain('globe.tsui</text>');
		expect(santa).toContain('santa.tsui</text>');
	});

	it('is accessible and still until the reader acts', () => {
		expect(globe).toContain('aria-live="polite"');
		expect(globe).toContain('role="button"');
		expect(globe).toContain('prefers-reduced-motion: no-preference');
		expect(shake).not.toMatch(/getBoundingClientRect|offset(Width|Height|Top|Left)/);
		expect(shake).toContain("matchMedia('(prefers-reduced-motion: reduce)')");
		for (const file of [globe, santa]) {
			expect(file).not.toMatch(/<h[1-6]/);
			expect(file).not.toMatch(/:hover/);
			expect(file).not.toMatch(/!important/);
			for (const name of file.match(/@keyframes [\w-]+/g) ?? []) expect(name).toMatch(/^@keyframes snow-globe-/);
		}
	});

	it('draws the same every time and stays small', () => {
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(art.flakes.length).toBeGreaterThanOrEqual(40);
		expect(new Set(art.flakes.map((flake) => flake.r)).size).toBeGreaterThan(10);
		for (const flake of art.flakes) expect(Math.hypot(flake.x - art.bowl.cx, flake.y - art.bowl.cy) + flake.r).toBeLessThan(art.bowl.r);
		expect(JSON.stringify(art).length).toBeLessThan(95_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import SnowGlobeAnatomy from '../components/figures/styling/snow-globe/snow-globe-anatomy.tsui';");
		expect(page).toContain('<SnowGlobeAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by snow-globe.test.ts from snow-globe.ts. Run the figure tests with -u to refresh.
import type { drawing } from './snow-globe.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./snow-globe.art.ts');
	});
});
