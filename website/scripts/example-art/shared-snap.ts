// The folding phone's camera and album pair: a hamster wheel seen through the viewfinder, frame by frame, and the album's prints and bin.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, onAccent } from './computed-chain-kit.ts';
import { write } from './kit.ts';

const FUR = '#f2c27b';
const CREAM = '#fbe8c8';
const NOSE = '#d98c8c';
const GREY = '#c3c8d3';
const [W, H] = [200, 160];
const HUB: P = [72, 84];
const GROUND = 146;

function smooth(points: P[], closed = false, steps = 8): P[] {
	const out: P[] = [];
	const n = points.length;
	const at = (i: number) => (closed ? points[(i + n) % n]! : points[Math.max(0, Math.min(n - 1, i))]!);
	const last = closed ? n : n - 1;
	for (let i = 0; i < last; i++) {
		const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
		for (let k = 0; k < steps; k++) {
			const t = k / steps;
			const c = (a: number, b: number, d: number, e: number) =>
				0.5 * (2 * b + (-a + d) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (-a + 3 * b - 3 * d + e) * t * t * t);
			out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
		}
	}
	if (!closed) out.push(points[n - 1]!);
	return out;
}

type Place = { x: number; y: number; rot: number; flip?: boolean; size?: number };

const placer = ({ x, y, rot, flip = false, size = 1 }: Place) => {
	const r = (rot * Math.PI) / 180;
	return (points: P[]): P[] =>
		points.map(([px, py]) => {
			const lx = (flip ? -px : px) * size;
			const ly = py * size;
			return [x + lx * Math.cos(r) - ly * Math.sin(r), y + lx * Math.sin(r) + ly * Math.cos(r)];
		});
};

type Pose = 'run1' | 'run2' | 'fly' | 'splat' | 'dazed' | 'chew' | 'walk1' | 'walk2';

// The hamster from the side, facing right, its feet on y 14; `cheeks` puffs them out with seeds.
function side(s: Sheet, at: (points: P[]) => P[], stride: 1 | 2, cheeks: boolean): string {
	const body = at(smooth([[-20, 4], [-18, -6], [-10, -13], [2, -14], [12, -10], [19, -3], [21, 3], [17, 9], [6, 12], [-8, 12], [-17, 10]], true));
	const belly = at(smooth([[-12, 10], [-2, 6], [10, 6], [16, 8], [8, 12], [-6, 12]], true));
	const ear = at(ellipse(8, -13, 4.5, 4, 14));
	const inner = at(ellipse(8, -13, 2.4, 2.2, 10));
	const cheek = at(ellipse(13, 3, 9, 8, 18));
	const legs: P[][] =
		stride === 1
			? [[[9, 10], [13, 14], [17, 14]], [[-12, 10], [-17, 14], [-13, 14]]]
			: [[[9, 10], [6, 14], [10, 14]], [[-12, 10], [-8, 14], [-4, 14]]];
	dab(s, ear, FUR);
	dab(s, body, FUR);
	dab(s, belly, CREAM);
	dab(s, inner, NOSE);
	if (cheeks) dab(s, cheek, CREAM);
	dab(s, at(ellipse(21, 1, 1.8, 1.6, 8)), NOSE);
	for (const leg of legs) draw(s, at(leg), 1.5);
	draw(s, at([[-20, 3], [-23, 1]]), 1.3);
	for (const [dy, len] of [[-1, 7], [2, 8]]) draw(s, at([[21, dy], [21 + len, dy - 1]]), 0.5);
	return onAccent(s, () => {
		loop(s, ear, 1.2);
		loop(s, body, 1.6);
		if (cheeks) loop(s, cheek, 1.2);
		const [ex, ey] = at([[14, -4]])[0]!;
		dot(s, ex, ey, 1.8);
		shade(s, at([[-16, -2], [-10, -10], [-4, -12], [-12, 2]]), -0.9, 2.2);
	});
}

