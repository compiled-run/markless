// Cloudflare's products as things: a signpost, a log sheet, a drum, a bucket. 44 x 46 each.
// Run from website/: node --experimental-strip-types scripts/example-art/guide-cloudflare.ts
import { outline, pathOf } from '../../components/figures/ink/ink.ts';
import { dot, ellipse, finish, part, roundRect, sheet } from './pages-run-kit.ts';
import type { P, Sheet } from './pages-run-kit.ts';
import { arc } from './kit.ts';
import { bare, curve, ink, shade, solid } from './guide-pen.ts';
import { save } from './pages-round3-save.ts';

const [CREAM, ORANGE, YELLOW, PINK, BLUE, RED, STEEL] = ['#f7ead0', '#f6821f', '#ffd84d', '#f7a8c4', '#7fb2e8', '#e5604f', '#c9d3da'];

const LETTERS: Record<string, (x: number, y: number, h: number) => P[][]> = {
	D: (x, y, h) => [[[x, y - h], [x, y]], [[x - 0.2, y - h], ...arc(x + h * 0.1, y - h / 2, h * 0.52, h / 2, -90, 90, 10), [x - 0.2, y]]],
	R: (x, y, h) => [[[x, y - h], [x, y]], [[x - 0.2, y - h], ...arc(x + h * 0.2, y - h * 0.74, h * 0.36, h * 0.26, -90, 90, 8), [x, y - h * 0.48]], [[x + h * 0.2, y - h * 0.48], [x + h * 0.58, y]]],
	K: (x, y, h) => [[[x, y - h], [x, y]], [[x + h * 0.55, y - h], [x, y - h * 0.42]], [[x + h * 0.15, y - h * 0.55], [x + h * 0.6, y]]],
	V: (x, y, h) => [[[x, y - h], [x + h * 0.32, y], [x + h * 0.66, y - h]]],
	'1': (x, y, h) => [[[x - h * 0.05, y - h * 0.76], [x + h * 0.2, y - h], [x + h * 0.2, y]]],
	'2': (x, y, h) => [[...arc(x + h * 0.27, y - h * 0.7, h * 0.27, h * 0.3, 190, 380, 9), [x, y], [x + h * 0.58, y]]],
	c: (x, y, h) => [arc(x + h * 0.26, y - h * 0.3, h * 0.26, h * 0.3, 320, 50, 12).toReversed()],
	o: (x, y, h) => [arc(x + h * 0.28, y - h * 0.3, h * 0.27, h * 0.3, 0, 365, 14)],
	m: (x, y, h) => [[[x, y - h * 0.6], [x, y]], [[x, y - h * 0.4], [x + h * 0.2, y - h * 0.6], [x + h * 0.32, y - h * 0.42], [x + h * 0.32, y]], [[x + h * 0.32, y - h * 0.4], [x + h * 0.52, y - h * 0.6], [x + h * 0.65, y - h * 0.42], [x + h * 0.65, y]]],
};
const letters = (s: Sheet, text: string, x: number, y: number, h: number, gap = 0.85, w = 0.85) =>
	[...text].forEach((letter, at) => LETTERS[letter]!(x + at * h * gap, y, h).forEach((points) => curve(s, points, w)));

/** `middle` is where the thing stands: the drawing is cut around it. */
function scene(name: string, seed: number, middle: number, paint: (s: Sheet) => string) {
	const s = sheet(seed);
	const marks = paint(s);
	shade(s, [[middle - 18, 46.2], [middle + 18, 46.2], [middle + 16, 48.6], [middle - 15, 48.6]]);
	save(name, finish(s, `${middle - 22} 3 44 46`, [], marks).replaceAll('stroke-width:.7', 'stroke-width:.4'));
}

scene('guide-cf-address', 46101, 42.6, (s) =>
	solid(s, [[40.6, 18], [43.4, 18], [43.2, 46], [40.9, 46]], '#d9a866') +
	solid(s, [[27, 7.4], [55, 6.2], [58.4, 13], [55.4, 19.4], [27.2, 20]], ORANGE, 0.8, () => {
		dot(s, 31.4, 16.3, 0.7);
		letters(s, 'com', 33.8, 16.8, 8.6, 0.74, 0.9);
	}) +
	solid(s, [[56, 24.4], [36, 23.6], [32.6, 28], [36, 32.4], [55.8, 32.8]], CREAM, 0.7, () => { ink(s, [[38.4, 27], [52, 27.2]], 0.6); ink(s, [[38.4, 29.8], [48, 29.8]], 0.6); }));

