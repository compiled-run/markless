import { describe, expect, it } from 'vitest';
import { art } from '../../figures/address-bar-r6/art.art.ts';

const ink = (d: string) => `<path d='${d}'/>`;
const mask = (box: string, paths: string) =>
	`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='${box}' preserveAspectRatio='none'>${paths}</svg>`)}")`;

// The bar's ends keep their size, so the dots never stretch; only its middle widens with the result.
const sheet = `/* Written by address-bar.test.ts from the address strip's frozen ink. Refresh with -u. */
.code-address::after {
	mask-image: ${mask('0 0 62 40', ink(art.windowBar.ink))}, ${mask('62 0 246 40', ink(art.windowBar.ink))}, ${mask('308 0 22 40', ink(art.windowBar.ink))};
}
`;

describe('the address strip', () => {
	it('is inked from the frozen window art', () => {
		for (const d of [art.windowBar.ink]) expect(d.length).toBeGreaterThan(20);
	});

	it('matches the frozen art (run with -u after changing it)', async () => {
		await expect(sheet).toMatchFileSnapshot('./address-bar.art.css');
	});
});