// Seen from the front: thrown with arms and legs out, or sitting up in the bowl with its cheeks full.
function front(s: Sheet, at: (points: P[]) => P[], pose: 'fly' | 'dazed' | 'chew'): string {
	const sitting = pose !== 'fly';
	const body = at(sitting
		? smooth([[0, -20], [12, -16], [16, -4], [18, 10], [12, 18], [-12, 18], [-18, 10], [-16, -4], [-12, -16]], true)
		: ellipse(0, 0, 16, 18, 26));
	const belly = at(sitting ? ellipse(0, 9, 10, 9, 18) : ellipse(0, 5, 10, 11, 18));
	const ears = [ellipse(-11, -16, 4.5, 4, 12), ellipse(11, -16, 4.5, 4, 12)].map(at);
	const cheeks = sitting ? [ellipse(-12, 5, 8.5, 7, 18), ellipse(12, 5, 8.5, 7, 18)].map(at) : [];
	const limbs: P[][] = sitting
		? [[[-6, 6], [-2, 8]], [[6, 6], [2, 8]]]
		: [[[-14, -3], [-22, -9], [-27, -8]], [[14, -3], [22, -9], [27, -8]], [[-9, 15], [-15, 24], [-19, 25]], [[9, 15], [15, 24], [19, 25]]];
	for (const ear of ears) dab(s, ear, FUR);
	dab(s, body, FUR);
	dab(s, belly, CREAM);
	for (const cheek of cheeks) dab(s, cheek, CREAM);
	dab(s, at(ellipse(0, -4, 1.8, 1.4, 8)), NOSE);
	if (!sitting) for (const limb of limbs) {
		draw(s, at(limb), 2.2);
		dot(s, ...at([limb[limb.length - 1]!])[0]!, 2);
	}
	return onAccent(s, () => {
		if (sitting) for (const limb of limbs) draw(s, at(limb), 2.2);
		for (const ear of ears) loop(s, ear, 1.2);
		loop(s, body, 1.6);
		for (const cheek of cheeks) loop(s, cheek, 1.2);
		if (pose === 'fly') {
			for (const x of [-6, 6]) loop(s, at(ellipse(x, -9, 3, 3.4, 12)), 1);
			for (const x of [-6, 6]) dot(s, ...at([[x, -9]])[0]!, 1.2);
			loop(s, at(ellipse(0, 1, 2.6, 3.2, 12)), 1.1);
		} else if (pose === 'dazed') {
			for (const x of [-6, 6]) draw(s, at(Array.from({ length: 18 }, (_, i): P => {
				const a = i * 0.7;
				const r = 0.4 + i * 0.17;
				return [x + Math.cos(a) * r, -10 + Math.sin(a) * r];
			})), 0.8);
		} else {
			for (const x of [-6, 6]) draw(s, at(arc(x, -10, 2.6, 1.6, 200, 340, 6)), 1.1);
		}
		if (sitting) draw(s, at(arc(0, -1, 2.4, 1.4, 20, 160, 6)), 0.8);
		shade(s, at([[10, 2], [15, -2], [16, 10], [11, 16]]), -0.9, 2.2);
	});
}

function hamster(s: Sheet, pose: Pose, place: Place): string {
	const at = placer(place);
	if (pose === 'fly' || pose === 'dazed' || pose === 'chew') return front(s, at, pose);
	if (pose === 'splat') return side(s, at, 1, false);
	const stride = pose === 'run1' || pose === 'walk1' ? 1 : 2;
	return side(s, at, stride, pose.startsWith('walk'));
}

const RIM = 52;
const RIM_IN = 47;
const SIZE = 1.2;

// The wheel's turning part: rungs between the rims and four spokes, turned by `spin` degrees.
function spokes(s: Sheet, spin: number): void {
	const [cx, cy] = HUB;
	const ray = (deg: number, r0: number, r1: number): P[] => {
		const a = (deg * Math.PI) / 180;
		return [[cx + Math.cos(a) * r0, cy + Math.sin(a) * r0], [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1]];
	};
	for (let k = 0; k < 24; k++) draw(s, ray(spin + k * 15, RIM_IN, RIM), 0.6);
	for (let k = 0; k < 4; k++) draw(s, ray(spin + k * 90, 5, RIM_IN), 0.9);
	loop(s, ellipse(cx, cy, 4.5, 4.5, 14), 1.3);
}