scene('guide-cf-logs', 46201, 42, (s) =>
	solid(s, [[31, 6], [56, 7], [55, 45.4], [30, 44.6]], CREAM, 0.8, () => {
		for (const [i, y] of [12.4, 17.6, 28, 33.4, 38.8].entries()) ink(s, [[35, y], [i % 2 ? 48 : 51.4, y + 0.4]], 0.55);
		s.wash += `<path fill="${RED}" opacity=".55" d="${pathOf(roundRect(33.6, 20, 52.4, 25.4, 1), true)}"/>`;
		ink(s, [[35, 22.6], [50, 23]], 0.7);
	}) +
	bare(s, () => ink(s, [[27.6, 32], [31, 29.4]], 1.4)) +
	part(s, () => {
		ink(s, [[30.8, 29.6], [33.4, 27.6]], 1.4);
		s.ink += outline(ellipse(38.6, 23, 6, 6, 22), { w: 0.95, seed: s.seed++, heavy: 0.6, over: 0.5 });
		curve(s, arc(38.6, 23, 4.2, 4.2, 200, 255, 7), 0.5);
	}));

const drum = (s: Sheet, x: number, y: number, r: number, high: number) => {
	const lid = ellipse(x, y - high, r, r * 0.3, 26);
	const side: P[] = [...arc(x, y, r, r * 0.3, 0, 180, 14), [x - r, y - high], [x + r, y - high]];
	return solid(s, side, BLUE, 0.8, () => {
		for (const part3 of [1 / 3, 2 / 3]) curve(s, arc(x, y - high * part3, r, r * 0.3, 4, 176, 16), 0.55);
	}) + solid(s, lid, '#a9cdf2', 0.75);
};
scene('guide-cf-d1', 46301, 30, (s) =>
	drum(s, 30, 42, 14.4, 28) +
	solid(s, roundRect(21.6, 26, 38.4, 39.8, 1.4), CREAM, 0.6, () => letters(s, 'D1', 24.8, 37, 8.4, 0.86, 1.1)));

scene('guide-cf-r2', 46401, 41.5, (s) => {
	const photo = (points: P[], sky: string) => solid(s, points, sky, 0.6, () => {
		const [a, b, c, d] = points as [P, P, P, P];
		curve(s, [[d[0] + 1.4, d[1] - 2.6], [(a[0] + c[0]) / 2 - 1, (a[1] + c[1]) / 2 - 0.4], [(a[0] + c[0]) / 2 + 1.4, (a[1] + c[1]) / 2 + 2.2], [c[0] - 1, (b[1] + c[1]) / 2]], 0.5);
		dot(s, b[0] - 2.8, b[1] + 3, 0.8);
	});
	return bare(s, () => curve(s, arc(41.4, 23.6, 13.4, 17, 186, 354, 22), 0.8)) +
		photo([[31, 12.4], [40.4, 10], [43.6, 24], [34, 26]], '#cfe3f7') +
		photo([[42, 9.4], [52, 12], [49, 26], [39.6, 24.6]], PINK) +
		solid(s, [[28, 23.4], [55, 23.4], [51.4, 45.6], [31.6, 45.6]], ORANGE, 0.85, () => {
			curve(s, [[28.4, 26.6], [41, 27.4], [54.4, 26.6]], 0.55);
			letters(s, 'R2', 36, 41.4, 9, 0.8, 1.15);
		});
});

scene('guide-cf-kv', 46501, 20, (s) =>
	solid(s, [...arc(26, 15.6, 7.8, 7.8, 156, -156, 24), [4.4, 12.6], [4.4, 23.4], [8.2, 23.4], [8.2, 18.6], [11.6, 18.6], [11.6, 22], [15, 22], [15, 18.6]], YELLOW, 0.85) +
	solid(s, ellipse(27.6, 15.6, 2.7, 2.7, 14), undefined, 0.6) +
	bare(s, () => curve(s, [[28, 18], [26, 23], [22.4, 27]], 0.55)) +
	solid(s, [[5.4, 28.8], [21.6, 25.8], [26, 28.4], [27.2, 38], [7, 40.6]], CREAM, 0.7, () => letters(s, 'KV', 11, 37.4, 7.2, 0.86, 0.95)));

