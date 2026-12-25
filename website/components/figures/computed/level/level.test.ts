import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bubbleAt, clampTilt, describeTilt, lifted, pulled, REACH, shownAt, SLIPPED, START, STEPS } from './model.ts';
import { drawing } from './level.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_computed-figure-variants.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./level-anatomy.tsrx', import.meta.url), 'utf8');

describe('a board and the spirit level on it', () => {
	it('works the bubble out from the tilt alone', () => {
		expect(START).toBe(4);
		expect(bubbleAt(0)).toBe(0);
		expect(bubbleAt(START)).toBe(28);
		expect(clampTilt(-2)).toBe(0);
		expect(clampTilt(STEPS + 3)).toBe(STEPS);
		expect(lifted(START, 100, 80)).toBe(START + 2);
		expect(lifted(START, 100, 300)).toBe(0);
		expect(describeTilt(0)).toBe('The board is flat, so the bubble sits between the lines.');
		expect(describeTilt(4)).toBe('The board tilts 6°, so the bubble sits toward the high end.');
		expect(SLIPPED).toBe('You let go and the bubble slid back to where the tilt puts it.');
	});

	it('lets a held bubble go only as far as the vial, and drops the push on letting go', () => {
		expect(shownAt(28, pulled(1000))).toBe(REACH);
		expect(shownAt(28, pulled(-1000))).toBe(-REACH);
		expect(shownAt(28, 0)).toBe(28);
		expect(piece).toContain("style={'--at:' + shownAt(bubble, pull) + 'px'}");
		expect(piece).toMatch(/function letGo\(\) \{[^}]*pull = 0;/s);
	});

	it('has two objects, and only the board writes the tilt', () => {
		for (const part of ['class="board"', 'class="level"', 'class="bubble"']) expect(piece).toContain(part);
		expect(piece.match(/^\s+tilt = /gm)).toHaveLength(1);
		expect(piece).not.toMatch(/class="cord"|class="wire"/);
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: reduce');
		expect(piece).not.toMatch(/<h[1-6]/);
	});

	it('has a gap under the board for every step, and none when the board is flat', () => {
		expect(art.gaps).toHaveLength(STEPS + 1);
		expect(art.gaps[0]?.gap).toBe('');
		for (const t of art.gaps.slice(1)) {
			expect(t.gap.length).toBeGreaterThan(100);
		}
	});

	it('draws the same scene every time', () => {
		expect(art.board.ink.length).toBeGreaterThan(1000);
		expect(art.level.ink.length).toBeGreaterThan(1000);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
	});

	it('is on the trial page', () => {
		expect(page).toContain("import LevelAnatomy from '../components/figures/computed/level/level-anatomy.tsrx';");
		expect(page).toContain('<LevelAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by level.test.ts from level.ts. Run the figure tests with -u to refresh.
import type { drawing } from './level.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./level.art.ts');
	});
});
