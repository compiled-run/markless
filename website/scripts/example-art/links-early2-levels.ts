// The level map for the Links "the next page is usually there before the click" round: a sweet world with a winding path of level nodes, a daily prize wheel, and each level's board of sweets.
import { PINK, YELLOW, arc, dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, finish, onAccent } from './computed-chain-kit.ts';

const W = 400;
const H = 260;
const MINT = '#a8dcc4';
const LILAC = '#c9b2e6';
const CREAM = '#fbf6ea';
const RED = '#e88a8a';
const CARAMEL = '#e7b98a';

// Where the five level nodes sit on the map, and the wheel's centre: the page places its links on the same spots.
export const NODES: P[] = [[62, 206], [138, 176], [104, 120], [178, 82], [256, 110]];
const WHEEL: P = [334, 150];

const BIG_DARK = '<style>@media(prefers-color-scheme:dark){.bw{display:none}}</style>';
function bigWash(s: Sheet, poly: P[], colour: string) {
	const start = s.wash.length;
	dab(s, poly, colour);
	s.wash = s.wash.slice(0, start) + s.wash.slice(start).replace('<path ', '<path class="bw" ');
}
const withBig = (drawing: string) => drawing.replace(/(<svg[^>]*>)/, `$1${BIG_DARK}`);

function smooth(pts: P[], steps = 8): P[] {
	const out: P[] = [];
	for (let i = 0; i < pts.length - 1; i++) {
		const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)]!, pts[i]!, pts[i + 1]!, pts[Math.min(pts.length - 1, i + 2)]!];
		for (let k = 0; k < steps; k++) {
			const t = k / steps;
			const c = (a: number, b: number, cc: number, d: number) =>
				0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t * t + (-a + 3 * b - 3 * cc + d) * t * t * t);
			out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
		}
	}
	out.push(pts.at(-1)!);
	return out;
}

// Offsets a polyline sideways by `by`.
function offset(pts: P[], by: number): P[] {
	return pts.map((p, i) => {
		const a = pts[Math.max(0, i - 1)]!;
		const b = pts[Math.min(pts.length - 1, i + 1)]!;
		const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		return [p[0] - ((b[1] - a[1]) / len) * by, p[1] + ((b[0] - a[0]) / len) * by];
	});
}

function lollipop(s: Sheet, x: number, base: number, r: number, colour: string): string {
	const head = ellipse(x, base - r * 2.6, r, r, 18);
	dab(s, head, colour);
	draw(s, [[x, base - r * 1.6], [x + 0.4, base]], 1.2);
	return onAccent(s, () => {
		loop(s, head, 1.2);
		draw(s, arc(x, base - r * 2.6, r * 0.55, r * 0.55, 0, 300, 10), 0.8);
	});
}

function cane(s: Sheet, x: number, base: number, h: number): string {
	const body: P[] = [[x - 2, base], [x - 2, base - h], ...arc(x + 4, base - h, 6, 6, 180, 360, 8), [x + 10, base - h + 4], [x + 6, base - h + 4], ...arc(x + 4, base - h, 2, 2, 0, -180, 6), [x + 2, base]];
	dab(s, body, CREAM);
	return onAccent(s, () => {
		loop(s, body, 1.1);
		for (let y = base - 4; y > base - h; y -= 6) {
			const stripe: P[] = [[x - 2, y], [x + 2, y - 3], [x + 2, y - 1], [x - 2, y + 2]];
			dab(s, stripe, RED);
		}
	});
}

function cloud(s: Sheet, cx: number, cy: number, w: number) {
	const pts: P[] = [];
	for (let i = 0; i <= 3; i++) {
		const x = cx - w / 2 + (w * i) / 3;
		const r = (w / 3) * (i === 0 || i === 3 ? 0.45 : 0.62);
		pts.push(...arc(x, cy - (i === 0 || i === 3 ? 0 : r * 0.35), r, r * 0.8, 180, 360, 6));
	}
	draw(s, pts, 1);
	draw(s, [[cx - w / 2 - 3, cy + 0.5], [cx + w / 2 + 3, cy]], 0.9);
}

