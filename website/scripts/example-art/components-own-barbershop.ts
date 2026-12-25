// The barbershop for the Components "each use keeps its own state" take: one station per chair (wall shelf, a jar of blue disinfectant, a hydraulic barber chair on a chequered floor), four customers in capes whose hair is cut down a guard number at a time, the clippers with their numbered guards, the pole on the wall and the clippings that fall.
import { YELLOW, arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, RED, box, finish, onAccent } from './computed-chain-kit.ts';

const LEATHER = '#d9826f';
const CAPE = '#9cc3e0';
const STRIP = '#fbf6ea';
const DISINFECTANT = '#6fb6e8';

// Small fills laid flat under the ink, a little off the line like the larger washes.
const tint = (s: Sheet, poly: P[], colour: string) =>
	void (s.wash += `<path fill="${colour}" opacity=".85" d="${pathOf(poly.map(([x, y]): P => [x + 0.3, y - 0.2]), true)}"/>`);

const HAIR = '#3a322b';
const SHEEN = '#7d6d5c';
const SILVER = '#d8d2c6';

// Runs `marks` on the sheet and lifts what it drew out, filled in one colour in both themes.
function inColour(s: Sheet, colour: string, marks: () => void): string {
	const at = s.ink.length;
	marks();
	const out = `<path fill="${colour}" d="${s.ink.slice(at)}"/>`;
	s.ink = s.ink.slice(0, at);
	return out;
}

const move = (pts: P[], [ox, oy]: P): P[] => pts.map(([x, y]): P => [x + ox, y + oy]);

function inside(poly: P[], [x, y]: P): boolean {
	let hit = false;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const [xi, yi] = poly[i]!;
		const [xj, yj] = poly[j]!;
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
	}
	return hit;
}

// Deterministic scatter of points inside a polygon, kept out of every hole.
function scatter(poly: P[], gap: number, seed: number, holes: P[][] = []): P[] {
	let n = seed;
	const rnd = () => {
		n = (n * 16807) % 2147483647;
		return n / 2147483647;
	};
	const xs = poly.map((p) => p[0]);
	const ys = poly.map((p) => p[1]);
	const out: P[] = [];
	for (let y = Math.min(...ys); y < Math.max(...ys); y += gap)
		for (let x = Math.min(...xs) + (rnd() * gap) / 2; x < Math.max(...xs); x += gap) {
			const p: P = [x + (rnd() - 0.5) * gap * 0.7, y + (rnd() - 0.5) * gap * 0.7];
			if (inside(poly, p) && !holes.some((h) => inside(h, p))) out.push(p);
		}
	return out;
}

// One chair's station, 100 x 190: the style chart and the jar of blue disinfectant on the left wall, the clippers' shelf on the right, the chair behind and under the customer, and the floor.
const FLOOR = 144;
const ROWS = [FLOOR, 152, 162, 174, 188];

function tiles(s: Sheet, width: number, parity: number) {
	draw(s, [[0, FLOOR], [width, FLOOR + 0.3]], 1.5);
	draw(s, [[0, FLOOR - 5], [width, FLOOR - 5]], 0.8);
	for (const y of ROWS.slice(1)) draw(s, [[0, y], [width, y]], 0.6);
	for (let c = 1; c * 12.5 < width; c++) draw(s, [[c * 12.5, FLOOR], [c * 12.5, 190]], 0.5);
	const edges = [...ROWS, 190];
	for (let r = 0; r < ROWS.length; r++)
		for (let c = 0; c * 12.5 < width; c++) if ((r + c + parity) % 2) shade(s, box(c * 12.5 + 0.6, edges[r]! + 0.6, c * 12.5 + 11.9, edges[r + 1]! - 0.6), 0.75, 1.5);
}

