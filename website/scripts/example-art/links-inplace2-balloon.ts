// The balloon ride for the Links "a click changes only what differs" round: three landscapes (lakes, canyon, glacier) seen from a hot-air balloon, the balloon with its dog, burner and altimeter, and the creature each place has.
import { PINK, YELLOW, arc, dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, onAccent, wave } from './computed-chain-kit.ts';

// Every landscape is 360 x 240 with the far horizon at y 118; the two other places stand on it at x 214 and 300.
const W = 360;
const H = 240;
const HORIZON = 118;
const SLOTS = [214, 300];
const PLACES = ['lakes', 'canyon', 'glacier'] as const;
type Place = (typeof PLACES)[number];

const ICE = '#d8edf6';
const ROCK = '#eaa982';
const WOOD = '#e3c08f';
const FUR = '#f2cf8c';
const EAR = '#d49a5a';
const GREY = '#c4ccd6';
const CREAM = '#fbf6ea';

// A big wash (a lake, a cliff, the sea) is hidden in dark: large areas stay dark ground with chalk lines.
const BIG_DARK = '<style>@media(prefers-color-scheme:dark){.bw{display:none}}</style>';
function bigWash(s: Sheet, poly: P[], colour: string) {
	const start = s.wash.length;
	dab(s, poly, colour);
	s.wash = s.wash.slice(0, start) + s.wash.slice(start).replace('<path ', '<path class="bw" ');
}
const withBig = (drawing: string) => drawing.replace('</svg>', '').replace(/(<svg[^>]*>)/, `$1${BIG_DARK}`) + '</svg>';

const smooth = (pts: P[], steps = 6): P[] => {
	const out: P[] = [];
	for (let i = 0; i < pts.length - 1; i++) {
		const p0 = pts[Math.max(0, i - 1)]!;
		const p1 = pts[i]!;
		const p2 = pts[i + 1]!;
		const p3 = pts[Math.min(pts.length - 1, i + 2)]!;
		for (let k = 0; k < steps; k++) {
			const t = k / steps;
			const t2 = t * t;
			const t3 = t2 * t;
			const c = (a: number, b: number, cc: number, d: number) =>
				0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3);
			out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
		}
	}
	out.push(pts.at(-1)!);
	return out;
};

function cloud(s: Sheet, cx: number, cy: number, w: number) {
	const pts: P[] = [];
	const bumps = 4;
	for (let i = 0; i <= bumps; i++) {
		const x = cx - w / 2 + (w * i) / bumps;
		const r = (w / bumps) * (i === 0 || i === bumps ? 0.45 : 0.62);
		pts.push(...arc(x, cy - (i === 0 || i === bumps ? 0 : r * 0.35), r, r * 0.8, 180, 360, 6));
	}
	draw(s, pts, 1);
	draw(s, [[cx - w / 2 - 4, cy + 0.5], [cx + w / 2 + 4, cy]], 0.9);
}

function sky(s: Sheet): string {
	const sun = ellipse(332, 26, 11, 11, 20);
	dab(s, sun, YELLOW);
	const marks = onAccent(s, () => loop(s, sun, 1.3));
	for (let i = 0; i < 8; i++) {
		const a = (i / 8) * Math.PI * 2 + 0.3;
		draw(s, [[332 + Math.cos(a) * 15, 26 + Math.sin(a) * 15], [332 + Math.cos(a) * 19, 26 + Math.sin(a) * 19]], 0.9);
	}
	cloud(s, 160, 34, 38);
	cloud(s, 256, 58, 30);
	cloud(s, 128, 84, 22);
	// Two far birds.
	for (const [x, y] of [[190, 70], [200, 64]] as P[]) draw(s, [...arc(x - 3, y, 3, 2, 200, 330, 4), ...arc(x + 3, y, 3, 2, 210, 340, 4)], 0.8);
	return marks;
}

// The far horizon, broken where something stands on it.
function horizon(s: Sheet, gaps: [number, number][]) {
	let x = 0;
	for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) {
		if (a > x + 2) draw(s, [[x, HORIZON], [a, HORIZON + 0.4]], 1.1);
		x = Math.max(x, b);
	}
	if (x < W - 2) draw(s, [[x, HORIZON], [W, HORIZON + 0.3]], 1.1);
}

