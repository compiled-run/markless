// The picked caddie scene drawn cleaner: one closed line per shape, opaque fills that cover what is behind them, a plain ground line with a little grass, a bag with one stripe, calm faces.
// Run from website/: node --experimental-strip-types scripts/example-art/links-caddie-clean-1.ts
import { arc, dot, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { hatch, pathOf, resample, seeded, stroke } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, finish, frames } from './shared-kit.ts';
import { CLUBS } from '../../components/figures/links-early-r6-caddie/caddie.ts';

const NAME = 'links-caddie-clean-1';
const DEEP = '#4a4858';
const NAVY = '#55608f';
const PALE = '#f0c9a8';
const BROWN = '#b07650';
const BOOT = '#7a5a3a';
const STEEL = '#cfcac1';
const WHITE = '#fffaf0';
const LAWN = '#c6e3b0';
const PURPLE = '#a77fd6';
const CHICK = '#f3dc7a';
const TAN = '#d9b98a';
const TROUSER = '#e9a65a';
const BEAK = '#f0a04a';
const MOUTH = '#8a4a3a';

/** One closed pen line around a shape: a single run with no lifts, a little heavier on the underside. */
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
		const wobble = Math.sin(t * Math.PI * 4 + phase[0]!) * 0.15 + Math.sin(t * Math.PI * 10 + phase[1]!) * 0.06;
		const half = (w / 2) * (1 + 0.16 * Math.sin(t * Math.PI * 6 + phase[2]!)) * (1 + 0.6 * Math.max(0, nx * 0.4 + ny * 0.92));
		const [px, py] = loop[i]!;
		outer.push([px + nx * (wobble + half), py + ny * (wobble + half)]);
		inner.push([px + nx * (wobble - half), py + ny * (wobble - half)]);
	}
	return pathOf(outer, true) + pathOf(inner.reverse(), true);
}

/** One open pen stroke, tapered at both ends. */
const pen = (s: Sheet, pts: P[], w = 1) => void (s.ink += stroke(pts, { w, seed: s.seed++, over: 0.3, wobble: 0.25 }));

// Each filled shape is its own fill-then-line layer, so a shape drawn later covers every line under it; marks on the pastels stay dark ink in both themes.
let chunks: string[] | undefined;
let base = { ink: 0, hatch: 0, wash: 0 };
function flush(s: Sheet) {
	if (!chunks) return;
	const wash = s.wash.slice(base.wash);
	const ink = s.ink.slice(base.ink);
	const tone = s.hatch.slice(base.hatch);
	s.wash = s.wash.slice(0, base.wash);
	s.ink = s.ink.slice(0, base.ink);
	s.hatch = s.hatch.slice(0, base.hatch);
	if (wash || ink || tone) chunks.push(wash + (tone ? `<path class="oah" d="${tone}"/>` : '') + (ink ? `<path class="oa" d="${ink}"/>` : ''));
}
function layered(s: Sheet, marks: () => void): string {
	chunks = [];
	base = { ink: s.ink.length, hatch: s.hatch.length, wash: s.wash.length };
	marks();
	flush(s);
	const out = chunks.join('');
	chunks = undefined;
	return out;
}

const fill = (s: Sheet, pts: P[], colour: string, w = 1.1) => {
	flush(s);
	s.wash += `<path fill="${colour}" d="${pathOf(pts, true)}"/>`;
	s.ink += ring(pts, w * 0.9, s.seed++);
	flush(s);
};

/** Rounds a polygon's corners (two passes of corner cutting), for soft things: heads, hats, cloth. */
function soft(pts: P[]): P[] {
	let out = pts;
	for (let pass = 0; pass < 2; pass++)
		out = out.flatMap(([ax, ay], i) => {
			const [bx, by] = out[(i + 1) % out.length]!;
			return [[ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]] as P[];
		});
	return out;
}

/** A thick limb along a polyline, `w` half-width, round at both ends. */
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

const limb = (s: Sheet, pts: P[], w: number, colour: string, line = 1) => fill(s, limbShape(pts, w), colour, line);
const hand = (s: Sheet, x: number, y: number, skin: string, r = 3) => fill(s, ellipse(x, y, r, r * 0.9, 16), skin, 0.9);

type Face = { mouth: 'smile' | 'flat' | 'grin' | 'oh'; look: number; down?: boolean; brows?: boolean };

