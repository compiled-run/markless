// Snakes and ladders for Links "your function can change the page": a 4 x 4 board with two ladders and two snakes, the counter, the die (six faces and two tumbling frames) and the winner's rosette.
// Run from website/: node --experimental-strip-types scripts/example-art/links-navigate-r6-snakes.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, finish, onAccent } from './computed-chain-kit.ts';

const WOOD = '#e3b883';

const CREAM = '#fbf6ea';

// The board: 4 x 4 squares of 45 from (10, 8). Square 1 is bottom left; rows run right, then back left.
const CELL = 45;
const X0 = 10;
const Y0 = 8;
const colOf = (square: number) => {
	const row = Math.floor((square - 1) / 4);
	const step = (square - 1) % 4;
	return row % 2 ? 3 - step : step;
};
const rowOf = (square: number) => Math.floor((square - 1) / 4);
const centre = (square: number): P => [X0 + CELL * colOf(square) + CELL / 2, Y0 + CELL * (3 - rowOf(square)) + CELL / 2];

// Digits as pen strokes in a 6 x 10 box.
const DIGITS: Record<string, P[][]> = {
	'0': [ellipse(3, 5, 2.8, 5, 18).concat([[5.8, 5]])],
	'1': [[[3.6, 0], [3.4, 10]]],
	'2': [[[0.4, 2.6], [1.6, 0.4], [4, 0.2], [5.4, 2], [4.8, 4.4], [0.4, 10], [5.8, 10]]],
	'3': [[[0.4, 1], [2.8, 0], [5, 1.2], [4.8, 3.6], [2.4, 4.8], [5, 5.8], [5.6, 8.2], [3.4, 10], [0.3, 9]]],
	'4': [[[4.2, 10], [4.2, 0], [0, 7], [6, 7]]],
	'5': [[[5.4, 0], [1, 0], [0.6, 4.6], [3.2, 3.8], [5.4, 5.4], [5.4, 8.2], [3.4, 10], [0.4, 9.2]]],
	'6': [[[5, 0.4], [3, 1], [1.4, 3.2], [0.8, 7]], ellipse(3, 7.4, 2.3, 2.6, 14).concat([[5.3, 7.4]])],
	'7': [[[0, 0.2], [6, 0], [2.4, 10]]],
	'8': [[[3, 4.8], [1, 3.6], [1, 1.2], [3, 0], [5, 1.2], [5, 3.6], [3, 4.8], [0.6, 6.6], [0.8, 9], [3, 10], [5.2, 9], [5.4, 6.6], [3, 4.8]]],
	'9': [[[5.2, 3.6], [3.8, 5], [1.4, 4.6], [0.6, 2.4], [2, 0.2], [4.6, 0.4], [5.4, 3], [5, 6.6], [3.6, 10]]],
};

function number(s: Sheet, value: number, x: number, y: number, size: number) {
	const k = size / 10;
	[...String(value)].forEach((digit, i) => {
		for (const stroke of DIGITS[digit] ?? []) draw(s, stroke.map(([dx, dy]): P => [x + i * 7.6 * k + dx * k, y + dy * k]), 0.9);
	});
}

// An exact fill under a wash, so dark ink at the shape's edge never sits on the dark page.
const fill = (s: Sheet, poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(poly, true)}"/>`);
const solid = (s: Sheet, poly: P[], colour: string) => {
	fill(s, poly, colour);
	dab(s, poly, colour);
};

const along = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function ladder(s: Sheet, foot: P, top: P): string {
	const [dx, dy] = [top[0] - foot[0], top[1] - foot[1]];
	const len = Math.hypot(dx, dy);
	const [nx, ny] = [-dy / len, dx / len];
	const rail = (side: number, w: number): P[] => {
		const o = side * 7.5;
		const a: P = [foot[0] + nx * o, foot[1] + ny * o];
		const b: P = [top[0] + nx * o, top[1] + ny * o];
		return [[a[0] - nx * w, a[1] - ny * w], [b[0] - nx * w, b[1] - ny * w], [b[0] + nx * w, b[1] + ny * w], [a[0] + nx * w, a[1] + ny * w]];
	};
	const rails = [rail(-1, 1.8), rail(1, 1.8)];
	const rungs: P[][] = [];
	for (let t = 0.1; t < 0.95; t += 0.14) {
		const m = along(foot, top, t);
		rungs.push([[m[0] - nx * 7, m[1] - ny * 7 - 1.2], [m[0] + nx * 7, m[1] + ny * 7 - 1.2], [m[0] + nx * 7, m[1] + ny * 7 + 1.2], [m[0] - nx * 7, m[1] - ny * 7 + 1.2]]);
	}
	for (const rung of rungs) solid(s, rung, WOOD);
	for (const r of rails) solid(s, r, WOOD);
	return onAccent(s, () => {
		for (const rung of rungs) loop(s, rung, 0.8);
		for (const r of rails) loop(s, r, 1.1);
		for (const r of rails) shade(s, [r[0]!, r[1]!, along(r[1]!, r[2]!, 0.5), along(r[0]!, r[3]!, 0.5)], -0.9, 1.2);
	});
}