// The other places, small on the horizon.
function far(s: Sheet, place: Place, cx: number): string {
	if (place === 'lakes') {
		const hill: P[] = smooth([[cx - 32, HORIZON], [cx - 18, HORIZON - 12], [cx - 4, HORIZON - 7], [cx + 10, HORIZON - 15], [cx + 32, HORIZON]]);
		dab(s, [...hill, [cx + 32, HORIZON], [cx - 32, HORIZON]], GREEN);
		const water: P[] = [[cx - 14, HORIZON - 2.5], [cx + 16, HORIZON - 3], [cx + 20, HORIZON], [cx - 18, HORIZON]];
		dab(s, water, BLUE);
		return onAccent(s, () => {
			draw(s, hill, 1.2);
			draw(s, [[cx - 14, HORIZON - 2.5], [cx + 16, HORIZON - 3]], 0.7);
			for (const tx of [cx - 20, cx + 6, cx + 13]) {
				const ty = tx < cx ? HORIZON - 10 : HORIZON - 13;
				draw(s, [[tx - 2.5, ty + 3], [tx, ty - 4], [tx + 2.5, ty + 3]], 0.8);
			}
		});
	}
	if (place === 'canyon') {
		const mesa: P[] = [[cx - 32, HORIZON], [cx - 26, HORIZON - 16], [cx - 6, HORIZON - 17], [cx - 2, HORIZON - 8], [cx + 8, HORIZON - 9], [cx + 12, HORIZON - 20], [cx + 26, HORIZON - 20], [cx + 32, HORIZON]];
		dab(s, mesa, ROCK);
		return onAccent(s, () => {
			draw(s, mesa, 1.2);
			draw(s, [[cx - 27, HORIZON - 10], [cx - 4, HORIZON - 11]], 0.6);
			draw(s, [[cx + 11, HORIZON - 12], [cx + 28, HORIZON - 12]], 0.6);
			shade(s, [[cx + 18, HORIZON - 20], [cx + 26, HORIZON - 20], [cx + 32, HORIZON], [cx + 20, HORIZON]], -0.9, 1.6);
		});
	}
	const peaks: P[] = [[cx - 32, HORIZON], [cx - 18, HORIZON - 18], [cx - 10, HORIZON - 10], [cx + 2, HORIZON - 26], [cx + 14, HORIZON - 12], [cx + 20, HORIZON - 17], [cx + 32, HORIZON]];
	dab(s, peaks, ICE);
	return onAccent(s, () => {
		draw(s, peaks, 1.2);
		draw(s, [[cx - 22, HORIZON - 13], [cx - 18, HORIZON - 10], [cx - 14, HORIZON - 13]], 0.7);
		draw(s, [[cx - 4, HORIZON - 18], [cx + 1, HORIZON - 14], [cx + 4, HORIZON - 17], [cx + 8, HORIZON - 16]], 0.7);
		shade(s, [[cx + 2, HORIZON - 26], [cx + 14, HORIZON - 12], [cx + 20, HORIZON - 17], [cx + 32, HORIZON], [cx + 4, HORIZON]], -0.9, 1.6);
	});
}

function pine(s: Sheet, x: number, base: number, h: number): string {
	const w = h * 0.42;
	const tree: P[] = [[x, base - h], [x + w * 0.45, base - h * 0.62], [x + w * 0.28, base - h * 0.62], [x + w * 0.75, base - h * 0.3], [x + w * 0.5, base - h * 0.3], [x + w, base - h * 0.1], [x - w, base - h * 0.1], [x - w * 0.5, base - h * 0.3], [x - w * 0.75, base - h * 0.3], [x - w * 0.28, base - h * 0.62], [x - w * 0.45, base - h * 0.62]];
	dab(s, tree, GREEN);
	const marks = onAccent(s, () => {
		loop(s, tree, 1.2);
		shade(s, [[x, base - h], [x + w, base - h * 0.1], [x + 1, base - h * 0.1]], -0.9, 1.8);
	});
	draw(s, [[x - 1.5, base - h * 0.1], [x - 1.5, base]], 1);
	draw(s, [[x + 1.5, base - h * 0.1], [x + 1.5, base]], 1);
	return marks;
}

function tufts(s: Sheet, spots: P[]) {
	for (const [x, y] of spots) for (const [dx, dy] of [[-2, -5], [0, -7], [2.5, -4.5]]) draw(s, [[x, y], [x + dx, y + dy]], 0.8);
}

function ground(s: Sheet, line: P[]) {
	draw(s, line, 1.6);
	shade(s, [...line, [line.at(-1)![0], H], [line[0]![0], H]], 0.6, 4.2);
}

