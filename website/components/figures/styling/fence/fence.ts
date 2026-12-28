// Two back gardens seen from your upstairs window: your lawn and sprinkler on the left, the fence, the neighbour's striped lawn and deckchair on the right, and the sun over both.
import { box, curve, ellipse, hatch, line, outline, shape, stroke, wash, at } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';
import { clipTo, seeded } from '../../ink/ink.ts';
import { SUN_FROM, SUN_TO } from './model.ts';

export const W = 680;
export const H = 440;
const VP: P = [250, 96];
const BACK = 150;
const NEAR: P = [404, H];
const RISE = 92;
const T_BACK = (H - BACK) / (H - VP[1]);

const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** A point on the fence's foot: t is 0 at the nearest post and 1 at the vanishing point. */
const foot = (t: number): P => mix(NEAR, VP, t);
/** A point on the fence face, `h` of the way up from its foot. */
const face = (t: number, h: number): P => {
	const [x, y] = foot(t);
	return [x, y - RISE * (1 - t) * h];
};
/** Posts at even steps along the ground, closer together as they recede. */
const POSTS = Array.from({ length: 24 }, (_, k) => 1 - 1 / (1 + k * 0.42)).filter((t) => t < T_BACK);
const NEAR_POINTS = [0.1, 0.24, 0.38, 0.52];

const YARD: P[] = [[0, BACK], foot(T_BACK), NEAR, [0, H]];
const NEXT: P[] = [foot(T_BACK), [W, BACK], [W, H], NEAR];

function tufts(area: P[], count: number, seed: number): string {
	const rnd = seeded(seed);
	const xs = area.map((p) => p[0]);
	const out: string[] = [];
	for (let i = 0; out.length < count && i < count * 8; i++) {
		const x = Math.min(...xs) + rnd() * (Math.max(...xs) - Math.min(...xs));
		const y = BACK + 8 + rnd() * (H - BACK - 10);
		if (clipTo([[x, y], [x + 0.1, y], [x, y + 0.1]], area).length < 3) continue;
		const s = 0.5 + ((y - BACK) / (H - BACK)) * 1.1;
		const blades: P[][] = [
			[[x - 3 * s, y - 5 * s], [x, y]],
			[[x, y - 7 * s], [x + 0.5, y]],
			[[x + 3.5 * s, y - 5 * s], [x + 1, y]],
		];
		out.push(blades.map((b) => shape(b, false)).join(''));
	}
	return out.join('');
}

function hedge(from: number, to: number, seed: number) {
	const rnd = seeded(seed);
	const tops: P[] = [];
	for (let x = from; x <= to; x += 14) tops.push([x, 118 + rnd() * 8]);
	const bumps = curve(tops, 6);
	const body: P[] = [[from, BACK], ...bumps, [to, BACK]];
	return {
		fill: shape(body),
		ink: line(bumps, { w: 1.3, heavy: 0.8, seed: seed + 1 }) + line([[from, BACK], [to, BACK]], { w: 1, seed: seed + 2, over: 0.4 }),
		tone: hatch(body, 1.1, 3.4, seed + 3, { cluster: 4, skip: 0.35, trim: 0.5 }),
	};
}

/** A file tab: a paper tab with rounded top corners, its name written on it. */
function tab(x: number, y: number, width: number, seed: number) {
	const outlinePts: P[] = [[x, y + 30], ...curve([[x + 2, y + 8], [x + 10, y], [x + width - 10, y], [x + width - 2, y + 8]], 4), [x + width, y + 30]];
	return {
		paper: shape(outlinePts),
		ink: line(outlinePts, { w: 1.3, heavy: 0.6, seed }),
		x: at(x + width / 2),
		y: at(y + 21),
	};
}

/** A plant label pushed into the lawn: a white tag on a short stick. */
function stake(x: number, y: number, seed: number) {
	const tag = box(x - 34, y - 46, x + 34, y - 18, 4);
	const stick: P[] = [[x - 3, y - 18], [x + 3, y - 18], [x + 1.5, y], [x - 1.5, y]];
	return {
		paper: shape(tag),
		wood: shape(stick),
		ink: outline(tag, { w: 1.2, heavy: 0.8, seed }) + outline(stick, { w: 1, seed: seed + 1 }),
		shade: hatch(ellipse(x + 4, y + 1, 12, 3, 12), 0.2, 2.2, seed + 2, { cluster: 3 }),
		x: at(x),
		y: at(y - 26),
	};
}

