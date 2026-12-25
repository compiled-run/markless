import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeAlarm, describeCoat, other, RESET, START } from './model.ts';
import { drawing } from './fire-drill.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_styling-inside-3.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./fire-drill-anatomy.tsrx', import.meta.url), 'utf8');

describe('an office block where the alarm reaches the tenant and the landlord’s paint does not', () => {
	it('swaps between the landlord’s two coats and says what each change did', () => {
		expect(START).toBe('purple');
		expect(other('purple')).toBe('yellow');
		expect(other('yellow')).toBe('purple');
		expect(describeAlarm(true)).toBe('The fire alarm is pulled. Its red light flashes on every floor, the tenant’s floor too.');
		expect(describeAlarm(false)).toBe('The alarm is reset. The red light is off on every floor.');
		expect(describeCoat('yellow')).toBe('The landlord paints his doors yellow. The tenant’s doors stay green.');
		expect(RESET).toContain('purple');
	});

	it('passes the alarm as a CSS variable and paints only the landlord’s doors', () => {
		expect(piece).toContain("style={'--alarm:' + (alarm ? 1 : 0)}");
		expect(piece).toMatch(/opacity: calc\(var\(--alarm\)/);
		expect(piece).toContain(".fire-drill[data-coat='yellow'] .landlord-door");
		expect(piece).not.toMatch(/data-coat='yellow'\] \.tenant-door/);
	});

	it('names only the two files and the two things that cross or stop', () => {
		const words = [...piece.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
		expect(words).toEqual(['building.tsrx', 'tenant.tsrx', '.door', '--alarm']);
	});

	it('keeps every animation behind the reduced-motion guard, with names of its own', () => {
		const guard = piece.indexOf('@media (prefers-reduced-motion: no-preference)');
		expect(guard).toBeGreaterThan(0);
		for (const m of piece.matchAll(/animation: /g)) expect(m.index).toBeGreaterThan(guard);
		for (const m of piece.matchAll(/@keyframes ([\w-]+)/g)) expect(m[1]).toMatch(/^fire-drill-/);
		expect(piece).toMatch(/fire-drill-flash 2\.4s/);
	});

	it('is accessible and still', () => {
		expect(piece.match(/role="button"/g)).toHaveLength(2);
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain("event.key !== 'Escape'");
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
	});

	it('draws the same block every time and stays small', () => {
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(art.landlord.ink.length).toBeGreaterThan(5000);
		expect(art.tenant.doors.ink.length).toBeGreaterThan(2500);
		expect(JSON.stringify(art).length).toBeLessThan(100_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import FireDrillAnatomy from '../components/figures/styling/fire-drill/fire-drill-anatomy.tsrx';");
		expect(page).toContain('<FireDrillAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by fire-drill.test.ts from fire-drill.ts. Run the figure tests with -u to refresh.
import type { drawing } from './fire-drill.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./fire-drill.art.ts');
	});
});
