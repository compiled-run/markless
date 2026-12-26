import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeSummon, inSocket, REACH } from './model.ts';
import { drawing } from './summon.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_conditionals-figure-variants.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./summon-anatomy.tsui', import.meta.url), 'utf8');

describe('a summoning circle whose familiar exists only while the crystal is in', () => {
	it('powers the circle only near the socket, and says what was removed', () => {
		expect(inSocket(art.socket, art.socket)).toBe(true);
		expect(inSocket([art.socket[0] + REACH + 1, art.socket[1]], art.socket)).toBe(false);
		expect(inSocket(art.off, art.socket)).toBe(false);
		expect(describeSummon(false, ' Steve ')).toBe('You took the crystal out. The familiar and its sign are gone from the page, and the name Steve went with them.');
		expect(describeSummon(false, '')).toBe('You took the crystal out. The familiar and its sign are gone from the page.');
		expect(describeSummon(true, 'Steve')).toBe('You put the crystal in. A new familiar is summoned, and its name sign is blank.');
	});

	it('puts the familiar, its sign and the real name field inside the @if, and gives the field no value to come back with', () => {
		const arms = piece.match(/@if \(summoned\) \{/g) ?? [];
		expect(arms).toHaveLength(2);
		const field = piece.slice(piece.indexOf('<input'), piece.indexOf('/>', piece.indexOf('<input')));
		expect(field).not.toMatch(/\bvalue=/);
		expect(piece).toMatch(/@if \(summoned\) \{\s*<g class="called"/);
		expect(piece).toMatch(/@if \(summoned\) \{\s*<input/);
	});

	it('has three objects and keeps the figure accessible', () => {
		for (const part of ['class="crystal"', 'class="familiar"', 'class="sign"']) expect(piece).toContain(part);
		expect(piece).toContain('role="switch"');
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: reduce');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/else return;\s*event\.preventDefault/);
	});

	it('draws the same scene every time, and stays small', () => {
		expect(art.familiar.ink.length).toBeGreaterThan(800);
		expect(art.circle.ink.length).toBeGreaterThan(800);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(JSON.stringify(art).length).toBeLessThan(60_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import SummonAnatomy from '../components/figures/conditionals2/summon/summon-anatomy.tsui';");
		expect(page).toContain('<SummonAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by summon.test.ts from summon.ts. Run the figure tests with -u to refresh.
import type { drawing } from './summon.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./summon.art.ts');
	});
});