// What never moves: the floor of shavings, the wheel's rims on their stand, the bowl.
function cage(): string {
	const s = sheet(9100);
	const [cx, cy] = HUB;
	const rim = (r: number) => ellipse(cx, cy, r, r, 48);
	dab(s, [...rim(RIM), ...rim(RIM_IN).reverse()], BLUE);
	const marks = onAccent(s, () => {
		loop(s, rim(RIM), 1.7);
		loop(s, rim(RIM_IN), 1.2);
	});
	for (const deg of [50, 130]) {
		const a = (deg * Math.PI) / 180;
		const foot = cx + Math.cos(a) * 70;
		draw(s, [[cx + Math.cos(a) * RIM, cy + Math.sin(a) * RIM], [foot, GROUND + 1]], 1.8);
		draw(s, [[foot - 6, GROUND + 1], [foot + 6, GROUND + 1]], 1.6);
	}
	draw(s, [[0, GROUND], [60, GROUND + 1], [130, GROUND - 1], [W, GROUND]], 1.4);
	for (const [x, y] of [[14, 151], [40, 154], [102, 152], [128, 155], [176, 152], [190, 156]] as P[]) draw(s, arc(x, y, 4, 1.6, 200, 330, 5), 0.7);
	const pot = sheet(9150);
	const front = bowl(pot);
	return finish(s, `0 0 ${W} ${H}`, [box(0, 0, W, H)], marks).replace('</svg>', `${pot.wash}${front}</svg>`);
}

const BOWL: P = [164, 134];

function bowl(s: Sheet): string {
	const [bx, by] = BOWL;
	const outer = smooth([[bx - 26, by], [bx - 22, by + 12], [bx, by + 15], [bx + 22, by + 12], [bx + 26, by]], false, 6);
	const shape = [...outer, ...arc(bx, by, 26, 4, 0, -180, 14)];
	dab(s, shape, GREEN);
	return onAccent(s, () => {
		loop(s, shape, 1.6);
		draw(s, arc(bx, by, 26, 4, 0, 180, 14), 0.9);
		shade(s, [[bx + 12, by + 3], [bx + 24, by + 2], [bx + 20, by + 12], [bx + 8, by + 13]], -0.9, 2.2);
	});
}

function seeds(s: Sheet, spots: P[]): string {
	for (const [x, y] of spots) dab(s, ellipse(x, y, 2.2, 1.4, 8), CREAM);
	return onAccent(s, () => {
		for (const [x, y] of spots) loop(s, ellipse(x, y, 2.2, 1.4, 8), 0.7);
	});
}

// Speed lines behind something moving, from `from` along the direction it came.
function whoosh(s: Sheet, lines: P[][]): void {
	for (const line of lines) draw(s, line, 0.8);
}

function stars(s: Sheet, spots: P[]): string {
	for (const [x, y] of spots) dab(s, ellipse(x, y, 3, 3, 10), YELLOW);
	return onAccent(s, () => {
		for (const [x, y] of spots) for (const a of [0, 60, 120]) {
			const r = (a * Math.PI) / 180;
			draw(s, [[x - Math.cos(r) * 3.4, y - Math.sin(r) * 3.4], [x + Math.cos(r) * 3.4, y + Math.sin(r) * 3.4]], 0.8);
		}
	});
}

const FPS = 24;
const ORIGIN = { x: 0, y: 0, rot: 0, size: SIZE };

/** How many frames the viewfinder's loop has: 3.5 seconds at 24 a second. */
export const FRAME_COUNT = 84;

type Shot = { x: number; y: number; rot: number; sx?: number; sy?: number; flip?: boolean };
type Frame = {
	pose: string;
	at: Shot;
	spin: number;
	inBowl: boolean;
	seeds: P[];
	stars: P[];
	streaks: Shot[];
};

