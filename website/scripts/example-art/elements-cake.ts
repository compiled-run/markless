// The bakery counter for the Elements "read its real size" sample: a round cake on a decorating turntable, a piping bag, the icing that runs off the edge, and the order ticket.
import { PINK, YELLOW, arc, dab, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 210 with the counter top at y 202; the cake's top is centred at (120, 92), 104 wide each side.
const W = 240;
const COUNTER = 202;
const CX = 120;
const TOP = 92;
const RX = 104;
const RY = 20;
const BASE = 152;
const BOARD = 160;
const PLATE = 172;
const CREAM = '#fffaf0';
const ICING = '#8a5236';
const SILVER = '#c9ccd2';
const BLUE = '#9cc7e6';

const half = (cy: number, rx: number, ry: number, from = 0, to = 180, steps = 32) => arc(CX, cy, rx, ry, from, to, steps);
const disc = (cy: number, rx: number, ry: number, deep: number): P[] => [...half(cy, rx, ry, 180, 360), ...half(cy + deep, rx, ry, 0, 180)];

function counter(): string {
	const s = sheet(4101);
	const marks: string[] = [];

	draw(s, [[0, COUNTER], [W, COUNTER + 0.5]], 1.8);
	draw(s, [[0, COUNTER + 3.5], [W, COUNTER + 4]], 0.8);
	shade(s, box(0, COUNTER + 5, W, 210), 0.6, 4);

	// The tiled wall behind the counter, a few joints only.
	for (const y of [20, 50]) draw(s, [[0, y], [92, y + 0.5]], 0.6);
	for (const [x, y0, y1] of [[30, 0, 20], [70, 0, 20], [12, 20, 50], [52, 20, 50], [88, 20, 50], [34, 50, 68]] as const) draw(s, [[x, y0], [x + 0.4, y1]], 0.6);

	// The turntable: a cast foot, the column and the plate.
	const foot = disc(COUNTER - 5, 40, 5, 3);
	const column: P[] = [[CX - 8, COUNTER - 4], [CX - 6, PLATE + 14], [CX + 6, PLATE + 14], [CX + 8, COUNTER - 4]];
	const plate = disc(PLATE, 92, 11, 4);
	for (const part of [foot, column, plate]) dab(s, part, SILVER);
	marks.push(
		onAccent(s, () => {
			loop(s, foot, 1.4);
			loop(s, column, 1.3);
			shade(s, [[CX + 1, PLATE + 16], [CX + 6, PLATE + 16], [CX + 7, COUNTER - 6], [CX + 2, COUNTER - 6]], -0.9, 1.6);
			draw(s, [[CX - 92, PLATE], ...half(PLATE + 4, 92, 11, 180, 0), [CX + 92, PLATE]], 1.5);
			draw(s, half(PLATE, 92, 11, 0, 180), 1);
		}),
	);

	// The gold cake board, a little wider than the cake.
	const board = disc(BOARD, 112, 14, 3);
	dab(s, board, YELLOW);
	marks.push(
		onAccent(s, () => {
			draw(s, [[CX - 112, BOARD], ...half(BOARD + 3, 112, 14, 180, 0), [CX + 112, BOARD]], 1.3);
			draw(s, half(BOARD, 112, 14, 0, 180), 0.9);
			draw(s, half(BOARD, 112, 14, 180, 190, 3), 1.2);
			draw(s, half(BOARD, 112, 14, 350, 360, 3), 1.2);
		}),
	);

	// The cake: pink sides and a cream top, seen a little from above.
	dab(s, [[CX - RX, TOP], ...half(BASE, RX, RY, 180, 0), [CX + RX, TOP]], PINK);
	const top = ellipse(CX, TOP, RX, RY, 56);
	dab(s, top, CREAM);
	for (const [x, y, a] of [[38, 120, 0.4], [64, 140, -0.6], [118, 130, 0.9], [160, 116, -0.2], [86, 110, 1.2], [182, 142, 0.5], [140, 150, -1], [52, 104, -0.3]] as const) {
		const [dx, dy] = [Math.cos(a) * 6, Math.sin(a) * 6];
		dab(s, [[x, y], [x + dx, y + dy], [x + dx + 1.2, y + dy + 1.8], [x + 1.2, y + 1.8]], a > 0 ? YELLOW : BLUE);
	}
	marks.push(
		onAccent(s, () => {
			loop(s, top, 1.6);
			draw(s, [[CX - RX, TOP + 1], [CX - RX - 0.5, BASE]], 1.6);
			draw(s, [[CX + RX, TOP + 1], [CX + RX + 0.5, BASE]], 1.6);
			draw(s, half(BASE, RX, RY, 0, 180), 1.6);
			shade(s, [[CX + 58, TOP + 17], [CX + RX - 2, TOP + 5], [CX + RX - 2, BASE - 2], [CX + 58, BASE + 16]], -0.9, 3.2);
			// The shell border round the foot of the cake and the top edge.
			for (const [cy, size, step] of [[BASE, 7, 9], [TOP, 5.5, 7]] as const)
				for (let a = 6; a <= 174; a += step) {
					const [x, y] = arc(CX, cy, RX - 1, RY, a, a, 1)[0]!;
					draw(s, arc(x, y - 1.5, size * 0.55, size * 0.45, 200, 520, 10), 0.9);
				}
		}),
	);

	// A palette knife lying on the counter.
	draw(s, [[4, COUNTER - 3], [30, COUNTER - 5]], 1.3);
	loop(s, [[30, COUNTER - 7.5], [54, COUNTER - 8.5], [58, COUNTER - 6], [30, COUNTER - 3.5]], 1.1);

	return finish(s, `0 0 ${W} 210`, [], marks.join(''));
}

// The piping bag, its round writing tip down to the left, twisted shut at the top; 90 x 110.
function bag(): string {
	const s = sheet(4161);
	const body: P[] = [[18, 92], [12, 80], [58, 18], [70, 14], [80, 26], [26, 96]];
	const filling: P[] = [[20, 88], [16, 80], [46, 42], [62, 48], [26, 92]];
	dab(s, body, '#f7eef0');
	dab(s, filling, ICING);
	const coupler: P[] = [[10, 82], [17, 88], [21, 96], [14, 100], [6, 92]];
	const tip: P[] = [[6, 92], [14, 100], [6, 106], [2, 104]];
	dab(s, coupler, SILVER);
	dab(s, tip, SILVER);
	const marks = onAccent(s, () => {
		loop(s, body, 1.6);
		loop(s, coupler, 1.3);
		loop(s, tip, 1.2);
		draw(s, [[46, 42], [62, 48]], 0.8);
		for (const t of [0.3, 0.55]) draw(s, [[12 + 46 * t, 80 - 62 * t], [26 + 54 * t, 96 - 70 * t]], 0.6);
		shade(s, [[40, 60], [66, 34], [76, 30], [30, 88]], -0.9, 3);
	});
	draw(s, [[64, 14], [72, 6], [80, 10], [74, 18]], 1.3);
	draw(s, [[70, 8], [84, 2], [88, 6]], 1.2);
	return finish(s, '0 0 90 110', [], marks);
}

// What ran off the edge: a run of icing down the side ending in a drop; 16 x 80, stretched down by how far it ran over.
function drip(): string {
	const s = sheet(4201);
	const run: P[] = [[1, 0], [15, 0], [13, 8], [10, 20], [9.5, 50], [12, 62], [12, 72], [8, 78], [4, 74], [4, 62], [6.5, 50], [6, 20], [4, 8]];
	dab(s, run, ICING);
	const marks = onAccent(s, () => {
		loop(s, run, 1.2);
		draw(s, [[8, 66], [9, 72]], 0.6);
	});
	return finish(s, '0 0 16 80', [], marks).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

// The order ticket: a slip with a torn top, stretched to the panel.
function ticket(): string {
	const s = sheet(4231);
	const edge: P[] = Array.from({ length: 25 }, (_, i): P => [4 + i * 9.6, 6 + (i % 2) * 3]);
	draw(s, [...edge, [236, 9], [236, 116], [4, 116], [4, 6]], 1.4);
	return svg(s, '0 0 240 120').replace('<svg ', '<svg preserveAspectRatio="none" ');
}

write('el-cake-counter', counter());
write('el-cake-bag', bag());
write('el-cake-drip', drip());
write('el-cake-ticket', ticket());
