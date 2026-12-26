import { expect, it } from 'vitest';
import { compactArt } from '../ink/compact-path.ts';
import { spriteArt } from '../ink/sprite.ts';
import {
	addressOf,
	heading,
	NUMBERS,
	PAGE_FILE,
	said,
	visit,
} from '../pages-district-shared/district.ts';
import { BLANK_AT, nextNumber, PLACES, regionAt, spotOf } from '../pages-district-shared/maps.ts';
import { atlas } from './atlas.ts';

it('keeps each numbered stop inside its district and opens its trade page', () => {
	expect(PLACES.map(({ number }) => number)).toEqual(NUMBERS);
	for (const number of NUMBERS) {
		expect(regionAt(...spotOf(number))).toBe(number);
		const page = visit(addressOf(number));
		expect(page).toMatchObject({ file: PAGE_FILE, number, status: 200 });
		expect(heading(page)).toBe('District ' + number);
		expect(page.trade).toBeTruthy();
		expect(said(page)).toContain(page.trade);
	}
});

it('reaches the unnumbered patch by map or keyboard and keeps the same route file for 404', () => {
	const patch = regionAt(BLANK_AT[0], BLANK_AT[1]);
	expect(patch).toBe('13');
	expect(nextNumber('12', 1)).toBe(patch);
	expect(nextNumber(patch, -1)).toBe('12');
	const missing = visit(addressOf(patch));
	expect(missing).toMatchObject({ file: PAGE_FILE, status: 404, trade: '' });
	expect(heading(missing)).toBe('There is no District 13.');
	expect(said(missing)).toContain('not found, status 404');
	expect(visit(addressOf('12'))).toMatchObject({ file: PAGE_FILE, trade: 'Coal', status: 200 });
});

it('freezes the coastline, borders and response illustration from the same map', async () => {
	const drawing = atlas();
	expect(drawing).toEqual(atlas());
	expect(drawing.borders.length).toBeGreaterThan(drawing.shore.length);
	const sprite = spriteArt(compactArt(drawing));
	await expect(sprite.svg).toMatchFileSnapshot('./atlas.ink.svg');
	const data = `import type { atlas } from './atlas.ts';

export const art: ReturnType<typeof atlas> = ${JSON.stringify(sprite.art, null, '\t')};
`;
	await expect(data).toMatchFileSnapshot('./atlas.art.ts');
});
