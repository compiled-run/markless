// Sorry we missed you, for the Async "when loading fails" sample: a front door with a doormat and a noticeboard, the catalogue's goods, the parcels they come in, the courier's van, the card and the order slip.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The scene is 240 x 330. The door leaf stands at x 20 to 104 on the porch at y 262; the noticeboard at x 124 to 236, y 10 to 252; the pavement runs from y 272 with the kerb at y 318.
const PORCH = 262;
const KERB = 318;
const CARD_BOARD = '#e6c48f';
const CORK = '#d9b98a';
const WOOD = '#c98f5a';
const MAT = '#c9a36b';

function scene(): string {
	const s = sheet(7101);
	const paper: P[][] = [];
	let marks = '';

	// Siding on the wall, broken by the door and the board.
	for (let y = 18; y < PORCH; y += 16) {
		draw(s, [[0, y], [12, y + 0.2]], 0.5);
		draw(s, [[112, y], [122, y + 0.2]], 0.5);
		if (y > 252) draw(s, [[124, y], [240, y + 0.3]], 0.5);
	}
	draw(s, [[238, 0], [238, PORCH]], 0.5);

	// The door: its frame, the leaf, two panes of glass, the lower panels, the letterbox and the knob.
	const frame = box(12, 18, 112, PORCH);
	const leaf = box(20, 26, 104, PORCH);
	paper.push(frame);
	dab(s, leaf, BLUE);
	marks += onAccent(s, () => {
		loop(s, leaf, 1.6);
		for (const x0 of [30, 64]) {
			const pane = roundRect(x0, 36, x0 + 30, 92, 3);
			loop(s, pane, 1.2);
			draw(s, [[x0 + 6, 44], [x0 + 14, 54]], 0.6);
			draw(s, [[x0 + 6, 52], [x0 + 10, 57]], 0.6);
		}
		for (const [y0, y1] of [[178, 214], [220, 254]]) for (const x0 of [30, 64]) loop(s, roundRect(x0, y0, x0 + 30, y1, 2), 1);
		loop(s, roundRect(40, 140, 84, 152, 2), 1.3);
		draw(s, [[42, 146], [82, 146.3]], 1.4);
		loop(s, ellipse(94, 162, 4, 4, 14), 1.2);
		shade(s, ellipse(95, 163, 3, 3, 10), -0.9, 1.2);
		shade(s, [[96, 26], [104, 26], [104, PORCH], [96, PORCH]], -0.9, 2);
	});
	loop(s, frame, 1.8);
	draw(s, [[12, 22], [112, 22.4]], 0.8);

	// A house number plate above the board's corner, and a pot plant by the door.
	const pot: P[] = [[114, 246], [122, 246], [121, 262], [115, 262]];
	dab(s, pot, RED);
	marks += onAccent(s, () => loop(s, pot, 1.1));
	for (const [dx, h] of [[-3, 18], [0, 24], [3, 16]]) {
		const lf: P[] = [[118, 246], [118 + dx * 2 - 2, 246 - h / 2], [118 + dx * 2, 246 - h], [118 + dx * 2 + 2, 246 - h / 2]];
		dab(s, lf, GREEN);
		marks += onAccent(s, () => loop(s, lf, 0.8));
	}

	// The noticeboard: cork in a frame, the catalogue page pinned at the top, a pin for the slip.
	const board = box(124, 10, 236, 252);
	for (const strip of [box(124, 10, 236, 16), box(124, 16, 130, 252), box(230, 16, 236, 252), box(130, 186, 230, 252)]) dab(s, strip, CORK);
	const page = box(130, 16, 230, 186);
	marks += onAccent(s, () => {
		loop(s, board, 1.6);
		loop(s, box(128, 14, 232, 248), 0.6);
		for (const [x, y] of [[133, 220], [226, 196], [140, 244], [228, 236], [132, 190]] as P[]) dot(s, x, y, 0.7);
	});
	paper.push(page);
	loop(s, page, 1.2);
	draw(s, [[136, 26], [168, 26.3]], 1.6);
	draw(s, [[172, 26], [190, 26.2]], 1.6);
	draw(s, [[136, 31], [224, 31.3]], 0.5);
	const pin = ellipse(180, 13, 3, 3, 10);
	dab(s, pin, RED);
	marks += onAccent(s, () => loop(s, pin, 0.9));
	draw(s, [[229, 180], [224, 186], [230, 186]], 0.7);

	// The porch step, the doormat lying on it, and the pavement with its kerb.
	draw(s, [[0, PORCH], [240, PORCH + 0.4]], 1.6);
	draw(s, [[0, 272], [240, 272.3]], 1.2);
	shade(s, box(0, PORCH + 1.5, 240, 271), -0.9, 3);
	const mat: P[] = [[22, 264], [102, 264], [108, 278], [16, 278]];
	dab(s, mat, MAT);
	marks += onAccent(s, () => {
		loop(s, mat, 1.3);
		for (let x = 24; x < 104; x += 5) draw(s, [[x, 266], [x - 2 + (x - 62) * 0.06, 276]], 0.4);
	});
	for (const x of [40, 96, 152, 208]) draw(s, [[x, 282], [x - 3, KERB - 2]], 0.5);
	draw(s, [[0, KERB], [240, KERB + 0.4]], 1.5);
	draw(s, [[0, KERB + 4], [240, KERB + 4.3]], 0.8);
	shade(s, box(0, KERB + 5, 240, 330), 0.6, 3.6);
	return finish(s, '0 0 240 330', paper, marks);
}

