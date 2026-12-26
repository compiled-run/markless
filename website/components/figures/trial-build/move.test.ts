import { readFileSync } from 'node:fs';
import { describe as group, expect, it } from 'vitest';
import { describe, move, nearest, next, START, step, verdictOf } from './move-model.ts';
import { drawing, PLACES, rowY } from './move.ts';

const art = drawing();
const piece = readFileSync(new URL('./move-anatomy.tsui', import.meta.url), 'utf8');
const page = readFileSync(new URL('../../../pages/_build-catches-variants.mdx', import.meta.url), 'utf8');
const rows = { top: rowY(PLACES.top.row), body: rowY(PLACES.body.row), handler: rowY(PLACES.handler.row) };

group('move the line', () => {
	it('builds only with the line inside the component', () => {
		expect([verdictOf('top'), verdictOf('body'), verdictOf('handler')]).toEqual(['stopped', 'built', 'stopped']);
		const inside = move(START, 'body');
		expect([inside.place, inside.past, inside.beat]).toEqual(['body', 'stopped', 'odd']);
		const back = move(inside, 'top');
		expect([back.past, back.beat]).toEqual(['built', 'even']);
		expect(move(back, 'top')).toBe(back);
	});

	it('runs the build again when the line drops into the handler, and it stops again', () => {
		const handler = move(move(START, 'body'), 'handler');
		expect([verdictOf(handler.place), handler.past]).toEqual(['stopped', 'built']);
	});

	it('moves by keys, by press and by where a drag lets go', () => {
		expect([step('top', -1), step('top', 1), step('handler', 1)]).toEqual(['top', 'body', 'handler']);
		expect([next('top'), next('body'), next('handler')]).toEqual(['body', 'handler', 'top']);
		expect(nearest(rows.body + 9, rows)).toBe('body');
		expect(nearest(-200, rows)).toBe('top');
		expect(nearest(900, rows)).toBe('handler');
	});

	it('says one plain sentence per move', () => {
		expect(describe(START)).toBe('The line is above the component. The build stopped: up there, one cart would be shared by every visitor.');
		expect(describe(move(START, 'body'))).toBe('The line is inside the component. The build ran: each visitor gets their own cart.');
	});

	it('keeps the drawing to code and the verdict, with access and reduced motion', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: reduce');
		expect(piece).toContain("event.key !== 'Escape'");
		expect(piece).not.toMatch(/react|vue|svelte|angular|solid|qwik/i);
		expect(piece).not.toMatch(/#[0-9a-f]{3,6}\b|oklch\(/i);
	});

	it('draws the same sheets every time, with enough ink to not look thin', () => {
		expect(art.editor.ink.length).toBeGreaterThan(1500);
		expect(art.terminal.ink.length).toBeGreaterThan(1200);
		expect(art.code.scribbles.length).toBeGreaterThan(3000);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
	});

	it('is placed on the variants page', () => {
		expect(page).toContain("import MoveAnatomy from '../components/figures/trial-build/move-anatomy.tsui';");
		expect(page).toContain('<MoveAnatomy />');
	});
});

group('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by move.test.ts from move.ts. Run the figure tests with -u to refresh.
import type { drawing } from './move.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./move.art.ts');
	});
});
