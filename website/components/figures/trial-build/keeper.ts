// The goalkeeper: a goal with an ink net, a keeper drawn in a set of dive and catch poses from one skeleton, and a ball on the spot with a code tag, all frozen into keeper.art.ts.
import { ellipse, jitter } from '../ink/desk.ts';
import { hatch, line, outline, type P, pathOf, resample, seeded, stroke, wash } from '../ink/ink.ts';
import { pencil } from '../ink/plane.ts';
import { MISTAKES, MOUTH as AIM_BOX } from './keeper-model.ts';
import { cross, MONO, rect, strike, tick, washOver } from './sheet.ts';

export const VIEW = { w: 560, h: 430 } as const;
const GROUND = 246;
const BAR = { x0: 92, x1: 468, y0: 52, y1: 64, post: 12 } as const;
const MOUTH = { x0: BAR.x0 + BAR.post, x1: BAR.x1 - BAR.post, y0: BAR.y1, y1: GROUND } as const;
const SPOT: P = [280, 318];
const BALL_R = 19;
const TAG = { x: 128, y: 346, w: 304, h: 80, size: 21 } as const;
/** The ball shrinks to this as it flies into the goal. */
export const FAR = 0.78;
export const GLOVE_R = 11.5;

const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
const mul = (a: P, k: number): P => [a[0] * k, a[1] * k];
const unit = (a: P): P => {
	const l = Math.hypot(a[0], a[1]) || 1;
	return [a[0] / l, a[1] / l];
};

/** A closed outline around a polyline `r` wide on each side, with round ends: an arm, a leg. */
function tube(pts: P[], r: number): P[] {
	const path = resample(pts, 2);
	const normals = path.map((_, i) => {
		const a = path[Math.max(0, i - 1)]!;
		const b = path[Math.min(path.length - 1, i + 1)]!;
		const d = unit(sub(b, a));
		return [-d[1], d[0]] as P;
	});
	const left = path.map((p, i) => add(p, mul(normals[i]!, r)));
	const right = path.map((p, i) => sub(p, mul(normals[i]!, r)));
	const cap = (c: P, n: P, flipSide: boolean): P[] =>
		Array.from({ length: 7 }, (_, k) => {
			const a = Math.atan2(n[1], n[0]) + (flipSide ? Math.PI : 0) - (k / 6) * Math.PI;
			return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r] as P;
		});
	return [...left, ...cap(path.at(-1)!, normals.at(-1)!, false).slice(1, -1), ...right.reverse(), ...cap(path[0]!, normals[0]!, true).slice(1, -1)];
}

/** A keeper's skeleton: head centre, neck, hip, and each arm and leg as elbow/knee then hand/foot. */
interface Skeleton {
	readonly head: P;
	readonly neck: P;
	readonly hip: P;
	readonly arms: readonly [readonly [P, P], readonly [P, P]];
	readonly legs: readonly [readonly [P, P], readonly [P, P]];
	readonly mouth: 'grin' | 'set' | 'smirk';
}

const READY: Skeleton = { head: [280, 126], neck: [280, 146], hip: [280, 194], arms: [[[248, 166], [228, 190]], [[312, 166], [332, 190]]], legs: [[[260, 220], [252, 243]], [[300, 220], [308, 243]]], mouth: 'set' };
const LOW_LEFT: Skeleton = { head: [200, 206], neck: [218, 220], hip: [268, 226], arms: [[[190, 208], [164, 212]], [[192, 234], [166, 232]]], legs: [[[296, 236], [324, 240]], [[294, 218], [322, 210]]], mouth: 'set' };
const SCOOP: Skeleton = { head: [276, 154], neck: [278, 172], hip: [282, 210], arms: [[[262, 198], [268, 214]], [[300, 200], [294, 216]]], legs: [[[260, 226], [252, 243]], [[304, 226], [310, 243]]], mouth: 'set' };
const CHEST: Skeleton = { head: [280, 128], neck: [280, 148], hip: [280, 198], arms: [[[256, 172], [266, 186]], [[304, 172], [294, 186]]], legs: [[[262, 222], [258, 243]], [[298, 222], [302, 243]]], mouth: 'set' };
const FACE: Skeleton = { head: [280, 128], neck: [280, 148], hip: [280, 198], arms: [[[254, 168], [264, 150]], [[306, 168], [296, 150]]], legs: [[[262, 222], [258, 243]], [[298, 222], [302, 243]]], mouth: 'set' };
const OVERHEAD: Skeleton = { head: [280, 130], neck: [280, 150], hip: [280, 198], arms: [[[256, 128], [266, 106]], [[304, 128], [294, 106]]], legs: [[[264, 222], [260, 243]], [[296, 222], [300, 243]]], mouth: 'set' };
const POINT: Skeleton = { head: [276, 126], neck: [280, 146], hip: [280, 196], arms: [[[258, 172], [266, 194]], [[314, 168], [334, 196]]], legs: [[[268, 222], [262, 243]], [[294, 222], [300, 243]]], mouth: 'smirk' };