function face(s: Sheet, cx: number, cy: number, f: Face) {
	for (const side of [-1, 1]) {
		const x = cx + side * 3 + f.look;
		dot(s, x, cy - 1 + (f.down ? 0.7 : 0), 0.85);
		if (f.brows) pen(s, [[x - 1.5, cy - 4.8], [x + 1.5, cy - 5.2]], 0.7);
	}
	const mx = cx + f.look * 0.6;
	const my = cy + 3.6;
	if (f.mouth === 'smile') pen(s, arc(mx, my - 1, 2.4, 1.4, 25, 155, 8), 0.8);
	if (f.mouth === 'flat') pen(s, [[mx - 1.8, my], [mx + 1.8, my]], 0.8);
	if (f.mouth === 'grin') fill(s, [[mx - 3, my - 0.8], [mx + 3, my - 0.8], ...arc(mx, my - 0.8, 3, 2.2, 0, 180, 8).slice(1, -1)], WHITE, 0.7);
	if (f.mouth === 'oh') fill(s, ellipse(mx, my, 1.3, 1.7, 12), MOUTH, 0.6);
}

// The course, 280 x 170: one ground line with a few tufts of grass, the tee, and the green with its pin far off to the right.
const course = sheet(41001);
{
	const s = course;
	pen(s, [[0, 150.2], [70, 149.8], [140, 150.2], [210, 149.8], [280, 150.1]], 1.4);
	for (const x of [8, 98, 182, 214, 236]) {
		pen(s, [[x, 150], [x - 1.4, 146]], 0.6);
		pen(s, [[x + 2, 150], [x + 2.4, 145]], 0.6);
		pen(s, [[x + 4, 150], [x + 5.4, 146.6]], 0.6);
	}
}
const courseParts = layered(course, () => {
	const s = course;
	fill(s, ellipse(256, 150.4, 22, 3.4, 40), LAWN, 0.9);
	fill(s, ellipse(262, 150.6, 3, 1.1, 16), DEEP, 0.6);
	fill(s, [[261.4, 108.4], [262.8, 108.4], [262.8, 150.4], [261.4, 150.4]], WHITE, 0.6);
	fill(s, [[262.8, 108.8], [275, 112.4], [262.8, 116.2]], WHITE, 0.9);
	fill(s, [[135.6, 147.2], [140.4, 147.2], [139, 148.6], [138.6, 152.6], [137.4, 152.6], [137, 148.6]], TAN, 0.6);
});
write(`${NAME}-course`, finish(course, '0 0 280 170', [], courseParts));

// The bag, 62 x 60 drawn at (18, 94): two stand legs behind it, a red body with one white stripe, a dark collar and base, a strap down its side.
const bag = sheet(41101);
const BODY: P[] = [[12, 6], [48, 6], [47.2, 52], [12.8, 52]];
pen(bag, [[44, 24], [56, 56.4]], 1.2);
pen(bag, [[42, 26], [51.4, 56.6]], 1);
const bagParts = layered(bag, () => {
	const s = bag;
	fill(s, BODY, RED, 1.3);
	s.hatch += hatch([[40, 9], [46.8, 9], [46.4, 49], [40.4, 49]], -0.9, 2.6, s.seed++, { cluster: 4, skip: 0.2 });
	flush(s);
	s.wash += `<path fill="${WHITE}" d="${pathOf([[12.25, 22], [47.75, 22], [47.6, 29], [12.4, 29]], true)}"/>`;
	pen(s, [[12.6, 22], [47.4, 22]], 0.8);
	pen(s, [[12.7, 29], [47.3, 29]], 0.8);
	flush(s);
	fill(s, [[11.4, 49.4], [48.6, 49.4], [48, 56.4], [12, 56.4]], DEEP, 1.1);
	fill(s, limbShape([[47.6, 10], [52, 23], [48, 36]], 1.8), TAN, 0.8);
	fill(s, [[10, 1.4], [50, 1.4], [49.4, 7.4], [10.6, 7.4]], DEEP, 1.2);
});
write(`${NAME}-bag`, finish(bag, '0 0 62 60', [], bagParts));