// A snake from its head down to its tail: a body that waves either side of the line, thinning to the tail, banded across its back, its head pointing up the board with the tongue out.
function snake(s: Sheet, head: P, tail: P, waves: number): string {
	const [dx, dy] = [tail[0] - head[0], tail[1] - head[1]];
	const len = Math.hypot(dx, dy);
	const [nx, ny] = [-dy / len, dx / len];
	const steps = 60;
	const spine: P[] = [];
	for (let i = 0; i <= steps; i++) {
		const t = i / steps;
		const swing = Math.sin(t * Math.PI * waves) * 6 * Math.min(1, t * 5);
		spine.push([head[0] + dx * t + nx * swing, head[1] + dy * t + ny * swing]);
	}
	const width = (t: number) => 5.6 * (1 - t * 0.8);
	const across = (i: number, w: number): [P, P] => {
		const p = spine[i]!;
		const q = spine[Math.min(i + 1, steps)]!;
		const o = spine[Math.max(i - 1, 0)]!;
		const [tx, ty] = [q[0] - o[0], q[1] - o[1]];
		const l = Math.hypot(tx, ty) || 1;
		return [[p[0] - (ty / l) * w, p[1] + (tx / l) * w], [p[0] + (ty / l) * w, p[1] - (tx / l) * w]];
	};
	const left: P[] = [];
	const right: P[] = [];
	for (let i = 0; i <= steps; i++) {
		const [a, b] = across(i, width(i / steps));
		left.push(a);
		right.push(b);
	}
	const body: P[] = [...left, ...right.reverse()];
	solid(s, body, GREEN);
	const bands: P[][] = [];
	for (let i = 7; i < steps - 6; i += 6) {
		const [a, b] = across(i, width(i / steps) - 0.4);
		const [c, d] = across(i + 2, width((i + 2) / steps) - 0.4);
		bands.push([a, b, d, c]);
	}
	for (const band of bands) fill(s, band, '#5f8f4e');
	const skull: P[] = [...arc(head[0], head[1] - 2, 7.4, 9, 180, 360, 14), ...arc(head[0], head[1] - 2, 6.4, 6, 0, 180, 10)];
	solid(s, skull, GREEN);
	const tongue = `<path fill="none" stroke="${RED}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" d="M${head[0]},${head[1] - 10.5}L${head[0] + 0.5},${head[1] - 16}L${head[0] - 1.6},${head[1] - 19}M${head[0] + 0.5},${head[1] - 16}L${head[0] + 2.8},${head[1] - 18.6}"/>`;
	return tongue + onAccent(s, () => {
		loop(s, body, 1.3);
		for (const band of bands) draw(s, [band[0]!, band[1]!], 0.6);
		loop(s, skull, 1.4);
		for (const side of [-1, 1]) {
			loop(s, ellipse(head[0] + side * 3.6, head[1] - 4, 2.3, 2.6, 12), 0.8);
			dot(s, head[0] + side * 3.6, head[1] - 4.4, 1.1);
		}
		dot(s, head[0] - 1.6, head[1] - 9, 0.45);
		dot(s, head[0] + 1.6, head[1] - 9, 0.45);
	});
}

const SQUARE_STYLE = '<style>.c{fill:#f3e3bd}.c2{fill:#e8eedb}@media(prefers-color-scheme:dark){.c{fill:#3b3428}.c2{fill:#2f3429}}</style>';

