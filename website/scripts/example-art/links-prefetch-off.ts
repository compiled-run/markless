// One painted scene with the Links page's caddie and golfer, in two versions the page splits with a divider: with <Link> the caddie already holds the driver out before the golfer asks; with prefetch={false} he whistles, hands behind his back, and the driver stays in the bag.
// Run from website/: node --experimental-strip-types scripts/example-art/links-prefetch-off.ts
import { arc, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf, resample, seeded, stroke } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, finish } from './shared-kit.ts';

const NAME = 'links-prefetch-off';
const DEEP = '#4a4858';
const NAVY = '#55608f';
const PALE = '#f0c9a8';
const BROWN = '#b07650';
const BOOT = '#7a5a3a';
const STEEL = '#cfcac1';
const WHITE = '#fffaf0';
const PURPLE = '#a77fd6';
const CHICK = '#f3dc7a';
const TAN = '#d9b98a';
const TROUSER = '#e9a65a';
const BEAK = '#f0a04a';
const MOUTH = '#8a4a3a';
const SKY = '#b9d9f0';
const HILL = '#a8d08f';
const LAWN = '#c6e3b0';
const PUTT = '#9fd08a';
const SUN = '#ffe07a';

/** One closed pen line around a shape, a little heavier on the underside. */
function ring(pts: P[], w: number, seed: number): string {
	const rnd = seeded(seed);
	const loop = resample(pts, 1.1, true);
	const n = loop.length;
	if (n < 3) return '';
	let area = 0;
	for (let i = 0; i < n; i++) {
		const [ax, ay] = loop[i]!;
		const [bx, by] = loop[(i + 1) % n]!;
		area += ax * by - bx * ay;
	}
	const side = area > 0 ? 1 : -1;
	const phase = [rnd(), rnd(), rnd()].map((v) => v * Math.PI * 2);
	const outer: P[] = [];
	const inner: P[] = [];
	for (let i = 0; i < n; i++) {
		const t = i / n;
		const [ax, ay] = loop[(i - 1 + n) % n]!;
		const [bx, by] = loop[(i + 1) % n]!;
		const len = Math.hypot(bx - ax, by - ay) || 1;
		const nx = (side * (by - ay)) / len;
		const ny = (-side * (bx - ax)) / len;
		const wobble = Math.sin(t * Math.PI * 4 + phase[0]!) * 0.12 + Math.sin(t * Math.PI * 10 + phase[1]!) * 0.05;
		const half = (w / 2) * (1 + 0.16 * Math.sin(t * Math.PI * 6 + phase[2]!)) * (1 + 0.6 * Math.max(0, nx * 0.4 + ny * 0.92));
		const [px, py] = loop[i]!;
		outer.push([px + nx * (wobble + half), py + ny * (wobble + half)]);
		inner.push([px + nx * (wobble - half), py + ny * (wobble - half)]);
	}
	return pathOf(outer, true) + pathOf(inner.reverse(), true);
}

// Everything is drawn in a part's own units and placed by `at`; line widths stay in panel units.
let s: Sheet = sheet(0);
let out: string[] = [];
let map = (p: P): P => p;
let scale = 1;
const W = 1.15;
const M = (pts: P[]) => pts.map(map);
function at(k: number, ox: number, oy: number, turn = 0, [px, py]: P = [0, 0]) {
	const a = (turn * Math.PI) / 180;
	const [c, n] = [Math.cos(a), Math.sin(a)];
	scale = k;
	map = ([x, y]) => {
		const [dx, dy] = [x - px, y - py];
		return [ox + (dx * c - dy * n) * k, oy + (dx * n + dy * c) * k];
	};
}
const fill = (pts: P[], colour: string, w = 1.1) =>
	void out.push(`<path fill="${colour}" d="${pathOf(M(pts), true)}"/>` + (w ? `<path class="oa" d="${ring(M(pts), w * W, s.seed++)}"/>` : ''));
const pen = (pts: P[], w = 1) => void out.push(`<path class="oa" d="${stroke(M(pts), { w: w * W, seed: s.seed++, over: 0.3, wobble: 0.2 })}"/>`);
const dot = (x: number, y: number, r: number) => {
	const [[mx, my]] = M([[x, y]]) as [P];
	out.push(`<path class="oa" d="${pathOf(ellipse(mx, my, r * Math.max(scale, 0.75), r * Math.max(scale, 0.75) * 1.1, 12), true)}"/>`);
};

function soft(pts: P[]): P[] {
	let o = pts;
	for (let pass = 0; pass < 2; pass++)
		o = o.flatMap(([ax, ay], i) => {
			const [bx, by] = o[(i + 1) % o.length]!;
			return [[ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]] as P[];
		});
	return o;
}