// What the catalogue sells, 48 x 48 frames: socks, a lamp, a kettle and a piano.
function goods(): string {
	const s = sheet(7301);
	let marks = '';
	const at = (k: number, x: number, y: number): P => [k * 48 + x, y];

	const sock = (dx: number): P[] => [[14 + dx, 8], [24 + dx, 8], [24 + dx, 28], [20 + dx, 36], [8 + dx, 40], [4 + dx, 36], [6 + dx, 30], [14 + dx, 26]].map(([x, y]) => at(0, x, y));
	for (const dx of [0, 14]) {
		const one = sock(dx);
		dab(s, one, dx ? PINK : YELLOW);
		marks += onAccent(s, () => {
			loop(s, one, 1.2);
			draw(s, [at(0, 14 + dx, 13), at(0, 24 + dx, 13)], 0.7);
		});
	}

	const shadeTop: P[] = [at(1, 12, 8), at(1, 36, 8), at(1, 42, 24), at(1, 6, 24)];
	dab(s, shadeTop, YELLOW);
	marks += onAccent(s, () => loop(s, shadeTop, 1.3));
	draw(s, [at(1, 24, 24), at(1, 24, 38)], 1.4);
	loop(s, roundRect(16 + 48, 38, 32 + 48, 43, 2), 1.3);

	const pot: P[] = [...arc(120, 30, 15, 12, 180, 360, 14), at(2, 39, 40), at(2, 9, 40)];
	dab(s, pot, BLUE);
	marks += onAccent(s, () => {
		loop(s, pot, 1.4);
		draw(s, arc(120, 22, 8, 4, 200, 340, 10), 1.1);
	});
	draw(s, [at(2, 39, 28), at(2, 46, 18), at(2, 44, 16)], 1.2);
	draw(s, arc(120, 30, 19, 17, 150, 210, 8), 1.2);
	dot(s, 120, 15, 1.6);

	const body = box(144 + 4, 10, 144 + 44, 40);
	dab(s, body, RED);
	marks += onAccent(s, () => {
		loop(s, body, 1.4);
		loop(s, box(144 + 8, 14, 144 + 40, 22), 0.9);
		draw(s, [[148, 26], [188, 26.2]], 1.1);
		for (let x = 150; x < 188; x += 4) draw(s, [[x, 26], [x, 32]], 0.8);
		for (const x of [153, 161, 171, 179]) draw(s, [[x, 26], [x, 30]], 1.6);
	});
	for (const x of [150, 186]) draw(s, [[x, 40], [x, 46]], 1.3);
	return finish(s, '0 0 192 48', [], marks);
}