function map(): string {
	const s = sheet(8101);
	let marks = '';
	cloud(s, 120, 40, 30);
	cloud(s, 230, 26, 40);
	cloud(s, 360, 52, 28);

	// Rolling hills behind, then the meadow the path winds across.
	const back: P[] = smooth([[0, 74], [50, 58], [110, 70], [170, 50], [240, 66], [300, 48], [360, 62], [400, 54]]);
	draw(s, back, 1.3);
	bigWash(s, [...back, [400, 90], [0, 90]], MINT);
	shade(s, [[300, 48], [360, 62], [400, 54], [400, 80], [300, 80]], -0.9, 3);
	bigWash(s, [[0, 90], [400, 90], [400, 260], [0, 260]], '#e4f2d8');

	// The path: a cream ribbon through every node, dashed down its middle.
	const middle = smooth([[18, 250], [40, 226], ...NODES.slice(0, 1), [100, 196], NODES[1]!, [150, 150], NODES[2]!, [118, 96], [150, 86], NODES[3]!, [214, 76], [244, 90], NODES[4]!]);
	const left = offset(middle, 9);
	const right = offset(middle, -9);
	const ribbon = [...left, ...right.reverse()];
	dab(s, ribbon, CREAM);
	marks += onAccent(s, () => {
		draw(s, left, 1.3);
		draw(s, right, 1.3);
		for (let i = 4; i < middle.length - 3; i += 6) draw(s, [middle[i]!, middle[i + 2]!], 0.8);
	});

	// Lollipop trees, candy canes and a gumdrop hill.
	for (const [x, b, r, c] of [[28, 150, 9, PINK], [214, 170, 10, YELLOW], [20, 96, 7, BLUE], [236, 222, 8, PINK]] as const) marks += lollipop(s, x, b, r, c);
	for (const [x, b, h] of [[176, 238, 26], [292, 60, 20], [58, 104, 18]] as const) marks += cane(s, x, b, h);
	for (const [x, y, r, c] of [[196, 236, 12, GREEN], [210, 240, 9, RED], [94, 246, 11, LILAC], [262, 246, 8, YELLOW]] as const) {
		const drop: P[] = [...arc(x, y, r, r * 0.9, 180, 360, 12), [x + r, y + r * 0.35], [x - r, y + r * 0.35]];
		dab(s, drop, c);
		marks += onAccent(s, () => {
			loop(s, drop, 1.2);
			draw(s, arc(x - r * 0.3, y - r * 0.3, r * 0.3, r * 0.2, 200, 300, 4), 0.8);
		});
	}
	for (const [x, y] of [[80, 160], [196, 200], [260, 200], [40, 186], [140, 220], [300, 90]] as P[])
		for (const [dx, dy] of [[-2, -5], [0, -7], [2.5, -4.5]]) draw(s, [[x, y], [x + dx, y + dy]], 0.8);

	// The ground under the wheel's stand.
	shade(s, [[WHEEL[0] - 30, 232], [WHEEL[0] + 30, 232], [WHEEL[0] + 26, 240], [WHEEL[0] - 26, 240]], 0.5, 2.2);
	return withBig(finish(s, `0 0 ${W} ${H}`, [], marks));
}

// A level's node: a round candy button, 40 x 40; `fresh` is the yellow one not yet played.
function node(fresh: boolean): string {
	const s = sheet(fresh ? 8221 : 8201);
	const body = ellipse(20, 20, 16, 15, 28);
	const rim = ellipse(20, 23, 16, 15, 28);
	dab(s, rim, fresh ? '#d9a93a' : '#d97a9a');
	dab(s, body, fresh ? YELLOW : PINK);
	const marks = onAccent(s, () => {
		loop(s, rim, 1.4);
		loop(s, body, 1.4);
		draw(s, arc(20, 20, 11, 10, 200, 260, 6), 1);
		shade(s, [[30, 12], [36, 20], [34, 30], [26, 34], [30, 24]], -0.9, 1.6);
	});
	return finish(s, '0 0 40 40', [rim, body], marks);
}