function rock(s: Sheet, x: number, y: number, r: number) {
	const stone: P[] = [[x - r, y], [x - r * 0.7, y - r * 0.8], [x + r * 0.2, y - r], [x + r, y - r * 0.4], [x + r * 1.1, y]];
	draw(s, stone, 1.2);
	shade(s, [[x + r * 0.2, y - r], [x + r, y - r * 0.4], [x + r * 1.1, y], [x + r * 0.2, y]], -0.9, 1.6);
}

function lakes(): string {
	const s = sheet(7101);
	let marks = sky(s);
	const others = PLACES.filter((p) => p !== 'lakes');
	horizon(s, SLOTS.map((x) => [x - 33, x + 33]));
	others.forEach((p, i) => (marks += far(s, p, SLOTS[i]!)));

	// The far shore: a strip of meadow with small trees.
	draw(s, smooth([[96, 131], [150, 128], [220, 129], [290, 127], [360, 129]]), 1.1);
	for (const x of [112, 132, 168, 246, 262, 334, 348]) draw(s, [[x - 2.5, 127], [x, 121], [x + 2.5, 127]], 0.8);

	// The lake.
	const lake: P[] = smooth([[100, 148], [108, 134], [150, 130], [220, 131], [290, 129], [360, 131], [360, 186], [300, 186], [240, 184], [190, 181], [140, 174], [110, 162], [100, 148]]);
	bigWash(s, lake, BLUE);
	draw(s, lake.slice(0, Math.floor(lake.length * 0.42)), 1.2);
	draw(s, lake.slice(Math.floor(lake.length * 0.5)), 1.3);
	for (const [x, y, l] of [[150, 142, 18], [200, 150, 22], [262, 140, 16], [300, 158, 24], [236, 166, 14], [330, 146, 14], [180, 162, 12]] as const) draw(s, wave(x, x + l, y, 0.8, 8), 0.7);
	for (const [x, y] of [[272, 172], [290, 168]] as P[]) {
		const pad = [...arc(x, y, 6, 2.2, 20, 340, 12), [x, y] as P];
		dab(s, pad, GREEN);
		marks += onAccent(s, () => loop(s, pad, 0.9));
	}

	// The left bank and its pines.
	draw(s, smooth([[0, 140], [30, 134], [70, 138], [100, 148]]), 1.3);
	for (const [x, b, h] of [[18, 158, 40], [44, 150, 30], [70, 160, 36]] as const) marks += pine(s, x, b, h);

	// Reeds by the near shore, where the heron stands.
	for (const x of [168, 174, 179, 222, 228, 233, 238]) {
		const top = 160 + ((x * 7) % 6);
		draw(s, [[x, 186], [x + 0.6, top]], 0.9);
		if (x % 2 === 0) {
			const head = roundRect(x - 1.2, top - 6, x + 2.2, top + 1, 1.5, 2);
			dab(s, head, EAR);
			marks += onAccent(s, () => loop(s, head, 0.8));
		}
	}
	draw(s, wave(186, 214, 183, 0.6, 6), 0.7);

	// The near bank.
	ground(s, smooth([[0, 192], [80, 188], [160, 192], [240, 190], [300, 194], [360, 192]]));
	tufts(s, [[30, 190], [120, 190], [206, 191], [250, 191]]);
	rock(s, 98, 190, 6);
	return withBig(finish(s, `0 0 ${W} ${H}`, [], marks));
}