function station(): string {
	const s = sheet(7101);
	const paper: P[][] = [];
	const C = (pts: P[]) => move(pts, [6, 26]);
	tiles(s, 100, 0);

	// The shelf the clippers stand on, at the right.
	const shelf = box(78, 73, 100, 76);
	paper.push(shelf);
	loop(s, shelf, 1.3);
	draw(s, [[86, 76], [86, 82], [92, 76]], 0.9);

	// The left shelf, and the jar of blue disinfectant with combs standing in it.
	const ledge = box(0, 70, 20, 73);
	paper.push(ledge);
	loop(s, ledge, 1.3);
	draw(s, [[6, 73], [6, 79], [12, 73]], 0.9);
	const jar = roundRect(3, 51, 17, 70, 2);
	const liquid = roundRect(3.8, 57, 16.2, 69.2, 1.6);
	paper.push(jar);
	tint(s, liquid, DISINFECTANT);
	const jarInk = onAccent(s, () => {
		draw(s, [[4, 57], [16, 57]], 0.6);
		for (const [x, lean] of [[7, -1.5], [11, 1], [14, 2]] as P[]) {
			loop(s, [[x - 0.9, 67], [x + lean - 0.9, 46], [x + lean + 0.9, 46], [x + 0.9, 67]], 0.6);
			for (let y = 49; y < 55; y += 1.5) draw(s, [[x + lean * ((67 - y) / 21) + 0.9, y], [x + lean * ((67 - y) / 21) + 2.2, y]], 0.4);
		}
	});
	loop(s, jar, 1.2);
	loop(s, roundRect(2.5, 48.5, 17.5, 52, 1), 1.1);

	// A style chart pinned above it: three short cuts, one under another.
	const chart = box(2, 6, 16, 38);
	paper.push(chart);
	loop(s, chart, 1);
	dot(s, 9, 7.5, 0.9);
	for (const [y, rough] of [[13, 1], [23, 2], [32, 3]] as P[]) {
		loop(s, ellipse(7, y, 2.4, 2.8, 12), 0.6);
		draw(s, arc(7, y - 0.5, 3 + rough * 0.3, 3.2 + rough * 0.4, 195, 345, 8), 0.7);
		for (let i = 0; i < rough + 1; i++) draw(s, [[11, y - 1 + i * 1.6], [14.5, y - 1 + i * 1.6]], 0.4);
	}

	// The chair: headrest on its rod, back, padded arms on chrome, seat, footrest, pump pedal and base.
	const headrest = C(roundRect(34, 50, 54, 59, 3));
	const back = C(roundRect(18, 62, 70, 100, 5));
	const armL = C(roundRect(6, 92, 24, 99, 3));
	const armR = C(roundRect(64, 92, 82, 99, 3));
	const seat = C(roundRect(14, 104, 74, 114, 3));
	for (const part of [headrest, back, armL, armR, seat]) {
		paper.push(part);
		tint(s, part, LEATHER);
	}
	const chairInk = onAccent(s, () => {
		for (const part of [headrest, back, armL, armR, seat]) loop(s, part, 1.3);
		shade(s, C(roundRect(68, 93, 81, 98, 2)), -0.9, 1.6);
		shade(s, C(roundRect(60, 105, 73, 113, 2)), -0.9, 1.6);
	});
	for (const x of [9, 79]) {
		draw(s, C([[x, 99], [x, 106]]), 1.1);
		draw(s, C([[x + 3, 99], [x + 3, 106]]), 1.1);
	}
	const column = C(box(38, 114, 50, 146));
	paper.push(column);
	loop(s, column, 1.3);
	shade(s, C(box(45, 115, 49.5, 145)), -0.4, 1.4);
	for (const y of [122, 130]) draw(s, C([[38.5, y], [49.5, y]]), 0.6);
	draw(s, C([[40, 114], [36, 132], [38, 136]]), 1);
	const rest = C(box(24, 135, 64, 139));
	paper.push(rest);
	loop(s, rest, 1.2);
	for (let x = 27; x < 62; x += 3.5) draw(s, C([[x, 136], [x + 1.5, 138]]), 0.5);
	const pedal = C([[50, 140], [68, 141], [72, 145], [70, 147], [50, 145]]);
	paper.push(pedal);
	loop(s, pedal, 1.1);
	const base = C(ellipse(44, 151, 22, 4.6, 30));
	paper.push(base);
	loop(s, base, 1.5);
	draw(s, C(arc(44, 150, 18, 3, 200, 340, 10)), 0.6);
	shade(s, C(ellipse(46, 156, 22, 2.4, 20)), 0, 1.6);

	return finish(s, '0 0 100 190', paper, jarInk + chairInk);
}

