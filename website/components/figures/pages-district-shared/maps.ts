// What the four maps of the country share: where each district's number sits, the blank patch, the legend, and which district a point falls in.
import art from './country.art.ts';
import { TRADES } from './district.ts';

const u = (x: number, y: number) => `--x:${x};--y:${y}`;

export const PLACES = art.regions
	.filter((region) => region.number !== '')
	.map((region) => ({
		number: region.number,
		style: u(region.at[0], region.at[1]),
		area: `${u(region.at[0], region.at[1])};clip-path:${region.clip}`,
		icon: `background-image: url(/examples/ink/pages-district-trade-${region.number}.svg)`,
	}));

const blank = art.regions.find((region) => region.number === '');
export const BLANK_AT = blank ? blank.at : ([0, 0] as const);
export const BLANK_STYLE = u(BLANK_AT[0], BLANK_AT[1]);
export const CAPITOL_STYLE = u(art.capitol[0], art.capitol[1]);

/** The wash over the chosen district, cut to its borders; '13' lights the blank patch. */
export function litStyle(number: string) {
	const region = art.regions.find((each) => (number === '13' ? each.number === '' : each.number === number));
	return region ? 'clip-path: ' + region.clip : 'display: none';
}

export const LEGEND = Object.entries(TRADES).map(([number, trade]) => ({ number, trade }));

export const pictureOf = (number: string, trade: string) => (trade ? `background-image: url(/examples/ink/pages-district-trade-${number}.svg)` : '');

/** The district a point on the map falls in, '13' for the blank patch, or '' for the sea. */
export function regionAt(x: number, y: number): string {
	for (const region of art.regions) {
		let inside = false;
		const pts = region.points;
		for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
			const [xi, yi] = pts[i] ?? [0, 0];
			const [xj, yj] = pts[j] ?? [0, 0];
			if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
		}
		if (inside) return region.number || '13';
	}
	return '';
}

/** Where a district's number sits on the map, in map units; the blank patch for anything else. */
export function spotOf(number: string): readonly [number, number] {
	const region = art.regions.find((each) => each.number === number);
	return region ? region.at : BLANK_AT;
}

/** The next or previous stop in number order, 1 to 13, for keys and the railway. */
export function nextNumber(number: string, by: 1 | -1): string {
	const n = /^\d+$/.test(number) ? Number(number) : 12;
	return String(Math.max(1, Math.min(13, n + by)));
}
