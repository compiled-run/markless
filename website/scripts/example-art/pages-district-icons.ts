// The District 13 round's shared drawings: one small picture per district's trade, the Capitol's stamp and its dome.
// Run from website/: node --experimental-strip-types scripts/example-art/pages-district-icons.ts
import { BLUE, GREEN, RED, YELLOW, arc, box, dab, dot, draw, ellipse, finish, loop, part, roundRect, sheet } from './pages-run-kit.ts';
import type { P, Sheet } from './pages-run-kit.ts';
import { write } from './kit.ts';

const GREY = '#cfcfcf';
const BROWN = '#c99a6b';
const COAL = '#6d6a66';

function icon(seed: number, marks: (s: Sheet) => void, lines: (s: Sheet) => void = () => {}): string {
	const s = sheet(seed);
	const ink = part(s, () => marks(s));
	lines(s);
	return finish(s, '0 0 40 40', [], ink);
}

const TRADES: [string, (s: Sheet) => void, ((s: Sheet) => void)?][] = [
	['luxury', (s) => {
		const gem: P[] = [[10, 16], [16, 9], [24, 9], [30, 16], [20, 32]];
		dab(s, gem, '#a9dbe0');
		loop(s, gem, 1.1);
		draw(s, [[10, 16], [30, 16]], 0.7);
		draw(s, [[16, 9], [18, 16], [20, 32]], 0.5);
		draw(s, [[24, 9], [22, 16], [20, 32]], 0.5);
	}],
	['masonry', (s) => {
		const wall = box(7, 12, 33, 31);
		dab(s, wall, '#d8c3b0');
		loop(s, wall, 1.1);
		for (const y of [18.5, 25]) draw(s, [[7, y], [33, y]], 0.7);
		for (const [x, y0, y1] of [[16, 12, 18.5], [25, 12, 18.5], [12, 18.5, 25], [21, 18.5, 25], [29, 18.5, 25], [16, 25, 31], [25, 25, 31]] as const) draw(s, [[x, y0], [x, y1]], 0.6);
	}],
	['electronics', (s) => {
		const chip = roundRect(12, 12, 28, 28, 2);
		dab(s, chip, GREEN);
		loop(s, chip, 1.1);
		dot(s, 16, 16, 1);
	}, (s) => {
		for (const t of [15, 20, 25]) {
			draw(s, [[t, 11.5], [t, 7]], 0.8);
			draw(s, [[t, 28.5], [t, 33]], 0.8);
			draw(s, [[11.5, t], [7, t]], 0.8);
			draw(s, [[28.5, t], [33, t]], 0.8);
		}
	}],
	['fishing', (s) => {
		const body = ellipse(18, 20, 11, 6.5, 20);
		dab(s, body, BLUE);
		loop(s, body, 1.1);
		const tail: P[] = [[28, 20], [35, 14], [34, 26]];
		dab(s, tail, BLUE);
		loop(s, tail, 1);
		dot(s, 12, 19, 1);
		draw(s, arc(19, 20, 4, 5, -60, 60, 6), 0.6);
	}],
	['power', (s) => {
		const bolt: P[] = [[23, 5], [11, 22], [19, 22], [16, 35], [29, 16], [21, 16]];
		dab(s, bolt, YELLOW);
		loop(s, bolt, 1.1);
	}],
	['transport', (s) => {
		const front = roundRect(11, 7, 29, 30, 5);
		dab(s, front, RED);
		loop(s, front, 1.1);
		loop(s, roundRect(14, 10, 26, 18, 2), 0.7);
		dot(s, 15, 25, 1.4);
		dot(s, 25, 25, 1.4);
	}, (s) => {
		draw(s, [[13, 31], [9, 35]], 0.9);
		draw(s, [[27, 31], [31, 35]], 0.9);
	}],
	['lumber', (s) => {
		const log = ellipse(20, 20, 13, 11, 24);
		dab(s, log, BROWN);
		loop(s, log, 1.1);
		for (const r of [7.5, 4]) loop(s, ellipse(20, 20, r * 1.15, r, 16), 0.6);
		dot(s, 20, 20, 0.8);
	}],
	['textiles', (s) => {
		const thread = box(13, 12, 27, 28);
		dab(s, thread, '#f7a8c4');
		for (const y of [15, 19, 23, 27]) draw(s, [[13, y], [27, y - 2]], 0.5);
	}, (s) => {
		draw(s, [[10, 10], [30, 10]], 1.4);
		draw(s, [[10, 30], [30, 30]], 1.4);
		draw(s, [[13, 10], [13, 30]], 0.9);
		draw(s, [[27, 10], [27, 30]], 0.9);
		draw(s, [[27, 20], [33, 24], [31, 33]], 0.6);
	}],
	['grain', (s) => {
		for (const y of [12, 17, 22, 27]) {
			const left = ellipse(16, y, 3.5, 2.2, 10).map(([x, yy]) => [x, yy] as P);
			const right = ellipse(24, y, 3.5, 2.2, 10);
			dab(s, left, '#ecd28f');
			dab(s, right, '#ecd28f');
			loop(s, left, 0.7);
			loop(s, right, 0.7);
		}
	}, (s) => draw(s, [[20, 36], [20, 30]], 1.1)],
	['livestock', (s) => {
		const fleece = ellipse(20, 19, 12, 8, 22);
		dab(s, fleece, '#f4efe4');
		for (let i = 0; i < 8; i++) draw(s, arc(20 + Math.cos((i / 8) * Math.PI * 2) * 10, 19 + Math.sin((i / 8) * Math.PI * 2) * 6.5, 3.4, 3, 0, 300, 8), 0.8);
		const face = ellipse(8, 17, 3.5, 4.5, 12);
		dab(s, face, COAL);
		loop(s, face, 0.9);
	}, (s) => {
		for (const x of [14, 26]) draw(s, [[x, 27], [x, 33]], 1);
	}],
	['orchards', (s) => {
		const apple = [...arc(20, 22, 11, 10, -70, 250, 22)] as P[];
		dab(s, apple, RED);
		loop(s, apple, 1.1);
		const leaf: P[] = [[21, 9], [27, 6], [30, 9], [24, 11]];
		dab(s, leaf, GREEN);
		loop(s, leaf, 0.7);
	}, (s) => draw(s, [[20, 12], [21, 6]], 1)],
	['coal', (s) => {
		const cart: P[] = [[7, 16], [33, 16], [30, 29], [10, 29]];
		dab(s, cart, GREY);
		for (const [x, y, r] of [[13, 15, 4], [20, 13, 4.5], [27, 15, 4]] as const) {
			const lump = ellipse(x, y, r, r * 0.8, 9);
			dab(s, lump, COAL);
			loop(s, lump, 0.8);
		}
		loop(s, cart, 1.1);
	}, (s) => {
		for (const x of [14, 26]) loop(s, ellipse(x, 32.5, 3, 3, 12), 0.9);
	}],
];