const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const along = (theta: number): Shot => {
	const a = (theta * Math.PI) / 180;
	const r = RIM_IN - 14 * SIZE - 3;
	return { x: HUB[0] + Math.cos(a) * r, y: HUB[1] + Math.sin(a) * r, rot: theta - 90 };
};
const WALK_Y = GROUND - 14 * SIZE;
const SIT: P = [164, 112];
const SPLAT: P = [166, 124];
const TOP = along(270);
const SEED_PUSH: P[] = [[-70, -150], [-35, -200], [8, -225], [45, -195], [80, -150], [-95, -110]];

// The wheel speeds up as the hamster loses it, then coasts down; the total turn is a whole number of quarter turns so the loop has no seam.
function spins(): number[] {
	const speed = Array.from({ length: FRAME_COUNT }, (_, k) =>
		k < 18 ? 6 + (14 * k) / 17 : k < 30 ? 20 + (16 * (k - 17)) / 12 : 36 * 0.91 ** (k - 29),
	);
	const fast = speed.slice(0, 30).reduce((a, b) => a + b, 0);
	const slow = speed.slice(30).reduce((a, b) => a + b, 0);
	const scale = (Math.ceil((fast + slow) / 90) * 90 - fast) / slow;
	let turned = 0;
	return speed.map((v, k) => {
		const now = turned;
		turned += k < 30 ? v : v * scale;
		return now;
	});
}

function at(k: number, spin: number): Frame {
	const still = { spin, inBowl: false, seeds: [], stars: [], streaks: [] };
	if (k < 18) {
		const place = along(90 + 12 * (k / 17) ** 2);
		const stride = (k >> 1) & 1;
		return { ...still, pose: stride ? 'run2' : 'run1', at: { ...place, y: place.y - stride * 0.8 } };
	}
	if (k < 30) {
		const u = (k - 17) / 12;
		return { ...still, pose: k & 1 ? 'run2' : 'run1', at: along(102 + 168 * u ** 1.6) };
	}
	if (k < 42) {
		const u = (k - 29) / 12;
		const x = lerp(TOP.x, SPLAT[0], u);
		const y = TOP.y - 140 * u + (SPLAT[1] - TOP.y + 140) * u * u;
		const heading = (Math.atan2(-140 + 2 * (SPLAT[1] - TOP.y + 140) * u, SPLAT[0] - TOP.x) * 180) / Math.PI;
		const back = (d: number, side: number): Shot => {
			const a = (heading * Math.PI) / 180;
			return { x: x - Math.cos(a) * d - Math.sin(a) * side, y: y - Math.sin(a) * d + Math.cos(a) * side, rot: heading };
		};
		return { ...still, pose: k & 2 ? 'fly2' : 'fly', at: { x, y, rot: 180 + 360 * u }, streaks: [back(26, -8), back(30, 2), back(25, 11)] };
	}
	if (k < 54) {
		const v = k - 42;
		const squash = [[1.28, 0.68], [0.88, 1.14], [1.06, 0.95]][v] ?? [1, 1];
		const time = (v + 1) / FPS;
		const seeds = SEED_PUSH.map(([vx, vy]): P => [164 + vx * time, 128 + vy * time + 260 * time * time]).filter(([, y]) => y < 140);
		const kick = v >= 3 && (v >> 1) & 1;
		return { ...still, inBowl: true, pose: kick ? 'splat2' : 'splat', at: { x: SPLAT[0], y: SPLAT[1], rot: 165, sx: squash[0], sy: squash[1] }, seeds };
	}
	if (k < 66) {
		const w = k - 54;
		const [y, sx, sy] = [[124, 0.85, 1.2], [114, 0.92, 1.1], [110, 1.06, 0.94]][w] ?? [SIT[1], 1, 1];
		const stars = [0, 120, 240].map((phase): P => {
			const a = ((w * 32 + phase) * Math.PI) / 180;
			return [SIT[0] + Math.cos(a) * 17, 84 + Math.sin(a) * 5];
		});
		return { ...still, inBowl: true, pose: 'dazed', at: { x: SIT[0], y, rot: 0, sx, sy }, stars: w > 1 ? stars : [] };
	}
	if (k < 72) {
		const chomp = (k >> 1) & 1;
		return { ...still, inBowl: true, pose: 'chew', at: { x: SIT[0], y: SIT[1] + chomp * 0.6, rot: 0, sy: 1 - chomp * 0.04 } };
	}
	if (k < 75) {
		const u = (k - 71) / 3;
		return { ...still, inBowl: k < 73, pose: 'walk1', at: { x: lerp(SIT[0], 146, u), y: lerp(SIT[1], WALK_Y, u) - 16 * 4 * u * (1 - u), rot: -8, flip: true } };
	}
	if (k < 81) {
		const u = (k - 74) / 6;
		const stride = (k >> 1) & 1;
		return { ...still, pose: stride ? 'walk2' : 'walk1', at: { x: lerp(146, 100, u), y: WALK_Y - stride * 0.8, rot: 0, flip: true } };
	}
	const u = (k - 80) / 4;
	const home = along(90);
	return { ...still, pose: 'walk1', at: { x: lerp(100, home.x, u), y: lerp(WALK_Y, home.y, u) - 22 * 4 * u * (1 - u), rot: 10, flip: true } };
}

