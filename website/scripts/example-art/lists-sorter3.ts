// Laundry day, for the Lists drag and drop sample: a laundry room with a washing machine, a peg line, two wicker baskets, six pieces of washing (white, then dyed pink) and the machine's drum, empty and full.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The scene is 240 x 320. The wall meets the floor at y 62; the machine stands at x 116 to 238 on y 150 with its door centred on (177, 97); the baskets stand on y 170 to 312, whites at x 4 to 118 and colours at x 122 to 236.
const WALL = 62;
const FLOOR = 150;
const DOOR: P = [177, 97];
const WHITE = '#fbf6ea';
const CREAM = '#f1e3c2';
const WICKER = '#e6c48f';

// One basket, 114 x 150, its rim at y 4: drawn over the washing inside it, so only what heaps over the rim shows.
function basket(): string {
	const s = sheet(9201);
	const [x0, x1, top, bottom] = [2, 112, 8, 146];
	const body: P[] = [[x0, top], [x1, top], [x1 - 7, bottom], [x0 + 7, bottom]];
	const band = roundRect(x0 + 14, 116, x1 - 14, 134, 4);
	dab(s, body, WICKER);
	dab(s, band, CREAM);
	const marks = onAccent(s, () => {
		loop(s, body, 1.7);
		loop(s, roundRect(x0 - 1, top - 5, x1 + 1, top + 4, 3), 1.4);
		for (let y = top + 16; y < bottom - 4; y += 12) {
			if (y > 110 && y < 138) continue;
			draw(s, [[x0 + 2 + (y - top) * 0.05, y], [x1 - 2 - (y - top) * 0.05, y + 0.4]], 0.6);
		}
		for (let x = x0 + 12; x < x1 - 6; x += 12) {
			const lean = x < (x0 + x1) / 2 ? 3 : -3;
			draw(s, [[x, top + 6], [x + lean * 0.7, 114]], 0.5);
			draw(s, [[x + lean * 0.83, 136], [x + lean, bottom - 2]], 0.5);
		}
		for (const hx of [x0 + 12, x1 - 28]) loop(s, roundRect(hx, top + 8, hx + 16, top + 15, 3.5), 1.1);
		loop(s, band, 1);
	});
	return finish(s, '0 0 114 150', [], marks);
}

function room(): string {
	const s = sheet(9101);
	const paper: P[][] = [];
	let marks = '';

	// Wall tiles, the skirting, a shadow under the heap and a peg line with two pegs.
	draw(s, [[0, WALL], [116, WALL + 0.3]], 1.5);
	for (const y of [31]) draw(s, [[0, y], [116, y + 0.3]], 0.45);
	for (let x = 0; x <= 116; x += 29) draw(s, [[x, 0], [x + 0.2, WALL]], 0.45);
	shade(s, [[4, 128], [110, 128], [106, 136], [8, 136]], -0.9, 1.8);
	draw(s, [[4, 16], [60, 22], [116, 16]], 0.8);
	for (const [x, c] of [[34, PINK], [86, YELLOW]] as const) {
		const peg: P[] = [[x - 2, 17], [x + 2, 17], [x + 2.4, 29], [x - 2.4, 29]];
		dab(s, peg, c);
		marks += onAccent(s, () => loop(s, peg, 0.9));
	}

	// The washing machine: its body, the panel with a dial, and the ring round the door.
	const body = roundRect(116, 12, 238, FLOOR, 6);
	const panel = roundRect(120, 16, 234, 44, 3);
	paper.push(body);
	loop(s, body, 1.9);
	loop(s, panel, 1.1);
	shade(s, box(232, 48, 238, 146), -0.9, 1.6);
	const light = ellipse(229, 22, 2, 2, 8);
	dab(s, light, BLUE);
	marks += onAccent(s, () => loop(s, light, 0.8));
	loop(s, ellipse(DOOR[0], DOOR[1], 42, 42, 44), 1.8);
	loop(s, ellipse(DOOR[0], DOOR[1], 37, 37, 40), 1);
	draw(s, [[DOOR[0] + 40, DOOR[1] - 8], [DOOR[0] + 46, DOOR[1] - 8], [DOOR[0] + 46, DOOR[1] + 8], [DOOR[0] + 40, DOOR[1] + 8]], 1.2);
	for (const x of [124, 230]) draw(s, [[x, FLOOR], [x, FLOOR + 4]], 1.4);

	// Where the two baskets stand.
	for (const [x0, x1] of [[4, 118], [122, 236]] as const) shade(s, [[x0 + 7, 310], [x1 - 7, 310], [x1 - 4, 315], [x0 + 10, 315]], -0.9, 1.6);

	return finish(s, '0 0 240 320', paper, marks);
}