function canyon(): string {
	const s = sheet(7301);
	let marks = sky(s);
	const others = PLACES.filter((p) => p !== 'canyon');
	horizon(s, SLOTS.map((x) => [x - 33, x + 33]));
	others.forEach((p, i) => (marks += far(s, p, SLOTS[i]!)));

	// The plateau behind, at the rims.
	draw(s, [[0, 128], [126, 127]], 1.2);
	draw(s, [[226, 129], [360, 128]], 1.2);

	// The left wall, the right wall with two ledges, and the river between.
	const left: P[] = [[0, 128], [126, 127], [132, 142], [124, 158], [138, 178], [128, 196], [146, 216], [0, 216]];
	const right: P[] = [[360, 128], [226, 129], [220, 146], [232, 160], [218, 178], [230, 196], [214, 216], [360, 216]];
	bigWash(s, left, ROCK);
	bigWash(s, right, ROCK);
	draw(s, left.slice(1, 7), 1.5);
	draw(s, right.slice(1, 7), 1.5);
	for (const y of [140, 152, 166, 184, 202]) {
		draw(s, wave(4, 118 + ((y * 3) % 14), y, 0.8, 22), 0.7);
		draw(s, wave(232 - ((y * 5) % 10), 356, y + 2, 0.8, 26), 0.7);
	}
	shade(s, [[126, 127], [132, 142], [124, 158], [138, 178], [128, 196], [146, 216], [104, 216], [100, 128]], -0.9, 2.4);
	shade(s, [[226, 129], [220, 146], [232, 160], [218, 178], [230, 196], [214, 216], [250, 216], [250, 129]], -0.9, 3.2);

	// Two ledges on the right wall, the goat's and the one above it.
	for (const [x0, x1, y] of [[240, 296, 186], [258, 318, 160]] as const) {
		const shelf: P[] = [[x0, y], [x1, y - 1], [x1 - 4, y + 5], [x0 + 6, y + 6]];
		draw(s, [[x0, y], [x1, y - 1]], 1.5);
		draw(s, [[x0, y], [x0 + 6, y + 6], [x1 - 4, y + 5], [x1, y - 1]], 1);
		shade(s, shelf, -0.9, 1.4);
	}

	// The far end of the gorge, between the walls.
	const back: P[] = [[128, 136], [224, 138], [222, 212], [140, 212]];
	bigWash(s, back, '#f4d3bd');
	for (const y of [150, 164, 178, 192]) draw(s, wave(132, 220, y, 0.6, 14), 0.5);
	draw(s, smooth([[150, 212], [176, 196], [168, 186], [190, 178]]), 0.7);
	draw(s, smooth([[196, 212], [184, 198], [192, 188], [198, 178]]), 0.7);

	const river: P[] = smooth([[146, 216], [170, 210], [196, 212], [214, 216], [230, 240], [120, 240]]);
	bigWash(s, river, BLUE);
	for (const [x, y, l] of [[156, 222, 18], [186, 230, 20], [170, 236, 14]] as const) draw(s, wave(x, x + l, y, 0.7, 7), 0.7);

	// The canyon floor: a sandbar each side of the river.
	ground(s, smooth([[0, 216], [60, 214], [146, 216]]));
	ground(s, smooth([[214, 216], [290, 214], [360, 216]]));
	draw(s, smooth([[146, 216], [136, 228], [120, 240]]), 1.2);
	draw(s, smooth([[214, 216], [222, 228], [230, 240]]), 1.2);

	// Cacti on the rims.
	for (const [x, b] of [[40, 127], [92, 127], [330, 128]] as P[]) {
		const body = roundRect(x - 2.5, b - 16, x + 2.5, b, 2.4, 3);
		const armL = roundRect(x - 8, b - 11, x - 4.6, b - 4, 1.6, 2);
		const armR = roundRect(x + 4.6, b - 13, x + 8, b - 7, 1.6, 2);
		for (const part of [body, armL, armR]) dab(s, part, GREEN);
		marks += onAccent(s, () => {
			for (const part of [body, armL, armR]) loop(s, part, 1);
			draw(s, [[x - 4.6, b - 6], [x - 2.5, b - 6]], 0.9);
			draw(s, [[x + 4.6, b - 8], [x + 2.5, b - 8]], 0.9);
		});
	}
	rock(s, 300, 214, 5);
	return withBig(finish(s, `0 0 ${W} ${H}`, [], marks));
}