function star(on: boolean): string {
	const s = sheet(on ? 8241 : 8251);
	const pts: P[] = Array.from({ length: 10 }, (_, i) => {
		const a = (-90 + i * 36) * (Math.PI / 180);
		const r = i % 2 ? 4.2 : 9.5;
		return [12 + Math.cos(a) * r, 12 + Math.sin(a) * r];
	});
	if (!on) {
		loop(s, pts, 1.1);
		return finish(s, '0 0 24 24', []);
	}
	dab(s, pts, YELLOW);
	const marks = onAccent(s, () => loop(s, pts, 1.2));
	return finish(s, '0 0 24 24', [pts], marks);
}

// The ready flag that pops up on a node once its page has arrived, 40 x 36: the cloth from x 6 to 38, y 2 to 18.
function flag(): string {
	const s = sheet(8261);
	const cloth: P[] = [[6, 2], [38, 3], [32, 10], [38, 18], [6, 18]];
	dab(s, cloth, GREEN);
	const marks = onAccent(s, () => loop(s, cloth, 1.2));
	draw(s, [[4.5, 1], [5, 35]], 1.3);
	return finish(s, '0 0 40 36', [cloth], marks);
}

// The daily prize wheel, 100 x 100, eight slices with a prize drawn on each; it turns, its stand does not.
const SLICES = [PINK, YELLOW, MINT, LILAC, PINK, YELLOW, MINT, LILAC];
function wheel(): string {
	const s = sheet(8301);
	const c: P = [50, 50];
	const slices = SLICES.map((colour, i) => {
		const slice: P[] = [c, ...arc(50, 50, 44, 44, -90 - 22.5 + i * 45, -90 + 22.5 + i * 45, 8)];
		dab(s, slice, colour);
		return slice;
	});
	const marks = onAccent(s, () => {
		loop(s, ellipse(50, 50, 46, 46, 40), 1.8);
		loop(s, ellipse(50, 50, 44, 44, 40), 0.9);
		for (let i = 0; i < 8; i++) {
			const a = (-90 - 22.5 + i * 45) * (Math.PI / 180);
			draw(s, [c, [50 + Math.cos(a) * 44, 50 + Math.sin(a) * 44]], 1);
			const m = (-90 + i * 45) * (Math.PI / 180);
			const [x, y] = [50 + Math.cos(m) * 30, 50 + Math.sin(m) * 30];
			if (i % 4 === 0) loop(s, Array.from({ length: 10 }, (_, k): P => {
				const t = (-90 + k * 36) * (Math.PI / 180);
				const r = k % 2 ? 2.6 : 6;
				return [x + Math.cos(t) * r, y + Math.sin(t) * r];
			}), 0.9);
			else if (i % 4 === 1) { loop(s, ellipse(x, y, 5, 5, 14), 0.9); draw(s, [[x, y - 2.5], [x, y + 2.5]], 0.8); }
			else if (i % 4 === 2) loop(s, [[x, y + 5], [x - 5, y - 1], [x - 2.5, y - 4.5], [x, y - 2], [x + 2.5, y - 4.5], [x + 5, y - 1]], 0.9);
			else loop(s, [[x - 5, y - 2], [x - 2, y - 5], [x + 2, y - 5], [x + 5, y - 2], [x, y + 5]], 0.9);
		}
		for (let i = 0; i < 16; i++) {
			const a = (i * 22.5) * (Math.PI / 180);
			loop(s, ellipse(50 + Math.cos(a) * 45, 50 + Math.sin(a) * 45, 1.1, 1.1, 6), 0.6);
		}
		loop(s, ellipse(50, 50, 6, 6, 14), 1.4);
	});
	const hub = ellipse(50, 50, 6, 6, 14);
	dab(s, hub, CREAM);
	return finish(s, '0 0 100 100', [ellipse(50, 50, 46, 46, 40), ...slices], marks);
}

