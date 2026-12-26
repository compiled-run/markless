// The Async "old answer stays" take with the cat translator: a kitchen with a ginger cat, its four faces, and the two-screen gadget (wide and tall).
import { PINK, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { hull, pathOf } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, onAccent } from './computed-chain-kit.ts';

const GINGER = '#f6c48d';

// The kitchen wall is 200 x 110; the cat peeks over the gadget below it, head centred at (120, 50), paws on the bottom edge.
const K = 1.36;

type Face = 'calm' | 'keen' | 'cross' | 'puzzled';

const earsUp = (x: number, y: number): P[][] => [
	[[x - 19 * K, y - 9 * K], [x - 17 * K, y - 31 * K], [x - 5 * K, y - 15 * K]],
	[[x + 19 * K, y - 9 * K], [x + 17 * K, y - 31 * K], [x + 5 * K, y - 15 * K]],
];

function ears(face: Face, x: number, y: number): P[][] {
	if (face === 'cross')
		return [
			[[x - 18 * K, y - 6 * K], [x - 38 * K, y - 12 * K], [x - 14 * K, y - 15 * K]],
			[[x + 18 * K, y - 6 * K], [x + 38 * K, y - 12 * K], [x + 14 * K, y - 15 * K]],
		];
	if (face === 'puzzled') {
		const [left] = earsUp(x, y);
		return [left ?? [], [[x + 19 * K, y - 7 * K], [x + 36 * K, y - 20 * K], [x + 8 * K, y - 16 * K]]];
	}
	return earsUp(x, y);
}

// One head at (x, y): paper under the head and every ear it could have, then fur, ears and the face.
function head(s: Sheet, face: Face, x: number, y: number, cover: P[][]): string {
	const at = (dx: number, dy: number): P => [x + dx * K, y + dy * K];
	const shape = ellipse(x, y, 22 * K, 18 * K, 40);
	const own = ears(face, x, y);
	cover.push(hull([...ellipse(x, y, 24 * K, 20 * K, 28), ...earsUp(x, y).flat(), ...own.flat()]));
	dab(s, shape, GINGER);
	for (const ear of own) dab(s, ear, GINGER);
	return onAccent(s, () => {
		for (const ear of own) {
			loop(s, ear, 1.8);
			const [a, b, c] = ear;
			if (a && b && c) draw(s, [[(a[0] * 2 + b[0]) / 3, (a[1] * 2 + b[1]) / 3], [(b[0] + c[0] * 2) / 3 + (a[0] - c[0]) * 0.1, (b[1] + c[1] * 2) / 3]], 0.9);
		}
		loop(s, shape, 2);
		for (const dx of [-4, 0, 4]) draw(s, [at(dx, -17), at(dx * 1.2, -11)], 1.1);
		for (const side of [-1, 1]) {
			const [ex, ey] = at(side * 9, -2);
			if (face === 'calm') draw(s, arc(ex, ey + 1, 5.4, 3.4, 200, 340, 8), 1.7);
			if (face === 'keen') {
				loop(s, ellipse(ex, ey, 6.2, 6.8, 16), 1.3);
				dot(s, ex, ey + 0.6, 4);
			}
			if (face === 'cross') {
				draw(s, [[ex - side * 7.5, ey - 5.5], [ex + side * 5.5, ey - 1.5]], 1.9);
				draw(s, [[ex - 5.5, ey + 2], [ex + 5.5, ey + 2]], 1.7);
			}
			if (face === 'puzzled') {
				loop(s, ellipse(ex, ey, side < 0 ? 4.8 : 6.5, side < 0 ? 5.4 : 7.2, 16), 1.3);
				dot(s, ex + 1, ey, 1.9);
			}
			for (const lift of [-2, 1.5]) draw(s, [at(side * 12, 6 + lift * 0.4), at(side * 30, 4 + lift * 2.2)], 0.9);
		}
		loop(s, [at(-3, 4), at(3, 4), at(0, 7)], 1.2);
		if (face === 'calm') {
			draw(s, arc(...at(-3, 8), 4, 3.2, 10, 170, 6), 1.4);
			draw(s, arc(...at(3, 8), 4, 3.2, 10, 170, 6), 1.4);
		}
		if (face === 'keen') loop(s, ellipse(...at(0, 11.5), 5.4, 5.7, 16), 1.6);
		if (face === 'cross') {
			loop(s, ellipse(...at(0, 11), 7.4, 4.9, 16), 1.6);
			draw(s, [at(-3, 8), at(-2.4, 11)], 1.2);
			draw(s, [at(3, 8), at(2.4, 11)], 1.2);
		}
		if (face === 'puzzled') draw(s, [at(-3, 10), at(3, 9.5)], 1.5);
	});
}

const HEAD: P = [120, 50];