type Hair = 'coils' | 'locs' | 'straight' | 'waves';
const HAIRS: Hair[] = ['coils', 'locs', 'straight', 'waves'];
const SKIN: Record<Hair, string> = { coils: '#8a5a3c', locs: '#a8724f', straight: '#c08a5e', waves: '#e2b48c' };

// A head, 66 x 78 (drawn at 1.5 times a 44 x 52 plan), its face centred at (22, 28) of the plan, cut to guard `grade`. Kwame: tight coils, all over, a lined-up edge and a short beard. Imani: locs up in a crown bun, the sides taken down. Ravi: thick straight hair all over, grey at the temples, a moustache. Mateo: a wavy top that stays, the sides faded.
const CX = 22;
const CY = 28;
const RX = 10.5;
const RY = 13;

const K = 1.5;

function head(s: Sheet, hair: Hair, grade: number, o: P, paper: P[][]): string {
	const at = (pts: P[]) => pts.map(([x, y]): P => [o[0] + x * K, o[1] + y * K]);
	const spot = (x: number, y: number, r: number) => dot(s, o[0] + x * K, o[1] + y * K, r);
	const face = ellipse(CX, CY, RX, RY, 36);
	const neck: P[] = [[CX - 5, CY + 9], [CX + 5, CY + 9], [CX + 5.5, 52], [CX - 5.5, 52]];
	const ears = [ellipse(CX - RX - 0.6, CY + 1, 2.3, 3.6, 12), ellipse(CX + RX + 0.6, CY + 1, 2.3, 3.6, 12)];

	const sideOnly = hair === 'locs' || hair === 'waves';
	// The band of hair the guard leaves: an outer edge `len` off the skull, and the hairline.
	const len = hair === 'coils' || hair === 'straight' ? 1.1 + grade * 1.45 : 0.5 + grade * 0.95;
	// A barber keeps the sides shorter than the top: the band tapers toward the ears.
	const outer = Array.from({ length: 31 }, (_, i): P => {
		const a = ((168 + (204 * i) / 30) * Math.PI) / 180;
		const k = sideOnly ? 1 : 0.4 + 0.6 * Math.max(0, -Math.sin(a));
		return [CX + Math.cos(a) * (RX + len * k), CY - 1 + Math.sin(a) * (RY + len * 0.9 * k)];
	});
	const hairline: P[] = sideOnly
		? [[CX + RX + 0.4, CY + 1.5], [CX + RX - 0.4, CY - 6], [CX + RX - 1.6, CY - 8.5], [CX - RX + 1.6, CY - 8.5], [CX - RX + 0.4, CY - 6], [CX - RX - 0.4, CY + 1.5]]
		: [[CX + RX + 0.4, CY + 2.5], [CX + RX - 0.6, CY - 5], [CX + RX - 2.6, CY - 6.2], [CX + 5, CY - 8.4], [CX - 5, CY - 8.4], [CX - RX + 2.6, CY - 6.2], [CX - RX + 0.6, CY - 5], [CX - RX - 0.4, CY + 2.5]];
	const band = [...outer, ...hairline];

	paper.push(at(band), at(face), at(neck), ...ears.map(at));
	const skin = SKIN[hair];
	tint(s, at(neck), skin);
	tint(s, at(face), skin);
	tint(s, at(band), HAIR);
	for (const ear of ears) tint(s, at(ear), skin);

	// What stays on top whatever the guard: Imani's locs and Mateo's waves.
	const top: P[] =
		hair === 'locs'
			? [...arc(CX, CY - 8, RX + 0.5, 7, 180, 360, 14)]
			: hair === 'waves'
				? [[CX - RX - 0.5, CY - 6], [CX - RX + 1, CY - 14], [CX - 4, CY - 19.5], [CX + 4, CY - 20.5], [CX + RX + 1.5, CY - 16], [CX + RX + 1, CY - 6], [CX + 3, CY - 9.5], [CX - 3, CY - 9]]
				: [];
	const bun = ellipse(CX + 0.5, CY - 21, 9, 6, 24);
	if (hair === 'locs') {
		paper.push(at(bun), at(top));
		tint(s, at(top), HAIR);
		tint(s, at(bun), HAIR);
	}
	if (hair === 'waves') {
		paper.push(at(top));
		tint(s, at(top), HAIR);
	}

	const features = onAccent(s, () => {
		for (const ear of ears) loop(s, at(ear), 0.8);
		draw(s, at(arc(CX, CY, RX, RY, -26, 206, 30)), 1.2);
		const ey = CY - 1;
		for (const side of [-1, 1]) {
			const x = CX + side * 4.3;
			spot(x, ey, 1.3);
			draw(s, at([[x - 2.2, ey - 3 - (hair === 'straight' ? 0.4 : 0)], [x, ey - 3.6], [x + 2.2, ey - 3]]), hair === 'straight' ? 1 : 0.8);
			if (hair === 'locs') draw(s, at([[x + side * 1, ey - 0.6], [x + side * 2.3, ey - 1.6]]), 0.5);
		}
		draw(s, at([[CX - 0.4, CY + 1], [CX - 1.8, CY + 5.2], [CX + 0.8, CY + 5.6]]), 0.8);
		if (hair === 'locs') {
			draw(s, at(arc(CX, CY + 7.4, 3.4, 1.6, 15, 165, 8)), 1);
			draw(s, at([[CX - 3, CY + 7.6], [CX, CY + 7], [CX + 3, CY + 7.6]]), 0.6);
		} else draw(s, at(arc(CX, CY + 6.6, 3.6, 2, 20, 160, 8)), 0.9);
		if (hair === 'straight') {
			draw(s, at([[CX - 4.6, CY + 6.4], [CX - 2, CY + 5.4], [CX, CY + 5.8], [CX + 2, CY + 5.4], [CX + 4.6, CY + 6.4]]), 1.4);
			draw(s, at([[CX + 6.5, CY + 2.5], [CX + 7.2, CY + 5.5]]), 0.5);
			draw(s, at([[CX - 6.5, CY + 2.5], [CX - 7.2, CY + 5.5]]), 0.5);
		}
		if (hair === 'coils') {
			const jaw = arc(CX, CY + 1, RX - 0.2, RY - 0.4, 15, 165, 16);
			draw(s, at(jaw), 0.7);
			for (const p of scatter([...jaw, ...arc(CX, CY + 4, RX - 2.5, RY - 5, 160, 20, 12)], 1.4, 31, [ellipse(CX, CY + 6.8, 4.5, 2.4, 12)])) spot(p[0], p[1], 0.42);
		}
		draw(s, at([[CX - 3, 50], [CX - 2.6, 46]]), 0.5);
	});

	const below = arc(CX, CY, RX, RY, -26, 206, 24);
	const holes = [below, ...ears];
	const hairInk = inColour(s, SHEEN, () => {
		if (hair === 'coils') {
			for (const p of scatter(band, grade > 2 ? 2 : 1.5, 11 + grade, holes)) {
				if (grade === 1) spot(p[0], p[1], 0.45);
				else loop(s, at(ellipse(p[0], p[1], 0.55 + grade * 0.12, 0.5 + grade * 0.1, 7)), 0.45);
			}
		}
		if (hair === 'straight') {
			const crown: P = [CX + 2, CY - RY - 1];
			for (const p of scatter(band, 1.7, 21 + grade, holes)) {
				const [dx, dy] = [p[0] - crown[0], p[1] - crown[1]];
				const l = Math.hypot(dx, dy) || 1;
				if (Math.abs(p[0] - CX) > RX - 1 && p[1] > CY - 7) continue;
				const k = Math.min(1.8, 0.4 + grade * 0.4);
				draw(s, at([p, [p[0] + (dx / l) * k, p[1] + (dy / l) * k]]), 0.5);
			}
		}
		if (sideOnly) {
			for (const p of scatter(band, 1.05, 41 + grade, [...holes, top, bun])) {
				if (grade < 3) spot(p[0], p[1], 0.4);
				else draw(s, at([p, [p[0] + 0.3, p[1] + 0.5 + grade * 0.15]]), 0.4);
			}
		}
		if (hair === 'locs') {
			// The locs swept up from the hairline into the bun, each a rope with its own ridges.
			for (let i = 0; i < 7; i++) {
				const x0 = CX - RX + 2 + i * ((2 * RX - 4) / 6);
				const rope: P[] = [[x0, CY - 8.3], [x0 + (CX - x0) * 0.4, CY - 14], [CX + (x0 - CX) * 0.35, CY - 18]];
				draw(s, at(rope), 0.8);
				draw(s, at(rope.map(([x, y]): P => [x + 1.3, y])), 0.5);
				for (let t = 0.2; t < 1; t += 0.28) {
					const p: P = [rope[0]![0] + (rope[2]![0] - rope[0]![0]) * t, rope[0]![1] + (rope[2]![1] - rope[0]![1]) * t];
					draw(s, at([p, [p[0] + 1.2, p[1] - 0.4]]), 0.4);
				}
			}
			for (let i = 0; i < 5; i++) draw(s, at(arc(CX + 0.5, CY - 21, 8.4 - i * 1.6, 5.4 - i * 1, 150 + i * 30, 390 + i * 30, 14)), 0.7);
			for (let i = 0; i < 10; i++) {
				const a = (i / 10) * Math.PI * 2;
				const p: P = [CX + 0.5 + Math.cos(a) * 6, CY - 21 + Math.sin(a) * 4];
				draw(s, at([p, [p[0] + 0.8, p[1] + 0.6]]), 0.4);
			}
		}
		if (hair === 'waves') {
			for (let i = 0; i < 6; i++) {
				const y0 = CY - 10 - i * 1.6;
				draw(s, at(Array.from({ length: 9 }, (_, k): P => [CX - RX + 1.5 + k * 2.6 + i * 0.3, y0 - Math.sin(k * 0.9 + i) * 1.3 - k * 0.45 * (i > 2 ? 1 : 0.5)]).filter((p) => inside(top, p))), 0.6);
			}
		}
	});
	if (hair === 'coils') {
		draw(s, at(hairline), 1);
		if (grade > 1) draw(s, at(outer.map(([x, y], i): P => [x + Math.cos(i * 1.9) * 0.4, y + Math.sin(i * 2.3) * 0.4])), 0.9);
		else draw(s, at(outer), 0.8);
	}
	if (hair === 'straight') {
		draw(s, at(hairline), 0.9);
		draw(s, at(outer), 1);
	}
	if (sideOnly) for (const side of [-1, 1]) draw(s, at(arc(CX, CY - 1, RX + len, RY + len * 0.9, side < 0 ? 168 : 300, side < 0 ? 240 : 372, 10)), 0.8);
	if (hair === 'locs') {
		loop(s, at(bun), 1.1);
		draw(s, at(top), 1);
	}
	if (hair === 'waves') loop(s, at(top), 1.1);
	// Ravi's temples have gone silver.
	const temples =
		hair === 'straight'
			? inColour(s, SILVER, () => {
					for (const p of scatter(band, 1.2, 81 + grade, holes))
						if (Math.abs(p[0] - CX) > RX - 1 && p[1] > CY - 7) draw(s, at([p, [p[0], p[1] + 0.6 + grade * 0.3]]), 0.5);
				})
			: '';
	const rings =
		hair === 'locs'
			? ears.map((ear) => {
					const [x, y] = [ear[9]![0], ear[9]![1] + 2.2];
					const ring = ellipse(x, y, 1.6, 1.8, 12);
					tint(s, at(ring), YELLOW);
					return onAccent(s, () => loop(s, at(ring), 0.6));
				})
			: [];
	return features + hairInk + temples + rings.join('');
}

