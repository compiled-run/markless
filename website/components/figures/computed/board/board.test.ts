import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeDelay, digits, dueOf, later, MOST_LATE, TRAINS } from './model.ts';
import { drawing } from './board.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_computed-figure-variants.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./board-anatomy.tsui', import.meta.url), 'utf8');

describe('a departures board with two trains', () => {
	it('works each due time out from its own train alone', () => {
		expect(digits(10 * 60 + 5)).toBe('1005');
		expect(digits(23 * 60 + 58 + 5)).toBe('0003');
		expect(dueOf('york', 0)).toBe('1015');
		expect(dueOf('york', 5)).toBe('1020');
		expect(dueOf('hull', 0)).toBe('1040');
		expect(later(0)).toBe(5);
		expect(later(MOST_LATE)).toBe(0);
		expect(TRAINS.york.name).toBe('YORK');
		expect(describeDelay('york', 5)).toBe('York is 5 minutes late, so only its due time was calculated again: 10:20. Hull did not change.');
		expect(describeDelay('hull', 0)).toBe('Hull is back on time, so only its due time was calculated again: 10:40. York did not change.');
	});

	it('gives each row its own state and its own computed value, and turns only the pressed row', () => {
		expect(piece).toContain("const yorkDue = computed(() => dueOf('york', yorkLate));");
		expect(piece).toContain("const hullDue = computed(() => dueOf('hull', hullLate));");
		expect(piece.match(/class="flap"/g)).toHaveLength(8);
		expect(piece.match(/class="still"/g)).toHaveLength(8);
		expect(piece).toContain('data-beat={yorkBeat}');
		expect(piece).toContain('data-beat={hullBeat}');
		for (const i of [0, 1, 2, 3]) {
			expect(piece).toContain(`{yorkDue[${i}]}`);
			expect(piece).toContain(`{hullDue[${i}]}`);
		}
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: reduce');
		expect(piece).not.toMatch(/<h[1-6]/);
	});

	it('draws four flaps a side in each row and one button per row', () => {
		for (const row of [art.york, art.hull]) {
			expect(row.dest).toHaveLength(4);
			expect(row.due).toHaveLength(4);
			expect(row.button.ink.length).toBeGreaterThan(300);
		}
	});

	it('draws the same scene every time', () => {
		expect(art.board.ink.length).toBeGreaterThan(1000);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
	});

	it('is on the trial page', () => {
		expect(page).toContain("import BoardAnatomy from '../components/figures/computed/board/board-anatomy.tsui';");
		expect(page).toContain('<BoardAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by board.test.ts from board.ts. Run the figure tests with -u to refresh.
import type { drawing } from './board.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./board.art.ts');
	});
});