function fence() {
	const facePoly: P[] = [face(0, 1), face(T_BACK, 1), foot(T_BACK), foot(0)];
	const posts = POSTS.map((t, k) => {
		const s = 1 - t;
		const [x0, y0] = foot(t);
		const [, y1] = face(t, 1.08);
		const post = box(x0 - 4 * s, y1, x0 + 4 * s, y0 + 1);
		return { fill: shape(post), ink: outline(post, { w: 1.1 * Math.max(0.5, s), heavy: 0.6, seed: 4100 + k }) };
	});
	const boards = POSTS.flatMap((t, k) => {
		const next = POSTS[k + 1] ?? T_BACK;
		return [1, 2, 3].map((j) => {
			const u = t + ((next - t) * j) / 4;
			return shape([face(u, 0.97), foot(u)], false);
		});
	}).join('');
	const rails = [0.28, 0.78].map((h, i) => line([face(0, h), face(T_BACK, h)], { w: 0.9, seed: 4300 + i, over: 0.4 })).join('');
	const edge = line([face(0, 1), face(T_BACK, 1)], { w: 1.6, heavy: 0.8, seed: 4310 }) + line([foot(0), foot(T_BACK)], { w: 1.8, heavy: 1, seed: 4311 });
	const grain = hatch(facePoly, 1.45, 3.1, 4320, { cluster: 4, skip: 0.45, trim: 0.55 });
	const wet = NEAR_POINTS.map((t, i) => {
		const strip: P[] = [face(t - 0.05, 0.75), face(t + 0.05, 0.75), foot(t + 0.05), foot(t - 0.05)];
		return hatch(strip, 1.5, 1.6, 4330 + i, { cluster: 5, skip: 0.15, trim: 0.25 });
	}).join('');
	const footShade = hatch([foot(0), foot(T_BACK), mix(foot(T_BACK), [W, BACK], 0.03), [NEAR[0] + 30, H]], 0.5, 2.4, 4340, { cluster: 4, skip: 0.3 });
	return {
		paper: shape(facePoly),
		posts: posts.map((p) => p.fill).join(''),
		ink: posts.map((p) => p.ink).join('') + rails + edge,
		boards,
		grain,
		wet,
		shade: footShade,
	};
}

/** An oscillating sprinkler on its sled, with the hose running back to the house. */
function sprinkler() {
	const [cx, cy] = [150, 372];
	const sled = box(cx - 48, cy, cx + 48, cy + 16, 7);
	const legs = [-1, 1].map((side) => box(cx + side * 40 - 5, cy - 26, cx + side * 40 + 5, cy + 2, 2));
	const bar: P[] = curve([[cx - 40, cy - 22], [cx - 20, cy - 34], [cx, cy - 37], [cx + 20, cy - 34], [cx + 40, cy - 22]], 6);
	const tube: P[] = [...bar, ...bar.slice().reverse().map(([x, y]): P => [x, y + 7])];
	const holes = [-28, -14, 0, 14, 28].map((dx) => shape(ellipse(cx + dx, cy - 33 + Math.abs(dx) * 0.28, 1.6, 1.6, 8))).join('');
	const hose = curve([[cx - 48, cy + 8], [cx - 80, cy + 18], [cx - 110, cy + 44], [cx - 150, cy + 60]], 8);
	const hit = shape(box(cx - 60, cy - 50, cx + 60, cy + 26));
	const shadow = hatch(ellipse(cx + 6, cy + 18, 58, 7, 22), 0.15, 2, 4410, { cluster: 4, skip: 0.2 });
	return {
		fill: shape(sled) + legs.map((l) => shape(l)).join('') + shape(tube),
		wash: wash(sled, 4401, 2, 2) + wash(tube, 4402, 2, 2),
		ink: outline(sled, { w: 1.4, heavy: 1, seed: 4403 }) + legs.map((l, i) => outline(l, { w: 1.1, seed: 4404 + i })).join('') + outline(tube, { w: 1.3, heavy: 0.8, seed: 4406 }) + holes,
		hose: line(hose, { w: 3.2, heavy: 1, seed: 4407 }),
		shadow,
		hit,
	};
}

/** The water: arcs from the sprinkler's holes that land on the fence or on your lawn, and the splashes where they hit. */
function spray() {
	const from: P = [150, 336];
	const arcs = NEAR_POINTS.map((t, i) => {
		const to = face(t, 0.62);
		const top: P = [(from[0] + to[0]) / 2, Math.min(from[1], to[1]) - 70 - i * 6];
		return shape(curve([from, top, to], 12), false);
	});
	const short = [[60, 400], [210, 420], [100, 300]].map((p, i) => {
		const to = p as P;
		const top: P = [(from[0] + to[0]) / 2, Math.min(from[1], to[1]) - 50 - i * 10];
		return shape(curve([from, top, to], 10), false);
	});
	const splash = NEAR_POINTS.map((t, i) => {
		const [x, y] = face(t, 0.62);
		const s = 1 - t;
		return [-0.9, -0.3, 0.3, 0.9].map((a, j) => stroke([[x - Math.cos(a) * 3 * s, y - Math.sin(a) * 3 * s - 2], [x - Math.cos(a) * 11 * s, y - Math.sin(a) * 11 * s - 4]], { w: 0.8, seed: 4500 + i * 4 + j, over: 0.2 })).join('');
	}).join('');
	return { arcs: arcs.join('') + short.join(''), splash };
}

/** What a wet lawn shows: puddle washes and glints, all on your side of the fence. */
function wet() {
	const spots: [number, number, number][] = [[250, 330, 30], [300, 400, 38], [120, 420, 30], [200, 250, 22], [70, 330, 22], [240, 190, 14]];
	const puddles = spots.map(([x, y, r], i) => wash(ellipse(x, y, r, r * 0.28, 18), 4600 + i, 1.5, 2)).join('');
	const glints = spots.map(([x, y, r], i) => stroke([[x - r * 0.4, y - 1], [x + r * 0.2, y - 2]], { w: 1, seed: 4620 + i, over: 0.2 })).join('');
	return { puddles, glints };
}

