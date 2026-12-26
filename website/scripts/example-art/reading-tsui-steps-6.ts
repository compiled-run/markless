// The flamingo and the dance mat for the Reading a .tsui file trial "Dance mat": five rows of five poses, and the mat with its four pads.
import { writeFileSync } from 'node:fs';
import { hatch, outline, pathOf, stroke, type P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { curve } from '../../components/figures/conditionals2/pen.ts';

const DARK = '#2d2a24';
const PINK = '#f7a8bf';
const DEEP = '#ee7f9f';
const WHITE = '#fffaf0';
const YELLOW = '#f7dc7a';
const BLUE = '#a9d8ea';
const GREEN = '#b5dfa5';
const THEME = `<style>.tip{fill:#2d2a24}.i{fill:oklch(.28 .015 90)}.p{fill:oklch(.957 .0165 79)}.h{fill:none;stroke:oklch(.28 .015 90);stroke-width:.7;opacity:.6}@media(prefers-color-scheme:dark){.tip{fill:#857b6d}.i{fill:oklch(.914 .033 79)}.p{fill:oklch(.3 .012 70)}.h{stroke:oklch(.914 .033 79)}.halo{stroke:oklch(.914 .033 79)}}</style>`;

let seed = 88_200;
let out = '';
const fill = (pts: P[], colour: string) => { out += `<path fill="${colour}" d="${pathOf(pts, true)}"/>`; };
const mark = (pts: P[], w = 1.5, colour = DARK) => { out += `<path fill="${colour}" d="${stroke(pts, { seed: seed++, w, wobble: 0.3, over: 0.3 })}"/>`; };
const inked = (pts: P[], w = 1.5) => { out += `<path class="i" d="${stroke(pts, { seed: seed++, w, wobble: 0.3, over: 0.3 })}"/>`; };
const rim = (pts: P[], w = 1.7) => { out += `<path fill="${DARK}" d="${outline(pts, { seed: seed++, w, heavy: 0.6, wobble: 0.3, over: 0.3 })}"/>`; };
const form = (pts: P[], colour: string, w = 1.7) => { fill(pts, colour); rim(pts, w); };
const shade = (pts: P[], gap = 2.4) => { out += `<path fill="none" stroke="${DARK}" stroke-width=".6" opacity=".5" d="${hatch(pts, -0.8, gap, seed++, { skip: 0.15 })}"/>`; };
/** Drops points that sit within a hair of the line through their neighbours, so the frozen file stays small. */
const thin = (svg: string) =>
	svg.replace(/M[^MZQ"]+Z/g, (run) => {
		const pts = run.slice(1, -1).split('L').map((p) => p.split(' ').map(Number) as P);
		const kept = [pts[0]!];
		for (let i = 1; i < pts.length - 1; i++) {
			const [a, p, b] = [kept.at(-1)!, pts[i]!, pts[i + 1]!];
			const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
			const off = l ? Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l : 1;
			if (off > 0.09 || l > 9) kept.push(p);
		}
		return pathOf([...kept, pts.at(-1)!], true);
	});
const save = (name: string, box: string) => {
	writeFileSync(new URL(`../../public/examples/ink/${name}.svg`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${THEME}${thin(out)}</svg>\n`);
	out = '';
};

type Pose = {
	dir: -1 | 1;
	/** Centre and tilt. */
	body: number[];
	/** Centre and tilt. */
	head: number[];
	/** Where the neck leaves the body, then its two bends. */
	neck: number[];
	/** Far and near wing tips. */
	wings: number[];
	/** Knee then foot, far leg and near leg. */
	legs: number[];
};
const idle: Pose = { dir: -1, body: [126, 96, -6], head: [92, 32, 0], neck: [94, 92, 70, 72, 108, 50], wings: [160, 104, 164, 108], legs: [118, 146, 112, 188, 136, 146, 134, 190] };
const crouch: Pose = { dir: -1, body: [126, 124, 4], head: [84, 72, 8], neck: [94, 122, 66, 112, 104, 92], wings: [170, 116, 174, 128], legs: [94, 150, 110, 188, 160, 152, 136, 190] };
const left: Pose = { dir: -1, body: [138, 104, 14], head: [42, 74, -10], neck: [106, 98, 86, 70, 62, 104], wings: [186, 46, 204, 62], legs: [90, 126, 50, 184, 168, 146, 150, 190] };
const right: Pose = { dir: 1, body: [108, 98, 10], head: [96, 24, 14], neck: [80, 88, 50, 60, 88, 48], wings: [30, 64, 62, 128], legs: [104, 146, 100, 190, 158, 122, 214, 86] };
const up: Pose = { dir: -1, body: [120, 96, -18], head: [104, 38, 48], neck: [92, 98, 74, 78, 106, 62], wings: [58, 40, 178, 36], legs: [78, 126, 108, 164, 164, 124, 132, 166] };
const down: Pose = { dir: -1, body: [120, 142, 0], head: [96, 92, -4], neck: [90, 138, 60, 124, 106, 114], wings: [52, 100, 188, 98], legs: [58, 122, 44, 186, 182, 122, 196, 188] };
const spin: Pose = { dir: -1, body: [120, 92, -4], head: [116, 24, 0], neck: [98, 82, 90, 66, 126, 50], wings: [92, 44, 150, 42], legs: [96, 138, 118, 162, 122, 144, 120, 190] };
const tada: Pose = { dir: 1, body: [116, 94, 8], head: [104, 26, 8], neck: [90, 88, 66, 68, 110, 48], wings: [40, 34, 196, 36], legs: [98, 142, 66, 186, 152, 136, 126, 190] };

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i]! - v) * t);
const between = (a: Pose, b: Pose, t: number): Pose => ({ dir: t > 0.4 ? b.dir : a.dir, body: mix(a.body, b.body, t), head: mix(a.head, b.head, t), neck: mix(a.neck, b.neck, t), wings: mix(a.wings, b.wings, t), legs: mix(a.legs, b.legs, t) });
const spun = ([x, y]: P, degrees: number, [cx, cy]: P): P => {
	const a = (degrees * Math.PI) / 180;
	return [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)];
};
/** A run of points given width, as a closed shape. */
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

function wing(from: P, tip: P, colour: string) {
	const l = Math.hypot(tip[0] - from[0], tip[1] - from[1]) || 1;
	const [ux, uy] = [(tip[0] - from[0]) / l, (tip[1] - from[1]) / l];
	const flip = ux < 0 ? -1 : 1;
	const at = (along: number, across: number): P => [from[0] + ux * l * along - uy * across * flip, from[1] + uy * l * along + ux * across * flip];
	form(curve([at(0, -6), at(0.4, -13), at(0.8, -9), at(1.08, 0), at(0.9, 5), at(0.86, 12), at(0.66, 10), at(0.58, 17), at(0.38, 12), at(0.2, 15), at(-0.04, 7), at(0, -6)], 5), colour);
	mark([at(0.45, 3), at(0.8, 3)], 1);
	mark([at(0.3, 7), at(0.55, 9)], 1);
}

function leg(hip: P, [kx, ky, fx, fy]: number[], dir: number) {
	const knee: P = [kx!, ky!];
	const foot: P = [fx!, fy!];
	const lean = Math.max(-1, Math.min(1, (fx! - kx!) / 40)) * (fy! < ky! ? -60 : 0);
	const web = ([[0, -4], [15 * dir, -1], [17 * dir, 3], [9 * dir, 2.4], [6 * dir, 4.6], [-3 * dir, 3], [0, -4]] as P[]).map((p) => spun(p, lean, foot));
	for (const [a, b] of [[hip, knee], [knee, foot]] as const) {
		out += `<path class="halo" fill="none" stroke="${DARK}" stroke-width="6.2" stroke-linecap="round" d="${pathOf([a, b])}"/>`;
		out += `<path fill="none" stroke="${DEEP}" stroke-width="3.4" stroke-linecap="round" d="${pathOf([a, b])}"/>`;
	}
	form(web, DEEP, 1.5);
	form(ellipse(knee[0], knee[1], 5.6, 5.4, 20), DEEP, 1.6);
	mark([[knee[0] - 2, knee[1] - 1], [knee[0] + 2, knee[1] - 1.6]], 0.9);
}

function flamingo({ dir, body, head, neck, wings, legs }: Pose, glad = false) {
	const middle: P = [body[0]!, body[1]!];
	const on = (p: P) => spun(p, body[2]!, middle);
	const far = on([-4, 16]);
	const near = on([10, 17]);
	leg(far, legs.slice(0, 4), dir);
	wing(on([-2, -8]), [wings[0]!, wings[1]!], DEEP);
	const throat: P[] = curve([[neck[0]! + 6, neck[1]! + 2], [neck[0]!, neck[1]!], [neck[2]!, neck[3]!], [neck[4]!, neck[5]!], [head[0]!, head[1]! + 3]], 9);
	const shape = curve(([[-36, -4], [-22, -20], [6, -23], [30, -14], [50, -12], [44, 0], [28, 16], [2, 22], [-24, 15], [-36, -4]] as P[]).map(on), 6);
	const pipe = tube(throat, (t) => 9.5 - t * 3);
	rim(shape, 3.8);
	rim(pipe, 3.8);
	fill(shape, PINK);
	fill(pipe, PINK);
	shade(curve(([[-24, 12], [2, 18], [26, 11], [38, 0], [28, 16], [2, 22], [-24, 12]] as P[]).map(on), 5));
	for (const y of [-9, -4]) mark(([[36, y], [46, y - 1]] as P[]).map(on), 1.1);
	leg(near, legs.slice(4), dir);
	wing(on([4, -6]), [wings[2]!, wings[3]!], PINK);

	const face = (pts: P[]) => pts.map(([x, y]) => spun([x * dir, y], head[2]! * -dir, [head[0]!, head[1]!]));
	form(face(curve([[8, -7], [19, -6], [28, 1], [29, 12], [24, 17], [20, 9], [9, 8], [8, -7]], 6)), WHITE, 1.7);
	out += `<path class="tip" d="${pathOf(face(curve([[24, -1], [29, 3], [30, 12], [24, 18], [21, 10], [24, -1]], 5)), true)}"/>`;
	mark(face(curve([[9, 2], [17, 2], [22, 7]])), 1.1);
	form(face(ellipse(0, 0, 13, 12.5, 28)), PINK);
	fill(face(ellipse(-3, 6, 3.6, 2.4, 14)), DEEP);
	form(face(ellipse(4, -1.5, 5.2, 5.6, 20)), WHITE, 1.4);
	if (glad) {
		fill(face(ellipse(4, -1.5, 6, 6.2, 20)), PINK);
		mark(face(curve([[-1, 0], [4, -5], [9, 0]])), 2.1);
	} else {
		fill(face(ellipse(5.6, -0.6, 2.4, 2.8, 14)), DARK);
		mark(face([[-1.5, -4.5], [9.8, -3.4]]), 2);
	}
	form(face(curve([[-13, -5], [-6, -13], [5, -13], [12, -7], [11, -3.5], [4, -8], [-5, -8], [-12, -1], [-13, -5]], 5)), YELLOW, 1.4);
	form(face(curve([[-12, -4], [-22, -9], [-24, -3], [-14, -1], [-21, 5], [-17, 7], [-11, 0], [-12, -4]], 5)), YELLOW, 1.3);
}

function sparkles() {
	for (const [x, y, k] of [[22, 70, 1], [214, 78, 1.1], [154, 18, 0.8], [66, 16, 0.8]] as const)
		form([[0, -10], [2.4, -2.4], [9, 0], [2.4, 2.4], [0, 10], [-2.4, 2.4], [-9, 0], [-2.4, -2.4]].map(([dx, dy]): P => [x + dx! * k, y + dy! * k]), YELLOW, 1.3);
}

const dance = (pose: Pose) => [crouch, between(crouch, pose, 0.55), between(idle, pose, 1.18), between(idle, pose, 0.92), pose];
const rows: Pose[][] = [
	[idle, spin, { ...between(spin, idle, 0.12), dir: 1 }, between(spin, tada, 1.12), tada],
	dance(left),
	dance(down),
	dance(up),
	dance(right),
];
for (const [row, poses] of rows.entries())
	for (const [column, pose] of poses.entries()) {
		out += `<svg x="${column * 240}" y="${row * 200}" width="240" height="200">`;
		if (row === 0 && column > 2) sparkles();
		flamingo(pose, row === 0 && column > 0);
		out += '</svg>';
	}
save('reading-tsui-steps-6-flamingo', '0 0 1200 1000');

// The mat lies flat, seen from a little above: three squares by three.
const lay = (across: number, away: number): P => {
	const y = 2 + 39 * away + 3.9 * away * away;
	return [120 + (across / 1.5 - 1) * (74 + (38 * y) / 156), y];
};
const square = (x: number, y: number, gap: number): P[] => [lay(x + gap, y + gap), lay(x + 1 - gap, y + gap), lay(x + 1 - gap, y + 1 - gap), lay(x + gap, y + 1 - gap)];
const mat: P[] = [lay(-0.08, 0), lay(3.08, 0), lay(3.08, 3), lay(-0.08, 3)];
out += `<path class="p" d="${pathOf(mat, true)}"/>`;
out += `<path class="i" d="${outline(mat, { seed: seed++, w: 2.2, heavy: 0.7 })}"/>`;
inked([[mat[3]![0] + 2, 158.5], [mat[2]![0] - 2, 158.5]], 2);
for (const [x, y] of [[0, 0], [2, 0], [0, 2], [2, 2]] as const) {
	out += `<path class="i" d="${outline(square(x, y, 0.12), { seed: seed++, w: 1 })}"/>`;
	out += `<path class="h" d="${hatch(square(x, y, 0.17), -0.8, 3.2, seed++)}"/>`;
}
out += `<path class="i" d="${outline(Array.from({ length: 30 }, (_, i) => lay(1.5 + Math.cos((i / 30) * 6.283) * 0.4, 1.5 + Math.sin((i / 30) * 6.283) * 0.4)), { seed: seed++, w: 1.1 })}"/>`;
save('reading-tsui-steps-6-mat', '0 0 240 162');

const arrow: P[] = [[0, -0.32], [0.32, 0.02], [0.13, 0.02], [0.13, 0.3], [-0.13, 0.3], [-0.13, 0.02], [-0.32, 0.02]];
for (const [x, y, quarter, colour] of [[1, 0, 0, YELLOW], [2, 1, 1, GREEN], [1, 2, 2, BLUE], [0, 1, 3, PINK]] as const) {
	form(square(x, y, 0.06), colour, 1.9);
	const turned = arrow.map((p) => spun(p, quarter * 90, [0, 0]));
	form(turned.map(([ax, ay]) => lay(x + 0.5 + ax, y + 0.5 + ay)), WHITE, 1.6);
}
save('reading-tsui-steps-6-pads', '0 0 240 162');
