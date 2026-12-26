// The time capsule, for the Storage "first visit gets the starting value" sample: a school garden at dusk, a tin half dug up in a hole, a spade in the soil pile and a chalk slate on a stake.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, RED, box, finish, onAccent } from './computed-chain-kit.ts';

// The garden is 240 x 256 with the grass line at y 150. The hole is centred at (118, 190), 38 x 12; the dug soil round it 62 x 22.
const GROUND = 150;
const HOLE: P = [118, 190];
const WOOD = '#c98f5a';
const SLATE = '#4f565c';
const STEEL = '#c9ccc8';

/** Runs `marks` and lifts its washes and dark ink out together, so later parts sit in front of it. */
function part(s: Sheet, marks: () => void): string {
	const from = s.wash.length;
	const ink = onAccent(s, marks);
	const wash = s.wash.slice(from);
	s.wash = s.wash.slice(0, from);
	return wash + ink;
}

const holeEdge = (from: number, to: number, steps = 16) => arc(HOLE[0], HOLE[1], 38, 12, from, to, steps);
const ringEdge = (from: number, to: number, steps = 20) => arc(HOLE[0], HOLE[1], 62, 22, from, to, steps);

// Loose soil: short ticks and specks scattered over a band.
function crumbs(s: Sheet, x0: number, x1: number, y0: number, y1: number, count: number, seed: number) {
	let n = seed;
	const next = () => {
		n = (n * 9301 + 49297) % 233280;
		return n / 233280;
	};
	for (let i = 0; i < count; i++) {
		const x = x0 + next() * (x1 - x0);
		const y = y0 + next() * (y1 - y0);
		if (i % 3 === 0) dot(s, x, y, 0.7);
		else draw(s, [[x, y], [x + 1.6, y + 0.4]], 0.6);
	}
}