function limbShape(pts: P[], w: number): P[] {
	const edge = (sign: number) =>
		pts.map(([x, y], i) => {
			const [ax, ay] = pts[Math.max(0, i - 1)] ?? [x, y];
			const [bx, by] = pts[Math.min(pts.length - 1, i + 1)] ?? [x, y];
			const len = Math.hypot(bx - ax, by - ay) || 1;
			return [x - ((by - ay) / len) * w * sign, y + ((bx - ax) / len) * w * sign] as P;
		});
	const [sx, sy] = pts[0] ?? [0, 0];
	const [ex, ey] = pts[pts.length - 1] ?? [0, 0];
	const [px, py] = pts[pts.length - 2] ?? [sx, sy];
	const [qx, qy] = pts[1] ?? [ex, ey];
	const endAngle = (Math.atan2(ey - py, ex - px) * 180) / Math.PI;
	const startAngle = (Math.atan2(sy - qy, sx - qx) * 180) / Math.PI;
	return [...edge(1), ...arc(ex, ey, w, w, endAngle + 90, endAngle - 90, 6).slice(1, -1), ...edge(-1).reverse(), ...arc(sx, sy, w, w, startAngle + 90, startAngle - 90, 6).slice(1, -1)];
}
const limb = (pts: P[], w: number, colour: string, line = 1) => fill(limbShape(pts, w), colour, line);
const hand = (x: number, y: number, skin: string, r = 3) => fill(ellipse(x, y, r, r * 0.9, 16), skin, 0.9);

type Face = { mouth: 'smile' | 'grin' | 'whistle'; look: number; up?: number };
function face(cx: number, cy: number, f: Face) {
	const up = f.up ?? 0;
	for (const side of [-1, 1]) dot(cx + side * 3 + f.look, cy - 1 - up, 0.85);
	if (f.up) for (const side of [-1, 1]) pen([[cx + side * 3 + f.look - 1.5, cy - 5 - up], [cx + side * 3 + f.look + 1.5, cy - 5.4 - up]], 0.7);
	const mx = cx + f.look * 0.6;
	const my = cy + 3.6;
	if (f.mouth === 'smile') pen(arc(mx, my - 1, 2.4, 1.4, 25, 155, 8), 0.8);
	if (f.mouth === 'grin') fill([[mx - 3, my - 0.8], [mx + 3, my - 0.8], ...arc(mx, my - 0.8, 3, 2.2, 0, 180, 8).slice(1, -1)], WHITE, 0.7);
	if (f.mouth === 'whistle') fill(ellipse(mx + 1.2, my, 1.1, 1.2, 12), MOUTH, 0.6);
}

// A club in its sprite's units: the grip's middle at (12, 8), the head `length` below it.
const CLUB = {
	driver: { length: 66, grip: RED },
	iron: { length: 60, grip: BLUE },
	putter: { length: 54, grip: GREEN },
	chicken: { length: 56, grip: PURPLE },
} as const;
type ClubId = keyof typeof CLUB;
const BIG = 1.15;
function club(id: ClubId) {
	const head = 8 + CLUB[id].length;
	const big = (pts: P[]): P[] => pts.map(([px, py]) => [12 + (px - 12) * BIG, head + (py - head) * BIG]);
	pen([[12, 14.5], [12, head - (id === 'chicken' ? 22 : id === 'putter' ? 4 : 5)]], 0.9);
	if (id === 'chicken')
		for (const dx of [-2, 2]) {
			pen(big([[12 + dx * 0.4, head - 18.5], [12 + dx, head - 15], [12 + dx * 0.8, head - 11.6]]), 0.9);
			pen(big([[12 + dx * 0.4, head - 18.5], [12 + dx * 1.8, head - 19.4]]), 0.7);
		}
	fill([[10.2, 0.8], [13.8, 0.8], [13.4, 15], [10.6, 15]], CLUB[id].grip, 0.8);
	if (id === 'driver') {
		fill(soft(big([[10, head - 6], [13, head - 7], [19, head - 6], [23, head - 2], [22.5, head + 3.4], [17, head + 5.2], [11, head + 4], [9.6, head]])), NAVY, 1.2);
		pen(big([[11.6, head + 2.4], [21, head + 1.6]]), 0.55);
	}
	if (id === 'iron') {
		fill(big([[10.6, head - 6], [13.6, head - 6], [14, head - 2.5], [22.5, head - 1], [23, head + 3.4], [11, head + 3.6], [10, head]]), STEEL, 1.1);
		for (const dy of [0, 1.8]) pen(big([[14.4, head + dy], [21.4, head + dy + 0.3]]), 0.45);
	}
	if (id === 'putter') {
		fill(big([[11.2, head - 4.4], [13, head - 4.4], [12.8, head - 1.6], [11.4, head - 1.6]]), STEEL, 0.8);
		fill(big([[4.5, head - 2], [19.5, head - 2.2], [19.9, head + 3], [4.1, head + 3.2]]), STEEL, 1.2);
		pen(big([[12, head - 1.4], [12, head + 2.4]]), 0.6);
	}
	if (id === 'chicken') {
		fill(soft(big([[9.4, head + 12], [6.6, head + 15.6], [9.2, head + 15], [10.6, head + 17], [12.4, head + 13.6]])), RED, 0.8);
		fill(big([[13.6, head + 9.6], [18.6, head + 11.6], [13.8, head + 13.2]]), BEAK, 0.8);
		fill(soft(big([[6.4, head - 12], [12, head - 12.8], [17.6, head - 12.4], [19.4, head - 4], [17, head + 2.6], [14.2, head + 4.2], [14, head + 8.4], [14.8, head + 11], [14, head + 13.4], [11.6, head + 14.4], [9.2, head + 13.6], [8.8, head + 11.2], [9.6, head + 8], [9.6, head + 4.2], [7, head + 2.6], [4.6, head - 4]])), CHICK, 1.2);
		const [[ex, ey]] = big([[11.6, head + 10.2]]) as [P];
		dot(ex, ey, 0.9);
	}
}

