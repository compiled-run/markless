import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeRoom, SMASHED } from './model.ts';
import { drawing } from './room.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_conditionals-figure-variants.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./room-anatomy.tsrx', import.meta.url), 'utf8');

describe('a room that is on the page only while you are inside', () => {
	it('says what leaving took away and what coming back built', () => {
		expect(describeRoom(true, 2)).toBe('You went in. The room was built new, and both pots are whole.');
		expect(describeRoom(false, 0)).toBe('You left. The room is gone from the page.');
		expect(describeRoom(false, 1)).toBe('You left. The room is gone from the page, with the pot you smashed.');
		expect(describeRoom(false, 2)).toBe('You left. The room is gone from the page, with the pots you smashed.');
		expect(SMASHED).toBe('Smash. The pot lies in pieces.');
	});

	it('builds the room and its pots inside @if, and the pots are plain checkboxes with nothing to come back with', () => {
		expect(piece.match(/@if \(inside\) \{/g)).toHaveLength(2);
		expect(piece).toMatch(/@if \(inside\) \{\s*<g class="built"/);
		expect(piece).toMatch(/@if \(inside\) \{\s*<div class="pots">/);
		const box = piece.slice(piece.indexOf('<input'), piece.indexOf('/>', piece.indexOf('<input')));
		expect(box).toContain('type="checkbox"');
		expect(box).not.toMatch(/\bchecked=/);
		expect(art.pots).toHaveLength(2);
		expect(piece.match(/type="checkbox"/g)).toHaveLength(2);
	});

	it('has three objects, one control, and stays accessible', () => {
		for (const part of ['class="door"', 'class="built"', 'class="hero"']) expect(piece).toContain(part);
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: reduce');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/else return;\s*event\.preventDefault/);
	});

	it('draws the same scene every time, and stays small', () => {
		expect(art.room.ink.length).toBeGreaterThan(1000);
		expect(art.corridor.ink.length).toBeGreaterThan(500);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(JSON.stringify(art).length).toBeLessThan(60_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import RoomAnatomy from '../components/figures/conditionals2/room/room-anatomy.tsrx';");
		expect(page).toContain('<RoomAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by room.test.ts from room.ts. Run the figure tests with -u to refresh.
import type { drawing } from './room.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./room.art.ts');
	});
});