function kitchen(): string {
	const s = sheet(8801);
	let marks = '';

	// The window, a bit of sky, and the sill.
	const glass = box(12, 10, 64, 60);
	dab(s, glass, BLUE);
	marks += onAccent(s, () => {
		loop(s, glass, 1.5);
		draw(s, [[38, 10], [38, 60]], 1.2);
		draw(s, [[12, 35], [64, 35]], 1.2);
	});
	draw(s, [[6, 62], [70, 62], [70, 67], [6, 67]], 1.4);
	shade(s, box(8, 63, 68, 66), 0.3, 1.8);

	// A shelf on the right with a mug and a plant.
	draw(s, [[154, 44], [200, 44]], 1.6);
	const mug = roundRect(170, 31, 181, 43, 2);
	dab(s, mug, PINK);
	const pot: P[] = [[187, 34], [198, 34], [196, 43], [189, 43]];
	dab(s, pot, PINK);
	for (const leaf of [ellipse(189, 26, 3, 7, 10), ellipse(197, 25, 3, 7, 10), ellipse(193, 22, 3, 8, 10)]) dab(s, leaf, GREEN);
	marks += onAccent(s, () => {
		loop(s, mug, 1.2);
		draw(s, arc(182, 37, 2.6, 3.2, -80, 80, 8), 1);
		loop(s, pot, 1.2);
		for (const [x, lean] of [[189, -1], [197, 1], [193, 0]] as P[]) draw(s, [[193, 34], [x + lean * 2, 20]], 0.9);
	});

	// Shoulders going down behind the gadget, then the paws on its top.
	const [hx, hy] = HEAD;
	const body: P[] = [[hx - 22, hy + 20], [hx - 34, hy + 40], [hx - 40, 110], [hx + 40, 110], [hx + 34, hy + 40], [hx + 22, hy + 20]];
	dab(s, body, GINGER);
	const paws = [ellipse(hx - 16, 104, 10, 6.5, 16), ellipse(hx + 16, 104, 10, 6.5, 16)];
	for (const paw of paws) dab(s, paw, GINGER);
	marks += onAccent(s, () => {
		draw(s, body.slice(0, 3), 2);
		draw(s, body.slice(3), 2);
		for (const y of [78, 90]) {
			draw(s, [[hx - 36 + (y - 78) * 0.2, y], [hx - 26, y + 2]], 1.1);
			draw(s, [[hx + 36 - (y - 78) * 0.2, y], [hx + 26, y + 2]], 1.1);
		}
		shade(s, [[hx + 14, hy + 26], [hx + 34, hy + 44], [hx + 38, 100], [hx + 24, 100]], -0.9, 2.6);
		for (const [i, paw] of paws.entries()) {
			loop(s, paw, 1.6);
			const px = hx + (i ? 16 : -16);
			for (const dx of [-3.5, 3.5]) draw(s, [[px + dx, 106], [px + dx, 109.5]], 1);
		}
	});
	marks += head(s, 'calm', hx, hy, []);
	return finish(s, '0 0 200 110', [], marks);
}

// Four heads in 110 x 100 frames, centred at (55, 50); laid at x 65 the first sits exactly on the kitchen's.
function faces(): string {
	const s = sheet(8851);
	const cover: P[][] = [];
	let marks = '';
	(['calm', 'keen', 'cross', 'puzzled'] as const).forEach((face, i) => {
		marks += head(s, face, 55 + i * 110, 50, cover);
	});
	const mark = sheet(8891);
	draw(mark, [[418, 12], [422, 6], [429, 6], [432, 12], [426, 19], [425, 25]], 1.6);
	dot(mark, 425, 31, 1.8);
	draw(mark, [[363, 6], [368, 14]], 1.3);
	draw(mark, [[372, 3], [373, 12]], 1.3);
	s.ink += mark.ink;
	return finish(s, '0 0 440 100', cover, marks);
}

// The gadget body with two screens; `tall` stacks them.
function gadget(tall: boolean): string {
	const s = sheet(tall ? 8931 : 8911);
	const [w, h] = tall ? [200, 214] : [320, 170];
	const body = roundRect(4, 1.5, w - 4, h - 4, 16);
	const screens = tall
		? [roundRect(16, 28, 184, 100, 6), roundRect(16, 124, 184, 196, 6)]
		: [roundRect(18, 30, 152, 146, 6), roundRect(168, 30, 302, 146, 6)];
	dab(s, body, BLUE);
	const led = ellipse(tall ? 22 : 24, h - 12, 3.4, 3.4, 12);
	dab(s, led, GREEN);
	const glass = `<path class="p" d="${screens.map((screen) => pathOf(screen, true)).join('')}"/>`;
	const marks = glass + onAccent(s, () => {
		loop(s, body, 2.2);
		draw(s, roundRect(9, 7, w - 9, h - 9, 12), 0.7);
		for (const screen of screens) loop(s, screen, 1.6);
		if (tall) draw(s, [[160, 106], [168, 115], [176, 106]], 1.8);
		else draw(s, [[156, 80], [164, 88], [156, 96]], 1.8);
		for (let i = 0; i < 5; i++) for (const dy of [0, 5]) dot(s, w - 46 + i * 7, h - 15 + dy, 1.4);
		loop(s, led, 1);
		shade(s, [[w - 4, 30], [w - 4, h - 20], [w - 12, h - 8], [w - 12, 30]], -0.9, 2.2);
	});
	return finish(s, `0 0 ${w} ${h}`, [], marks);
}

write('as-cat-kitchen', kitchen());
write('as-cat-faces', faces());
write('as-cat-gadget', gadget(false));
write('as-cat-gadget-tall', gadget(true));