// The scene is 180 x 92: a frame (2, 2) to (178, 90), the ground where feet stand at y 86, the sky above the heads left clear for the code labels.
// Both versions draw every shared shape from the same seed, so the two pictures match exactly except for the caddie, the driver and the notes.
const FEET = 86;
const K = 0.76;
const CLUB_K = 0.8 * K;
const FRAME = roundRect(2, 2, 178, 90, 5);

// The bag at the right, in the caddie figure's 62 x 60 bag units; the clubs it holds stand head up in it.
const BAG = { k: K, x: 130, y: FEET - 56.4 * K };
const STANDS: Record<ClubId, { grip: P; lean: number }> = {
	chicken: { grip: [18, 38], lean: -13 },
	driver: { grip: [28, 36], lean: 3 },
	iron: { grip: [35, 38], lean: 14 },
	putter: { grip: [40, 41], lean: 24 },
};
const ORDER: readonly ClubId[] = ['chicken', 'driver', 'iron', 'putter'];
function bag(clubs: readonly ClubId[]) {
	at(K, BAG.x, BAG.y);
	s.seed = 2000;
	pen([[44, 24], [56, 56.4]], 1.1);
	pen([[42, 26], [51.4, 56.6]], 0.9);
	for (const id of clubs) {
		const { grip, lean } = STANDS[id];
		s.seed = 2100 + ORDER.indexOf(id) * 50;
		at(CLUB_K, BAG.x + grip[0] * K, BAG.y + grip[1] * K, 180 + lean, [12, 8]);
		club(id);
	}
	at(K, BAG.x, BAG.y);
	s.seed = 2500;
	fill([[12, 6], [48, 6], [47.2, 52], [12.8, 52]], RED, 1.3);
	fill([[12.25, 22], [47.75, 22], [47.6, 29], [12.4, 29]], WHITE, 0.7);
	fill([[11.4, 49.4], [48.6, 49.4], [48, 56.4], [12, 56.4]], DEEP, 1.1);
	fill(limbShape([[47.6, 10], [52, 23], [48, 36]], 1.8), TAN, 0.8);
	fill([[10, 1.4], [50, 1.4], [49.4, 7.4], [10.6, 7.4]], DEEP, 1.2);
}