const skeletonPoints = (s: Skeleton, f: (p: P) => P): Skeleton => ({
	head: f(s.head),
	neck: f(s.neck),
	hip: f(s.hip),
	arms: [[f(s.arms[0][0]), f(s.arms[0][1])], [f(s.arms[1][0]), f(s.arms[1][1])]],
	legs: [[f(s.legs[0][0]), f(s.legs[0][1])], [f(s.legs[1][0]), f(s.legs[1][1])]],
	mouth: s.mouth,
});

/** Where each glove sits: a little past the hand, along the forearm. */
const glovesOf = (s: Skeleton): [P, P] => s.arms.map(([elbow, hand]) => add(hand, mul(unit(sub(hand, elbow)), 5))) as [P, P];

/** Where the ball is held: past both gloves for a dive, between them for a catch. */
function ballPoint(s: Skeleton, kind: 'dive' | 'catch'): P {
	const [a, b] = glovesOf(s);
	const mid = mul(add(a, b), 0.5);
	if (kind === 'catch') return add(mid, [0, 1]);
	return add(mid, mul(unit(sub(mid, s.hip)), GLOVE_R + 19 * FAR - 8));
}

/** The low dive turned up about his trailing boot until the ball point sits at height `y`. */
function diveAt(y: number): Skeleton {
	const pivot = LOW_LEFT.legs[0][1];
	const turn = (a: number) => (p: P): P => {
		const [dx, dy] = sub(p, pivot);
		return [pivot[0] + dx * Math.cos(a) - dy * Math.sin(a), pivot[1] + dx * Math.sin(a) + dy * Math.cos(a)];
	};
	let lo = 0;
	let hi = 1.3;
	for (let i = 0; i < 40; i++) {
		const mid = (lo + hi) / 2;
		if (ballPoint(skeletonPoints(LOW_LEFT, turn(mid)), 'dive')[1] > y) lo = mid;
		else hi = mid;
	}
	return skeletonPoints(LOW_LEFT, turn((lo + hi) / 2));
}

/** A pose part way from one skeleton to another, for the heights between two drawn catches. */
const between = (a: Skeleton, b: Skeleton, t: number): Skeleton => {
	const pts = (s: Skeleton) => [s.head, s.neck, s.hip, ...s.arms.flat(), ...s.legs.flat()];
	const mixed = pts(a).map((p, i) => add(mul(p, 1 - t), mul(pts(b)[i]!, t)));
	let i = 0;
	return skeletonPoints(a, () => mixed[i++]!);
};

const mirror = (s: Skeleton): Skeleton => skeletonPoints(s, ([x, y]) => [560 - x, y]);

/** The heights the dives are drawn at, from the grass to just under the bar. */
const DIVES = [AIM_BOX.y1, 198, 166, 132, 96] as const;

