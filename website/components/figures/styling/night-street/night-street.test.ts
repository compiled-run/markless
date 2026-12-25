import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeNight, RESET } from './model.ts';
import { drawing } from './night-street.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_styling-inside-4.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./night-street-anatomy.tsrx', import.meta.url), 'utf8');

describe('a street whose class night is answered by the cottage’s own rule', () => {
	it('says what switching the lamp did', () => {
		expect(describeNight(true)).toBe('The lamp is on, and the street now has the class night. The cottage’s own rule lights its windows; the street’s curtains close on its own houses only.');
		expect(describeNight(false)).toBe('The lamp is off, and the street no longer has the class night. The curtains open and the cottage’s windows go dark.');
		expect(RESET).toBe('Back as it started: daytime, and the lamp is off.');
	});

	it('puts the class night on the street, which the cottage’s windows and the street’s curtains both answer', () => {
		expect(piece).toContain("class={night ? 'street night' : 'street'}");
		expect(piece).toMatch(/\.night :is\(\.moon, \.tag, \.lit\)/);
		expect(piece).toContain('.night .curtain .half');
		expect(art.curtains).toHaveLength(9);
	});

	it('names only the two files and the street’s classes', () => {
		const words = [...piece.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
		expect(words).toEqual(['street.tsrx', 'cottage.tsrx', 'street', 'night']);
	});

	it('keeps every animation and transition behind the reduced-motion guard, with names of its own', () => {
		const guard = piece.indexOf('@media (prefers-reduced-motion: no-preference)');
		expect(guard).toBeGreaterThan(0);
		for (const m of piece.matchAll(/(animation|transition): /g)) expect(m.index).toBeGreaterThan(guard);
		for (const m of piece.matchAll(/@keyframes ([\w-]+)/g)) expect(m[1]).toMatch(/^night-street-/);
	});

	it('is accessible and still', () => {
		expect(piece.match(/role="button"/g)).toHaveLength(1);
		expect(piece).toContain('aria-pressed=');
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain("event.key !== 'Escape'");
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
	});

	it('draws the same street every time and stays small', () => {
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(art.houses.ink.length).toBeGreaterThan(5000);
		expect(art.cottage.ink.length).toBeGreaterThan(3000);
		expect(JSON.stringify(art).length).toBeLessThan(110_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import NightStreetAnatomy from '../components/figures/styling/night-street/night-street-anatomy.tsrx';");
		expect(page).toContain('<NightStreetAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by night-street.test.ts from night-street.ts. Run the figure tests with -u to refresh.
import type { drawing } from './night-street.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./night-street.art.ts');
	});
});