// The four clubs, 36 x 92 each: the grip's middle at (18, 8), the head's middle `length` below it, heads drawn large to grab.
const BIG = 1.15;
write(
	`${NAME}-clubs`,
	frames(41201, 36, 92, 4, (s, edge, i) => {
		const x = edge + 6;
		const club = CLUBS.find((one) => one.frame === i);
		const head = 8 + (club?.length ?? 60);
		const at = (pts: P[]): P[] => pts.map(([px, py]) => [x + 12 + (px - 12) * BIG, head + (py - head) * BIG]);
		// The shaft and the chicken's legs are page ink: chalk in dark.
		pen(s, [[x + 12, 14.5], [x + 12, head - [5, 5, 4, 22][i]!]], 0.9);
		if (i === 3)
			for (const dx of [-2, 2]) {
				pen(s, at([[12 + dx * 0.4, head - 18.5], [12 + dx, head - 15], [12 + dx * 0.8, head - 11.6]]), 0.9);
				pen(s, at([[12 + dx * 0.4, head - 18.5], [12 + dx * 1.8, head - 19.4]]), 0.7);
			}
		return layered(s, () => {
			const grip = [RED, BLUE, GREEN, PURPLE][i]!;
			fill(s, [[x + 10.2, 0.8], [x + 13.8, 0.8], [x + 13.4, 15], [x + 10.6, 15]], grip, 0.8);
			if (i === 0) {
				fill(s, soft(at([[10, head - 6], [13, head - 7], [19, head - 6], [23, head - 2], [22.5, head + 3.4], [17, head + 5.2], [11, head + 4], [9.6, head]])), NAVY, 1.2);
				pen(s, at([[11.6, head + 2.4], [21, head + 1.6]]), 0.55);
				return;
			}
			if (i === 1) {
				fill(s, at([[10.6, head - 6], [13.6, head - 6], [14, head - 2.5], [22.5, head - 1], [23, head + 3.4], [11, head + 3.6], [10, head]]), STEEL, 1.1);
				for (const dy of [0, 1.8]) pen(s, at([[14.4, head + dy], [21.4, head + dy + 0.3]]), 0.45);
				return;
			}
			if (i === 2) {
				fill(s, at([[11.2, head - 4.4], [13, head - 4.4], [12.8, head - 1.6], [11.4, head - 1.6]]), STEEL, 0.8);
				fill(s, at([[4.5, head - 2], [19.5, head - 2.2], [19.9, head + 3], [4.1, head + 3.2]]), STEEL, 1.2);
				pen(s, at([[12, head - 1.4], [12, head + 2.4]]), 0.6);
				return;
			}
			// The rubber chicken, held by its feet: one outline for body, neck and head; comb and beak tucked behind the head.
			fill(s, soft(at([[9.4, head + 12], [6.6, head + 15.6], [9.2, head + 15], [10.6, head + 17], [12.4, head + 13.6]])), RED, 0.8);
			fill(s, at([[13.6, head + 9.6], [18.6, head + 11.6], [13.8, head + 13.2]]), BEAK, 0.8);
			fill(s, soft(at([[6.4, head - 12], [12, head - 12.8], [17.6, head - 12.4], [19.4, head - 4], [17, head + 2.6], [14.2, head + 4.2], [14, head + 8.4], [14.8, head + 11], [14, head + 13.4], [11.6, head + 14.4], [9.2, head + 13.6], [8.8, head + 11.2], [9.6, head + 8], [9.6, head + 4.2], [7, head + 2.6], [4.6, head - 4]])), CHICK, 1.2);
			const [[ex, ey]] = at([[11.6, head + 10.2]]) as [P];
			dot(s, ex, ey, 0.9);
		});
	}),
);

// Hands on a grip, 12 x 14: the golfer's (a white glove over a brown hand), the caddie's (two pale hands).
write(
	`${NAME}-hands`,
	frames(41301, 12, 14, 2, (s, x, i) =>
		layered(s, () => {
			if (i === 0) {
				fill(s, [[x + 2.4, 7], [x + 9.6, 7], [x + 9.4, 12.6], [x + 2.6, 12.6]], BROWN, 0.8);
				fill(s, [[x + 2.4, 1.4], [x + 9.6, 1.4], [x + 9.8, 7.2], [x + 2.2, 7.2]], WHITE, 0.8);
				return;
			}
			fill(s, [[x + 2.4, 7], [x + 9.6, 7], [x + 9.4, 12.8], [x + 2.6, 12.8]], PALE, 0.8);
			fill(s, [[x + 2.4, 1.2], [x + 9.6, 1.2], [x + 9.8, 7], [x + 2.2, 7]], PALE, 0.8);
		}),
	),
);

// The ball, 8 x 8.
write(
	`${NAME}-ball`,
	frames(41501, 8, 8, 1, (s) =>
		layered(s, () => {
			fill(s, ellipse(4, 4, 3, 3, 20), WHITE, 0.8);
		}),
	),
);