/** Every pose: its skeleton, which side of the goal it covers, and whether it dives or catches. `ready` and `point` frame each shot. */
export const POSES: readonly { readonly name: string; readonly side: 'left' | 'centre' | 'right' | 'none'; readonly kind: 'dive' | 'catch'; readonly s: Skeleton }[] = [
	{ name: 'ready', side: 'none', kind: 'catch', s: READY },
	...DIVES.map((y, i) => ({ name: 'left' + i, side: 'left' as const, kind: 'dive' as const, s: i === 0 ? LOW_LEFT : diveAt(y) })),
	...DIVES.map((y, i) => ({ name: 'right' + i, side: 'right' as const, kind: 'dive' as const, s: mirror(i === 0 ? LOW_LEFT : diveAt(y)) })),
	{ name: 'scoop', side: 'centre', kind: 'catch', s: SCOOP },
	{ name: 'chest', side: 'centre', kind: 'catch', s: CHEST },
	{ name: 'chin', side: 'centre', kind: 'catch', s: between(CHEST, FACE, 0.5) },
	{ name: 'face', side: 'centre', kind: 'catch', s: FACE },
	{ name: 'brow', side: 'centre', kind: 'catch', s: between(FACE, OVERHEAD, 0.5) },
	{ name: 'overhead', side: 'centre', kind: 'catch', s: OVERHEAD },
	{ name: 'point', side: 'none', kind: 'catch', s: POINT },
];

function keeper(s: Skeleton, catching: readonly boolean[], seed: number) {
	const u = unit(sub(s.hip, s.neck));
	const n: P = [-u[1], u[0]];
	const shoulders: [P, P] = [add(s.neck, mul(n, 17)), sub(s.neck, mul(n, 17))];
	const hips: [P, P] = [add(s.hip, mul(n, 12)), sub(s.hip, mul(n, 12))];
	const near = (pts: [P, P], to: P) => (Math.hypot(pts[0][0] - to[0], pts[0][1] - to[1]) < Math.hypot(pts[1][0] - to[0], pts[1][1] - to[1]) ? pts[0] : pts[1]);
	const torso = jitter(resample([shoulders[0], shoulders[1], hips[1], hips[0]], 4, true), seed, 0.8);
	const shorts = jitter(resample([add(s.hip, mul(n, 13)), sub(s.hip, mul(n, 13)), add(sub(s.hip, mul(n, 15)), mul(u, 17)), add(add(s.hip, mul(n, 15)), mul(u, 17))], 4, true), seed + 1, 0.6);
	const legs = s.legs.map(([knee, foot]) => tube([near(hips, knee), knee, foot], 7));
	const arms = s.arms.map(([elbow, hand]) => tube([near(shoulders, elbow), elbow, hand], 6));
	const boots = s.legs.map(([knee, foot], i) => {
		const d = unit(sub(foot, knee));
		return jitter(ellipse(foot[0] + d[0] * 3, foot[1] + d[1] * 3, 9.5, 6, 16), seed + 10 + i, 0.4);
	});
	const gloves = s.arms.map(([elbow, hand], i) => {
		const d = unit(sub(hand, elbow));
		return jitter(ellipse(hand[0] + d[0] * 5, hand[1] + d[1] * 5, 11.5, 11, 20), seed + 20 + i, 0.6);
	});
	const head = jitter(ellipse(s.head[0], s.head[1], 14.5, 15.5, 28), seed + 30, 0.5);
	const up = mul(u, -1);
	const top = Math.atan2(up[1], up[0]);
	const hair: P[] = Array.from({ length: 12 }, (_, k) => [s.head[0] + Math.cos(top - 1.4 + (k / 11) * 2.8) * 14.5, s.head[1] + Math.sin(top - 1.4 + (k / 11) * 2.8) * 15.5] as P);
	const eye = (side: number) => pathOf(jitter(ellipse(s.head[0] + n[0] * 5 * side + up[0] * 1, s.head[1] + n[1] * 5 * side + up[1] * 1, 1.6, 1.8, 8), seed + 40 + side, 0.1), true);
	const m0 = add(add(s.head, mul(u, 6)), mul(n, -4));
	const m1 = add(add(s.head, mul(u, 6)), mul(n, 4));
	const mouth: P[] = s.mouth === 'smirk' ? [m0, add(add(s.head, mul(u, 6.5)), mul(n, 1)), add(m1, mul(u, -2.5))] : s.mouth === 'grin' ? [m0, add(s.head, mul(u, 8)), m1] : [m0, m1];
	const brow = s.mouth === 'smirk' ? line([add(add(s.head, mul(up, 5)), mul(n, -7)), add(add(s.head, mul(up, 4)), mul(n, -2))], { w: 1, seed: seed + 50 }) : '';
	const shade = (poly: P[], k: number) => hatch(poly, Math.atan2(u[1], u[0]) + 0.6, 2.4, seed + 60 + k, { cluster: 4, skip: 0.25, trim: 0.4 });
	return {
		legFill: legs.map((p) => pathOf(p, true)).join(''),
		legInk: legs.map((p, i) => outline(p, { w: 1.2, heavy: 1, centre: s.hip, seed: seed + 70 + i })).join('') + boots.map((p, i) => outline(p, { w: 1, seed: seed + 74 + i })).join(''),
		boots: boots.map((p) => pathOf(p, true)).join(''),
		torso: pathOf(torso, true),
		shorts: pathOf(shorts, true),
		bodyHatch: shade(torso, 0) + hatch(shorts, Math.atan2(u[1], u[0]) - 0.7, 1.6, seed + 62, { cluster: 6 }) + hatch(shorts, Math.atan2(u[1], u[0]) + 0.5, 2.2, seed + 63, { cluster: 5 }),
		bodyInk: outline(torso, { w: 1.5, heavy: 1.3, centre: add(s.neck, mul(u, 20)), seed: seed + 80 }) + outline(shorts, { w: 1.2, seed: seed + 81 }) + line([add(s.neck, mul(n, 5)), add(add(s.neck, mul(u, 7)), mul(n, 0)), sub(s.neck, mul(n, 5))], { w: 1, seed: seed + 82 }),
		armFill: arms.map((p) => pathOf(p, true)).join(''),
		armInk: arms.map((p, i) => outline(p, { w: 1.1, heavy: 0.9, centre: s.neck, seed: seed + 84 + i })).join('') + arms.map((p, i) => shade(p, 2 + i)).join(''),
		gloves: gloves.map((p) => pathOf(p, true)).join(''),
		catchGloves: gloves.filter((_, i) => catching[i]).map((p) => pathOf(p, true)).join(''),
		gloveInk: gloves.map((p, i) => outline(p, { w: 1.5, heavy: 1.2, centre: s.arms[i]![1], seed: seed + 88 + i })).join('') + gloves.map((p, i) => line([add(centreOf(p), mul(n, -3)), add(centreOf(p), mul(n, 3))], { w: 0.7, seed: seed + 90 + i })).join(''),
		head: pathOf(head, true),
		hair: pathOf(hair, true),
		hairHatch: hatch(hair, top + 1.2, 1.4, seed + 92, { cluster: 6 }),
		headInk: outline(head, { w: 1.3, heavy: 1, centre: s.head, seed: seed + 94 }) + eye(1) + eye(-1) + line(mouth, { w: 1, seed: seed + 96 }) + brow,
	};
}