function board(): string {
	const s = sheet(31601);
	const marks: string[] = [];
	const warm: P[][] = [];
	const cool: P[][] = [];
	for (let square = 1; square <= 16; square++) {
		const [cx, cy] = centre(square);
		const box = roundRect(cx - CELL / 2 + 0.6, cy - CELL / 2 + 0.6, cx + CELL / 2 - 0.6, cy + CELL / 2 - 0.6, 1.5, 2);
		(square % 2 ? warm : cool).push(box);
	}
	// The grid and its frame, with a shadow on the board's right and lower edge.
	const frame = roundRect(X0, Y0, X0 + CELL * 4, Y0 + CELL * 4, 3, 3);
	shade(s, [[X0 + 4, Y0 + CELL * 4], [X0 + CELL * 4, Y0 + CELL * 4], [X0 + CELL * 4, Y0 + 4], [X0 + CELL * 4 + 3, Y0 + 7], [X0 + CELL * 4 + 3, Y0 + CELL * 4 + 3], [X0 + 7, Y0 + CELL * 4 + 3]], -0.9, 1.6);
	loop(s, frame, 2);
	for (let i = 1; i < 4; i++) {
		draw(s, [[X0 + CELL * i, Y0 + 1], [X0 + CELL * i, Y0 + CELL * 4 - 1]], 1);
		draw(s, [[X0 + 1, Y0 + CELL * i], [X0 + CELL * 4 - 1, Y0 + CELL * i]], 1);
	}
	for (let square = 1; square <= 16; square++) {
		const [cx, cy] = centre(square);
		number(s, square, cx - CELL / 2 + 3, cy - CELL / 2 + 3, 7.5);
	}
	// The finish: a pennant on square 16.
	const [fx, fy] = centre(16);
	loop(s, [[fx + 15.2, fy - 13], [fx + 16.8, fy - 13], [fx + 16.8, fy + 14], [fx + 15.2, fy + 14]], 0.8);
	const pennant: P[] = [[fx + 16.5, fy - 13], [fx + 6, fy - 8.5], [fx + 16.5, fy - 4]];
	solid(s, pennant, YELLOW);
	marks.push(onAccent(s, () => loop(s, pennant, 1)));
	loop(s, ellipse(fx + 16, fy + 14.5, 3.5, 1.2, 10), 0.7);
	// The start: an arrow into square 1.
	const [sx, sy] = centre(1);
	draw(s, [[sx - 14, sy + 14], [sx - 3, sy + 14]], 1.1);
	draw(s, [[sx - 6, sy + 11], [sx - 3, sy + 14], [sx - 6, sy + 17]], 1.1);

	// Ladders 2 to 10 and 5 to 13, snakes 9 to 1 and 14 to 3.
	const nudge = (p: P, x: number, y: number): P => [p[0] + x, p[1] + y];
	marks.push(ladder(s, nudge(centre(2), 3, 8), nudge(centre(10), 3, -6)));
	marks.push(ladder(s, nudge(centre(5), 3, 8), nudge(centre(13), 3, -6)));
	marks.push(snake(s, nudge(centre(14), 4, -2), nudge(centre(3), 4, 12), 3));
	marks.push(snake(s, nudge(centre(9), 4, -2), nudge(centre(1), 4, 8), 2));

	const squares = `<path class="c" d="${warm.map((pts) => pathOf(pts, true)).join('')}"/><path class="c2" d="${cool.map((pts) => pathOf(pts, true)).join('')}"/>`;
	return finish(s, '0 0 200 192', [], marks.join('')).replace('</style>', `</style>${SQUARE_STYLE}${squares}`);
}

// The counter: a pawn 26 x 34, its foot at (13, 31).
function counter(): string {
	const s = sheet(31651);
	const base = ellipse(13, 28.5, 10, 3.6, 22);
	const body: P[] = [[5.5, 28], [8.5, 17], [10, 13], [16, 13], [17.5, 17], [20.5, 28]];
	const head = ellipse(13, 9.5, 5.6, 5.6, 20);
	const collar = ellipse(13, 13.2, 5, 1.6, 14);
	const shadow = ellipse(14.5, 31, 11, 2.6, 18);
	shade(s, shadow, -0.2, 1.1);
	solid(s, base, BLUE);
	solid(s, body, BLUE);
	solid(s, head, BLUE);
	const ink = onAccent(s, () => {
		loop(s, base, 1.3);
		loop(s, body, 1.3);
		loop(s, collar, 1);
		loop(s, head, 1.3);
		shade(s, [[16, 14], [17.5, 17], [20.5, 28], [15.5, 28.5]], -0.9, 1.3);
		draw(s, arc(14.5, 9.5, 3.4, 3.4, -20, 80, 6), 0.7);
	});
	const shine = ellipse(11, 7.6, 1.4, 1.8, 10);
	dab(s, shine, CREAM);
	return finish(s, '0 0 26 34', [], ink);
}