function glacier(): string {
	const s = sheet(7501);
	let marks = sky(s);
	const others = PLACES.filter((p) => p !== 'glacier');
	horizon(s, [[0, 120], ...SLOTS.map((x): [number, number] => [x - 33, x + 33])]);
	others.forEach((p, i) => (marks += far(s, p, SLOTS[i]!)));

	// Snowy peaks behind the glacier.
	const peaks: P[] = [[0, 92], [18, 64], [30, 74], [52, 46], [74, 72], [88, 62], [118, 98]];
	draw(s, peaks, 1.4);
	for (const [a, b, c] of [[[12, 74], [18, 64], [24, 70]], [[44, 58], [52, 46], [60, 58]], [[82, 68], [88, 62], [96, 72]]] as P[][]) draw(s, [a!, [b![0] - 2, b![1] + 8], [b![0] + 2, b![1] + 9], c!], 0.8);
	shade(s, [[52, 46], [74, 72], [88, 62], [118, 98], [56, 98]], -0.9, 2.2);

	// The glacier's ice wall, dropping into the sea.
	const wall: P[] = [[0, 96], [26, 90], [58, 98], [92, 94], [120, 106], [126, 136], [118, 164], [128, 190], [0, 196]];
	bigWash(s, wall, ICE);
	draw(s, wall.slice(0, 8), 1.6);
	for (const [x, y0, y1] of [[24, 104, 150], [46, 110, 180], [70, 104, 160], [96, 112, 176], [112, 120, 150]] as const) draw(s, [[x, y0], [x - 2, (y0 + y1) / 2], [x + 1, y1]], 0.8);
	shade(s, [[92, 94], [120, 106], [126, 136], [118, 164], [128, 190], [100, 192], [104, 100]], -0.9, 2.2);

	// The sea, its floes, and the near shore of snow.
	const sea: P[] = [[124, HORIZON], [W, HORIZON], [W, 206], [0, 206], [0, 196], [128, 190]];
	bigWash(s, sea, BLUE);
	for (const [x, y, l] of [[150, 130, 20], [196, 138, 26], [290, 136, 18], [250, 150, 22], [320, 162, 20], [146, 158, 16], [276, 190, 22], [170, 196, 18]] as const) draw(s, wave(x, x + l, y, 0.8, 8), 0.7);
	for (const [cx, cy, rx] of [[204, 180, 46], [296, 150, 16], [138, 182, 10], [336, 190, 12]] as const) {
		const top: P[] = [[cx - rx, cy], [cx - rx * 0.6, cy - 5], [cx + rx * 0.7, cy - 5.5], [cx + rx, cy]];
		const side: P[] = [[cx - rx, cy], [cx + rx, cy], [cx + rx * 0.9, cy + 4], [cx - rx * 0.92, cy + 4]];
		dab(s, [...top, ...side.slice(1).reverse()], ICE);
		marks += onAccent(s, () => {
			loop(s, [...top, [cx + rx * 0.9, cy + 4], [cx - rx * 0.92, cy + 4]], 1.2);
			draw(s, [[cx - rx, cy], [cx + rx, cy]], 0.8);
			shade(s, side, -0.9, 1.4);
		});
	}
	ground(s, smooth([[0, 206], [90, 204], [180, 208], [270, 205], [360, 207]]));
	for (const [x, y] of [[40, 214], [150, 220], [240, 218]] as P[]) draw(s, arc(x, y, 7, 2, 190, 350, 6), 0.8);
	rock(s, 110, 206, 6);
	rock(s, 226, 206, 4);
	return withBig(finish(s, `0 0 ${W} ${H}`, [], marks));
}

// The balloon, 100 x 156: envelope down to its mouth at y 88, the burner at y 92 to 100, the basket from y 116.
const half = (y: number) => {
	if (y <= 44) return Math.sqrt(Math.max(0, 42 * 42 - (44 - y) * (44 - y)));
	const t = (y - 44) / 44;
	return 7 + 35 * (1 - Math.pow(t, 1.7));
};
const side = (f: number, from = 2, to = 88): P[] => Array.from({ length: 28 }, (_, i) => {
	const y = from + ((to - from) * i) / 27;
	return [50 + f * half(y), y];
});