function garden(): string {
	const s = sheet(8101);
	const paper: P[][] = [];
	let marks = '';

	// A thin moon and a few stars.
	for (const [x, y] of [[80, 12], [126, 22], [168, 8], [214, 26], [14, 52]] as P[]) {
		draw(s, [[x - 2, y], [x + 2, y]], 0.7);
		draw(s, [[x, y - 2], [x, y + 2]], 0.7);
	}
	const moon: P[] = [...arc(34, 28, 10, 10, 60, 300, 14), ...arc(39, 26, 7.5, 9.5, 255, 115, 10)];
	dab(s, moon, YELLOW);
	marks += onAccent(s, () => loop(s, moon, 1));

	// The school behind the fence: a long pitched roof, a bell cote with its bell, six windows and the door.
	const hall: P[] = [[66, GROUND], [66, 88], [230, 88], [230, GROUND]];
	const roof: P[] = [[60, 90], [86, 62], [210, 62], [236, 90]];
	const cote: P[] = [[140, 63], [140, 42], [156, 42], [156, 63]];
	const cap: P[] = [[136, 43], [148, 30], [160, 43]];
	paper.push(hall, roof, cote, cap);
	loop(s, hall, 1.5);
	loop(s, roof, 1.5);
	shade(s, roof, 0.4, 3.2);
	loop(s, cote, 1.2);
	loop(s, cap, 1.2);
	shade(s, cap, -0.9, 2);
	const bell: P[] = [[144, 58], [145, 50], [148, 47], [151, 50], [152, 58]];
	loop(s, bell, 1);
	dot(s, 148, 59.5, 1);
	for (const [i, x] of [76, 100, 124, 166, 190, 212].entries()) {
		const pane = box(x, 98, x + 13, 116);
		const lit = i === 1 || i === 4;
		if (lit) {
			dab(s, pane, YELLOW);
			marks += onAccent(s, () => {
				loop(s, pane, 1);
				draw(s, [[x + 6.5, 98], [x + 6.5, 116]], 0.7);
				draw(s, [[x, 107], [x + 13, 107]], 0.7);
			});
		} else {
			loop(s, pane, 1);
			draw(s, [[x + 6.5, 98], [x + 6.5, 116]], 0.7);
			draw(s, [[x, 107], [x + 13, 107]], 0.7);
		}
	}
	const door = box(142, 100, 156, 124);
	loop(s, door, 1.2);
	shade(s, door, -0.9, 2.2);

	// The picket fence along the garden.
	draw(s, [[0, 132], [240, 132.4]], 1);
	draw(s, [[0, 142], [240, 142.3]], 1);
	for (let x = 4; x < 240; x += 12) {
		const picket: P[] = [[x, GROUND], [x, 126], [x + 3, 122], [x + 6, 126], [x + 6, GROUND]];
		paper.push(picket);
		loop(s, picket, 1);
	}

	// The grass line and a few tufts.
	draw(s, [[0, GROUND], [240, GROUND + 0.4]], 1.8);
	for (const [x, y] of [[10, 160], [52, 228], [26, 246], [196, 222], [226, 244], [176, 160], [90, 158]] as P[]) {
		draw(s, [[x, y], [x - 2, y - 5]], 0.8);
		draw(s, [[x + 2, y], [x + 2.5, y - 6]], 0.8);
		draw(s, [[x + 4, y], [x + 6, y - 4]], 0.8);
	}

	// The dug soil round the hole, and the hole itself in shadow.
	const ring = ringEdge(0, 360, 40);
	paper.push(ring);
	loop(s, ring, 1.2);
	crumbs(s, 64, 172, 172, 208, 60, 17);
	draw(s, holeEdge(180, 360), 1.4);

	// The soil pile with the spade stuck in it, its D grip up.
	const pile: P[] = [[160, 204], [168, 184], [182, 172], [200, 166], [218, 170], [232, 186], [238, 204]];
	paper.push(pile);
	const handle: P[] = [[197, 168], [208, 104], [212, 104.6], [201, 169]];
	const grip: P[] = [[203, 106], [204, 92], [220, 94], [216, 108]];
	paper.push(grip, handle);
	marks += part(s, () => {
		dab(s, handle, WOOD);
		loop(s, handle, 1.2);
		loop(s, grip, 1.3);
		loop(s, ellipse(211.5, 99, 4, 3.4, 12), 0.9);
		const blade: P[] = [[191, 166], [206, 168.5], [204, 178], [190, 176]];
		dab(s, blade, STEEL);
		loop(s, blade, 1.3);
		draw(s, [[199, 167.5], [198.5, 172]], 0.7);
	});
	loop(s, pile, 1.3);
	shade(s, [[212, 170], [232, 186], [238, 204], [214, 204]], -0.9, 2.4);
	crumbs(s, 170, 232, 182, 202, 26, 41);

	// The slate on its stake, framed in wood.
	const stake = box(37, 146, 43, 170);
	paper.push(stake);
	loop(s, stake, 1.2);
	shade(s, stake, -0.9, 1.8);
	marks += part(s, () => {
		const frame = box(4, 94, 76, 148);
		dab(s, frame, WOOD);
		loop(s, frame, 1.5);
		const board = box(9, 99, 71, 143);
		s.wash += `<path fill="${SLATE}" d="M${board.map(([x, y]) => `${x} ${y}`).join('L')}Z"/>`;
		loop(s, board, 1);
		for (const [x, y] of [[8, 97], [72, 97], [8, 145], [72, 145]] as P[]) dot(s, x, y, 0.8);
	});

	return finish(s, '0 0 240 256', paper, marks, [holeEdge(0, 360, 40)]);
}