function heads(): string {
	const s = sheet(7201);
	const paper: P[][] = [];
	let marks = '';
	HAIRS.forEach((hair, row) => {
		for (let grade = 1; grade <= 4; grade++) marks += head(s, hair, grade, [(grade - 1) * 66, row * 78], paper);
	});
	return finish(s, '0 0 264 312', paper, marks);
}

// The cape, 100 x 90 (station y 56 to 146), with the customer's own trousers and shoes below its hem.
function cape(s: Sheet, hair: Hair, o: P, paper: P[][]): string {
	const at = (pts: P[]) => move(pts, o);
	const body: P[] = [[37.5, 6], [50.5, 6], [58, 9], [70, 18], [74, 40], [76, 66], [64, 69], [52, 67.5], [44, 69], [36, 67.5], [24, 69], [12, 66], [14, 40], [18, 18], [30, 9]];
	const strip: P[] = [[37, 2], [51, 2], [51.5, 7], [44, 8.4], [36.5, 7]];
	const shoes: Record<Hair, P[][]> = {
		coils: [roundRect(29, 75, 43, 80, 2.4), roundRect(45, 75, 59, 80, 2.4)],
		locs: [[[31, 69], [39, 69], [40, 75], [44, 77], [44, 80], [30, 80]], [[49, 69], [57, 69], [58, 75], [62, 77], [62, 80], [48, 80]]],
		straight: [roundRect(29, 76, 43, 80, 1.8), roundRect(45, 76, 59, 80, 1.8)],
		waves: [roundRect(29, 75, 43, 80, 2.4), roundRect(45, 75, 59, 80, 2.4)],
	};
	const legs = [box(32, 68, 40, 76), box(48, 68, 56, 76)];
	paper.push(at(body), at(strip), ...shoes[hair].map(at), ...legs.map(at));
	tint(s, at(body), CAPE);
	tint(s, at(strip), STRIP);
	const shoeTint: Record<Hair, string> = { coils: STRIP, locs: '#8a6a52', straight: '#a0704c', waves: RED };
	for (const shoe of shoes[hair]) tint(s, at(shoe), shoeTint[hair]);
	const trousers: Record<Hair, string> = { coils: '#6c6f86', locs: '#3f4a5c', straight: '#b5a58a', waves: BLUE };
	for (const leg of legs) tint(s, at(leg), trousers[hair]);

	return onAccent(s, () => {
		for (const leg of legs) loop(s, at(leg), 0.9);
		for (const shoe of shoes[hair]) loop(s, at(shoe), 1);
		if (hair === 'coils' || hair === 'waves')
			for (const x of [30, 46]) {
				draw(s, at([[x + 1, 78], [x + 12, 78]]), 0.5);
				for (let k = 0; k < 3; k++) draw(s, at([[x + 6 + k * 1.6, 75.6], [x + 7 + k * 1.6, 77]]), 0.4);
			}
		if (hair === 'straight') for (const x of [36, 52]) loop(s, at(ellipse(x, 77.6, 2.4, 1, 10)), 0.5);
		loop(s, at(body), 1.4);
		loop(s, at(strip), 0.9);
		for (let i = 0; i < 6; i++) draw(s, at([[38.5 + i * 2.2, 3], [38.2 + i * 2.2, 6.6]]), 0.3);
		loop(s, at(ellipse(44, 9.6, 1.4, 1.4, 10)), 0.7);
		for (let x = 22; x <= 68; x += 7) {
			const lean = (x - 44) * 0.08;
			draw(s, at([[x, x > 26 && x < 62 ? 16 : 24], [x + lean, 64]]), 0.35);
		}
		draw(s, at([[30, 34], [34, 40], [36, 62]]), 0.7);
		draw(s, at([[58, 34], [54, 40], [52, 62]]), 0.7);
		draw(s, at(arc(36, 60, 7, 3, 190, 340, 8)), 0.6);
		draw(s, at(arc(52, 60, 7, 3, 200, 350, 8)), 0.6);

	});
}