function balloon(): string {
	const s = sheet(7701);
	const env: P[] = [...side(-1), ...side(1).reverse()];
	const stripes = [-1, -0.7, -0.36, 0, 0.36, 0.7, 1];
	for (let i = 0; i < stripes.length - 1; i++) dab(s, [...side(stripes[i]!), ...side(stripes[i + 1]!).reverse()], i % 2 ? YELLOW : PINK);
	const skirt: P[] = [[43, 88], [57, 88], [59, 94], [41, 94]];
	const basket = roundRect(24, 116, 76, 152, 3);
	const rim = roundRect(22, 114, 78, 122, 2.5);
	const head = ellipse(60, 107, 7.5, 6.8, 20);
	const ears: P[][] = [[[53, 103], [49, 106], [50, 114], [54, 112]], [[67, 103], [71, 106], [70, 114], [66, 112]]];
	const paws = [ellipse(54, 116, 3, 2.2, 10), ellipse(66, 116, 3, 2.2, 10)];
	const coil = roundRect(42, 92, 58, 101, 2);
	const dial = ellipse(36, 134, 8, 8, 24);

	dab(s, basket, WOOD);
	dab(s, rim, EAR);
	dab(s, coil, GREY);
	dab(s, head, FUR);
	for (const ear of ears) dab(s, ear, EAR);
	for (const paw of paws) dab(s, paw, FUR);
	dab(s, dial, CREAM);

	const marks = onAccent(s, () => {
		loop(s, env, 1.6);
		for (const f of stripes.slice(1, -1)) draw(s, side(f, 6, 87), 0.9);
		draw(s, arc(50, 44, 42, 6, 0, 180, 18), 0.7);
		loop(s, skirt, 1);
		shade(s, skirt, -0.9, 1.4);
		shade(s, side(0.7, 20, 86).concat(side(1, 20, 86).reverse()), -0.9, 2.2);
		// The basket's weave, broken where the dial and the paws are.
		loop(s, basket, 1.5);
		loop(s, rim, 1.3);
		for (let y = 127; y < 150; y += 5) {
			draw(s, [[26, y], [26.5, y]], 0.6);
			draw(s, [[46, y], [74, y + 0.4]], 0.7);
		}
		for (let x = 30; x < 74; x += 6) for (let y = 124 + ((x / 6) % 2) * 2.5; y < 150; y += 5) if (x > 45) draw(s, [[x, y], [x, y + 2.4]], 0.6);
		shade(s, [[66, 122], [76, 122], [76, 152], [66, 152]], -0.9, 1.8);
		// The burner coil and its frame.
		loop(s, coil, 1.2);
		for (let x = 45; x < 57; x += 3) draw(s, [[x, 92.5], [x + 1.4, 100.5]], 0.7);
		// The dog looking over the edge.
		loop(s, head, 1.3);
		for (const ear of ears) loop(s, ear, 1.1);
		for (const paw of paws) loop(s, paw, 1);
		for (const x of [57, 63]) draw(s, arc(x, 105.5, 1.3, 1.2, 0, 360, 8), 1.2);
		loop(s, ellipse(60, 110, 2, 1.4, 10), 1.3);
		draw(s, [[60, 111.4], [60, 112.8]], 0.7);
		for (const x of [53, 55, 65, 67]) draw(s, [[x, 115], [x, 117]], 0.5);
		// The altimeter: a dial from low (left) to high (right).
		loop(s, dial, 1.2);
		for (let i = 0; i <= 8; i++) {
			const a = ((-200 + (i * 220) / 8) * Math.PI) / 180;
			const r0 = i % 4 === 0 ? 4.4 : 5.4;
			draw(s, [[36 + Math.cos(a) * r0, 134 + Math.sin(a) * r0], [36 + Math.cos(a) * 6.8, 134 + Math.sin(a) * 6.8]], 0.6);
		}
		draw(s, [[33.5, 139.5], [38.5, 139.5]], 0.6);
	});

	// Ropes from the envelope to the basket, and the burner's frame.
	draw(s, [[36, 84], [24, 115]], 0.9);
	draw(s, [[64, 84], [69.6, 101]], 0.9);
	draw(s, [[42, 100], [32, 114]], 0.9);
	draw(s, [[58, 100], [56, 102]], 0.9);
	return finish(s, '0 0 100 156', [env, basket, rim, head, coil, ...ears], marks);
}

function flame(): string {
	const s = sheet(7751);
	const outer: P[] = [[4, 30], [2, 20], [5, 12], [7, 16], [8, 6], [11, 12], [13, 1], [15, 13], [18, 8], [18, 20], [16, 30]];
	const inner: P[] = [[7, 30], [6, 22], [9, 16], [10, 20], [12, 11], [14, 22], [13, 30]];
	dab(s, outer, '#e07a6a');
	dab(s, inner, YELLOW);
	const marks = onAccent(s, () => {
		draw(s, outer, 1.1);
		draw(s, inner, 0.8);
	});
	return finish(s, '0 0 20 30', [], marks);
}

function needle(): string {
	const s = sheet(7761);
	const marks = onAccent(s, () => {
		draw(s, [[10, 11.5], [10, 3]], 1.1);
		draw(s, [[8.6, 5.4], [10, 2.6], [11.4, 5.4]], 0.9);
		loop(s, ellipse(10, 10, 1.3, 1.3, 8), 1);
	});
	return finish(s, '0 0 20 20', [], marks);
}

// A pennant on a pole, 64 x 46: the flag from x 4 to 60 and y 2 to 21 carries the link's text.
function pennant(): string {
	const s = sheet(7771);
	const flag: P[] = [[5, 3], [60, 4], [53, 12], [60, 21], [5, 21]];
	dab(s, flag, PINK);
	const marks = onAccent(s, () => {
		loop(s, flag, 1.3);
		shade(s, [[44, 4], [60, 4], [53, 12], [60, 21], [44, 21]], -0.9, 1.8);
	});
	draw(s, [[3.4, 1], [3.6, 46]], 1.4);
	draw(s, [[1, 1], [6, 1]], 1);
	tufts(s, [[3.5, 46]]);
	return finish(s, '0 0 64 48', [flag], marks);
}