const POSES: Record<string, (s: Sheet) => string> = {
	run1: (s) => hamster(s, 'run1', ORIGIN),
	run2: (s) => hamster(s, 'run2', ORIGIN),
	walk1: (s) => hamster(s, 'walk1', ORIGIN),
	walk2: (s) => hamster(s, 'walk2', ORIGIN),
	splat: (s) => hamster(s, 'run1', ORIGIN),
	splat2: (s) => hamster(s, 'run2', ORIGIN),
	fly: (s) => hamster(s, 'fly', ORIGIN),
	fly2: (s) => hamster(s, 'fly', { ...ORIGIN, rot: 0, size: SIZE * 1.04 }),
	dazed: (s) => hamster(s, 'dazed', ORIGIN),
	chew: (s) => hamster(s, 'chew', ORIGIN),
};

const inner = (svgText: string) => svgText.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
const BOX = '-60 -60 120 120';

// Each drawing once, in <defs>; every frame places them with <use>, so the hamster's lines hold still while it moves.
function defs(): string {
	let out = '<clipPath id="cell"><rect width="200" height="160"/></clipPath>';
	Object.entries(POSES).forEach(([name, draw], n) => {
		const s = sheet(9400 + n * 13);
		out += `<g id="${name}">${inner(finish(s, BOX, [], draw(s)).replaceAll(' opacity=".85"', ''))}</g>`;
	});
	const wheel = sheet(9190);
	spokes(wheel, 0);
	out += `<g id="spokes">${inner(finish(wheel, BOX, []))}</g>`;
	const pot = sheet(9150);
	const front = bowl(pot);
	out += `<g id="bowl">${inner(finish(pot, '0 0 200 160', [], front).replaceAll(' opacity=".85"', ''))}</g>`;
	const seed = sheet(9160);
	out += `<g id="seed">${inner(finish(seed, BOX, [], seeds(seed, [[0, 0]])))}</g>`;
	const star = sheet(9170);
	out += `<g id="star">${inner(finish(star, BOX, [], stars(star, [[0, 0]])))}</g>`;
	const streak = sheet(9180);
	whoosh(streak, [[[-5, 0], [5, 0]]]);
	out += `<g id="streak">${inner(finish(streak, BOX, []))}</g>`;
	return `<defs>${out}</defs>`;
}

const place = (id: string, { x, y, rot, sx = 1, sy = 1, flip = false }: Shot) =>
	`<use href="#${id}" transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${rot.toFixed(1)}) scale(${((flip ? -1 : 1) * sx).toFixed(3)} ${sy.toFixed(3)})"/>`;