const parcel = (s: Sheet, x: number, y: number, w: number, h: number, colour = '#dcb27a') =>
	solid(s, [[x, y - h], [x + w, y - h + 0.3], [x + w - 0.3, y], [x + 0.2, y - 0.2]], colour, 0.7, () => {
		ink(s, [[x + w * 0.42, y - h + 0.3], [x + w * 0.42, y - h * 0.62], [x + w * 0.6, y - h * 0.62], [x + w * 0.6, y - h + 0.3]], 0.5);
	});
scene('guide-cf-queues', 46601, 42, (s) =>
	parcel(s, 25.4, 33, 10, 12) + parcel(s, 36.6, 33, 11, 18, '#e6c391') + parcel(s, 48.8, 33, 9.4, 10) +
	solid(s, roundRect(23.6, 33.2, 60.4, 40.4, 3.5), STEEL, 0.75, () => {
		for (const x of [28, 35, 42, 49, 56]) s.ink += outline(ellipse(x, 36.8, 1.7, 1.7, 14), { w: 0.4, seed: s.seed++, over: 0.2 });
	}) +
	bare(s, () => { ink(s, [[30, 40.4], [28.6, 46]], 1); ink(s, [[54, 40.4], [55.4, 46]], 1); }));

scene('guide-cf-cron', 46701, 41.2, (s) =>
	bare(s, () => { ink(s, [[33.4, 42], [30.4, 46]], 1.1); ink(s, [[49, 42], [52, 46]], 1.1); curve(s, arc(41.2, 11.6, 4.4, 4.6, 190, 350, 10), 0.7); }) +
	solid(s, [...arc(33, 15.4, 5.2, 4.6, 140, 320, 10)], RED) +
	solid(s, [...arc(49.4, 15.4, 5.2, 4.6, 220, 400, 10)], RED) +
	solid(s, ellipse(41.2, 30, 14, 14, 30), RED, 0.9) +
	solid(s, ellipse(41.2, 30, 10.8, 10.8, 26), CREAM, 0.6, () => {
		for (let hour = 0; hour < 12; hour += 1) {
			const [c, n] = [Math.cos((hour * Math.PI) / 6), Math.sin((hour * Math.PI) / 6)];
			ink(s, [[41.2 + c * 8.4, 30 + n * 8.4], [41.2 + c * (hour % 3 ? 9.4 : 10), 30 + n * (hour % 3 ? 9.4 : 10)]], 0.5);
		}
		ink(s, [[41.2, 30], [41.4, 22.6]], 0.9);
		ink(s, [[41.2, 30], [46.4, 32.6]], 1.1);
		dot(s, 41.2, 30, 0.9);
	}) +
	bare(s, () => { curve(s, arc(41.2, 14, 17.4, 12, 330, 350, 5), 0.6); curve(s, arc(41.2, 14, 20, 14, 328, 348, 5), 0.5); }));

scene('guide-cf-containers', 46801, 30, (s) =>
	bare(s, () => {
		ink(s, [[30, 3.4], [30, 7]], 0.9);
		curve(s, [[30, 6.8], [32.2, 9], [30, 11.6], [28, 10]], 1);
		ink(s, [[30, 11.4], [14, 21.4]], 0.65);
		ink(s, [[30, 11.4], [46.4, 21.6]], 0.65);
	}) +
	solid(s, [[10.4, 21.4], [49.8, 21.8], [49.6, 42.6], [10.6, 42.2]], ORANGE, 0.95, () => {
		for (let x = 14.4; x < 48; x += 3.6) ink(s, [[x, 24.4], [x + 0.1, 39.6]], 0.5);
		ink(s, [[10.8, 24], [49.4, 24.4]], 0.55);
		ink(s, [[10.8, 39.8], [49.4, 40.2]], 0.55);
	}));