// The caddie, in the caddie figure's units (ground at y 90.4), his middle at x 100 of the scene, the golfer to his left and the bag to his right.
const CADDIE_AT = 100;
const CADDIE = { x: CADDIE_AT - 28 * K, y: FEET - 90.4 * K };
const DOWN: [P[], P[]] = [[[15, 30], [12, 42], [13, 53]], [[33, 30], [36, 42], [35, 53]]];
/** His arm held out to the golfer, ending at the hand that holds the driver. */
const OFFER: P[] = [[15, 30], [5.5, 35], [-5, 38]];
const BEHIND: [P[], P[]] = [[[15, 30], [9.4, 40], [16.4, 48]], [[33, 30], [38.6, 40], [31.6, 48]]];
type Stance = 'offer' | 'whistle';
function caddie(stance: Stance) {
	at(K, CADDIE.x, CADDIE.y);
	s.seed = 4000;
	const x = 4;
	const A = (pts: P[]): P[] => pts.map(([px, py]) => [x + px, py]);
	limb(A([[20, 55], [20, 72], [19, 85]]), 3.9, TAN);
	limb(A([[28, 55], [28, 72], [29, 85]]), 3.9, TAN);
	fill(A([[13, 90.4], [14, 85.4], [22, 85.4], [23, 90.4]]), BOOT, 0.8);
	fill(A([[25, 90.4], [26, 85.4], [34, 85.4], [35, 90.4]]), BOOT, 0.8);
	const arm = (pts: P[], withHand: boolean) => {
		const p = A(pts);
		limb(p, 2.6, PALE, 0.9);
		const [sx, sy] = p[0]!;
		const [ex, ey] = p[1]!;
		limb([[sx, sy], [sx + (ex - sx) * 0.42, sy + (ey - sy) * 0.42]], 3.4, GREEN, 1);
		const [hx, hy] = p[p.length - 1]!;
		if (withHand) hand(hx, hy, PALE, 3);
	};
	if (stance === 'whistle') for (const one of BEHIND) arm(one, false);
	fill(A([[21.4, 22], [26.6, 22], [26.6, 29], [21.4, 29]]), PALE, 0.8);
	fill(soft(A([[13, 30], [20, 27.5], [24, 30], [28, 27.5], [35, 30], [36, 44], [34, 58], [14, 58], [12, 44]])), GREEN, 1.3);
	fill(A([[16.4, 31.4], [31.6, 31.4], [32.4, 46], [31.6, 57.4], [16.4, 57.4], [15.6, 46]]), WHITE, 1);
	pen(A([[20.6, 38.4], [27.4, 38], [23.6, 49.4]]), 1.3);
	if (stance === 'offer') {
		arm(DOWN[1], true);
		arm(OFFER, false);
	}
	const cx = x + 24;
	fill(ellipse(cx, 16, 7.2, 8.4, 40), PALE, 1.2);
	face(cx, 16.8, stance === 'offer' ? { mouth: 'grin', look: -1.8 } : { mouth: 'whistle', look: 0.6, up: 1.4 });
	fill(soft([[cx - 10, 11.6], [cx - 6.6, 9.4], [cx - 5.6, 3], [cx, 1.2], [cx + 5.6, 3], [cx + 6.6, 9.4], [cx + 10, 11.6], [cx, 10.8]]), TAN, 1.1);
	if (stance === 'offer') {
		const [hx, hy] = [CADDIE.x + (x + OFFER[2]![0]) * K, CADDIE.y + OFFER[2]![1] * K];
		s.seed = 4500;
		at(CLUB_K, hx, hy, -8, [12, 19]);
		club('driver');
		at(K, 0, 0);
		hand(hx / K, hy / K, PALE, 3);
	} else {
		at(1, 0, 0);
		s.seed = 4600;
		const note = (nx: number, ny: number, k: number) => {
			fill(ellipse(nx, ny, 1.9 * k, 1.4 * k, 14), DEEP, 0);
			pen([[nx + 1.7 * k, ny - 0.4 * k], [nx + 1.7 * k, ny - 8 * k]], 0.8);
			pen([[nx + 1.7 * k, ny - 8 * k], [nx + 4 * k, ny - 6.2 * k], [nx + 4.4 * k, ny - 3.6 * k]], 0.8);
		};
		note(112, 31, 1);
		note(118, 23, 0.8);
	}
}

