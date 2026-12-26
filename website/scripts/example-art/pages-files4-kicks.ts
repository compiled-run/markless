// A sneaker shop for "Add a page by adding a file": the shop wall, the plinth and the new sneaker.
// Run from website/: node --experimental-strip-types scripts/example-art/pages-files4-kicks.ts
import { BLUE, PINK, YELLOW, arc, box, dab, dot, draw, ellipse, finish, loop, part, roundRect, sheet } from './pages-run-kit.ts';
import type { P } from './pages-run-kit.ts';
import { shade } from './kit.ts';
import { save } from './pages-round3-save.ts';

const WALL = '#efe4cf';
const FLOOR = '#d9c7a6';

// The wall, 200 x 100: plaster, three empty shelves either side, a spotlight rail, the floor from y 86.
{
	const s = sheet(41001);
	const ink = part(s, () => {
		dab(s, box(0, 0, 200, 86), WALL);
		dab(s, box(0, 86, 200, 100), FLOOR);
		draw(s, [[0, 86], [200, 86.4]], 1.6);
		for (let x = 6; x < 200; x += 22) draw(s, [[x, 86.4], [x - 6, 100]], 0.5);
		shade(s, box(0, 92, 200, 100), 0.25, 3);
		draw(s, [[30, 6], [170, 6]], 1.2);
		for (const x of [70, 100, 130]) {
			draw(s, [[x, 6], [x, 10]], 0.9);
			const lamp: P[] = [[x - 4, 10], [x + 4, 10], [x + 3, 16], [x - 3, 16]];
			dab(s, lamp, '#cfc6b5');
			loop(s, lamp, 0.9);
		}
		for (const side of [0, 1]) {
			const x0 = side ? 156 : 8;
			for (const y of [30, 52, 74]) {
				const shelf = box(x0, y, x0 + 36, y + 3);
				dab(s, shelf, '#c8a77a');
				loop(s, shelf, 0.9);
				draw(s, [[x0 + 4, y + 3], [x0 + 6, y + 7]], 0.7);
				draw(s, [[x0 + 32, y + 3], [x0 + 30, y + 7]], 0.7);
			}
		}
	});
	save('pages-files4-kicks-wall', finish(s, '0 0 200 100', [], ink));
}

// The plinth, 60 x 34: a white box with a top lip, standing on its foot line.
{
	const s = sheet(41101);
	const ink = part(s, () => {
		const top = box(2, 4, 58, 9);
		const body = box(5, 9, 55, 33);
		dab(s, body, '#f7f1e3');
		dab(s, top, '#fffaf0');
		loop(s, body, 1.3);
		loop(s, top, 1.2);
		shade(s, box(40, 10, 54, 32), -0.9, 2.4);
		draw(s, [[0, 33.5], [60, 33.5]], 1.2);
	});
	save('pages-files4-kicks-plinth', finish(s, '0 0 60 34', [], ink));
}

// The sneaker, 80 x 40, toe to the right: a white sole, a pink upper, a yellow bolt, laces.
{
	const s = sheet(41201);
	const ink = part(s, () => {
		const sole: P[] = [[4, 30], [70, 30], [77, 27], [78, 33], [72, 37], [6, 37], [3, 34]];
		const upper: P[] = [
			[6, 30], [5, 16], [8, 8], [16, 6], [22, 12], [30, 12], [36, 4], [42, 5],
			[46, 14], [58, 20], [70, 23], [76, 27], [70, 30],
		];
		dab(s, upper, PINK);
		dab(s, sole, '#fffaf0');
		loop(s, upper, 1.4);
		loop(s, sole, 1.3);
		draw(s, [[6, 33], [72, 33]], 0.7);
		const bolt: P[] = [[14, 25], [30, 17], [28, 21], [46, 15], [34, 24], [36, 21], [18, 28]];
		dab(s, bolt, YELLOW);
		loop(s, bolt, 0.9);
		const heel: P[] = [[5, 16], [8, 8], [12, 7], [11, 20], [6, 26]];
		dab(s, heel, BLUE);
		loop(s, heel, 0.9);
		for (let i = 0; i < 4; i++) {
			const x = 36 + i * 5;
			draw(s, [[x, 7 + i * 2.6], [x + 5, 10 + i * 2.6]], 0.9);
			draw(s, [[x + 5, 7 + i * 2.6], [x, 10 + i * 2.6]], 0.9);
		}
		draw(s, arc(30, 13, 6, 3, 200, 340, 8), 0.8);
		for (const x of [60, 66]) dot(s, x, 24.5, 0.6);
	});
	save('pages-files4-kicks-shoe', finish(s, '0 0 80 40', [], ink));
}

// A shoebox lid for the home page, 50 x 20: closed, a ribbon round it.
{
	const s = sheet(41301);
	const ink = part(s, () => {
		const lid = roundRect(2, 3, 48, 19, 1.5);
		dab(s, lid, '#e9a07c');
		loop(s, lid, 1.2);
		draw(s, [[2, 8], [48, 8]], 0.8);
		const ribbon = box(22, 3, 28, 19);
		dab(s, ribbon, YELLOW);
		loop(s, ribbon, 0.8);
		loop(s, ellipse(21, 2.5, 4, 2, 10), 0.8);
		loop(s, ellipse(29, 2.5, 4, 2, 10), 0.8);
	});
	save('pages-files4-kicks-box', finish(s, '0 0 50 20', [], ink));
}