// The tin, 72 x 74 per frame: 0 open and empty, 1 open with a rolled note inside.
function tin(): string {
	const s = sheet(8301);
	let marks = '';
	for (const k of [0, 1]) {
		const at = (x: number, y: number): P => [x - 84 + k * 72, y - 136];
		const pts = (list: P[]) => list.map(([x, y]) => at(x, y));
		const front = pts([[88, 176], [148, 176], [148, 210], [88, 210]]);
		const top = pts([[88, 176], [93, 167], [143, 167], [148, 176]]);
		const lid = pts([[93, 167], [95, 140], [141, 140], [143, 167]]);
		marks += part(s, () => {
			dab(s, lid, BLUE);
			loop(s, lid, 1.4);
			loop(s, pts([[97, 163], [98.5, 144], [137.5, 144], [139, 163]]), 0.8);
			dab(s, pts([[96, 158], [140, 158], [140, 153], [96, 153]]), YELLOW);
		});
		marks += part(s, () => {
			s.wash += `<path fill="#2d2a24" opacity=".8" d="M${top.map(([x, y]) => `${x} ${y}`).join('L')}Z"/>`;
			loop(s, top, 1.2);
		});
		if (k === 1)
			marks += part(s, () => {
				const roll = pts([[101, 173], [101, 166], [133, 163], [135, 170]]);
				dab(s, roll, '#fbf3df');
				loop(s, roll, 1.1);
				loop(s, pts(ellipse(102, 169.5, 2.6, 3.8, 10)), 0.9);
				const ribbon = pts([[116, 172], [116, 164.6], [120, 164.2], [120, 171.6]]);
				dab(s, ribbon, RED);
				loop(s, ribbon, 0.8);
			});
		marks += part(s, () => {
			dab(s, front, BLUE);
			loop(s, front, 1.5);
			const band = pts([[88, 186], [148, 186], [148, 192], [88, 192]]);
			dab(s, band, YELLOW);
			draw(s, pts([[88, 186], [148, 186]]), 0.8);
			draw(s, pts([[88, 192], [148, 192]]), 0.8);
			shade(s, pts([[138, 177], [147, 177], [147, 209], [138, 209]]), -0.9, 2);
			// The class's paper label, written in pencil.
			const label = pts([[100, 194], [126, 194], [126, 204], [100, 204]]);
			dab(s, label, '#fbf3df');
			loop(s, label, 0.8);
			draw(s, pts([[103, 197.5], [121, 197.8]]), 0.6);
			draw(s, pts([[103, 201], [116, 201.2]]), 0.6);
		});
	}
	return finish(s, '0 0 144 74', [], marks);
}

// The soil in front of the hole, drawn over the bottom of the tin.
function lip(): string {
	const s = sheet(8501);
	const front: P[] = [...holeEdge(0, 180), ...ringEdge(180, 0)];
	draw(s, ringEdge(0, 180), 1.2);
	draw(s, holeEdge(0, 180), 1.4);
	crumbs(s, 70, 168, 204, 210, 18, 53);
	return finish(s, '0 0 240 256', [front]);
}

// The heap of soil over the buried tin, with two stones.
function mound(): string {
	const s = sheet(8701);
	const heap: P[] = [[52, 200], [60, 180], [74, 156], [92, 136], [116, 128], [138, 131], [156, 146], [170, 168], [180, 186], [184, 202], [150, 212], [86, 212]];
	loop(s, heap, 1.4);
	shade(s, [[136, 136], [154, 148], [170, 168], [180, 186], [184, 202], [158, 208]], -0.9, 2.4);
	crumbs(s, 72, 172, 150, 206, 70, 71);
	for (const [x, y, r] of [[96, 176, 4], [138, 192, 3], [116, 152, 2.5]] as [number, number, number][]) loop(s, ellipse(x, y, r, r * 0.7, 12), 1);
	return finish(s, '0 0 240 256', [heap]);
}

// The paper strip a note is written on, 200 x 34, with a torn right end and a ruled line.
function paper(): string {
	const s = sheet(8901);
	const torn: P[] = [[3, 3], [196, 4], [192, 9], [197, 14], [191, 20], [196, 25], [192, 31], [3, 31]];
	loop(s, torn, 1.2);
	draw(s, [[10, 25], [184, 25.3]], 0.5);
	draw(s, [[16, 4], [16, 31]], 0.5);
	return finish(s, '0 0 200 34', [torn]);
}

write('sg-time-capsule-garden', garden());
write('sg-time-capsule-tin', tin());
write('sg-time-capsule-lip', lip());
write('sg-time-capsule-mound', mound());
write('sg-time-capsule-paper', paper());
