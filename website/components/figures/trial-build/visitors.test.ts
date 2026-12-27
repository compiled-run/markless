import { readFileSync } from 'node:fs';
import { describe as group, expect, it } from 'vitest';
import { add, describe, nearest, other, place, shared, START, verdictOf } from './visitors-model.ts';
import { drawing } from './visitors.ts';

const art = drawing();
const piece = readFileSync(new URL('./visitors-anatomy.tsui', import.meta.url), 'utf8');
const page = readFileSync(new URL('../../../pages/_build-catches-variants.mdx', import.meta.url), 'utf8');

group('why it is caught', () => {
	it('keeps one cart per visitor with the line inside the component', () => {
		const one = add(START, 0);
		expect([one.carts, one.olds, one.changed]).toEqual([[3, 1], ['2', ''], 'a']);
		expect(describe(one)).toBe('The first visitor added a bag: their cart shows 3. The other phone still shows 1.');
		expect(verdictOf(START.place)).toBe('built');
	});

	it('stops the build above the component and shows one shared pencil cart that moves on both phones', () => {
		const up = place(add(START, 0), 'top');
		expect([verdictOf(up.place), shared(up)]).toEqual(['stopped', 4]);
		const poked = add(up, 1);
		expect([poked.carts, shared(poked)]).toEqual([[3, 1], 5]);
		expect(describe(poked)).toBe('The second visitor added a bag, and both phones would now show 5. This is what the stopped build kept from shipping.');
	});

	it('throws the pencil cart away when the line goes back, so nothing that never shipped is kept', () => {
		const back = place(add(place(START, 'top'), 0), 'body');
		expect([back.carts, back.extra, shared(back)]).toEqual([[2, 1], 0, 3]);
		expect(describe(back)).toBe('The line is inside the component, and the build ran. Each visitor has their own cart again: 2 and 1.');
		expect(place(back, 'body')).toBe(back);
	});

	it('moves by drag, press and keys', () => {
		const rows = { top: art.seats.places.top.y, body: art.seats.places.body.y };
		expect([nearest(rows.top + 4, rows), nearest(rows.body - 4, rows), other('top'), other('body')]).toEqual(['top', 'body', 'body', 'top']);
	});

	it('keeps the drawing to code, the verdict and the counts, with access and reduced motion', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: reduce');
		expect(piece).toContain("event.key !== 'Escape'");
		expect(piece).not.toMatch(/#[0-9a-f]{3,6}\b|oklch\(/i);
	});

	it('draws the same editor and phones every time, with enough ink to not look thin', () => {
		expect(art.phones[0].ink.length).toBeGreaterThan(1500);
		expect(art.editor.ink.length).toBeGreaterThan(1500);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
	});

	it('is placed on the variants page', () => {
		expect(page).toContain("import VisitorsAnatomy from '../components/figures/trial-build/visitors-anatomy.tsui';");
		expect(page).toContain('<VisitorsAnatomy />');
	});
});

group('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by visitors.test.ts from visitors.ts. Run the figure tests with -u to refresh.
import type { drawing } from './visitors.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./visitors.art.ts');
	});
});