// The wheel's stand and pointer, 100 x 150, the wheel's centre at (50, 50).
function stand(): string {
	const s = sheet(8321);
	const pointer: P[] = [[44, 0], [56, 0], [50, 14]];
	dab(s, pointer, RED);
	const legs: P[][] = [[[47, 94], [53, 94], [62, 138], [56, 138]], [[53, 94], [47, 94], [38, 138], [44, 138]]];
	for (const leg of legs) dab(s, leg, CARAMEL);
	const marks = onAccent(s, () => {
		loop(s, pointer, 1.3);
		for (const leg of legs) loop(s, leg, 1.2);
	});
	draw(s, [[28, 140], [72, 140]], 1.5);
	return finish(s, '0 0 100 150', [pointer, ...legs], marks);
}

// A sweet for the board, 24 x 24: a drop, a wrapped sweet, a gem, a jelly and a swirl.
export const SWEETS = 5;
function sweet(kind: number): string {
	const s = sheet(8400 + kind * 11);
	let shape: P[];
	let extra = () => {};
	if (kind === 0) {
		shape = [...arc(12, 13, 8, 8, 0, 180, 12), [4, 13], [12, 2], [20, 13]];
		extra = () => draw(s, arc(9, 14, 3, 3, 160, 250, 5), 0.9);
	} else if (kind === 1) {
		shape = ellipse(12, 12, 6.5, 6, 16);
		const tails: P[][] = [[[5.5, 12], [1, 7], [2, 12], [1, 17]], [[18.5, 12], [23, 7], [22, 12], [23, 17]]];
		for (const tail of tails) dab(s, tail, YELLOW);
		extra = () => { for (const tail of tails) loop(s, tail, 1); draw(s, [[9, 8], [11, 16]], 0.7); draw(s, [[13, 8], [15, 16]], 0.7); };
	} else if (kind === 2) {
		shape = [[12, 3], [20, 9], [17, 20], [7, 20], [4, 9]];
		extra = () => { draw(s, [[4, 9], [20, 9]], 0.8); draw(s, [[9, 9], [12, 3], [15, 9], [12, 20], [9, 9]], 0.7); };
	} else if (kind === 3) {
		shape = [...arc(12, 12, 8, 8, 180, 360, 12), [20, 19], [4, 19]];
		extra = () => { draw(s, arc(12, 12, 4.5, 4.5, 200, 260, 5), 0.8); for (const x of [6, 10, 14, 18]) draw(s, [[x, 19], [x + 0.5, 20.5]], 0.6); };
	} else {
		shape = ellipse(12, 12, 8.5, 8.5, 20);
		extra = () => draw(s, Array.from({ length: 22 }, (_, i): P => [12 + Math.cos(i * 0.6) * i * 0.34, 12 + Math.sin(i * 0.6) * i * 0.34]), 0.9);
	}
	dab(s, shape, [RED, YELLOW, BLUE, GREEN, LILAC][kind]!);
	const marks = onAccent(s, () => {
		loop(s, shape, 1.3);
		extra();
	});
	return finish(s, '0 0 24 24', [shape], marks);
}

