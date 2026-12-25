import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeDoor, describeKey, describeStep, door, relievedOf } from './model.ts';
import { drawing } from './newcomer.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_lists-lineup-4.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./newcomer-anatomy.tsrx', import.meta.url), 'utf8');

describe('a lineup that takes one more suspect at the front', () => {
	it('brings the newcomer in at the front and sends him back out', () => {
		const line = [{ id: 'a' }, { id: 'b' }];
		const once = door(line, { id: 'n' });
		expect(once.map((one) => one.id)).toEqual(['n', 'a', 'b']);
		expect(door(once, { id: 'n' }).map((one) => one.id)).toEqual(['a', 'b']);
	});

	it('says whether standing forward stayed with the man or with the spot', () => {
		expect(describeStep(3, 'stripes', true)).toBe('Number 3, step forward: the man in the striped jumper steps out of the line.');
		expect(describeStep(3, 'stripes', false)).toBe('The man in the striped jumper steps back into the line at number 3.');
		expect(describeStep(5, undefined, true)).toBe('Nobody is standing at number 5 yet.');
		const line = ['bowler', 'hat', 'moustache', 'stripes', 'curls'];
		expect(describeDoor(true, 'id', [{ id: 'stripes', spot: 3 }], [{ id: 'stripes', spot: 4 }], line)).toBe(
			'One more suspect, the man in the bowler hat, comes in at the front, and everyone moves one spot along. The man in the striped jumper is still standing forward, now under number 4.',
		);
		expect(describeDoor(true, 'i', [{ id: 'stripes', spot: 3 }], [{ id: 'moustache', spot: 3 }], line)).toBe(
			'One more suspect, the man in the bowler hat, comes in at the front, and everyone moves one spot along. The spot under number 3 stayed forward, so now the short man with the moustache is standing forward, and the man in the striped jumper is back in the line.',
		);
		expect(describeDoor(false, 'id', [{ id: 'bowler', spot: 1 }], [], line.slice(1))).toBe(
			'The man in the bowler hat goes back out of the door, and everyone moves one spot back. Nobody is standing forward now.',
		);
		expect(describeDoor(true, 'id', [], [], line)).toBe('One more suspect, the man in the bowler hat, comes in at the front, and everyone moves one spot along.');
		expect(relievedOf([{ id: 'stripes', spot: 3 }], [{ id: 'moustache', spot: 3 }], line)).toEqual(['stripes']);
		expect(describeKey('i')).toBe('The men are now told apart by where they stand. Everyone steps back into line.');
	});

	it('draws the same line twice, keyed by suspect.id and by i, with standing forward as each row\'s own checkbox', () => {
		expect(piece).toContain('@for (const suspect of line; key suspect.id) {');
		expect(piece).toContain('@for (const suspect of line; index i; key i) {');
		expect(piece.match(/<input[^>]*type="checkbox"/g)).toHaveLength(2);
		expect(piece).not.toMatch(/\schecked=/);
		expect(piece).toContain("import KeyChoice from '../lineup/key-choice.tsrx';");
		expect(piece).toContain('<KeyChoice value={key} onChoose={choose} />');
	});

	it('is accessible and still', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
	});

	it('draws four men, a newcomer and a door, the same every time, and stays small', () => {
		expect(art.start.map((man) => man.id)).toEqual(['hat', 'moustache', 'stripes', 'curls']);
		expect(art.newcomer.id).toBe('bowler');
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(JSON.stringify(art).length).toBeLessThan(80_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import NewcomerAnatomy from '../components/figures/lists2/newcomer/newcomer-anatomy.tsrx';");
		expect(page).toContain('<NewcomerAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by newcomer.test.ts from newcomer.ts. Run the figure tests with -u to refresh.
import type { drawing } from './newcomer.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./newcomer.art.ts');
	});
});