function capes(): string {
	const s = sheet(7301);
	const paper: P[][] = [];
	let marks = '';
	HAIRS.forEach((hair, row) => {
		marks += cape(s, hair, [0, row * 90], paper);
	});
	return finish(s, '0 0 100 360', paper, marks);
}

// What the guard took, on the cape's shoulders and lap: one frame per pass so far, 0 to 3, for each kind of hair.
function fallen(): string {
	const s = sheet(7351);
	let marks = '';
	HAIRS.forEach((hair, row) => {
		for (let cuts = 0; cuts < 4; cuts++) {
			const o: P = [cuts * 100, row * 90];
			const at = (pts: P[]) => move(pts, o);
			marks += onAccent(s, () => {
				// What the guard took: on the shoulders and lap, more after every pass.
				const fall = [...scatter([[22, 16], [66, 16], [72, 30], [62, 38], [26, 38], [16, 30]], 4.2, 61), ...scatter([[24, 46], [64, 46], [66, 64], [22, 64]], 5, 67)];
				const fallen = fall.filter((_, i) => (i * 7) % 12 < cuts * 4);
				for (const [x, y] of fallen) {
					if (hair === 'coils') loop(s, at(ellipse(x, y, 1.2, 1, 8)), 0.7);
					if (hair === 'straight') draw(s, at([[x, y], [x + 2.6, y + 1.4]]), 0.8);
					if (hair === 'waves') draw(s, at(arc(x, y, 1.8, 1.2, 180, 360, 6)), 0.8);
					if (hair === 'locs') draw(s, at([[x, y], [x + 1, y + 1.2]]), 0.8);
				}
			});
		}
	});
	return finish(s, '0 0 400 360', [], marks);
}