// The six pieces, 48 x 48 cells: white shirt, white towel, white sock, red sock, jeans, yellow jumper. The second row is the same six after a red sock got at them: the whites pink.
const shirt = (cx: number, cy: number): P[] => [[cx - 8, cy - 16], [cx - 3, cy - 13], [cx + 3, cy - 13], [cx + 8, cy - 16], [cx + 20, cy - 9], [cx + 16, cy - 1], [cx + 12, cy - 4], [cx + 12, cy + 17], [cx - 12, cy + 17], [cx - 12, cy - 4], [cx - 16, cy - 1], [cx - 20, cy - 9]];
const jumper = (cx: number, cy: number): P[] => [[cx - 7, cy - 15], [cx + 7, cy - 15], [cx + 19, cy - 9], [cx + 20, cy + 12], [cx + 14, cy + 12], [cx + 13, cy - 2], [cx + 13, cy + 16], [cx - 13, cy + 16], [cx - 13, cy - 2], [cx - 14, cy + 12], [cx - 20, cy + 12], [cx - 19, cy - 9]];
const towel = (cx: number, cy: number): P[] => box(cx - 17, cy - 13, cx + 17, cy + 13);
const sock = (cx: number, cy: number): P[] => [[cx - 4, cy - 17], [cx + 6, cy - 17], [cx + 6, cy + 4], [cx + 2, cy + 12], [cx - 10, cy + 16], [cx - 16, cy + 13], [cx - 14, cy + 6], [cx - 4, cy + 1]];
const jeans = (cx: number, cy: number): P[] => [[cx - 12, cy - 17], [cx + 12, cy - 17], [cx + 14, cy + 18], [cx + 4, cy + 18], [cx, cy - 4], [cx - 4, cy + 18], [cx - 14, cy + 18]];

function piece(s: Sheet, k: number, cx: number, cy: number, dyed: boolean): string {
	const white = dyed ? PINK : WHITE;
	const fill = [white, white, white, RED, BLUE, YELLOW][k] ?? WHITE;
	const outline = [shirt, towel, sock, sock, jeans, jumper][k] ?? shirt;
	const cloth = outline(cx, cy);
	dab(s, cloth, fill);
	return onAccent(s, () => {
		loop(s, cloth, 1.5);
		if (k === 0) {
			draw(s, [[cx - 3, cy - 13], [cx, cy - 8], [cx + 3, cy - 13]], 0.9);
			draw(s, [[cx, cy - 8], [cx, cy + 16]], 0.7);
			for (const y of [-3, 3, 9]) dot(s, cx + 1.6, cy + y, 0.8);
		}
		if (k === 1) {
			for (const y of [cy + 5, cy + 8]) draw(s, [[cx - 16, y], [cx + 16, y + 0.2]], 0.7);
			draw(s, [[cx - 17, cy - 9], [cx + 17, cy - 9]], 0.5);
		}
		if (k === 2 || k === 3) {
			draw(s, [[cx - 4, cy - 12], [cx + 6, cy - 12]], 0.7);
			draw(s, arc(cx - 11, cy + 11, 4, 4, 100, 250, 6), 0.6);
		}
		if (k === 4) {
			draw(s, [[cx - 12, cy - 13], [cx + 12, cy - 13]], 0.7);
			draw(s, [[cx - 9, cy - 10], [cx - 6, cy - 6]], 0.6);
			draw(s, [[cx + 9, cy - 10], [cx + 6, cy - 6]], 0.6);
		}
		if (k === 5) {
			draw(s, arc(cx, cy - 15, 7, 4, 10, 170, 8), 0.9);
			draw(s, [[cx - 13, cy + 12], [cx + 13, cy + 12]], 0.6);
			for (const x of [-6, 0, 6]) draw(s, [[cx + x, cy - 4], [cx + x + 1, cy + 9]], 0.5);
		}
	});
}

function washing(): string {
	const s = sheet(9301);
	let marks = '';
	for (let row = 0; row < 2; row++)
		for (let k = 0; k < 6; k++) marks += piece(s, k, k * 48 + 24, row * 48 + 24, row === 1);
	return finish(s, '0 0 288 96', [], marks);
}

// The door's glass, 80 x 80 frames: the empty drum, then the drum full of washing in soapy water.
function drum(): string {
	const s = sheet(9501);
	let marks = '';
	const glass = (cx: number) => ellipse(cx, 40, 36, 36, 40);
	for (let f = 0; f < 2; f++) {
		const cx = f * 80 + 40;
		const pane = glass(cx);
		s.wash += `<path fill="${BLUE}" opacity=".22" d="${pathOf(pane, true)}"/>`;
		for (let i = 0; i < 3; i++) {
			const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
			draw(s, [[cx + Math.cos(a) * 34, 40 + Math.sin(a) * 34], [cx + Math.cos(a) * 26, 40 + Math.sin(a) * 26]], 1.4);
		}
		if (f === 0) for (const [dx, dy] of [[-12, -6], [0, -14], [12, -6], [-8, 10], [8, 10], [0, 2]]) dot(s, cx + dx, 40 + dy, 0.9);
		if (f === 1) {
			const water: P[] = [...arc(cx, 40, 34, 34, 0, 180, 20), [cx - 34, 44], [cx - 20, 40], [cx, 44], [cx + 20, 40], [cx + 34, 44]];
			dab(s, water, BLUE);
			for (const [dx, dy, c] of [[-10, 2, WHITE], [8, 8, RED], [-4, 16, YELLOW], [12, -6, WHITE], [-16, -8, BLUE]] as const) {
				const scrap = ellipse(cx + dx, 40 + dy, 9, 6, 12).map(([x, y], i) => [x + (i % 3) * 0.8, y] as P);
				dab(s, scrap, c);
				marks += onAccent(s, () => loop(s, scrap, 1));
			}
			for (const [dx, dy] of [[-20, -16], [18, -18], [-6, -24], [22, 2]]) loop(s, ellipse(cx + dx, 40 + dy, 2.4, 2.4, 8), 0.7);
		}
		loop(s, pane, 1.3);
		draw(s, arc(cx, 40, 28, 28, 200, 240, 6), 0.8);
	}
	return finish(s, '0 0 160 80', [], marks);
}

write('ls-sorter3-room', room());
write('ls-sorter3-washing', washing());
write('ls-sorter3-drum', drum());
write('ls-sorter3-basket', basket());