const centreOf = (pts: P[]): P => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];

/** One straight thread of the net from `a` to `b`, clipped to the mouth, drawn by hand. */
function netLines(gap: number, seed: number) {
	const { x0, x1, y0, y1 } = MOUTH;
	const out: string[] = [];
	const rnd = seeded(seed);
	for (const dir of [1, -1]) {
		for (let c = -(y1 - y0); c < x1 - x0 + (y1 - y0); c += gap) {
			const pts: P[] = [];
			for (let t = 0; t <= y1 - y0; t += 14) {
				const x = x0 + c + dir * t * 0.9;
				const y = y0 + t;
				if (x >= x0 && x <= x1) pts.push([x + (rnd() - 0.5) * 0.9, y + (rnd() - 0.5) * 0.9]);
			}
			if (pts.length > 1) out.push(pathOf(pts));
		}
	}
	return out.join('');
}

function goal() {
	const left = rect(BAR.x0, BAR.y0, BAR.x0 + BAR.post, GROUND + 2, 3, 12001, 0.5, 5);
	const right = rect(BAR.x1 - BAR.post, BAR.y0, BAR.x1, GROUND + 2, 3, 12002, 0.5, 5);
	const bar = rect(BAR.x0, BAR.y0, BAR.x1, BAR.y1, 3, 12003, 0.5, 5);
	const back: P[] = [[MOUTH.x0 + 16, MOUTH.y0 + 18], [MOUTH.x1 - 16, MOUTH.y0 + 18]];
	return {
		frame: [left, right, bar].map((p) => pathOf(p, true)).join(''),
		ink:
			outline(bar, { w: 2, heavy: 1.8, centre: [280, 40], seed: 12004 }) +
			outline(left, { w: 2, heavy: 1.8, centre: [80, 150], seed: 12005 }) +
			outline(right, { w: 2, heavy: 1.8, centre: [440, 150], seed: 12006 }),
		shade:
			hatch(rect(BAR.x0 + 7, BAR.y0 + 8, BAR.x0 + BAR.post - 1, GROUND, 1, 12007, 0.3), 1.2, 2, 12008, { cluster: 5 }) +
			hatch(rect(BAR.x1 - 5, BAR.y0 + 8, BAR.x1 - 1, GROUND, 1, 12009, 0.3), 1.2, 2, 12010, { cluster: 5 }) +
			hatch(rect(BAR.x0 + 12, BAR.y0 + 8, BAR.x1 - 12, BAR.y1 - 1, 1, 12011, 0.3), 0.3, 2, 12012, { cluster: 6 }),
		net: netLines(15, 12100),
		back: line(back, { w: 0.6, seed: 12013 }) + line([[MOUTH.x0, MOUTH.y0], back[0]!], { w: 0.6, seed: 12014 }) + line([[MOUTH.x1, MOUTH.y0], back[1]!], { w: 0.6, seed: 12015 }),
		mouth: pathOf([[MOUTH.x0, MOUTH.y0], [MOUTH.x1, MOUTH.y0], [MOUTH.x1, MOUTH.y1], [MOUTH.x0, MOUTH.y1]], true),
	};
}