// A ranger's board on two posts, 120 x 44: the plank from y 3 to 25 carries the address.
function board(): string {
	const s = sheet(7781);
	const plank = roundRect(3, 3, 117, 25, 2);
	const posts = [box(16, 25, 21, 43), box(99, 25, 104, 43)];
	dab(s, plank, WOOD);
	for (const post of posts) dab(s, post, EAR);
	const marks = onAccent(s, () => {
		loop(s, plank, 1.4);
		for (const post of posts) loop(s, post, 1.2);
		draw(s, [[8, 22], [30, 21.6]], 0.5);
		draw(s, [[86, 6], [112, 6.4]], 0.5);
		for (const x of [18.5, 101.5]) loop(s, ellipse(x, 8, 0.9, 0.9, 6), 0.8);
	});
	tufts(s, [[14, 43], [24, 43], [97, 43], [107, 43]]);
	return finish(s, '0 0 120 46', [plank, ...posts], marks);
}

// A grey heron standing in the shallows, 40 x 60, facing left, its feet at the bottom.
function heron(): string {
	const s = sheet(7801);
	const body: P[] = smooth([[14, 30], [20, 25], [30, 26], [37, 34], [34, 40], [24, 42], [16, 38], [14, 30]]);
	const neck: P[] = [[17, 28], [13, 20], [16, 13], [13, 8], [16, 6], [20, 9], [18, 14], [21, 21], [22, 26]];
	dab(s, body, GREY);
	dab(s, neck, CREAM);
	const marks = onAccent(s, () => {
		loop(s, body, 1.3);
		loop(s, neck, 1.1);
		draw(s, [[15, 7.5], [3, 9.5], [14, 9.4]], 1);
		dot(s, 16.5, 8, 0.8);
		draw(s, [[16, 6], [24, 4], [27, 5]], 0.8);
		draw(s, [[20, 31], [30, 33], [35, 37]], 0.7);
		shade(s, [[24, 34], [34, 36], [34, 40], [24, 41]], -0.9, 1.4);
	});
	for (const x of [23, 27]) draw(s, [[x, 41], [x - 0.5, 50], [x + 0.3, 58]], 0.9);
	draw(s, [[19, 58], [25, 58]], 0.8);
	draw(s, [[25, 58], [31, 58]], 0.8);
	draw(s, wave(14, 36, 54, 0.6, 5), 0.6);
	return finish(s, '0 0 40 60', [body, neck], marks);
}
const dot = (s: Sheet, x: number, y: number, r: number) => loop(s, ellipse(x, y, r, r, 6), 0.8);

// The heron in flight, 72 x 40, flying left: neck tucked, wings up, legs trailing.
function heronFlying(): string {
	const s = sheet(7831);
	const body: P[] = smooth([[18, 26], [26, 22], [42, 22], [54, 26], [42, 30], [26, 30], [18, 26]]);
	const near: P[] = smooth([[28, 24], [30, 12], [38, 2], [52, 1], [46, 10], [44, 24]]);
	const farWing: P[] = [[40, 22], [50, 10], [60, 6], [56, 16], [48, 23]];
	const head: P[] = [[19, 24], [13, 21], [10, 24], [14, 28], [21, 29]];
	dab(s, farWing, GREY);
	dab(s, body, GREY);
	dab(s, near, GREY);
	dab(s, head, CREAM);
	const marks = onAccent(s, () => {
		loop(s, farWing, 1.1);
		loop(s, body, 1.3);
		loop(s, near, 1.3);
		loop(s, head, 1.1);
		draw(s, [[11, 23.5], [1, 25], [11, 25.8]], 1);
		loop(s, ellipse(14, 23.5, 0.7, 0.7, 6), 0.7);
		for (const x of [34, 39, 44]) draw(s, [[x, 6 + (x - 34) * 0.2], [x + 2, 14]], 0.6);
		shade(s, [[30, 12], [38, 2], [52, 1], [46, 10], [44, 22], [32, 22]], -0.9, 1.5);
	});
	draw(s, [[54, 26], [64, 28], [71, 28]], 0.9);
	draw(s, [[53, 27.5], [63, 30], [70, 30.5]], 0.9);
	return finish(s, '0 0 72 40', [body, near, farWing, head], marks);
}