// The golfer, 56 x 96 drawn at (108, 56), facing us with the target to our right; the ground is at y 94, the hands on the club at address are at (28, 50).
// Frames: idle (looking at the caddie), address, top of the backswing, follow-through, a hand out for a club (toe up, toe down).
type Pose = { arms: [P[], P[]]; f: Face; feet: [P, P] };
const AT_ADDRESS: [P[], P[]] = [[[21, 33], [24, 42], [27, 49]], [[35, 33], [32, 42], [29, 49]]];
const ASKING: [P[], P[]] = [[[21, 33], [12, 40], [5, 44]], [[35, 33], [44, 43], [37, 53]]];
const GOLFER: Pose[] = [
	{ arms: [[[21, 33], [21, 44], [27, 51]], [[35, 33], [35, 44], [29, 51]]], f: { mouth: 'smile', look: -1.4 }, feet: [[20, 93], [36, 93]] },
	{ arms: AT_ADDRESS, f: { mouth: 'flat', look: 0.4, down: true }, feet: [[17, 93], [39, 93]] },
	{ arms: [[[21, 33], [13, 30], [17, 21]], [[35, 33], [26, 30], [19, 21]]], f: { mouth: 'flat', look: 0.4, down: true }, feet: [[17, 93], [39, 93]] },
	{ arms: [[[21, 33], [32, 30], [43, 17]], [[35, 33], [46, 28], [45, 17]]], f: { mouth: 'grin', look: 1.6 }, feet: [[22, 91], [39, 93]] },
	{ arms: ASKING, f: { mouth: 'flat', look: -1.6, brows: true }, feet: [[17, 93], [39, 90]] },
	{ arms: ASKING, f: { mouth: 'flat', look: -1.6, brows: true }, feet: [[17, 93], [39, 93]] },
];
write(
	`${NAME}-golfer`,
	frames(41901, 56, 96, GOLFER.length, (s, x, i) =>
		layered(s, () => {
			const pose = GOLFER[i] ?? GOLFER[0];
			if (!pose) return;
			const at = (pts: P[]): P[] => pts.map(([px, py]) => [x + px, py]);
			const [[lx, ly], [rx, ry]] = pose.feet;
			limb(s, at([[24, 57], [lx + 2, 76], [lx + 1, ly - 4]]), 4.2, TROUSER);
			limb(s, at([[32, 57], [rx - 2, 76], [rx - 1, ry - 4]]), 4.2, TROUSER);
			fill(s, at([[lx - 6, ly + 1], [lx - 5, ly - 3.5], [lx + 3.5, ly - 3.5], [lx + 4, ly + 1]]), WHITE, 0.9);
			const toe = i === 4 ? 3 : 0;
			if (i === 3) fill(s, at([[rx - 2, ry + 1], [rx - 1, ry - 4], [rx + 4, ry - 5.4], [rx + 6.5, ry + 1]]), WHITE, 0.9);
			else fill(s, at([[rx - 4, ry + 1 - toe], [rx - 3.5, ry - 3.5], [rx + 5, ry - 3.5 - toe], [rx + 6, ry + 1 - toe]]), WHITE, 0.9);
			fill(s, at([[25.5, 24], [30.5, 24], [30.5, 31], [25.5, 31]]), BROWN, 0.8);
			fill(s, soft(at([[20, 32], [25, 30], [28, 32.4], [31, 30], [36, 32], [37, 46], [35.5, 59], [20.5, 59], [19, 46]])), BLUE, 1.3);
			fill(s, at([[20.4, 55.6], [35.6, 55.6], [35.5, 59.2], [20.5, 59.2]]), DEEP, 0.7);
			fill(s, at([[24.6, 30], [28, 33.6], [31.4, 30], [28, 31.4]]), WHITE, 0.6);
			for (const arm of pose.arms) {
				const pts = at(arm);
				limb(s, pts, 2.5, BROWN, 0.9);
				const [sx, sy] = pts[0] ?? [0, 0];
				const [ex, ey] = pts[1] ?? [0, 0];
				limb(s, [[sx, sy], [sx + (ex - sx) * 0.4, sy + (ey - sy) * 0.4]], 3.2, BLUE, 1);
			}
			if (i === 0) {
				hand(s, x + 27, 51, BROWN, 3);
				hand(s, x + 29.4, 52.6, WHITE, 2.8);
			}
			if (i >= 4) {
				hand(s, x + 37, 53, BROWN, 2.8);
				hand(s, x + 5, 44, WHITE, 3);
			}
			const cx = x + 28 + (i === 3 ? 1 : 0);
			fill(s, ellipse(cx, 19, 7.4, 8.6, 40), BROWN, 1.2);
			fill(s, soft([[cx - 7.6, 14.6], [cx - 7, 9], [cx - 2, 6.4], [cx + 3, 6.6], [cx + 7, 9.4], [cx + 7.6, 14.6]]), WHITE, 1.1);
			const brim = pose.f.look * 1.6;
			fill(s, [[cx - 8.6 + brim, 15.6], [cx + 8.6 + brim, 15.4], [cx + 7 + brim, 13.4], [cx - 7 + brim, 13.6]], RED, 0.8);
			face(s, cx, 20.4, pose.f);
		}),
	),
);

