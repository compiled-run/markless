// A year-in-review card for "Add a page by adding a file": the desk, the card, its stars, the calendar on the home page.
// Run from website/: node --experimental-strip-types scripts/example-art/pages-files4-year.ts
import { BLUE, GREEN, PINK, YELLOW, box, dab, dot, draw, ellipse, finish, loop, part, roundRect, sheet } from './pages-run-kit.ts';
import type { P } from './pages-run-kit.ts';
import { shade } from './kit.ts';
import { save } from './pages-round3-save.ts';

const star = (x: number, y: number, r: number): P[] =>
	Array.from({ length: 10 }, (_, i) => {
		const a = (i * Math.PI) / 5 - Math.PI / 2;
		const d = i % 2 ? r * 0.45 : r;
		return [x + Math.cos(a) * d, y + Math.sin(a) * d] as P;
	});

// The desk, 200 x 100: a wooden top, a pencil, a mug ring.
{
	const s = sheet(43001);
	const ink = part(s, () => {
		dab(s, box(0, 0, 200, 100), '#e3cfa9');
		for (const y of [14, 37, 61, 83]) draw(s, [[0, y], [60, y + 1], [130, y - 1], [200, y]], 0.5);
		loop(s, ellipse(176, 78, 11, 7, 24), 0.7);
		const pencil: P[] = [[10, 86], [44, 72], [46, 76], [12, 90]];
		dab(s, pencil, YELLOW);
		loop(s, pencil, 0.9);
		draw(s, [[44, 72], [50, 72.5], [46, 76]], 0.9);
	});
	save('pages-files4-year-desk', finish(s, '0 0 200 100', [], ink));
}

// The card, 100 x 90: a tall rounded card in two blocks of colour, stars and a squiggle in its corners.
{
	const s = sheet(43101);
	const card = roundRect(4, 4, 96, 86, 7);
	const ink = part(s, () => {
		dab(s, card, '#c9b2d6');
		dab(s, [[4, 52], [96, 40], [96, 80], [90, 86], [10, 86], [4, 80]], PINK);
		loop(s, card, 1.6);
		draw(s, [[4, 52], [96, 40]], 1);
		for (const [x, y, r, c] of [[84, 14, 5, YELLOW], [14, 74, 4, GREEN], [86, 70, 3, BLUE]] as const) {
			dab(s, star(x, y, r), c);
			loop(s, star(x, y, r), 0.8);
		}
		draw(s, Array.from({ length: 12 }, (_, i) => [10 + i * 2.2, 14 + Math.sin(i) * 2] as P), 0.9);
		shade(s, [[92, 10], [96, 10], [96, 80], [92, 84]], -0.9, 2);
	});
	save('pages-files4-year-card', finish(s, '0 0 100 90', [], ink));
}

// The empty spot, 100 x 90: a dashed outline where a card would lie.
{
	const s = sheet(43201);
	const edge: P[] = [[4, 4], [96, 4], [96, 86], [4, 86], [4, 4]];
	const ink = part(s, () => {
		for (let i = 0; i < edge.length - 1; i++) {
			const [[x0, y0], [x1, y1]] = [edge[i]!, edge[i + 1]!];
			const steps = Math.round(Math.hypot(x1 - x0, y1 - y0) / 8);
			for (let k = 0; k < steps; k++) {
				const at = (t: number): P => [x0 + ((x1 - x0) * t) / steps, y0 + ((y1 - y0) * t) / steps];
				draw(s, [at(k), at(k + 0.55)], 1.2);
			}
		}
	});
	save('pages-files4-year-gone', finish(s, '0 0 100 90', [], ink));
}

// The home page's calendar, 60 x 60: two rings, a red top, a grid of days, the last one circled.
{
	const s = sheet(43301);
	const page = roundRect(3, 8, 57, 57, 3);
	const ink = part(s, () => {
		dab(s, page, '#fffaf0');
		dab(s, box(3, 8, 57, 20), '#e07a6a');
		loop(s, page, 1.3);
		draw(s, [[3, 20], [57, 20]], 0.9);
		for (const x of [16, 44]) loop(s, roundRect(x - 2, 3, x + 2, 12, 1.5), 0.9);
		for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) dot(s, 10 + c * 8, 27 + r * 8, 0.9);
		loop(s, ellipse(50, 51, 4.5, 4, 14), 1);
	});
	save('pages-files4-year-calendar', finish(s, '0 0 60 60', [], ink));
}
