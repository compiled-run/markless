import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SUSPECTS } from '../lineup/model.ts';
import { describeKey, describeReturn, describeWear, fileIn, WEARS } from './model.ts';
import { drawing } from './disguise.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_lists-lineup-3.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./disguise-anatomy.tsui', import.meta.url), 'utf8');

describe('a lineup where the disguise goes wherever the page takes its row', () => {
	it('brings every man back to a new spot, and five trips go round every order of the cycle', () => {
		const line = ['a', 'b', 'c', 'd', 'e'];
		const next = fileIn(line);
		expect(next.toSorted()).toEqual(line);
		expect(next.every((man, spot) => man !== line[spot])).toBe(true);
		let round = line;
		for (let k = 0; k < 5; k++) round = fileIn(round);
		expect(round).toEqual(line);
	});

	it('says where the disguise is after each change', () => {
		expect(WEARS.hat).toBe('Disguise on the tall man in the hat');
		expect(describeWear('hat', true)).toBe('The disguise goes on the tall man in the hat.');
		expect(describeWear('hat', false)).toBe('The disguise comes off the tall man in the hat and goes back in the tray.');
		expect(describeReturn('hat', 'hat', 3)).toBe('The men file back in through the door in a new order. The disguise is still on the tall man in the hat, now in spot 4.');
		expect(describeReturn('hat', 'curls', 1)).toBe('The men file back in through the door in a new order. The disguise stayed in spot 2, so the man with the curls and dark glasses has it on, and the tall man in the hat is bare-faced.');
		expect(describeReturn('', '', 0)).toBe('The men file back in through the door in a new order.');
		expect(describeKey('i')).toBe('The men are now told apart by where they stand. The disguise goes back in the tray.');
	});

	it('draws the same line twice, keyed by suspect.id and by i, with the disguise as each row\'s own checkbox', () => {
		expect(piece).toContain('@for (const suspect of line; key suspect.id) {');
		expect(piece).toContain('@for (const suspect of line; index i; key i) {');
		expect(piece.match(/<input type="checkbox"/g)).toHaveLength(2);
		expect(piece).not.toMatch(/\schecked=/);
		expect(piece).toContain("import KeyChoice from '../lineup/key-choice.tsui';");
		expect(piece).toContain('<KeyChoice value={key} onChoose={choose} />');
		expect(piece).toContain('onPointerDown={lift}');
	});

	it('is accessible and still until pressed', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
	});

	it('fits the disguise to every face, the same every time, and stays small', () => {
		expect(Object.keys(art.faces)).toEqual(SUSPECTS.map((s) => s.id));
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(JSON.stringify(art).length).toBeLessThan(60_000);
	});

	it('is on its trial page', () => {
		expect(page).toContain("import DisguiseAnatomy from '../components/figures/lists2/disguise/disguise-anatomy.tsui';");
		expect(page).toContain('<DisguiseAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by disguise.test.ts from disguise.ts. Run the figure tests with -u to refresh.
import type { drawing } from './disguise.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./disguise.art.ts');
	});
});