// A mountain goat, 48 x 40, facing left, hooves at the bottom; `leap` gathers its legs.
function goat(leap: boolean): string {
	const s = sheet(leap ? 7881 : 7861);
	const body: P[] = smooth([[12, 18], [20, 14], [36, 14], [44, 18], [42, 27], [34, 29], [18, 29], [12, 25], [12, 18]]);
	const head: P[] = [[13, 18], [8, 11], [3, 13], [2, 17], [6, 19], [10, 23]];
	dab(s, body, CREAM);
	dab(s, head, CREAM);
	const marks = onAccent(s, () => {
		loop(s, body, 1.3);
		loop(s, head, 1.2);
		draw(s, [[8, 11], [10, 5], [14, 4]], 1.1);
		draw(s, [[10, 11.5], [13, 6.5], [16, 6]], 0.9);
		loop(s, ellipse(6.5, 14, 0.9, 0.9, 6), 0.8);
		draw(s, [[4, 19], [4, 24], [6, 21]], 0.9);
		for (let x = 20; x < 42; x += 4) draw(s, [[x, 26], [x + 1, 29]], 0.6);
		shade(s, [[30, 22], [42, 22], [42, 27], [34, 29], [30, 29]], -0.9, 1.4);
	});
	const legs: [P, P, P][] = leap
		? [[[18, 28], [12, 33], [16, 36]], [[22, 28], [17, 34], [21, 37]], [[36, 28], [42, 33], [46, 34]], [[40, 27], [46, 31], [48, 30]]]
		: [[[17, 28], [16, 34], [16, 39]], [[21, 28], [21, 34], [21, 39]], [[35, 28], [35, 34], [36, 39]], [[40, 27], [40, 34], [41, 39]]];
	for (const leg of legs) draw(s, leg, 1.2);
	draw(s, [[44, 18], [47, 15]], 1);
	return finish(s, '0 0 48 40', [body, head], marks);
}

// A seal lying on its belly, 48 x 24, head up and facing left.
function seal(): string {
	const s = sheet(7901);
	const body: P[] = smooth([[6, 10], [10, 4], [16, 5], [20, 12], [32, 14], [42, 18], [47, 15], [46, 22], [30, 23], [12, 22], [6, 18], [6, 10]]);
	dab(s, body, GREY);
	const marks = onAccent(s, () => {
		loop(s, body, 1.3);
		loop(s, ellipse(10.5, 8, 0.9, 1, 6), 0.8);
		loop(s, ellipse(6.6, 11, 1.2, 0.9, 6), 0.9);
		for (const [x, y] of [[8, 13], [9, 14]] as P[]) draw(s, [[x, y], [x - 5, y + (y - 13.5) * 3]], 0.5);
		draw(s, [[20, 18], [26, 23], [16, 22]], 0.9);
		for (const [x, y] of [[26, 16], [33, 18], [38, 19], [22, 15]] as P[]) loop(s, ellipse(x, y, 0.8, 0.6, 5), 0.6);
		shade(s, [[20, 19], [46, 19], [46, 22], [20, 22]], -0.9, 1.3);
	});
	return finish(s, '0 0 48 24', [body], marks);
}

// The splash a diving seal leaves, 40 x 30.
function splash(): string {
	const s = sheet(7931);
	const crown: P[] = [[6, 28], [8, 18], [12, 22], [14, 10], [18, 20], [21, 6], [24, 20], [27, 11], [30, 22], [33, 17], [34, 28]];
	dab(s, crown, BLUE);
	const marks = onAccent(s, () => loop(s, crown, 1.1));
	for (const [x, y] of [[4, 10], [10, 4], [32, 3], [38, 9], [20, 1]] as P[]) loop(s, ellipse(x, y, 1, 1.4, 6), 0.8);
	draw(s, arc(20, 28, 18, 2.4, 180, 360, 12), 0.9);
	return finish(s, '0 0 40 30', [crown], marks);
}

write('links-inplace2-balloon-lakes', lakes());
write('links-inplace2-balloon-canyon', canyon());
write('links-inplace2-balloon-glacier', glacier());
write('links-inplace2-balloon-balloon', balloon());
write('links-inplace2-balloon-flame', flame());
write('links-inplace2-balloon-needle', needle());
write('links-inplace2-balloon-pennant', pennant());
write('links-inplace2-balloon-board', board());
write('links-inplace2-balloon-heron', heron());
write('links-inplace2-balloon-heron-flying', heronFlying());
write('links-inplace2-balloon-goat', goat(false));
write('links-inplace2-balloon-goat-leap', goat(true));
write('links-inplace2-balloon-seal', seal());
write('links-inplace2-balloon-splash', splash());