// A level's scene, 400 x 260: a sweet shop counter with the board's frame at x 110 to 290, y 56 to 236, six cells a side.
export const BOARD = { x: 110, y: 56, size: 180, cells: 6 };
function counter(board: boolean): string {
	const s = sheet(8501);
	let marks = '';
	cloud(s, 40, 30, 30);
	cloud(s, 370, 40, 30);
	// Awning stripes across the top.
	for (let i = 0; i < 10; i++) {
		const x0 = i * 40;
		const stripe: P[] = [[x0, 0], [x0 + 40, 0], [x0 + 40, 16], ...arc(x0 + 20, 16, 20, 7, 0, 180, 8)];
		if (i % 2 === 0) dab(s, stripe, PINK);
		marks += onAccent(s, () => draw(s, arc(x0 + 20, 16, 20, 7, 0, 180, 8), 1.1));
	}
	draw(s, [[0, 16], [400, 16]], 1.3);
	const { x, y, size, cells } = BOARD;
	const frame = roundRect(x - 10, y - 10, x + size + 10, y + size + 10, 8);
	if (board) {
		// The board's frame and its grid.
		const inner = roundRect(x, y, x + size, y + size, 4);
		dab(s, frame, CARAMEL);
		dab(s, inner, CREAM);
		marks += onAccent(s, () => {
			loop(s, frame, 1.7);
			loop(s, inner, 1.3);
			const step = size / cells;
			for (let i = 1; i < cells; i++) {
				draw(s, [[x + i * step, y + 2], [x + i * step, y + size - 2]], 0.5);
				draw(s, [[x + 2, y + i * step], [x + size - 2, y + i * step]], 0.5);
			}
			shade(s, [[x + size + 2, y - 8], [x + size + 9, y - 3], [x + size + 9, y + size + 6], [x + size + 2, y + size + 9]], -0.9, 1.8);
		});
	}
	// Jars of sweets on the shelves each side.
	for (const [jx, jy, c] of [[30, 120, PINK], [64, 120, YELLOW], [336, 120, MINT], [370, 120, LILAC], [44, 200, BLUE], [356, 200, PINK]] as const) {
		const jar = roundRect(jx - 12, jy - 26, jx + 12, jy, 4);
		const lid = roundRect(jx - 9, jy - 31, jx + 9, jy - 26, 1.5);
		const fill = roundRect(jx - 10, jy - 16, jx + 10, jy - 2, 3);
		dab(s, fill, c);
		dab(s, lid, CARAMEL);
		marks += onAccent(s, () => {
			loop(s, lid, 1.1);
			for (const [dx, dy] of [[-5, -8], [2, -10], [6, -5], [-2, -4]] as P[]) loop(s, ellipse(jx + dx, jy + dy, 2.6, 2.6, 8), 0.7);
		});
		loop(s, jar, 1.3);
		draw(s, [[jx - 8, jy - 22], [jx - 8, jy - 18]], 0.7);
	}
	for (const yy of [122, 202]) {
		draw(s, [[6, yy], [94, yy]], 1.5);
		draw(s, [[306, yy], [394, yy]], 1.5);
	}
	draw(s, [[0, 250], [400, 250]], 1.6);
	shade(s, [[0, 251], [400, 251], [400, 260], [0, 260]], 0.6, 4);
	return finish(s, `0 0 ${W} ${H}`, board ? [frame] : [], marks);
}

// The level's ribbon banner, 160 x 34.
function banner(): string {
	const s = sheet(8601);
	const body: P[] = [[16, 4], [144, 4], [144, 26], [16, 26]];
	const tails: P[][] = [[[16, 10], [2, 10], [8, 18], [2, 28], [16, 28]], [[144, 10], [158, 10], [152, 18], [158, 28], [144, 28]]];
	for (const tail of tails) dab(s, tail, '#d97a9a');
	dab(s, body, PINK);
	const marks = onAccent(s, () => {
		for (const tail of tails) loop(s, tail, 1.2);
		loop(s, body, 1.4);
	});
	return finish(s, '0 0 160 34', [body, ...tails], marks);
}

// A round game button, 48 x 30, for "Map".
function pill(): string {
	const s = sheet(8621);
	const rim = roundRect(3, 6, 45, 28, 10);
	const face = roundRect(3, 3, 45, 25, 10);
	dab(s, rim, '#5f9fca');
	dab(s, face, BLUE);
	const marks = onAccent(s, () => {
		loop(s, rim, 1.3);
		loop(s, face, 1.3);
		draw(s, arc(14, 10, 6, 3, 190, 260, 4), 0.9);
	});
	return finish(s, '0 0 48 30', [rim, face], marks);
}

write('links-early2-levels-map', map());
write('links-early2-levels-node', node(false));
write('links-early2-levels-node-new', node(true));
write('links-early2-levels-star', star(true));
write('links-early2-levels-star-empty', star(false));
write('links-early2-levels-flag', flag());
write('links-early2-levels-wheel', wheel());
write('links-early2-levels-stand', stand());
for (let kind = 0; kind < SWEETS; kind++) write(`links-early2-levels-sweet-${kind}`, sweet(kind));
write('links-early2-levels-counter', counter(true));
write('links-early2-levels-counter-bare', counter(false));
write('links-early2-levels-banner', banner());
write('links-early2-levels-pill', pill());
