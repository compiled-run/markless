// The garden for the Components "give each use its own details" take: the view from the kitchen window (branch, fence, lawn), the window frame and sill, three feeders (nyjer tube, peanut mesh, mealworm dish), the bird each brings, the cat, the seed bags and the knock.
import { YELLOW, arc, dot, draw, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

const WOOD = '#e2b47c';
const TAN = '#e6c08a';
const GREY = '#c9c4ba';
const ORANGE = '#f0955c';
const BROWN = '#b98d62';
const LEAF = '#9cc48a';
const WHITE = '#fbf6ea';
const BLACK = '#3a352e';

const ring = (s: Sheet, pts: P[], w = 0.9) => draw(s, [...pts, pts[0] ?? [0, 0]], w);
const tint = (s: Sheet, poly: P[], colour: string, opacity = 0.85) =>
	void (s.wash += `<path fill="${colour}" opacity="${opacity}" d="${pathOf(poly, true)}"/>`);
const move = (pts: P[], [ox, oy]: P): P[] => pts.map(([x, y]): P => [x + ox, y + oy]);

// Outside, 240 x 210: the branch at y 22, the fence from y 92, the lawn from y 150.
function outside(): string {
	const s = sheet(8101);
	for (const [x, y] of [[150, 14], [196, 10]] as P[]) draw(s, [...arc(x, y, 9, 4, 180, 360, 8), ...arc(x + 14, y + 1, 8, 4, 200, 360, 8)], 0.7);

	const trunk: P[] = [[0, 0], [14, 0], [16, 60], [18, 150], [0, 150]];
	tint(s, trunk, BROWN, 0.5);
	draw(s, [[14, 0], [16, 60], [18, 150]], 1.6);
	shade(s, [[4, 10], [12, 10], [14, 150], [4, 150]], -0.9, 2.4);
	const branch: P[] = [[14, 18], [120, 16], [238, 12], [238, 17], [120, 23], [14, 30]];
	tint(s, branch, BROWN, 0.5);
	draw(s, [[14, 18], [120, 16], [238, 12]], 1.4);
	draw(s, [[14, 30], [120, 23], [238, 17]], 1.4);
	for (const x of [34, 94, 152, 214]) {
		draw(s, [[x, 21], [x + 7, 8], [x + 12, 4]], 0.9);
		for (const [dx, dy] of [[7, 7], [12, 3]] as P[]) {
			const leaf = ellipse(x + dx + 3, dy, 4, 2.2, 10);
			tint(s, leaf, LEAF);
			ring(s, leaf, 0.7);
		}
	}

	for (let x = 22; x < 240; x += 15) {
		const board: P[] = [[x, 96], [x + 6.5, 91], [x + 13, 96], [x + 13, 150], [x, 150]];
		ring(s, board, 0.9);
	}
	draw(s, [[18, 106], [240, 106]], 1.1);
	draw(s, [[18, 138], [240, 138]], 1.1);
	shade(s, box(18, 140, 240, 150), 0.6, 3.4);

	draw(s, [[0, 150], [240, 150.5]], 1.5);
	for (const x of [30, 70, 112, 168, 200, 226])
		for (const [dx, dy] of [[-2, -5], [0, -7], [2.5, -4]] as P[]) draw(s, [[x, 168], [x + dx, 168 + dy]], 0.7);
	for (const x of [48, 142, 186]) for (const [dx, dy] of [[-2, -4], [1.5, -5]] as P[]) draw(s, [[x, 158], [x + dx, 158 + dy]], 0.6);
	return finish(s, '0 0 240 210', []);
}

// The window frame round the pane (8 to 232, 8 to 180) and the sill under it.
function frame(): string {
	const s = sheet(8201);
	const outer = box(0, 0, 240, 180);
	const pane = box(8, 8, 232, 180);
	const sill: P[] = [[0, 180], [240, 180], [240, 196], [0, 196]];
	const edge = box(0, 196, 240, 210);
	ring(s, outer, 1.6);
	ring(s, pane, 1.3);
	for (const [a, b] of [[[0, 0], [8, 8]], [[240, 0], [232, 8]]] as [P, P][]) draw(s, [a, b], 0.8);
	ring(s, sill, 1.4);
	ring(s, edge, 1.4);
	shade(s, edge, 0.4, 2.6);
	for (const [x, y, l] of [[190, 16, 22], [202, 16, 30], [212, 18, 14]] as const) draw(s, [[x, y], [x + l * 0.6, y + l]], 0.6);
	return finish(s, '0 0 240 210', [outer, pane, sill, edge]);
}

// Three feeders, each 60 x 90 on its hook at (30, 0).
function feeders(): string {
	const s = sheet(8301);
	const paper: P[][] = [];
	const marks: string[] = [];

	// Nyjer: a clear tube with two ports and perches, full of black seed.
	{
		const o: P = [0, 0];
		const tube = move(roundRect(22, 16, 38, 80, 3), o);
		const cap = move(ellipse(30, 15, 10, 3.5, 16), o);
		const foot = move(ellipse(30, 81, 10, 3.5, 16), o);
		paper.push(tube, cap, foot);
		tint(s, move(box(23, 26, 37, 79), o), GREY, 0.6);
		tint(s, cap, GREEN);
		tint(s, foot, GREEN);
		marks.push(onAccent(s, () => {
			for (let i = 0; i < 26; i++) dot(s, 24.5 + ((i * 7) % 12), 28 + ((i * 13) % 50), 0.6);
			ring(s, tube, 1.1);
			ring(s, cap, 1);
			ring(s, foot, 1);
			for (const y of [40, 64]) {
				ring(s, ellipse(30, y, 2.2, 2.2, 10), 0.8);
				draw(s, [[30 - 23, y + 4], [30 + 23, y + 4]], 1.2);
			}
		}));
		draw(s, [[30, 0], [30, 11]], 1);
	}

	// Peanuts: a wire mesh cylinder full of nuts.
	{
		const o: P = [60, 0];
		const mesh = move(roundRect(20, 16, 40, 80, 3), o);
		const cap = move(ellipse(30, 15, 11, 3.5, 16), o);
		const foot = move(ellipse(30, 81, 11, 3.5, 16), o);
		paper.push(mesh, cap, foot);
		for (let i = 0; i < 14; i++) {
			const nut = move(ellipse(25 + (i % 3) * 5, 22 + Math.floor(i / 3) * 11 + (i % 2) * 3, 2.8, 4.2, 10), o);
			tint(s, nut, TAN);
		}
		tint(s, cap, RED);
		tint(s, foot, RED);
		ring(s, mesh, 1.1);
		for (let y = 22; y < 80; y += 5) draw(s, move([[20, y], [40, y]], o), 0.4);
		for (let x = 24; x < 40; x += 4) draw(s, move([[x, 16], [x, 80]], o), 0.4);
		marks.push(onAccent(s, () => {
			ring(s, cap, 1);
			ring(s, foot, 1);
		}));
		draw(s, move([[30, 0], [30, 11]], o), 1);
	}

	// Mealworms: a dish on three chains.
	{
		const o: P = [120, 0];
		const dish = move([[10, 62], [50, 62], [46, 72], [14, 72]], o);
		paper.push(dish);
		tint(s, dish, YELLOW, 0.7);
		const worms: P[][] = [];
		for (let i = 0; i < 6; i++) {
			const x = 16 + i * 5;
			worms.push(move([[x, 61], [x + 2, 59], [x + 4, 61], [x + 6, 59.5]], o));
		}
		marks.push(onAccent(s, () => {
			ring(s, dish, 1.2);
			draw(s, move([[14, 66], [46, 66]], o), 0.5);
		}));
		for (const worm of worms) {
			s.wash += `<path fill="none" stroke="${TAN}" stroke-width="2.2" stroke-linecap="round" d="${pathOf(worm)}"/>`;
			draw(s, worm, 0.6);
		}
		for (const end of [[10, 62], [30, 60], [50, 62]] as P[]) draw(s, move([[30, 2], end], o), 0.7);
		ring(s, move(ellipse(30, 3, 2, 2, 8), o), 0.8);
	}
	return finish(s, '0 0 180 90', paper, marks.join(''));
}

// The birds, each 44 x 44: a goldfinch facing right on a perch, a woodpecker clinging and facing left, a robin facing left.
function birds(): string {
	const s = sheet(8401);
	const marks: string[] = [];
	const paper: P[][] = [];

	{
		const body: P[] = [[10, 26], [14, 19], [22, 16], [30, 18], [34, 24], [30, 31], [20, 33], [12, 32]];
		const head = ellipse(31, 16, 7, 6.5, 18);
		const face = ellipse(35, 16, 3.6, 4, 12);
		const wing: P[] = [[13, 22], [24, 20], [26, 28], [14, 30]];
		const bar: P[] = [[16, 25], [25, 24], [25.5, 27], [16, 28]];
		const tail: P[] = [[11, 27], [2, 32], [4, 34], [12, 31]];
		paper.push(body, head, tail);
		tint(s, body, TAN, 0.7);
		tint(s, head, WHITE, 1);
		tint(s, face, RED, 1);
		tint(s, wing, BLACK, 0.9);
		tint(s, bar, YELLOW, 1);
		tint(s, tail, BLACK, 0.9);
		tint(s, [[25, 13], [27, 9.5], [33, 9.6], [31, 12.5]], BLACK, 1);
		marks.push(onAccent(s, () => {
			ring(s, body, 1);
			ring(s, head, 1);
			draw(s, [[38, 15], [42.5, 16.5], [38, 18]], 1);
			dot(s, 33, 14.5, 1);
			draw(s, [[19, 33], [19, 38]], 0.8);
			draw(s, [[24, 33], [24, 38]], 0.8);
		}));
	}

	{
		const o: P = [44, 0];
		const body = move([[12, 8], [22, 6], [28, 14], [28, 32], [24, 40], [16, 40], [12, 30]], o);
		const head = move(ellipse(16, 10, 7, 6.5, 18), o);
		const back = move([[22, 8], [28, 14], [28, 32], [24, 38], [20, 22]], o);
		const patch = move(ellipse(24, 18, 2.4, 5, 10), o);
		const vent = move([[16, 34], [24, 34], [24, 40], [16, 40]], o);
		const nape = move(ellipse(21, 7, 2.8, 2.2, 10), o);
		paper.push(body, head);
		tint(s, body, WHITE, 1);
		tint(s, head, WHITE, 1);
		tint(s, back, BLACK, 0.9);
		tint(s, patch, WHITE, 1);
		tint(s, vent, RED, 1);
		tint(s, nape, RED, 1);
		tint(s, move([[11, 5], [19, 3.5], [21, 6], [12, 8]], o), BLACK, 0.9);
		marks.push(onAccent(s, () => {
			ring(s, body, 1);
			ring(s, head, 1);
			draw(s, move([[10, 10], [3, 11], [10, 12.5]], o), 1.1);
			dot(s, o[0] + 13, o[1] + 9.5, 1);
			draw(s, move([[10, 13], [20, 14], [24, 11]], o), 0.7);
			draw(s, move([[14, 26], [9, 27]], o), 0.8);
			draw(s, move([[15, 32], [10, 34]], o), 0.8);
			draw(s, move([[24, 40], [26, 44]], o), 1.1);
		}));
	}

	{
		const o: P = [88, 0];
		const body = move(ellipse(22, 26, 12, 10.5, 24), o);
		const head = move(ellipse(14, 15, 7.5, 7, 18), o);
		const breast: P[] = move([[8, 14], [14, 10], [20, 15], [22, 24], [18, 32], [11, 30], [7, 22]], o);
		const back = move([[16, 10], [24, 12], [34, 22], [32, 32], [26, 26]], o);
		const tail = move([[32, 27], [42, 23], [42, 27], [33, 32]], o);
		paper.push(body, head, tail);
		tint(s, body, BROWN, 0.6);
		tint(s, head, BROWN, 0.6);
		tint(s, back, BROWN, 0.8);
		tint(s, breast, ORANGE, 1);
		tint(s, tail, BROWN, 0.8);
		marks.push(onAccent(s, () => {
			ring(s, body, 1);
			ring(s, head, 1);
			ring(s, tail, 0.9);
			draw(s, move([[7, 15], [2.5, 16], [7, 17.5]], o), 1);
			dot(s, o[0] + 11, o[1] + 13.5, 1.1);
			draw(s, move([[18, 36], [17, 43]], o), 0.8);
			draw(s, move([[24, 36], [24, 43]], o), 0.8);
		}));
	}
	return finish(s, '0 0 132 44', paper, marks.join(''));
}

// The cat, 64 x 60, sitting on the lawn and looking up at the feeders, tail round its feet.
function cat(): string {
	const s = sheet(8501);
	const body: P[] = [[22, 58], [16, 46], [18, 32], [26, 24], [36, 24], [44, 34], [48, 48], [44, 58]];
	const head = ellipse(26, 18, 10, 9, 20);
	const ears: P[][] = [[[18, 12], [16, 1], [24, 9]], [[28, 9], [34, 1], [35, 12]]];
	const tail: P[] = [[44, 56], [54, 57], [60, 52], [58, 46], [55, 50], [50, 53], [44, 52]];
	tint(s, body, GREY, 0.85);
	tint(s, head, GREY, 0.85);
	for (const ear of ears) tint(s, ear, GREY, 0.85);
	tint(s, tail, GREY, 0.85);
	const marks = onAccent(s, () => {
		ring(s, body, 1.3);
		ring(s, head, 1.2);
		for (const ear of ears) ring(s, ear, 1.1);
		ring(s, tail, 1.1);
		for (const [x, y] of [[36, 32], [40, 40], [42, 48]] as P[]) draw(s, [[x - 4, y - 2], [x, y], [x - 3, y + 3]], 0.8);
		for (const x of [22, 27, 32]) draw(s, [[x, 10.5], [x - 0.5, 13.5]], 0.7);
		for (const x of [52, 56]) draw(s, [[x, 51], [x + 1, 55]], 0.7);
		dot(s, 20, 17, 1.2);
		dot(s, 28, 16, 1.2);
		draw(s, [[23, 21], [24, 22.5], [25.5, 21]], 0.8);
		for (const dy of [-1, 2]) {
			draw(s, [[19, 21 + dy], [10, 20 + dy * 1.6]], 0.5);
			draw(s, [[29, 21 + dy], [37, 20 + dy * 1.6]], 0.5);
		}
		draw(s, [[24, 58], [24, 50]], 0.8);
		draw(s, [[32, 58], [33, 50]], 0.8);
	});
	return finish(s, '0 0 64 60', [body, head, tail, ...ears], marks);
}

// A paper seed bag on the sill, 60 x 26, its top folded over.
function bag(): string {
	const s = sheet(8601);
	const sack: P[] = [[3, 25], [5, 6], [55, 6], [57, 25]];
	const fold: P[] = [[5, 6], [8, 1], [52, 1], [55, 6]];
	tint(s, sack, WOOD, 0.7);
	tint(s, fold, WOOD, 0.9);
	return finish(s, '0 0 60 26', [sack, fold], onAccent(s, () => {
		ring(s, sack, 1.1);
		ring(s, fold, 0.9);
	}));
}

// Two knuckle taps on the glass, 40 x 30.
function knock(): string {
	const s = sheet(8701);
	for (const [x, y] of [[12, 14], [27, 18]] as P[]) {
		draw(s, arc(x, y, 5, 5, 200, 340, 8), 0.9);
		draw(s, arc(x, y, 8.5, 8.5, 210, 330, 8), 0.7);
		for (const a of [-60, -90, -120]) {
			const r = (a * Math.PI) / 180;
			draw(s, [[x + Math.cos(r) * 10, y + Math.sin(r) * 10], [x + Math.cos(r) * 13, y + Math.sin(r) * 13]], 0.8);
		}
	}
	return finish(s, '0 0 40 30', []);
}

write('components-details-yard', outside());
write('components-details-sash', frame());
write('components-details-feed', feeders());
write('components-details-birds', birds());
write('components-details-cat', cat());
write('components-details-bag', bag());
write('components-details-knock', knock());