TRADES.forEach(([, marks, lines], i) => write(`pages-district-trade-${i + 1}`, icon(9100 + i * 7, marks, lines)));

// The Capitol's stamp, a double ring in red ink; the words on it are real text placed over it.
{
	const s = sheet(9301);
	const ring = part(s, () => {
		for (const [rx, ry, w] of [[46, 22, 1.6], [41, 18, 0.8]] as const) {
			loop(s, ellipse(50, 26, rx, ry, 40), w);
		}
	});
	write('pages-district-stamp', finish(s, '0 0 100 52', [], ring.replace(/class="oa"/g, `fill="${RED}"`).replace(/class="oah"/g, `fill="none" stroke="${RED}"`)));
}

// The Capitol: a small domed hall on a step.
{
	const s = sheet(9311);
	const ink = part(s, () => {
		const dome = [...arc(20, 20, 10, 9, 180, 360, 14)] as P[];
		dab(s, dome, '#ecd28f');
		loop(s, dome, 1);
		const hall = box(9, 20, 31, 31);
		dab(s, hall, '#f4efe4');
		loop(s, hall, 1);
		for (const x of [13, 17.5, 22.5, 27]) draw(s, [[x, 22], [x, 30]], 0.6);
	});
	draw(s, [[6, 33], [34, 33]], 1.2);
	draw(s, [[20, 10.5], [20, 6]], 0.8);
	write('pages-district-capitol', finish(s, '0 0 40 36', [], ink));
}
