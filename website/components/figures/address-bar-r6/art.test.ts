import { describe, expect, it } from 'vitest';
import { art } from './art.ts';
import { compactArt } from '../ink/compact-path.ts';
import { freshPart, nextStop, tidy } from './address.ts';

const drawn = compactArt(art());

describe('address strip art', () => {
	it('draws the same every time', () => {
		expect(compactArt(art())).toEqual(drawn);
	});

	it('inks every piece', () => {
		for (const d of [drawn.windowBar.ink, drawn.windowFrame.left, drawn.tag.ink, drawn.tape.ink, drawn.plate.ink, drawn.pencil.ink, drawn.underline]) expect(d.length).toBeGreaterThan(20);
	});
});

describe('the address', () => {
	it('steps through the three rooms and back', () => {
		expect(nextStop('/field')).toBe('/out');
		expect(nextStop('/out')).toBe('/round-2');
		expect(nextStop('/round-2')).toBe('/field');
		expect(nextStop('/wish')).toBe('/field');
	});

	it('keeps what a reader types as an address', () => {
		expect(tidy(' wish ')).toBe('/wish');
		expect(tidy('/square/3')).toBe('/square/3');
		expect(tidy('')).toBe('/');
	});

	it('marks only the part after the last shared slash', () => {
		expect(freshPart('/field', '/out')).toBe(1);
		expect(freshPart('/square/3', '/square/4')).toBe(8);
		expect(freshPart('/out', '/out')).toBe(4);
	});
});

describe('frozen art', () => {
	it('matches the generator (run with -u after changing art.ts)', async () => {
		const module = `// Written by art.test.ts from art.ts. Refresh with -u.
import type { art as drawing } from './art.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(drawn, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./art.art.ts');
	});
});