// The parcels on the mat, 96 x 80 frames, standing on y 78: a soft mailer of socks, a tall lamp box, a kettle box and a piano crate.
function parcels(): string {
	const s = sheet(7501);
	let marks = '';
	const x0 = (k: number) => k * 96;

	const mailer: P[] = [[x0(0) + 26, 56], [x0(0) + 70, 54], [x0(0) + 72, 76], [x0(0) + 24, 78]];
	dab(s, mailer, PINK);
	marks += onAccent(s, () => {
		loop(s, mailer, 1.4);
		draw(s, [[x0(0) + 26, 61], [x0(0) + 70, 59]], 0.7);
		loop(s, box(x0(0) + 40, 64, x0(0) + 58, 72), 0.8);
	});

	const tape = (s: Sheet, x: number, y0: number, y1: number) => draw(s, [[x, y0], [x + 0.3, y1]], 2.2);
	const carton = (k: number, l: number, t: number, r: number) => {
		const front = box(x0(k) + l, t, x0(k) + r, 78);
		dab(s, front, CARD_BOARD);
		marks += onAccent(s, () => {
			loop(s, front, 1.5);
			tape(s, x0(k) + (l + r) / 2, t, t + 14);
			draw(s, [[x0(k) + l, t + 14], [x0(k) + r, t + 14.3]], 0.7);
			loop(s, box(x0(k) + l + 6, t + 22, x0(k) + l + 22, t + 32), 0.8);
			shade(s, box(x0(k) + r - 6, t + 2, x0(k) + r - 1, 77), -0.9, 1.6);
		});
	};
	carton(1, 32, 12, 64);
	carton(2, 24, 32, 72);

	const crate = box(x0(3) + 4, 8, x0(3) + 92, 78);
	dab(s, crate, WOOD);
	marks += onAccent(s, () => {
		loop(s, crate, 1.7);
		for (const y of [24, 42, 60]) draw(s, [[x0(3) + 4, y], [x0(3) + 92, y + 0.4]], 0.9);
		draw(s, [[x0(3) + 10, 74], [x0(3) + 86, 12]], 1.3);
		for (const x of [12, 84]) loop(s, box(x0(3) + x - 4, 8, x0(3) + x + 4, 78), 1);
		for (const x of [34, 62]) {
			draw(s, [[x0(3) + x, 38], [x0(3) + x, 18]], 1.2);
			draw(s, [[x0(3) + x - 4, 23], [x0(3) + x, 17], [x0(3) + x + 4, 23]], 1.2);
		}
		for (const [x, y] of [[20, 50], [44, 52], [70, 30]] as P[]) dot(s, x0(3) + x, y, 0.8);
	});
	return finish(s, '0 0 384 80', [], marks);
}

// The courier's van, 128 x 72, facing left: a made-up firm with a bird on the side.
function van(): string {
	const s = sheet(7701);
	const body: P[] = [[6, 30], [14, 14], [36, 10], [40, 6], [124, 6], [124, 58], [6, 58]];
	const glass: P[] = [[14, 30], [20, 16], [36, 14], [36, 30]];
	const bird: P[] = [...arc(82, 30, 12, 8, 180, 360, 12), [96, 26], [100, 30], [94, 34], [70, 32]];
	const wheels = [26, 102].map((x) => ellipse(x, 62, 9, 9, 22));
	dab(s, body, YELLOW);
	dab(s, glass, BLUE);
	for (const wheel of wheels) dab(s, wheel, '#9a9080');
	const marks = onAccent(s, () => {
		loop(s, body, 1.7);
		loop(s, glass, 1.1);
		draw(s, [[40, 8], [40, 56]], 1.1);
		draw(s, [[42, 40], [124, 40.3]], 0.7);
		loop(s, bird, 1.1);
		dot(s, 74, 28, 1.1);
		draw(s, [[86, 28], [80, 34], [90, 36]], 0.9);
		draw(s, [[8, 44], [18, 44]], 1.4);
		shade(s, box(108, 8, 122, 56), -0.9, 2);
		loop(s, ellipse(28, 24, 4.5, 5.5, 16), 1.1);
		draw(s, arc(28, 21, 5.5, 4, 190, 350, 8), 1.6);
		for (const [i, wheel] of wheels.entries()) {
			loop(s, wheel, 1.6);
			loop(s, ellipse(i ? 102 : 26, 62, 3.5, 3.5, 12), 1);
		}
	});
	return finish(s, '0 0 128 72', [], marks);
}

// The card on the door, drawn to stretch: pink, with a tear-off line along the top.
function card(): string {
	const s = sheet(7901);
	const edge = box(3, 3, 137, 117);
	dab(s, edge, PINK);
	const marks = onAccent(s, () => {
		loop(s, edge, 1.5);
		for (let x = 8; x < 132; x += 7) draw(s, [[x, 10], [x + 3.5, 10]], 0.8);
	});
	return finish(s, '0 0 140 120', [edge], marks).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

// The order slip, 104 x 56, ruled, with a pin.
function slip(): string {
	const s = sheet(8101);
	const paper: P[] = [[4, 6], [100, 4], [101, 52], [3, 53]];
	dab(s, paper, YELLOW);
	const pin = ellipse(52, 8, 3, 3, 10);
	const marks = onAccent(s, () => {
		loop(s, paper, 1.3);
		for (const y of [22, 34, 46]) draw(s, [[10, y], [94, y + 0.2]], 0.4);
		dab(s, pin, RED);
		loop(s, pin, 0.9);
	});
	return finish(s, '0 0 104 56', [], marks);
}

write('as-porch-scene', scene());
write('as-porch-goods', goods());
write('as-porch-parcels', parcels());
write('as-porch-van', van());
write('as-porch-card', card());
write('as-porch-slip', slip());
