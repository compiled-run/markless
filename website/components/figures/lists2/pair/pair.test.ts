import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeMove, landing, move, PICKED_SPOT, RESET, SUSPECTS, WITNESS } from './model.ts';
import { drawing } from './pair.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_lists-lineup-5.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./pair-anatomy.tsrx', import.meta.url), 'utf8');

describe('two lineups of the same list, side by side', () => {
	it('moves one man and shuffles everyone between', () => {
		expect(move(['a', 'b', 'c', 'd', 'e'], 1, 3)).toEqual(['a', 'c', 'd', 'b', 'e']);
		expect(move(['a', 'b', 'c', 'd', 'e'], 4, 0)).toEqual(['e', 'a', 'b', 'c', 'd']);
		expect(landing(1, 130, 100, 5)).toBe(2);
		expect(landing(1, -400, 100, 5)).toBe(0);
		expect(landing(3, 20, 100, 5)).toBe(3);
	});

	it('says what one move did to the sticker in each line', () => {
		expect(SUSPECTS[PICKED_SPOT]?.id).toBe(WITNESS);
		expect(describeMove('moustache', 3, { id: 'moustache', spot: 3 }, { id: 'stripes', spot: 1 })).toBe(
			'The short man with the moustache moves to spot 4. In the top line the sticker went with him. In the bottom line it stayed on spot 2, so the man in the striped jumper is accused.',
		);
		expect(describeMove('hat', 4, { id: 'moustache', spot: 0 }, { id: 'stripes', spot: 1 })).toBe(
			'The tall man in the hat moves to spot 5. In the top line the sticker stayed on the short man with the moustache, now on spot 1. In the bottom line it stayed on spot 2, so the man in the striped jumper is accused.',
		);
		expect(describeMove('curls', 4, { id: 'moustache', spot: 1 }, { id: 'moustache', spot: 1 })).toBe(
			'The man with the curls and dark glasses moves to spot 5. Both lines still accuse the short man with the moustache, on spot 2.',
		);
		expect(RESET).toBe('Everyone is back in place, and both lines accuse the short man with the moustache on spot 2.');
	});

	it('shows one list with two real @for blocks, and the sticker is each row\'s own checkbox', () => {
		expect(piece).toContain('@for (const suspect of line; index i; key suspect.id) {');
		expect(piece).toContain('@for (const suspect of line; index i; key i) {');
		expect(piece.match(/@for \(/g)).toHaveLength(2);
		expect(piece.match(/<input type="checkbox"/g)).toHaveLength(2);
		expect(piece).toContain('checked={suspect.id === WITNESS}');
		expect(piece).toContain('checked={i === PICKED_SPOT}');
		expect(piece).not.toMatch(/type="radio"|role="switch"|<button/);
	});

	it('labels each line in plain words first and the code second', () => {
		expect(piece).toContain('<span>Told apart by who he is</span>');
		expect(piece).toContain('<code>key suspect.id</code>');
		expect(piece).toContain('<span>Told apart by where he stands</span>');
		expect(piece).toContain('<code>key i</code>');
	});

	it('keeps the spot numbers on each wall, outside both lists', () => {
		for (const n of [1, 2, 3, 4, 5]) expect(piece.match(new RegExp(`>${n}</text>`, 'g'))).toHaveLength(2);
		expect(art.wall.numbers).toHaveLength(5);
	});

	it('is accessible and still until the reader acts', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).toContain("event.key !== 'Escape'");
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
	});

	it('draws five different made-up men, the same every time, and stays small', () => {
		expect(art.suspects.map((s) => s.id)).toEqual(SUSPECTS.map((s) => s.id));
		expect(new Set(art.suspects.map((s) => s.ink)).size).toBe(5);
		for (const s of art.suspects) expect(s.ink.length).toBeGreaterThan(1500);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(JSON.stringify(art).length).toBeLessThan(60_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import PairAnatomy from '../components/figures/lists2/pair/pair-anatomy.tsrx';");
		expect(page).toContain('<PairAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by pair.test.ts from pair.ts. Run the figure tests with -u to refresh.
import type { drawing } from './pair.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./pair.art.ts');
	});
});