// The clippers, 18 x 36 each, standing up with their guard on, its number moulded on the front: one frame per guard, 1 to 4.
const DIGITS: Record<number, P[][]> = {
	1: [[[-0.8, -1.2], [0.4, -2], [0.4, 2]]],
	2: [[[-1.1, -1.2], [-0.2, -2], [1, -1.4], [0.8, -0.2], [-1.2, 2], [1.2, 2]]],
	3: [[[-1.1, -1.6], [0.6, -2], [1, -1], [-0.2, -0.1], [1.1, 0.8], [0.4, 2], [-1.2, 1.6]]],
	4: [[[0.5, 2], [0.5, -2], [-1.3, 0.8], [1.3, 0.8]]],
};

function clippers(): string {
	const s = sheet(7401);
	const paper: P[][] = [];
	let marks = '';
	for (let grade = 1; grade <= 4; grade++) {
		const o: P = [(grade - 1) * 18, 0];
		const at = (pts: P[]) => move(pts, o);
		const body: P[] = [[4, 12], [14, 12], [15, 20], [14.4, 33], [12, 35], [6, 35], [3.6, 33], [3, 20]];
		const blade = box(3.6, 9, 14.4, 12.5);
		const guard: P[] = [[2.4, 13.5], [2.6, 5], [5, 1.6], [13, 1.6], [15.4, 5], [15.6, 13.5]];
		paper.push(at(body), at(guard));
		tint(s, at(body), '#5b5650');
		tint(s, at(guard), YELLOW);
		marks += onAccent(s, () => {
			loop(s, at(guard), 1);
			for (let x = 4.4; x < 14; x += 1.5) draw(s, at([[x, 2.4], [x, 7]]), 0.4);
			loop(s, at(ellipse(9, 10, 3.2, 2.6, 14)), 0.5);
			for (const stroke of DIGITS[grade]!) draw(s, at(stroke.map(([x, y]): P => [9 + x * 1.15, 10 + y * 1.05])), 0.75);
		});
		marks += onAccent(s, () => {
			loop(s, at(body), 1.3);
			draw(s, at(blade.slice(0, 2)), 0.8);
		});
		marks += inColour(s, SILVER, () => {
			loop(s, at(roundRect(7.5, 17, 10.5, 23, 1.2)), 0.7);
			draw(s, at([[9, 26], [9, 31]]), 0.6);
			draw(s, at([[12.6, 15], [12.8, 31]]), 0.6);
		});
	}
	return finish(s, '0 0 72 36', paper, marks);
}