function pitch() {
	const rnd = seeded(12201);
	const tufts: string[] = [];
	for (let i = 0; i < 26; i++) {
		const x = 20 + rnd() * 520;
		const y = GROUND + 10 + rnd() * 96;
		if (Math.abs(x - SPOT[0]) < 30 && Math.abs(y - SPOT[1]) < 24) continue;
		if (x > TAG.x - 6 && x < TAG.x + TAG.w + 6 && y > TAG.y - 6 && y < TAG.y + TAG.h + 6) continue;
		for (let k = 0; k < 3; k++) tufts.push(stroke([[x + k * 2.6, y], [x + k * 2.6 + (k - 1) * 1.6, y - 4 - rnd() * 3]], { w: 0.7, seed: 12210 + i * 3 + k, over: 0.4 }));
	}
	return {
		lines: line([[8, GROUND], [552, GROUND + 0.8]], { w: 1.3, seed: 12202 }) + line([[BAR.x0 - 30, GROUND], [BAR.x0 - 62, 292], [BAR.x1 + 62, 293], [BAR.x1 + 30, GROUND]], { w: 0.9, seed: 12203, over: 1 }),
		grass: tufts.join(''),
		spot: pathOf(jitter(ellipse(SPOT[0], SPOT[1] + BALL_R - 1, 5, 2, 10), 12204, 0.2), true),
	};
}

/** The ball at the origin: leather, patches, shade, a pink wash, and its shadow on the grass. */
function ball() {
	const r = BALL_R;
	const body = jitter(ellipse(0, 0, r, r, 32), 12301, 0.4);
	const pent = (cx: number, cy: number, k: number, a0: number): P[] => Array.from({ length: 5 }, (_, i) => [cx + Math.cos(a0 + (i / 5) * Math.PI * 2) * k, cy + Math.sin(a0 + (i / 5) * Math.PI * 2) * k] as P);
	const centre = pent(1, -1, 5.5, -Math.PI / 2);
	const spokes = centre.map((p, i) => line([p, add(p, mul(unit(sub(p, [1, -1])), 6.5))], { w: 0.9, seed: 12310 + i }));
	const lowerRight: P[] = body.filter(([x, y]) => x + y > 6);
	return {
		r,
		body: pathOf(body, true),
		ink: outline(body, { w: 1.6, heavy: 1.4, centre: [-4, -4], seed: 12302 }) + spokes.join(''),
		patches: pathOf(jitter(centre, 12303, 0.3), true) + [[-11, -7, 0.4], [12, -6, 0.9], [9, 11, 1.4], [-10, 10, 2]].map(([x, y, a], i) => pathOf(jitter(pent(x!, y!, 3.4, a!), 12304 + i, 0.2), true)).join(''),
		shade: hatch(lowerRight.length > 2 ? [...lowerRight, [r * 0.4, r * 0.4]] : body, -0.8, 1.7, 12320, { cluster: 5 }),
		wash: { wash: wash(jitter(ellipse(0, 0, r + 4, r + 4, 24), 12330, 2), 12331, 1.2, 3), pool: wash(jitter(ellipse(4, 4, r * 0.6, r * 0.6, 16), 12332, 1), 12333, 0.6, 2) },
		shadow: hatch(jitter(ellipse(4, r + 1, 18, 4, 18), 12340, 0.3), -0.3, 1.8, 12341, { cluster: 5 }),
	};
}

