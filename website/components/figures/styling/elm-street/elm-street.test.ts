import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describe as say, flip, onward, postIn, TOWNS, visit } from './model.ts';
import { drawing, frozen } from './elm-street.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_styling-files-4.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./elm-street-anatomy.tsui', import.meta.url), 'utf8');

describe('a letter to 12 Elm Street in two towns', () => {
	it('delivers in the postcode that matches and returns from the other', () => {
		expect(onward(postIn('oakby'))).toBe('oakby-house');
		expect(onward(postIn('fenwick'))).toBe('returned');
		expect(onward('desk')).toBe('desk');
		expect(flip('front')).toBe('back');
		expect(visit(['oakby'], 'oakby')).toEqual(['oakby']);
		expect(visit(['oakby'], 'fenwick')).toEqual(['oakby', 'fenwick']);
	});

	it('gives each town its own added class in the form the compiler writes', () => {
		for (const town of TOWNS) expect(town.scope).toMatch(/^mk-[0-9a-z]{6,7}$/);
		expect(new Set(TOWNS.map((town) => town.scope)).size).toBe(2);
		expect(say('oakby-house', 'front')).toBe('Delivered. The letter reached 12 Elm Street in Oakby, postcode mk-2bf0mf, and nowhere else.');
		expect(say('returned', 'back')).toBe("Returned: no such address in this postcode. Fenwick's postcode is mk-13h8h4y, and the letter is for mk-2bf0mf.");
	});

	it('shows a postcode only after the reader acts', () => {
		expect(piece).toContain("data-seen={seen.join(' ')}");
		expect(piece).toContain('clip-path: inset(0 100% 0 0);');
		expect(piece).toContain('backface-visibility: hidden;');
	});

	it('is accessible and still until pressed', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
		for (const name of piece.match(/@keyframes [\w-]+/g) ?? []) expect(name).toMatch(/^@keyframes elm-street-/);
	});

	it('draws the same map every time', () => {
		expect(art.towns.map((town) => town.id)).toEqual(['oakby', 'fenwick']);
		for (const town of art.towns) expect(town.numbers.map((house) => house.n)).toEqual(['10', '12', '14']);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
	});

	it('is on the trial page', () => {
		expect(page).toContain("import ElmStreetAnatomy from '../components/figures/styling/elm-street/elm-street-anatomy.tsui';");
		expect(page).toContain('<ElmStreetAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		await expect(frozen(art)).toMatchFileSnapshot('./elm-street.art.ts');
	});
});