scene('guide-cf-ai', 46901, 41, (s) =>
	bare(s, () => {
		for (const [from, to] of [[[26.4, 18], [22.8, 17]], [[29.4, 9.4], [26.8, 6.8]], [[52.6, 9.4], [55.2, 7]], [[56, 18], [59.4, 17.2]]] as [P, P][]) ink(s, [from, to], 0.9);
	}) +
	solid(s, [...arc(41, 18.4, 12, 12, 128, 412, 26), [46.4, 35], [36, 35]], YELLOW, 0.9, () => curve(s, [[37.4, 34.6], [37, 23.4], [39, 20.6], [41, 23.8], [43, 20.6], [45, 23.4], [44.8, 34.6]], 0.65)) +
	solid(s, [[35.6, 35.2], [46.8, 35.2], [46.4, 42.4], [44, 45], [38.6, 45], [36, 42.4]], ORANGE, 0.75, () => {
		ink(s, [[35.8, 38], [46.6, 37.6]], 0.6);
		ink(s, [[35.8, 40.8], [46.6, 40.4]], 0.6);
	}));

// One note with two people's pointers on it at once.
const pointer = (s: Sheet, x: number, y: number, colour: string) =>
	solid(s, [[x, y], [x + 10.6, y + 4.6], [x + 6.2, y + 6.2], [x + 4.6, y + 10.8]], colour, 0.75);
scene('guide-cf-live', 47101, 41, (s) =>
	solid(s, [[25, 9], [55.4, 7.6], [56.4, 40.6], [26, 41.6]], CREAM, 0.8, () => {
		for (const [y, right] of [[15, 49], [20.4, 44], [35.4, 46]] as const) ink(s, [[30, y], [right, y - 0.6]], 0.6);
		s.wash += `<path fill="${YELLOW}" opacity=".7" d="${pathOf(roundRect(29, 24.6, 51.6, 30.6, 1), true)}"/>`;
		ink(s, [[30.6, 28], [48.6, 27.2]], 0.7);
	}) +
	pointer(s, 33.6, 26.4, BLUE) +
	pointer(s, 48.4, 30.6, ORANGE));

// A robot that is not getting in.
scene('guide-cf-turnstile', 47201, 41, (s) =>
	bare(s, () => { ink(s, [[41, 16], [41, 10.6]], 0.9); }) +
	solid(s, ellipse(41, 8.6, 2.4, 2.4, 14), RED, 0.65) +
	solid(s, roundRect(26, 15.6, 56, 37.4, 4), STEEL, 0.9, () => {
		for (const x of [35, 47]) { s.ink += outline(ellipse(x, 24, 2.7, 2.7, 16), { w: 0.7, seed: s.seed++, over: 0.3 }); dot(s, x + 0.4, 24.4, 1); }
		curve(s, [[35.4, 33], [38.4, 31.2], [43.6, 31.2], [46.6, 33]], 0.8);
	}) +
	solid(s, [[33, 37.6], [49, 37.6], [51.6, 45.6], [30.4, 45.6]], STEEL, 0.75) +
	solid(s, [[21.4, 38.4], [60.4, 35.4], [60.8, 40.2], [21.8, 43.2]], ORANGE, 0.8, () => {
		for (let x = 27; x < 58; x += 7.4) ink(s, [[x, 42.4 - (x - 27) * 0.08], [x + 3.2, 38 - (x - 27) * 0.08]], 0.9);
	}));

// The drum again, on wheels and in a hurry.
scene('guide-cf-hyperdrive', 47301, 40, (s) =>
	bare(s, () => { for (const [y, left] of [[18, 21], [25.4, 18.6], [33, 21.6]] as const) ink(s, [[left, y], [left + 7.6, y]], 0.8); }) +
	drum(s, 44, 38, 11.6, 23) +
	solid(s, [[45.6, 18.4], [38.4, 29.4], [43, 29.6], [41, 38], [49.4, 26], [44.6, 25.8]], YELLOW, 0.7) +
	solid(s, ellipse(37, 43.2, 3.2, 3.2, 16), STEEL, 0.75) +
	solid(s, ellipse(51, 43.2, 3.2, 3.2, 16), STEEL, 0.75));
