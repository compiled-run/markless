import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeKey, describeMark, describeMove, landing, move, SUSPECTS, toldApartBy } from './model.ts';
import { drawing } from './lineup.ts';
import { drawing as choiceDrawing } from './choice.ts';

const art = drawing();
const choiceArt = choiceDrawing();
const page = readFileSync(new URL('../../../../pages/_lists-lineup.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./lineup-anatomy.tsrx', import.meta.url), 'utf8');
const choice = readFileSync(new URL('./key-choice.tsrx', import.meta.url), 'utf8');

describe('a lineup whose sticker goes wherever the page takes its row', () => {
	it('moves one man and shuffles everyone between', () => {
		expect(move(['a', 'b', 'c', 'd', 'e'], 0, 3)).toEqual(['b', 'c', 'd', 'a', 'e']);
		expect(move(['a', 'b', 'c', 'd', 'e'], 4, 1)).toEqual(['a', 'e', 'b', 'c', 'd']);
		expect(move(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
		expect(landing(1, 130, 100, 5)).toBe(2);
		expect(landing(1, -400, 100, 5)).toBe(0);
		expect(landing(3, 20, 100, 5)).toBe(3);
	});

	it('says what each change did to the sticker', () => {
		expect(describeMark('bowler', true)).toBe('The witness points at the man in the bowler hat. The sticker is on him.');
		expect(describeMark('hat', false)).toBe('The sticker comes off the tall man in the hat.');
		expect(describeMove('hat', 3, ['hat'], [{ id: 'hat', spot: 3 }])).toBe('The tall man in the hat steps to spot 4. The sticker is still on the tall man in the hat.');
		expect(describeMove('bowler', 3, ['bowler'], [{ id: 'moustache', spot: 1 }])).toBe('The man in the bowler hat steps to spot 4. The sticker stayed on spot 2, so now the short man with the moustache is accused.');
		expect(describeMove('hat', 1, ['hat', 'curls'], [{ id: 'stripes', spot: 0 }, { id: 'curls', spot: 3 }])).toBe('The tall man in the hat steps to spot 2. The stickers stayed on spots 1 and 4, so now the man in the striped jumper and the man with the curls and dark glasses are accused.');
		expect(describeMove('hat', 3, [], [])).toBe('The tall man in the hat steps to spot 4.');
		expect(toldApartBy('id')).toBe('The men are now told apart by who they are.');
		expect(describeKey('i')).toBe('The men are now told apart by where they stand. The stickers are cleared.');
	});

	it('draws the same line twice, keyed by suspect.id and by i, with the sticker as each row\'s own checkbox', () => {
		expect(piece).toContain('@for (const suspect of line; index i; key suspect.id) {');
		expect(piece).toContain('@for (const suspect of line; index i; key i) {');
		expect(piece.match(/<input type="checkbox"/g)).toHaveLength(2);
		expect(piece).not.toMatch(/\schecked=/);
		expect(piece).toContain('<KeyChoice value={key} onChoose={choose} />');
	});

	it('asks how to tell the men apart, with two real radio buttons in plain words first and the code second', () => {
		expect(choice.match(/type="radio" name="key"/g)).toHaveLength(2);
		expect(choice).not.toContain('role="switch"');
		expect(choice).toContain('<legend>Tell the men apart by</legend>');
		expect(choice).toContain('<span class="say">who he is</span>');
		expect(choice).toContain('<code>key suspect.id</code>');
		expect(choice).toContain('<span class="say">where he stands</span>');
		expect(choice).toContain('<code>key i</code>');
		expect(choice).toContain('aria-label="Tell the men apart by who he is, key suspect.id"');
		expect(choice).toContain('aria-label="Tell the men apart by where he stands, key i"');
		expect(choice).toContain('prefers-reduced-motion: no-preference');
		expect(choice).not.toMatch(/:hover/);
		expect(choice).not.toMatch(/!important/);
		expect(JSON.stringify(choiceDrawing())).toBe(JSON.stringify(choiceArt));
		expect(choiceArt.who.ink).not.toBe(choiceArt.where.ink);
		expect(JSON.stringify(choiceArt).length).toBeLessThan(10_000);
	});

	it('keeps the spot numbers on the wall, outside both lists', () => {
		const wall = piece.slice(piece.indexOf('<svg class="wall"'), piece.indexOf('</svg>', piece.indexOf('<svg class="wall"')));
		for (const n of [1, 2, 3, 4, 5]) expect(wall).toContain(`>${n}</text>`);
		expect(art.wall.numbers).toHaveLength(5);
	});

	it('is accessible and still', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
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
		expect(page).toContain("import LineupAnatomy from '../components/figures/lists2/lineup/lineup-anatomy.tsrx';");
		expect(page).toContain('<LineupAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by lineup.test.ts from lineup.ts. Run the figure tests with -u to refresh.
import type { drawing } from './lineup.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./lineup.art.ts');
	});

	it('freezes the two answer cards into their own plain-data module', async () => {
		const module = `// Written by lineup.test.ts from choice.ts. Run the figure tests with -u to refresh.
import type { drawing } from './choice.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(choiceArt, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./choice.art.ts');
	});
});
