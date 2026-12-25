import { readFileSync } from 'node:fs';
import { describe as group, expect, it } from 'vitest';
import { describe, left, MISTAKES, poke, POKED, press, START, verdictOf } from './squiggle-model.ts';
import { drawing } from './squiggle.ts';

const art = drawing();
const piece = readFileSync(new URL('./squiggle-anatomy.tsrx', import.meta.url), 'utf8');
const page = readFileSync(new URL('../../../pages/_build-catches-variants.mdx', import.meta.url), 'utf8');

group('the squiggle', () => {
	it('counts the mistakes down to a build, and back up when one is put back', () => {
		expect([left(START), verdictOf(START)]).toEqual([2, 'two']);
		const one = press(START, 0);
		expect([verdictOf(one), one.past, one.changed]).toEqual(['one', 'two', 0]);
		const none = press(one, 1);
		expect([verdictOf(none), none.past]).toEqual(['built', 'one']);
		const again = press(none, 0);
		expect([verdictOf(again), again.past, again.fixed]).toEqual(['one', 'built', [false, true]]);
	});

	it('rewrites only the end of each line, and the fix is real code', () => {
		expect(MISTAKES.map((m) => m.prefix + m.right)).toEqual(['let n = state(0);', 'let c = state({ bags: 0 });']);
		for (const m of MISTAKES) expect(piece).toContain(`>${m.prefix}</text>`);
	});

	it('shakes the terminal only while mistakes are left', () => {
		expect(poke(START).shake).toBe('odd');
		const none = press(press(START, 0), 1);
		expect(poke(none)).toBe(none);
		expect(POKED(press(START, 1))).toBe('The build is still stopped: one line is marked. Press a marked line to fix it.');
	});

	it('says one plain sentence per press', () => {
		expect(describe(press(START, 0))).toBe('Fixed: the line now reads let n = state(0). The build stopped with 1 mistake.');
		expect(describe(press(press(START, 0), 1))).toBe('Fixed: the line now reads let c = state({ bags: 0 }). No mistakes left: the build ran.');
		expect(describe(press(press(START, 0), 0))).toBe('Put the mistake back: the line reads let n = 0, a plain let that a handler changes. The build stopped with 2 mistakes.');
	});

	it('keeps access and reduced motion, and only shared colour tokens', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: reduce');
		expect(piece).toContain("event.key !== 'Escape'");
		expect(piece).not.toMatch(/#[0-9a-f]{3,6}\b|oklch\(/i);
	});

	it('draws the same sheets every time, with enough ink to not look thin', () => {
		expect(art.editor.ink.length).toBeGreaterThan(1500);
		expect(art.lines[0].squiggle.length).toBeGreaterThan(40);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
	});

	it('is placed on the variants page', () => {
		expect(page).toContain("import SquiggleAnatomy from '../components/figures/trial-build/squiggle-anatomy.tsrx';");
		expect(page).toContain('<SquiggleAnatomy />');
	});
});

group('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by squiggle.test.ts from squiggle.ts. Run the figure tests with -u to refresh.
import type { drawing } from './squiggle.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./squiggle.art.ts');
	});
});