// Every frame side by side: the camera and the album both show one frame of this over the cage.
function scenes(): string {
	const turned = spins();
	let all = '';
	for (let k = 0; k < FRAME_COUNT; k++) {
		const f = at(k, turned[k]!);
		let cell = `<use href="#spokes" transform="rotate(${f.spin.toFixed(1)} ${HUB[0]} ${HUB[1]})"/>`;
		for (const streak of f.streaks) cell += place('streak', streak);
		cell += place(f.pose, f.at);
		if (f.inBowl) cell += '<use href="#bowl"/>';
		for (const [x, y] of f.seeds) cell += place('seed', { x, y, rot: 0 });
		for (const [x, y] of f.stars) cell += place('star', { x, y, rot: 0 });
		all += `<g transform="translate(${k * W} 0)"><g clip-path="url(#cell)">${cell}</g></g>`;
	}
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FRAME_COUNT * W} ${H}">${defs()}${all}</svg>`;
}

// The viewfinder's edge and its four yellow framing corners, 212 x 172 around a 200 x 160 picture.
function finder(): string {
	const s = sheet(9301);
	loop(s, roundRect(4, 4, 208, 168, 6, 4), 2);
	const c = sheet(9311);
	for (const [x, y, dx, dy] of [[14, 14, 1, 1], [198, 14, -1, 1], [14, 158, 1, -1], [198, 158, -1, -1]]) {
		dab(c, [[x, y], [x + dx * 14, y], [x + dx * 14, y + dy * 3], [x + dx * 3, y + dy * 3], [x + dx * 3, y + dy * 14], [x, y + dy * 14]], YELLOW);
	}
	return finish(s, '0 0 212 172', []).replace('</svg>', `${c.wash}</svg>`);
}

// The shutter: a ring round a big pink button.
function shutter(): string {
	const s = sheet(9401);
	const disc = ellipse(40, 40, 29, 29, 36);
	dab(s, disc, PINK);
	const marks = onAccent(s, () => {
		loop(s, disc, 1.6);
		shade(s, arc(40, 40, 24, 24, -20, 80, 10).concat(arc(40, 40, 18, 18, 80, -20, 10)), -0.9, 2.2);
	});
	loop(s, ellipse(40, 40, 37, 37, 40), 2.2);
	return finish(s, '0 0 80 80', [], marks);
}

// A print: white border, the picture's window at 6,6 to 94,76.4, room under it for a word.
function print(): string {
	const s = sheet(9501);
	const edge = roundRect(1, 1, 99, 99, 2, 3);
	loop(s, edge, 1.3);
	draw(s, [[6, 6], [94, 6], [94, 76.4], [6, 76.4], [6, 6]], 0.8);
	return finish(s, '0 0 100 100', [edge]);
}

// Four photo corners marking an empty place on the page.
function corners(): string {
	const s = sheet(9601);
	for (const [x, y, dx, dy] of [[2, 2, 1, 1], [98, 2, -1, 1], [2, 98, 1, -1], [98, 98, -1, -1]]) {
		const tri: P[] = [[x, y], [x + dx * 14, y], [x, y + dy * 14]];
		dab(s, tri, GREY);
		loop(s, tri, 1);
	}
	return finish(s, '0 0 100 100', []);
}

// A wire wastepaper bin, 80 x 80.
function bin(): string {
	const s = sheet(9701);
	const shape: P[] = [[10, 16], [70, 16], [62, 76], [18, 76]];
	dab(s, shape, GREY);
	const marks = onAccent(s, () => {
		loop(s, shape, 1.7);
		draw(s, arc(40, 16, 30, 4, 0, 180, 14), 1);
		for (const x of [22, 31, 40, 49, 58]) draw(s, [[x + (x - 40) * 0.2, 20], [x - (x - 40) * 0.1, 74]], 0.7);
		for (const y of [34, 54]) draw(s, [[12 + (y - 16) * 0.13, y], [68 - (y - 16) * 0.13, y]], 0.7);
	});
	return finish(s, '0 0 80 80', [], marks);
}

write('shared-snap-cage', cage());
write('shared-snap-scenes', scenes());
write('shared-snap-finder', finder());
write('shared-snap-shutter', shutter());
write('shared-snap-print', print());
write('shared-snap-corners', corners());
write('shared-snap-bin', bin());
