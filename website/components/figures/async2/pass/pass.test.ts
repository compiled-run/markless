import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COOK, cook, describeBin, describeOrder, describeServe, next, ordered, overtaken, SLIDE_MS, UP_MS, waiting } from './model.ts';
import { drawing } from './pass.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_async-newest-1.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./pass-anatomy.tsrx', import.meta.url), 'utf8');

afterEach(() => {
	vi.useRealTimers();
});

describe('a kitchen pass where only the newest ticket reaches your table', () => {
	it('cooks each dish for a fixed time, and the bread is there at once', async () => {
		expect(COOK).toEqual({ bread: 0, steak: 2500, soup: 1000 });
		vi.useFakeTimers();
		const soup = cook('soup', 3);
		let plate: unknown;
		void soup.then((value) => (plate = value));
		await vi.advanceTimersByTimeAsync(999);
		expect(plate).toBeUndefined();
		await vi.advanceTimersByTimeAsync(1);
		expect(plate).toEqual({ dish: 'soup', ticket: 3 });
	});

	it('times the plate on the shelf from the same cook times, so it reaches the table as its answer lands', () => {
		const steak = ordered(2, 'steak');
		expect(steak.wait + UP_MS + SLIDE_MS).toBe(COOK.steak);
		expect(ordered(3, 'soup').wait + UP_MS + SLIDE_MS).toBe(COOK.soup);
	});

	it('serves only the newest ticket and bins every older one', () => {
		const steak = ordered(2, 'steak');
		const up = next(steak, 2);
		expect(up?.phase).toBe('up');
		if (!up) return;
		expect(next(up, 2)?.phase).toBe('serve');
		expect(next(up, 3)?.phase).toBe('bin');
		expect(next({ ...up, phase: 'serve' }, 2)?.phase).toBe('served');
		expect(next({ ...up, phase: 'served' }, 2)).toBeUndefined();
		expect(next({ ...up, phase: 'bin' }, 3)).toBeUndefined();
		expect(overtaken({ ...up, phase: 'serve' }).phase).toBe('bin');
		expect(overtaken(up).phase).toBe('up');
		expect(waiting([steak])).toBe(true);
		expect(waiting([{ ...steak, phase: 'served' }])).toBe(false);
	});

	it('says what each change did', () => {
		const steak = ordered(2, 'steak');
		const soup = ordered(3, 'soup');
		expect(describeOrder(steak, [])).toBe('Ticket 2: steak, ready in 2.5 seconds.');
		expect(describeOrder(soup, [steak])).toBe('Ticket 3: soup, ready in 1 second. The steak on ticket 2 is still cooking.');
		expect(describeBin(steak, undefined)).toBe('The steak for ticket 2 came up and went in the bin, because you changed your order.');
		expect(describeBin(steak, soup)).toBe('The steak for ticket 2 came up and went in the bin, because you changed your order. Your table is waiting for the soup on ticket 3.');
		expect(describeServe(soup)).toBe('The soup for ticket 3 is on your table.');
	});

	it('shows the table from a real async computed value, without branching on the answer', () => {
		expect(piece).toContain('const plate = computed(async () => cook(dish, ticket));');
		expect(piece).toMatch(/@try \{\s*<g class="served" data-dish=\{plate\.dish\}/);
		expect(piece).toContain('@pending {');
		expect(piece).not.toContain('@if');
		expect(piece).not.toContain('setTimeout');
	});

	it('is accessible, still until pressed, and keeps its keyframes to itself', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
		for (const name of piece.match(/@keyframes [\w-]+/g) ?? []) expect(name).toMatch(/^@keyframes pass-/);
	});

	it('draws the same kitchen every time, and stays small', () => {
		expect(art.wall.ink.length).toBeGreaterThan(5000);
		expect(art.dishes.steak.ink.length).toBeGreaterThan(1000);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(JSON.stringify(art).length).toBeLessThan(120_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import PassAnatomy from '../components/figures/async2/pass/pass-anatomy.tsrx';");
		expect(page).toContain('<PassAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by pass.test.ts from pass.ts. Run the figure tests with -u to refresh.
import type { drawing } from './pass.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./pass.art.ts');
	});
});