function tag() {
	const { x, y, w, h, size } = TAG;
	const body = rect(x, y, x + w, y + h, 5, 12401, 0.7, 5);
	const textX = x + 46;
	const rows = { one: y + h / 2 + size * 0.36, first: y + 32, second: y + 66 };
	const wide = (t: string) => t.length * size * MONO;
	return {
		body: pathOf(body, true),
		ink: outline(body, { w: 1.4, heavy: 1.2, centre: [x + w / 2, y + h / 2], seed: 12402 }) + outline(jitter(ellipse(x + w / 2, y + 8, 3, 3, 10), 12403, 0.2), { w: 0.8, seed: 12404 }),
		string: line([[SPOT[0] + 2, SPOT[1] + BALL_R - 1], [SPOT[0] + 1, y + 4]], { w: 0.9, seed: 12405 }),
		shadow: hatch(rect(x + 7, y + h - 2, x + w + 7, y + h + 7, 3, 12406, 0.5), -0.45, 2.4, 12407, { cluster: 4, skip: 0.3 }),
		cross: cross(15, 12408),
		tick: tick(17, 12409),
		markX: x + 16,
		textX,
		rows,
		strikeMarks: MISTAKES.map((m, i) => strike(textX - 4, textX + wide(m.before) + 4, rows.first - size * 0.32, 12420 + i)),
		fixBands: MISTAKES.map((m, i) => washOver(textX - 8, rows.second - size - 3, textX + wide(m.after) + 8, rows.second + 7, 12440 + i * 10)),
	};
}

/** The aim mark: a loose pencil ring with a cross in it, drawn at the origin. */
const aimMark = () => pencil(ellipse(0, 0, 13, 13, 24), 12501, true, 2) + pencil([[-18, 0], [18, 0]], 12502) + pencil([[0, -18], [0, 18]], 12503);

export function drawing() {
	const poses = POSES.map(({ name, side, kind, s: sk }, i) => {
		const [ax, ay] = ballPoint(sk, kind).map((v) => Math.round(v * 10) / 10) as P;
		const near = glovesOf(sk).map((g) => Math.hypot(g[0] - ax, g[1] - ay));
		const catching = near.map((d) => d <= Math.min(...near) + 8);
		return { name, side, ax, ay, style: '--fx:' + (READY.hip[0] - sk.hip[0]) + 'px; --fy:' + (READY.hip[1] - sk.hip[1]) + 'px; --px:' + ax + 'px; --py:' + ay + 'px', ...keeper(sk, catching, 13000 + i * 200) };
	});
	return {
		view: VIEW,
		aimMap: {
			spot: { x: SPOT[0], y: SPOT[1] },
			ballR: BALL_R,
			hit: pathOf(ellipse(SPOT[0], SPOT[1], BALL_R + 10, BALL_R + 10, 20), true),
			poses: poses.map(({ name, side, ax, ay }) => ({ name, side, ax, ay })),
		},
		goal: goal(),
		pitch: pitch(),
		poses,
		ball: ball(),
		tag: tag(),
		aim: aimMark(),
		pencil: pencil([[BAR.x0 - 20, BAR.y0 - 2], [BAR.x1 + 24, BAR.y0 - 1]], 12601) + pencil([[280, 20], [280, GROUND + 4]], 12602) + pencil([[BAR.x0 - 14, GROUND - 4], [BAR.x1 + 20, GROUND - 3]], 12603),
	};
}