function sun() {
	const disc = ellipse(0, 0, 25, 25, 30);
	const rays = Array.from({ length: 10 }, (_, i) => {
		const a = (i / 10) * Math.PI * 2 + 0.2;
		return stroke([[Math.cos(a) * 33, Math.sin(a) * 33], [Math.cos(a) * 44, Math.sin(a) * 44]], { w: 1.4, seed: 4700 + i, over: 0.3 });
	}).join('');
	return {
		disc: shape(disc),
		wash: wash(disc, 4710, 2, 2),
		ink: outline(disc, { w: 1.5, heavy: 1, seed: 4711 }),
		rays,
		hit: shape(ellipse(0, 0, 54, 54, 24)),
		from: [at(SUN_FROM[0]), at(SUN_FROM[1])] as P,
		travel: [at(SUN_TO[0] - SUN_FROM[0]), at(SUN_TO[1] - SUN_FROM[1])] as P,
		label: [at(-40), at(8)] as P,
	};
}

function sky() {
	return {
		paper: shape(box(0, 0, W, BACK)),
		guides: shape([[0, VP[1]], [W, VP[1]]], false),
		path: shape([SUN_FROM, SUN_TO], false),
	};
}

/** The neighbour's side: their hedge, a lawn mown in stripes, a deckchair and their tab and plant label. */
function nextDoor() {
	const stripes: string[] = [];
	for (let k = 0; k < 14; k++) {
		if (k % 2) continue;
		const a: P = [404 + k * 70, H + 60];
		const b: P = [404 + (k + 1) * 70, H + 60];
		const ray = (p: P): P => mix(VP, p, 1.4);
		const band = clipTo([VP, ray(a), ray(b)], NEXT);
		if (band.length > 2) stripes.push(shape(band));
	}
	const chairX = 560;
	const chairY = 300;
	const canvas: P[] = [[chairX - 30, chairY - 58], [chairX + 26, chairY - 58], [chairX + 34, chairY + 4], [chairX - 26, chairY + 4]];
	const frame = [
		line([[chairX - 34, chairY - 62], [chairX - 22, chairY + 34]], { w: 1.6, heavy: 0.8, seed: 4901 }),
		line([[chairX + 30, chairY - 62], [chairX + 40, chairY + 34]], { w: 1.6, heavy: 0.8, seed: 4902 }),
		line([[chairX - 40, chairY + 32], [chairX - 24, chairY - 2]], { w: 1.4, seed: 4903 }),
		line([[chairX + 46, chairY + 32], [chairX + 36, chairY - 2]], { w: 1.4, seed: 4904 }),
		line([[chairX - 30, chairY + 6], [chairX + 38, chairY + 6]], { w: 1.4, seed: 4905 }),
	].join('');
	const canvasStripes = [-16, -2, 12].map((dx, i) => stroke([[chairX + dx, chairY - 56], [chairX + dx + 6, chairY + 2]], { w: 3.4, seed: 4910 + i, over: 0.1 })).join('');
	const pot: P[] = [[620, 372], [652, 372], [646, 402], [626, 402]];
	const leaves = [[-10, -22], [0, -30], [10, -20]].map(([dx, dy], i) => outline(ellipse(636 + (dx ?? 0), 368 + (dy ?? 0), 6, 13, 14), { w: 1, seed: 4920 + i })).join('');
	return {
		lawn: shape(NEXT),
		stripes: stripes.join(''),
		edge: line([foot(T_BACK), [W, BACK]], { w: 1, seed: 4930 }),
		tufts: tufts(NEXT, 26, 4940),
		hedge: hedge(272, W, 4950),
		chair: { canvas: shape(canvas), ink: outline(canvas, { w: 1.3, heavy: 0.8, seed: 4960 }) + frame + canvasStripes, shade: hatch(ellipse(chairX + 10, chairY + 36, 52, 8, 20), 0.15, 2, 4961, { cluster: 4, skip: 0.2 }) },
		pot: { clay: shape(pot), ink: outline(pot, { w: 1.2, heavy: 0.8, seed: 4970 }) + leaves },
		tab: tab(296, 92, 168, 4980),
		stake: stake(470, 404, 4990),
	};
}

/** Your side: your hedge, your lawn, the wet look the sprinkler gives it, the fence, the sprinkler and the sun. */
export function drawing() {
	return {
		width: at(W),
		height: at(H),
		designWidth: W,
		sky: sky(),
		yard: {
			lawn: shape(YARD),
			tufts: tufts(YARD, 34, 5000),
			hedge: hedge(0, 276, 5100),
			wet: wet(),
			tab: tab(14, 12, 136, 5200),
			stake: stake(84, 300, 5300),
		},
		fence: fence(),
		sprinkler: sprinkler(),
		spray: spray(),
		sun: sun(),
		nextDoor: nextDoor(),
	};
}
