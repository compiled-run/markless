// The flamingo on the dance mat, shared by every "dance mat" take.
//
// Everything lives in one scene, 300 wide and 420 tall: put any drawing below at 0 0 of a 300 x 420 box and it lines up.
// Floor spots (SPOTS): circle 150 306, left 73 305, right 227 305, up (far) 150 249, down (near) 150 373. y 0 to 45 is free for words.
//
// 1. READY FRAMES  /examples/ink/reading-tsui-mat-bird.svg, 7 columns x 5 rows of 300 x 420 cells
//    (background-size 700% 500%; column n is at n * 16.667%, row n at n * 25%).
//    Row 0: rest, crouch, then the leap for a named move: gather, up, up turned round, up again, both feet down.
//    Rows 1 to 4 are left, down, up, right. Columns: 0 leaving that arrow, 1 foot lifted, 2 foot on its way, 3 landing (squash), 4 settling, 5 standing on it, 6 standing on it, delighted.
//    One step = column 0 of the row it stands on, then columns 1 2 3 4 5 of the row it goes to.
// 2. THE MAT  -bird-mat.svg (cloth), -bird-pads.svg (four arrows), -bird-pads-lit.svg (the same, pressed in and lit). All 300 x 420.
// 3. YOUR OWN POSES  import { sheet, bird, between, mirror, STAND, IDLE, type Pose } and call
//    sheet('reading-tsui-mat-3-bird', [[poseA, poseB]]) for a sheet of your own. A pose is plain numbers in scene units; knees are worked out from the feet.
// 4. LOOSE PARTS  -bird-{body,head,wing,leg,foot}.svg, facing left, each 120 x 120 with the joint it hangs from in the middle (60 60). The leg is one half, 64 long, hanging down from its joint. Draw the neck as a thick pink line.
// Importing this file writes nothing. Run it to redraw 1, 2 and 4: node scripts/example-art/reading-tsui-mat-kit.ts
import { writeFileSync } from 'node:fs';
import { hatch, outline, pathOf, stroke, type P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { curve } from '../../components/figures/conditionals2/pen.ts';

export const DARK = '#2d2a24';
export const PINK = '#f7a8bf';
export const DEEP = '#ee7f9f';
export const WHITE = '#fffaf0';
export const YELLOW = '#f7dc7a';
const THEME = `<style>.tip{fill:#2d2a24}.i{fill:oklch(.28 .015 90)}.p{fill:oklch(.957 .0165 79)}.h{fill:none;stroke:oklch(.28 .015 90);stroke-width:.7;opacity:.5}@media(prefers-color-scheme:dark){.tip{fill:#857b6d}.i{fill:oklch(.914 .033 79)}.p{fill:oklch(.3 .012 70)}.h{stroke:oklch(.914 .033 79)}.halo{stroke:oklch(.914 .033 79)}}</style>`;

let seed = 91_000;
let out = '';
const fill = (pts: P[], colour: string) => { out += `<path fill="${colour}" d="${pathOf(pts, true)}"/>`; };
const mark = (pts: P[], w = 1.5, colour = DARK) => { out += `<path fill="${colour}" d="${stroke(pts, { seed: seed++, w, wobble: 0.3, over: 0.3 })}"/>`; };
const rim = (pts: P[], w = 1.8) => { out += `<path fill="${DARK}" d="${outline(pts, { seed: seed++, w, heavy: 0.6, wobble: 0.3, over: 0.3 })}"/>`; };
const form = (pts: P[], colour: string, w = 1.8) => { fill(pts, colour); rim(pts, w); };
const shade = (pts: P[], gap = 2.8) => { out += `<path fill="none" stroke="${DARK}" stroke-width=".6" opacity=".45" d="${hatch(pts, -0.8, gap, seed++, { skip: 0.15 })}"/>`; };

/** Drops points that sit within a hair of the line through their neighbours, so the file stays small. */
const thin = (svg: string) =>
	svg.replace(/M[^MZQ"]+Z/g, (run) => {
		const pts = run.slice(1, -1).split('L').map((p) => p.split(' ').map(Number) as P);
		const kept = [pts[0]!];
		for (let i = 1; i < pts.length - 1; i++) {
			const [a, p, b] = [kept.at(-1)!, pts[i]!, pts[i + 1]!];
			const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
			const off = l ? Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l : 1;
			if (off > 0.2 || l > 14) kept.push(p);
		}
		return pathOf([...kept, pts.at(-1)!], true);
	});
/** Writes public/examples/ink/<name>.svg. */
export const save = (name: string, box: string, body: string) =>
	writeFileSync(new URL(`../../public/examples/ink/${name}.svg`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${THEME}${thin(body)}</svg>\n`);

export type Arrow = 'left' | 'down' | 'up' | 'right';
/** Where it is on the floor, which way the toes point (0 right, 90 to the reader, 180 left, 270 away) and how far off the floor it is. */
export type Foot = readonly [x: number, y: number, toes: number, lift: number];
export type Pose = {
	/** Which way it faces: -1 left, 1 right. */
	dir: -1 | 1;
	/** Middle of the body and its tilt; clockwise is positive. */
	body: readonly [number, number, number];
	/** The two bends of the neck, x y x y. */
	neck: readonly [number, number, number, number];
	/** Middle of the head and how far the beak points up, in degrees. */
	head: readonly [number, number, number];
	/** Tips of the far and near wing, x y x y. */
	wings: readonly [number, number, number, number];
	far: Foot;
	near: Foot;
	glad?: boolean;
	/** Which way the head looks, when that is not the way the body faces. */
	look?: -1 | 1;
};

export const SPOTS = { circle: [150, 306], left: [73, 305], right: [227, 305], up: [150, 249], down: [150, 373] } as const;

/** Resting, both feet in the circle. */
export const IDLE: Pose = { dir: -1, body: [160, 174, -4], neck: [98, 152, 136, 116], head: [114, 86, 0], wings: [208, 178, 216, 186], far: [136, 301, 180, 0], near: [164, 311, 180, 0] };
/** Standing on each arrow. */
export const STAND: Record<Arrow, Pose> = {
	left: { dir: -1, body: [126, 180, -14], neck: [62, 178, 68, 142], head: [40, 126, -4], wings: [186, 112, 216, 140], far: [74, 305, 180, 0], near: [158, 309, 180, 0] },
	right: { dir: 1, body: [176, 178, -8], neck: [238, 152, 206, 116], head: [240, 92, 10], wings: [280, 170, 102, 128], far: [226, 305, 0, 0], near: [142, 309, 0, 0] },
	up: { dir: -1, body: [184, 160, 26], neck: [120, 122, 154, 98], head: [138, 75, 52], wings: [80, 94, 268, 92], far: [144, 254, 262, 0], near: [170, 309, 180, 0] },
	down: { dir: -1, body: [166, 210, -20], neck: [106, 184, 76, 194], head: [78, 234, -52], wings: [208, 122, 256, 156], far: [160, 309, 180, 0], near: [146, 367, 90, 0] },
};

const mixed = <T extends readonly number[]>(a: T, b: T, t: number) => a.map((v, i) => v + (b[i]! - v) * t) as unknown as T; // map() loses the tuple's length
/** Part of the way from one pose to another; the neck and head can lag behind the rest. */
export const between = (a: Pose, b: Pose, t: number, head = t): Pose => ({ dir: t > 0.4 ? b.dir : a.dir, body: mixed(a.body, b.body, t), neck: mixed(a.neck, b.neck, (t + head) / 2), head: mixed(a.head, b.head, head), wings: mixed(a.wings, b.wings, t), far: mixed(a.far, b.far, t), near: mixed(a.near, b.near, t), glad: b.glad });
/** The same pose the other way round. */
export const mirror = (p: Pose): Pose => {
	const foot = ([x, y, toes, lift]: Foot): Foot => [300 - x, y, 180 - toes, lift];
	return { ...p, dir: p.dir === 1 ? -1 : 1, body: [300 - p.body[0], p.body[1], -p.body[2]], neck: [300 - p.neck[0], p.neck[1], 300 - p.neck[2], p.neck[3]], head: [300 - p.head[0], p.head[1], p.head[2]], wings: [300 - p.wings[0], p.wings[1], 300 - p.wings[2], p.wings[3]], far: foot(p.far), near: foot(p.near) };
};
/** Everything above the feet, moved. */
export const sway = (p: Pose, x: number, y: number, head: readonly [number, number] = [x, y]): Pose => ({ ...p, body: [p.body[0] + x, p.body[1] + y, p.body[2]], neck: [p.neck[0] + x, p.neck[1] + y, p.neck[2] + (x + head[0]) / 2, p.neck[3] + (y + head[1]) / 2], head: [p.head[0] + head[0], p.head[1] + head[1], p.head[2]], wings: [p.wings[0] + x, p.wings[1] + y, p.wings[2] + x, p.wings[3] + y] });

const spun = ([x, y]: P, degrees: number, [cx, cy]: P): P => {
	const a = (degrees * Math.PI) / 180;
	return [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)];
};
function tube(run: P[], half: (t: number) => number): P[] {
	const sides = run.map(([x, y], i): [P, P] => {
		const a = run[Math.max(0, i - 1)]!;
		const b = run[Math.min(run.length - 1, i + 1)]!;
		const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		const [nx, ny] = [(-(b[1] - a[1]) / l) * half(i / run.length), ((b[0] - a[0]) / l) * half(i / run.length)];
		return [[x + nx, y + ny], [x - nx, y - ny]];
	});
	return [...sides.map(([p]) => p), ...sides.map(([, p]) => p).reverse()];
}

function drawWing(from: P, tip: P, colour: string) {
	const l = Math.hypot(tip[0] - from[0], tip[1] - from[1]) || 1;
	const [ux, uy] = [(tip[0] - from[0]) / l, (tip[1] - from[1]) / l];
	const flip = ux < 0 ? -1 : 1;
	const at = (along: number, across: number): P => [from[0] + ux * l * along - uy * across * flip, from[1] + uy * l * along + ux * across * flip];
	form(curve([at(0, -7), at(0.4, -15), at(0.8, -10), at(1.08, 0), at(0.9, 6), at(0.86, 14), at(0.66, 12), at(0.58, 20), at(0.38, 14), at(0.2, 17), at(-0.04, 8), at(0, -7)], 5), colour);
	mark([at(0.45, 3), at(0.8, 3)], 1);
	mark([at(0.3, 8), at(0.55, 10)], 1);
}

const HALF_LEG = 64;
const bone = (a: P, b: P) => {
	const d = pathOf([a, b]);
	out += `<path class="halo" fill="none" stroke="${DARK}" stroke-width="7.4" stroke-linecap="round" d="${d}"/><path fill="none" stroke="${DEEP}" stroke-width="4.2" stroke-linecap="round" d="${d}"/>`;
};
/** A webbed foot seen from a little above; in the air its toes hang. */
function drawFoot([x, y, toes, lift]: Foot) {
	const size = 0.92 + (y - 306) * 0.0032;
	const a = (toes * Math.PI) / 180;
	const hang = Math.min(1, lift / 26);
	const at = ([along, across]: P): P => {
		const [fx, fy] = [along * Math.cos(a) - across * Math.sin(a), along * Math.sin(a) + across * Math.cos(a)];
		return [x + fx * size * (1 - hang * 0.25), y - lift + (fy * 0.66 + hang * Math.max(0, along) * 0.75) * size];
	};
	form(([[-8, -3], [6, -9], [23, -19], [22, -9], [31, 0], [22, 9], [23, 19], [6, 9], [-8, 3], [-10, 0], [-8, -3]] as P[]).map(at), DEEP, 1.9);
	mark(([[1, -2], [15, -10]] as P[]).map(at), 1.1);
	mark(([[2, 0], [21, 0]] as P[]).map(at), 1.1);
	mark(([[1, 2], [15, 10]] as P[]).map(at), 1.1);
}
function drawLeg(hip: P, foot: Foot, dir: number) {
	const ankle: P = [foot[0], foot[1] - foot[3] - 3];
	const [dx, dy] = [ankle[0] - hip[0], ankle[1] - hip[1]];
	const d = Math.hypot(dx, dy) || 1;
	const half = Math.max(HALF_LEG, d / 2 + 0.2);
	const out2 = Math.sqrt(half * half - (d / 2) ** 2);
	const side = dy >= 0 ? -dir : dir;
	const knee: P = [hip[0] + dx / 2 + (Math.abs(dy) / d) * out2 * side, hip[1] + dy / 2 - (dx / d) * out2 * side * Math.sign(dy || 1)];
	bone(hip, knee);
	drawFoot(foot);
	bone(knee, ankle);
	form(ellipse(knee[0], knee[1], 6.6, 6.4, 20), DEEP, 1.8);
	mark([[knee[0] - 2.4, knee[1] - 1], [knee[0] + 2.4, knee[1] - 1.8]], 1);
}

const BIG = 1.16;
function drawBody(on: (p: P) => P) {
	const shape = curve(([[-36, -4], [-22, -20], [6, -23], [30, -14], [52, -14], [45, 0], [28, 16], [2, 22], [-24, 15], [-36, -4]] as P[]).map(on), 6);
	return shape;
}
function bodyMarks(on: (p: P) => P) {
	shade(curve(([[-24, 12], [2, 18], [26, 11], [38, 0], [28, 16], [2, 22], [-24, 12]] as P[]).map(on), 5));
	for (const y of [-10, -5]) mark(([[36, y], [47, y - 1]] as P[]).map(on), 1.2);
}
function drawHead([hx, hy, up]: readonly [number, number, number], dir: number, glad: boolean) {
	const face = (pts: P[]) => pts.map(([x, y]) => spun([x * dir * BIG, y * BIG], up * -dir, [hx, hy]));
	form(face(curve([[8, -7], [19, -6], [28, 1], [29, 12], [24, 17], [20, 9], [9, 8], [8, -7]], 6)), WHITE, 1.8);
	out += `<path class="tip" d="${pathOf(face(curve([[24, -1], [29, 3], [30, 12], [24, 18], [21, 10], [24, -1]], 5)), true)}"/>`;
	mark(face(curve([[9, 2], [17, 2], [22, 7]])), 1.2);
	form(face(ellipse(0, 0, 13, 12.5, 28)), PINK);
	fill(face(ellipse(-3, 6, 3.6, 2.4, 14)), DEEP);
	if (glad) mark(face(curve([[-1, 0], [4, -5], [9, 0]])), 2.3);
	else {
		form(face(ellipse(4, -1.5, 5.2, 5.6, 20)), WHITE, 1.5);
		fill(face(ellipse(5.6, -0.6, 2.4, 2.8, 14)), DARK);
		mark(face([[-1.5, -4.5], [9.8, -3.4]]), 2.1);
	}
	form(face(curve([[-13, -5], [-6, -13], [5, -13], [12, -7], [11, -3.5], [4, -8], [-5, -8], [-12, -1], [-13, -5]], 5)), YELLOW, 1.5);
	form(face(curve([[-12, -4], [-22, -9], [-24, -3], [-14, -1], [-21, 5], [-17, 7], [-11, 0], [-12, -4]], 5)), YELLOW, 1.4);
}
const taken = (draw: () => void) => { const before = out; out = ''; draw(); const drawn = out; out = before; return drawn; };

/** The whole bird in one pose, as SVG markup in scene units. */
export const bird = (p: Pose) =>
	taken(() => {
		const on = ([x, y]: P) => spun([x * -p.dir * BIG, y * BIG], p.body[2], [p.body[0], p.body[1]]);
		drawLeg(on([-4, 15]), p.far, p.dir);
		drawWing(on([-4, -8]), [p.wings[0], p.wings[1]], DEEP);
		const root = on([-28, -4]);
		const neck = curve([on([-18, 0]), root, [p.neck[0], p.neck[1]], [p.neck[2], p.neck[3]], [p.head[0], p.head[1] + 2]], 9);
		const shape = drawBody(on);
		const pipe = tube(neck, (t) => 11 - t * 3.4);
		rim(shape, 4);
		rim(pipe, 4);
		fill(shape, PINK);
		fill(pipe, PINK);
		bodyMarks(on);
		drawLeg(on([10, 16]), p.near, p.dir);
		drawWing(on([6, -6]), [p.wings[2], p.wings[3]], PINK);
		drawHead(p.head, p.look ?? p.dir, p.glad ?? false);
	});

/** Rows of poses, or of ready markup, each in its own 300 x 420 cell. */
export const sheet = (name: string, rows: readonly (readonly (Pose | string)[])[]) => {
	const wide = Math.max(...rows.map((r) => r.length));
	const cells = rows.flatMap((poses, y) => poses.map((pose, x) => `<svg x="${x * 300}" y="${y * 420}" width="300" height="420">${typeof pose === 'string' ? pose : bird(pose)}</svg>`));
	save(name, `0 0 ${wide * 300} ${rows.length * 420}`, cells.join(''));
};

export const sparkles = () =>
	taken(() => {
		for (const [x, y, k] of [[24, 74, 1.1], [276, 62, 1.2], [272, 214, 0.9], [26, 222, 0.9]] as const)
			form([[0, -10], [2.4, -2.4], [9, 0], [2.4, 2.4], [0, 10], [-2.4, 2.4], [-9, 0], [-2.4, -2.4]].map(([dx, dy]): P => [x + dx! * k, y + dy! * k]), YELLOW, 1.4);
	});

const from = (to: Arrow) => (STAND[to].dir === 1 ? mirror(IDLE) : IDLE);
const lifted = (p: Pose, to: Arrow, lift: number): Pose => (to === 'down' ? { ...p, near: [p.near[0], p.near[1], p.near[2], lift] } : { ...p, far: [p.far[0], p.far[1], p.far[2], lift] });
/** Seven drawings of one step: leaving, lifted, on its way, landing, settling, standing, delighted. */
export function step(to: Arrow): Pose[] {
	const [rest, stand] = [from(to), STAND[to]];
	const lean = Math.sign(stand.head[0] - rest.head[0]) * 6;
	const raised: Pose['wings'] = [Math.min(stand.wings[0], 70), 92, Math.max(stand.wings[2], 232), 96];
	return [
		lifted(sway(between(stand, rest, 0.3), 0, 10, [0, 16]), to, 14),
		lifted(sway(between(rest, stand, 0.22, -0.12), 0, 4), to, 34),
		lifted(sway(between(rest, stand, 0.72, 0.28), 0, -6), to, 22),
		{ ...sway(stand, lean / 2, 13, [lean, 20]), wings: [stand.wings[0], stand.wings[1] - 22, stand.wings[2], stand.wings[3] - 22] },
		sway(stand, 0, -5, [lean, -7]),
		stand,
		{ ...stand, glad: true, wings: to === 'right' ? [288, 118, 84, 104] : raised },
	];
}
const gather: Pose = { ...sway(IDLE, 0, 26, [0, 42]), wings: [214, 230, 226, 240], glad: true };
const leap = (y: number, spread: number): Pose => ({ dir: -1, body: [156, y, 0], neck: [104, y - 26, 142, y - 56], head: [128, y - 82, 14], wings: [58 - spread, y - 34, 250 + spread, y - 34], far: [120, 262, 180, 34], near: [186, 268, 180, 34], glad: true });

export const ORDER: readonly Arrow[] = ['left', 'down', 'up', 'right'];

// The mat lies flat, seen from a little above: three squares by three.
export const lay = (across: number, away: number): P => {
	const y = 43.8 * away + 6.2 * away * away;
	return [150 + (across / 1.5 - 1) * (96 + (42 * y) / 187), 225 + y];
};
const square = (x: number, y: number, gap: number): P[] => [lay(x + gap, y + gap), lay(x + 1 - gap, y + gap), lay(x + 1 - gap, y + 1 - gap), lay(x + gap, y + 1 - gap)];
const line = (pts: P[], w: number) => { out += `<path class="i" d="${outline(pts, { seed: seed++, w, heavy: 0.7 })}"/>`; };

const cloth = () => taken(() => {
	const edge: P[] = [lay(-0.07, 0), lay(3.07, 0), lay(3.07, 3), lay(-0.07, 3)];
	const thick: P[] = [edge[3]!, edge[2]!, [edge[2]![0], edge[2]![1] + 5], [edge[3]![0], edge[3]![1] + 5]];
	for (const part of [thick, edge]) {
		out += `<path class="p" d="${pathOf(part, true)}"/>`;
		line(part, 2.2);
	}
	for (const [x, y] of [[0, 0], [2, 0], [0, 2], [2, 2]] as const) {
		line(square(x, y, 0.12), 1);
		out += `<path class="h" d="${hatch(square(x, y, 0.17), -0.8, 4, seed++)}"/>`;
	}
	line(Array.from({ length: 36 }, (_, i) => lay(1.5 + Math.cos((i / 36) * 6.283) * 0.44, 1.5 + Math.sin((i / 36) * 6.283) * 0.44)), 1.4);
});
const arrow: P[] = [[0, -0.34], [0.34, 0.02], [0.14, 0.02], [0.14, 0.32], [-0.14, 0.32], [-0.14, 0.02], [-0.34, 0.02]];
const PADS = [[1, 0, 0, '#fbeebc', '#ffd84f'], [2, 1, 1, '#d8ecce', '#9fdc85'], [1, 2, 2, '#d3eaf2', '#7fcdec'], [0, 1, 3, '#fbd5df', '#ff93b3']] as const;
const pads = (lit: boolean) => taken(() => {
	for (const [x, y, quarter, pale, bright] of PADS) {
		const down = lit ? 0 : -4;
		const top = square(x, y, 0.06);
		if (lit) {
			const [cx, cy] = lay(x + 0.5, y + 0.5);
			form(square(x, y, 0.02), DARK, 1.6);
			fill(top.map(([px, py]): P => [cx + (px - cx) * 0.95, cy + (py - cy) * 0.93 + 2]), bright);
		} else {
			form([top[3]!, top[2]!, [top[2]![0], top[2]![1] + down], [top[3]![0], top[3]![1] + down]], bright, 1.8);
			form(top.map(([px, py]): P => [px, py + down]), pale, 1.9);
		}
		const turned = arrow.map((p) => spun(p, quarter * 90, [0, 0]));
		form(turned.map(([ax, ay]) => { const [px, py] = lay(x + 0.5 + ax, y + 0.5 + ay); return [px, py + (lit ? 2 : down)]; }), WHITE, 1.7);
	}
});

const loose = (name: string, draw: () => void) => save(`reading-tsui-mat-bird-${name}`, '0 0 120 120', taken(draw));

if (import.meta.main) {
	const air = [leap(152, 0), mirror(leap(144, 8)), leap(150, 4)];
	sheet('reading-tsui-mat-bird', [[IDLE, sway(IDLE, 0, 14, [0, 22]), gather, ...air, { ...sway(IDLE, 0, 16, [0, 24]), wings: [70, 104, 246, 104], glad: true }], ...ORDER.map((to) => step(to).map((p, i) => (i === 6 ? sparkles() + bird(p) : p)))]);
	save('reading-tsui-mat-bird-mat', '0 0 300 420', cloth());
	save('reading-tsui-mat-bird-pads', '0 0 300 420', pads(false));
	save('reading-tsui-mat-bird-pads-lit', '0 0 300 420', pads(true));
	const mid = ([x, y]: P): P => [60 + x * BIG, 60 + y * BIG];
	loose('body', () => { const s = drawBody(mid); form(s, PINK, 2); bodyMarks(mid); });
	loose('head', () => drawHead([60, 60, 0], -1, false));
	loose('wing', () => drawWing([60, 60], [112, 60], PINK));
	loose('leg', () => { bone([60, 60], [60, 124]); form(ellipse(60, 60, 6.6, 6.4, 20), DEEP, 1.8); });
	loose('foot', () => drawFoot([60, 60, 180, 0]));
}
