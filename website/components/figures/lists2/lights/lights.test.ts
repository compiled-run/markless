import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SUSPECTS } from '../lineup/model.ts';
import { describeKey, describePick, describeShuffle, shuffle } from './model.ts';
import { drawing } from './lights.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_lists-lineup-2.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./lights-anatomy.tsui', import.meta.url), 'utf8');

describe('a lineup where the lights go out and the witness keeps pointing', () => {
	it('moves every man to a new spot in each blackout', () => {
		const line = ['a', 'b', 'c', 'd', 'e'];
		const next = shuffle(line);
		expect(next.toSorted()).toEqual(line);
		expect(next.every((man, spot) => man !== line[spot])).toBe(true);
	});

	it('says what the finger points at after each change', () => {
		expect(describePick('hat')).toBe('The witness points at the tall man in the hat.');
		expect(describeShuffle('hat', 'hat', 2)).toBe('The lights come back on and the men have swapped places. The witness still points at the tall man in the hat, now in spot 3.');
		expect(describeShuffle('hat', 'bowler', 0)).toBe('The lights come back on and the men have swapped places. The finger stayed on spot 1, so it points at the man in the bowler hat instead of the tall man in the hat.');
		expect(describeShuffle('', '', 0)).toBe('The lights come back on and the men have swapped places.');
		expect(describeKey('i')).toBe('The men are now told apart by where they stand. Nobody is picked now.');
	});

	it('draws the same line twice, keyed by suspect.id and by i, with the pick as each row\'s own radio button', () => {
		expect(piece).toContain('@for (const suspect of line; key suspect.id) {');
		expect(piece).toContain('@for (const suspect of line; index i; key i) {');
		expect(piece.match(/<input type="radio"/g)).toHaveLength(2);
		expect(piece).not.toMatch(/\schecked=/);
		expect(piece).toContain("import KeyChoice from '../lineup/key-choice.tsui';");
		expect(piece).toContain('<KeyChoice value={key} onChoose={choose} />');
	});

	it('is accessible and still until pressed', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
	});

	it('gives every man a frightened face, the same every time, and stays small', () => {
		expect(Object.keys(art.fright)).toEqual(SUSPECTS.map((s) => s.id));
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(JSON.stringify(art).length).toBeLessThan(60_000);
	});

	it('is on its trial page', () => {
		expect(page).toContain("import LightsAnatomy from '../components/figures/lists2/lights/lights-anatomy.tsui';");
		expect(page).toContain('<LightsAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by lights.test.ts from lights.ts. Run the figure tests with -u to refresh.
import type { drawing } from './lights.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./lights.art.ts');
	});
});