// The shop's corner, 100 x 190: the pole on its bracket (caps, glass, the red and blue spiral), a coat stand with a jacket on it, and the waiting chair with the paper left on it, over the same tiled floor.
function corner(): string {
	const s = sheet(7501);
	const paper: P[][] = [];
	tiles(s, 100, 0);

	const glass = box(14, 30, 28, 112);
	paper.push(glass);
	const clip = ([x, y]: P): P => [x, Math.min(112, Math.max(30, y))];
	for (let i = -2; i < 10; i++) tint(s, ([[14, 30 + i * 10], [28, 38 + i * 10], [28, 43 + i * 10], [14, 35 + i * 10]] as P[]).map(clip), i % 2 ? BLUE : RED);
	const poleInk = onAccent(s, () => {
		for (let i = -2; i < 10; i++) {
			draw(s, ([[14, 30 + i * 10], [28, 38 + i * 10]] as P[]).map(clip), 0.6);
			draw(s, ([[14, 35 + i * 10], [28, 43 + i * 10]] as P[]).map(clip), 0.6);
		}
	});
	const top = roundRect(11, 20, 31, 30, 3);
	const bottom = roundRect(11, 112, 31, 122, 3);
	const knob = ellipse(21, 18, 5, 3.4, 14);
	paper.push(top, bottom, knob);
	loop(s, glass, 1.4);
	loop(s, top, 1.4);
	loop(s, bottom, 1.4);
	loop(s, knob, 1.1);
	draw(s, [[0, 25], [11, 25]], 1.2);
	draw(s, [[0, 117], [11, 117]], 1.2);
	shade(s, box(24, 31, 27, 111), 0, 1.6);

	// The coat stand, a jacket on one hook.
	draw(s, [[60, 34], [60, 168]], 1.5);
	draw(s, [[62.5, 34], [62.5, 168]], 1.1);
	for (const [dx, dy] of [[-12, 4], [12, 4], [0, -8]] as P[]) draw(s, [[61, 30], [61 + dx * 0.5, 30 + dy * 0.6], [61 + dx, 30 + dy]], 1.1);
	loop(s, ellipse(61, 30, 2.6, 2.2, 10), 1);
	draw(s, [[46, 170], [61, 164], [76, 170]], 1.4);
	const jacket: P[] = [[66, 34], [76, 40], [80, 78], [76, 96], [66, 96], [62, 60]];
	paper.push(jacket);
	tint(s, jacket, '#8fc07a');
	const jacketInk = onAccent(s, () => {
		loop(s, jacket, 1.3);
		draw(s, [[70, 40], [70, 94]], 0.6);
		for (const y of [52, 64, 76]) dot(s, 72, y, 0.8);
		draw(s, [[66, 34], [70, 46], [74, 38]], 0.8);
	});

	// The waiting chair, the paper on it.
	const seat = box(70, 132, 98, 136);
	paper.push(seat, box(72, 108, 96, 132));
	loop(s, seat, 1.3);
	loop(s, box(72, 108, 96, 113), 1.1);
	for (const x of [74, 94]) draw(s, [[x, 113], [x, 132]], 1.1);
	for (const x of [72, 96]) draw(s, [[x, 136], [x + (x < 80 ? -1 : 1), 160]], 1.2);
	const news: P[] = [[76, 131], [90, 128], [93, 131.5], [79, 134]];
	paper.push(news);
	loop(s, news, 0.9);
	for (const k of [0, 1]) draw(s, [[79 + k, 131.2 - k * 0.8], [88 + k, 129.4 - k * 0.8]], 0.4);
	return finish(s, '0 0 100 190', paper, poleInk + jacketInk);
}

// Clippings falling from the blade, 20 x 16: short bits of every kind of hair.
function clippings(): string {
	const s = sheet(7601);
	for (const [x, y, k] of [[3, 3, 0], [8, 6, 1], [13, 2, 2], [17, 7, 0], [5, 10, 2], [11, 12, 1], [15, 13, 0], [9, 1, 1]] as const) {
		if (k === 0) draw(s, [[x, y], [x + 1.4, y + 1]], 0.7);
		if (k === 1) loop(s, ellipse(x, y, 0.8, 0.7, 7), 0.5);
		if (k === 2) draw(s, arc(x, y, 1.2, 0.8, 180, 360, 5), 0.6);
	}
	return finish(s, '0 0 20 16', []);
}

write('cp-barbershop-station', station());
write('cp-barbershop-heads', heads());
write('cp-barbershop-capes', capes());
write('cp-barbershop-fallen', fallen());
write('cp-barbershop-clippers', clippers());
write('cp-barbershop-corner', corner());
write('cp-barbershop-clippings', clippings());