// A die face down from above, its front edge showing: pips for one to six, then two tumbling frames on its corner.
const PIPS: Record<number, P[]> = {
	1: [[0, 0]],
	2: [[-1, -1], [1, 1]],
	3: [[-1, -1], [0, 0], [1, 1]],
	4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
	5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
	6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

function die(): string {
	const s = sheet(31701);
	const marks: string[] = [];
	for (let frame = 0; frame < 8; frame++) {
		const ox = frame * 40;
		if (frame < 6) {
			// Seen from above and in front: the top face is the throw, the front face one beside it.
			const up = frame + 1;
			const side = [3, 1, 2, 5, 3, 4][frame] ?? 1;
			const top: P[] = [[ox + 6, 6], [ox + 34, 6], [ox + 34, 25], [ox + 6, 25]];
			const front: P[] = [[ox + 6, 25], [ox + 34, 25], [ox + 33, 35], [ox + 7, 35]];
			shade(s, ellipse(ox + 21, 36.6, 16, 2.4, 18), -0.2, 1.1);
			solid(s, front, '#e48aa9');
			solid(s, top, PINK);
			marks.push(onAccent(s, () => {
				loop(s, roundRect(ox + 6, 6, ox + 34, 25, 3, 3), 1.4);
				loop(s, front, 1.3);
				for (const [px, py] of PIPS[up] ?? []) dot(s, ox + 20 + px * 7.5, 15.5 + py * 5.4, 2);
				for (const [px, py] of PIPS[side] ?? []) dot(s, ox + 20 + px * 7, 30 + py * 2.6, 1.05);
			}));
		} else {
			// Up on a corner, mid-roll: two faces showing.
			const tilt = frame === 6 ? 1 : -1;
			const c: P = [ox + 20, 18];
			const a = (deg: number, r: number): P => [c[0] + Math.cos(((deg + tilt * 12) * Math.PI) / 180) * r, c[1] + Math.sin(((deg + tilt * 12) * Math.PI) / 180) * r];
			const faceA: P[] = [a(-90, 15), a(-20, 14), a(40, 12), a(150, 13)];
			const faceB: P[] = [a(40, 12), a(100, 15), a(150, 13)];
			shade(s, ellipse(ox + 21, 36.4, 11, 2.2, 18), -0.2, 1.1);
			solid(s, faceA, PINK);
			solid(s, faceB, '#e48aa9');
			marks.push(onAccent(s, () => {
				loop(s, faceA, 1.4);
				loop(s, faceB, 1.3);
				const mid: P = [(faceA[0]![0] + faceA[2]![0]) / 2, (faceA[0]![1] + faceA[2]![1]) / 2];
				for (const [px, py] of frame === 6 ? [[-1, -1], [0, 0], [1, 1]] : [[-1, 0], [1, 0]]) dot(s, mid[0] + px * 4.5, mid[1] + py * 4.5, 1.7);
				const mb: P = [(faceB[0]![0] + faceB[1]![0] + faceB[2]![0]) / 3, (faceB[0]![1] + faceB[1]![1] + faceB[2]![1]) / 3];
				dot(s, mb[0], mb[1], 1.5);
			}));
			for (const [x, y] of [[ox + 3, 30], [ox + 5, 26]] as P[]) draw(s, [[x, y], [x + 4, y + 0.6]], 0.6);
		}
	}
	return finish(s, '0 0 320 40', [], marks.join(''));
}

// The rosette the winner gets, 70 x 40, a ribbon either side and room in the middle for "Play again".
function rosette(): string {
	const s = sheet(31751);
	const tag = roundRect(4, 8, 66, 32, 6, 4);
	const tails: P[][] = [[[10, 28], [6, 39], [11, 36], [14, 39], [16, 30]], [[54, 30], [56, 39], [59, 36], [64, 39], [60, 28]]];
	for (const tail of tails) solid(s, tail, RED);
	solid(s, tag, YELLOW);
	const ink = onAccent(s, () => {
		for (const tail of tails) loop(s, tail, 1);
		loop(s, tag, 1.5);
		loop(s, roundRect(7, 11, 63, 29, 4.5, 4), 0.7);
	});
	return finish(s, '0 0 70 40', [], ink);
}

write('links-snl-board', board());
write('links-snl-counter', counter());
write('links-snl-die', die());
write('links-snl-rosette', rosette());