// The golfer, in the caddie figure's golfer units (ground at y 94), hands on his hips, looking off at the pin: he has not asked for anything.
const GOLFER = { x: 46 - 28 * K, y: FEET - 94 * K };
function golfer() {
	at(K, GOLFER.x, GOLFER.y);
	s.seed = 3000;
	const [[lx, ly], [rx, ry]] = [[19, 93], [37, 93]] as [P, P];
	limb([[24, 57], [lx + 2, 76], [lx + 1, ly - 4]], 4.2, TROUSER);
	limb([[32, 57], [rx - 2, 76], [rx - 1, ry - 4]], 4.2, TROUSER);
	fill([[lx - 6, ly + 1], [lx - 5, ly - 3.5], [lx + 3.5, ly - 3.5], [lx + 4, ly + 1]], WHITE, 0.9);
	fill([[rx - 4, ry + 1], [rx - 3.5, ry - 3.5], [rx + 5, ry - 3.5], [rx + 6, ry + 1]], WHITE, 0.9);
	fill([[25.5, 24], [30.5, 24], [30.5, 31], [25.5, 31]], BROWN, 0.8);
	fill(soft([[20, 32], [25, 30], [28, 32.4], [31, 30], [36, 32], [37, 46], [35.5, 59], [20.5, 59], [19, 46]]), BLUE, 1.3);
	fill([[20.4, 55.6], [35.6, 55.6], [35.5, 59.2], [20.5, 59.2]], DEEP, 0.7);
	fill([[24.6, 30], [28, 33.6], [31.4, 30], [28, 31.4]], WHITE, 0.6);
	for (const arm of [[[21, 33], [13.4, 43], [20.6, 52]], [[35, 33], [42.6, 43], [35.4, 52]]] as P[][]) {
		limb(arm, 2.5, BROWN, 0.9);
		const [[sx, sy], [ex, ey]] = arm as [P, P];
		limb([[sx, sy], [sx + (ex - sx) * 0.4, sy + (ey - sy) * 0.4]], 3.2, BLUE, 1);
	}
	hand(20.4, 52.6, WHITE, 2.8);
	hand(35.6, 52.6, BROWN, 2.8);
	const cx = 28;
	fill(ellipse(cx, 19, 7.4, 8.6, 40), BROWN, 1.2);
	fill(soft([[cx - 7.6, 14.6], [cx - 7, 9], [cx - 2, 6.4], [cx + 3, 6.6], [cx + 7, 9.4], [cx + 7.6, 14.6]]), WHITE, 1.1);
	const brim = -1.6 * 1.6;
	fill([[cx - 8.6 + brim, 15.6], [cx + 8.6 + brim, 15.4], [cx + 7 + brim, 13.4], [cx - 7 + brim, 13.6]], RED, 0.8);
	face(cx, 20.4, { mouth: 'smile', look: -1.6 });
}

// The course behind them: sky, sun, one cloud, a far hill, the fairway, the pin on its green at the left, a ball on its tee.
function course() {
	at(1, 0, 0);
	s.seed = 1000;
	fill([[0, 0], [180, 0], [180, 92], [0, 92]], SKY, 0);
	fill(ellipse(76, 14, 6.4, 6.4, 24), SUN, 1);
	const cloud = (cx: number, cy: number, k: number) =>
		fill([...arc(cx - 6 * k, cy + 1, 4 * k, 3.4 * k, 90, 270, 6), ...arc(cx, cy - 2 * k, 5.4 * k, 4.6 * k, 180, 360, 8), ...arc(cx + 7 * k, cy + 1, 3.6 * k, 3.4 * k, 270, 450, 6)], '#fbf7ee', 0.9);
	cloud(128, 17, 0.8);
	fill([[0, 58], [52, 53], [96, 59], [140, 55], [180, 60], [180, 92], [0, 92]], HILL, 1.1);
	fill([[0, 66.6], [60, 69], [120, 67.4], [180, 70], [180, 92], [0, 92]], LAWN, 1.1);
	fill(ellipse(14, 74, 10, 2.2, 30), PUTT, 0.9);
	fill([[11.4, 53], [12.6, 53], [12.6, 73.8], [11.4, 73.8]], WHITE, 0.6);
	fill([[12.6, 53.4], [20.6, 56], [12.6, 58.6]], RED, 0.9);
	fill(ellipse(9.4, 74.2, 1.8, 0.6, 12), DEEP, 0);
	fill([[63, 83.4], [66, 83.4], [65.2, 84.4], [64.9, 87], [64.1, 87], [63.8, 84.4]], TAN, 0.5);
	fill(ellipse(64.5, 81.4, 2.1, 2.1, 16), WHITE, 0.7);
}

function scene(stance: Stance, clubs: readonly ClubId[]): string {
	s = sheet(1);
	out = [];
	course();
	bag(clubs);
	golfer();
	caddie(stance);
	const clipped = `<clipPath id="scene"><path d="${pathOf(FRAME, true)}"/></clipPath><g clip-path="url(#scene)">${out.join('')}</g>`;
	return finish(s, '0 0 180 92', [], clipped + `<path class="i" d="${ring(FRAME, 1.6, 9)}"/>`);
}

// <Link>: the driver is already out of the bag, in the caddie's hand, before the golfer has asked.
write(`${NAME}-link`, scene('offer', ['chicken', 'iron', 'putter']));

// prefetch={false}: every club still in the bag, the caddie whistling with his hands behind his back.
write(`${NAME}-off`, scene('whistle', ORDER));
