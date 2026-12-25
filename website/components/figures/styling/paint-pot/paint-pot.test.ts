import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cardAt, classOf, describeStroke, ruleOf } from './model.ts';
import { drawing } from './pot.ts';
import { scopeOf } from './scopes.ts';

const scopes = { left: await scopeOf('src/left.tsrx'), right: await scopeOf('src/right.tsrx') };
const art = drawing(scopes);
const page = readFileSync(new URL('../../../../pages/_styling-files-1.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./paint-pot-anatomy.tsrx', import.meta.url), 'utf8');

describe('a pot of paint from left.tsrx and two cards called .card', () => {
	it('shows the class the compiler really adds, one per file', () => {
		expect(scopes.left).toMatch(/^mk-[0-9a-z]{5,7}$/);
		expect(scopes.right).toMatch(/^mk-[0-9a-z]{5,7}$/);
		expect(scopes.left).not.toBe(scopes.right);
	});

	it('finds the card under a point and names each class only once it has been brushed', () => {
		expect(cardAt(art.faces, art.faces.left.x0 + 4, art.faces.left.y0 + 4)).toBe('left');
		expect(cardAt(art.faces, art.faces.right.x1 - 4, art.faces.right.y1 - 4)).toBe('right');
		expect(cardAt(art.faces, art.width / 2, art.faces.left.y0 + 20)).toBe('none');
		expect(classOf('left', scopes, false)).toBe('card');
		expect(classOf('right', scopes, true)).toBe('card ' + scopes.right);
		expect(ruleOf(scopes, false)).toBe('.card');
		expect(ruleOf(scopes, true)).toBe('.card.' + scopes.left);
		expect(describeStroke('right', scopes)).toContain('runs off');
	});

	it('is accessible and still until the reader acts', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/!important/);
		for (const name of piece.match(/@keyframes [\w-]+/g) ?? []) expect(name).toMatch(/^@keyframes paint-pot-/);
	});

	it('draws the same every time and stays small', () => {
		expect(JSON.stringify(drawing(scopes))).toBe(JSON.stringify(art));
		expect(art.cards[0]?.ink.length).toBeGreaterThan(1500);
		expect(JSON.stringify(art).length).toBeLessThan(70_000);
	});

	it('is on its trial page', () => {
		expect(page).toContain("import PaintPotAnatomy from '../components/figures/styling/paint-pot/paint-pot-anatomy.tsrx';");
		expect(page).toContain('<PaintPotAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by paint-pot.test.ts from pot.ts. Run the figure tests with -u to refresh.
import type { drawing } from './pot.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./paint-pot.art.ts');
	});
});