// The caddie, 48 x 92 with 4 to spare each side, drawn at (60, 60): a white bib with a big 7 over a green shirt, a bucket hat; ground at y 90.
// Frames: idle, reaching into the bag (his left arm is its own sprite, stretched to the club), holding a club out; a club he holds carries its own drawing of his hand.
type Stance = { arms: [P[], P[]]; f: Face; stride: number; tilt: number; hands: [boolean, boolean] };
const DOWN: [P[], P[]] = [[[15, 30], [12, 42], [13, 53]], [[33, 30], [36, 42], [35, 53]]];
const CADDIE: Stance[] = [
	{ arms: DOWN, f: { mouth: 'smile', look: 1.2 }, stride: 0, tilt: 0, hands: [true, true] },
	{ arms: [[[15, 30], [13.5, 30.6], [12.5, 31.2]], DOWN[1]], f: { mouth: 'flat', look: -1.8 }, stride: 2, tilt: -1, hands: [false, true] },
	{ arms: [[[15, 30], [21, 44], [34.5, 57.8]], [[33, 30], [37, 44], [34.5, 57.8]]], f: { mouth: 'grin', look: 1.8 }, stride: 0, tilt: 0, hands: [false, false] },
];
write(
	`${NAME}-caddie`,
	frames(42001, 56, 92, CADDIE.length, (s, edge, i) =>
		layered(s, () => {
			const x = edge + 4;
			const pose = CADDIE[i] ?? CADDIE[0];
			if (!pose) return;
			const at = (pts: P[]): P[] => pts.map(([px, py]) => [x + px, py]);
			const d = pose.stride;
			limb(s, at([[20, 55], [20 - d * 0.6, 72], [19 - d, 85]]), 3.9, TAN);
			limb(s, at([[28, 55], [28 + d * 0.6, 72], [29 + d, 85]]), 3.9, TAN);
			fill(s, at([[13 - d, 90.4], [14 - d, 85.4], [22 - d, 85.4], [23 - d, 90.4]]), BOOT, 0.8);
			fill(s, at([[25 + d, 90.4], [26 + d, 85.4], [34 + d, 85.4], [35 + d, 90.4]]), BOOT, 0.8);
			const t = pose.tilt;
			fill(s, at([[21.4, 22], [26.6, 22], [26.6, 29], [21.4, 29]]), PALE, 0.8);
			fill(s, soft(at([[13 + t, 30], [20, 27.5], [24, 30], [28, 27.5], [35 + t, 30], [36, 44], [34, 58], [14, 58], [12, 44]])), GREEN, 1.3);
			fill(s, at([[16.4 + t, 31.4], [31.6 + t, 31.4], [32.4, 46], [31.6, 57.4], [16.4, 57.4], [15.6, 46]]), WHITE, 1);
			pen(s, at([[20.6 + t, 38.4], [27.4 + t, 38], [23.6 + t, 49.4]]), 1.3);
			for (const [n, arm] of pose.arms.entries()) {
				const pts = at(arm);
				limb(s, pts, 2.6, PALE, 0.9);
				const [sx, sy] = pts[0] ?? [0, 0];
				const [ex, ey] = pts[1] ?? [0, 0];
				limb(s, [[sx, sy], [sx + (ex - sx) * 0.42, sy + (ey - sy) * 0.42]], 3.4, GREEN, 1);
				const [hx, hy] = pts[pts.length - 1] ?? [0, 0];
				if (pose.hands[n]) hand(s, hx, hy, PALE, 3);
			}
			const cx = x + 24 + t;
			fill(s, ellipse(cx, 16, 7.2, 8.4, 40), PALE, 1.2);
			face(s, cx, 16.8, pose.f);
			fill(s, soft([[cx - 10, 11.6], [cx - 6.6, 9.4], [cx - 5.6, 3], [cx, 1.2], [cx + 5.6, 3], [cx + 6.6, 9.4], [cx + 10, 11.6], [cx, 10.8]]), TAN, 1.1);
		}),
	),
);

// His reaching arm, 44 x 8: the shoulder end at (3, 4), stretched and turned to the club he takes hold of.
write(
	`${NAME}-arm`,
	frames(42101, 44, 8, 1, (s) =>
		layered(s, () => {
			limb(s, [[3, 4], [41, 4]], 2.6, PALE, 0.9);
			limb(s, [[3, 4], [11, 4]], 3.4, GREEN, 1);
		}),
	),
);
