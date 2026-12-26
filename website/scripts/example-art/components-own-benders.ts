// Four young benders for the Components "each use keeps its own state" take: a stone courtyard at dusk, the four at rest and mid-bend, and what each one throws.
import { YELLOW, arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

const CREAM = '#fbf6ea';
const ORANGE = '#f4a259';
const HAIR = '#3a322b';
const SKY = '#a9cdea';
const DEEP_BLUE = '#5d8fc0';
const LEAF = '#b9d89a';
const WOOD = '#c9a06a';
const STONE = '#c8bfae';
const PINKISH = '#f2b8a8';

// A flatter wash than the kit's, for small parts like hands and sleeves.
const tint = (s: Sheet, poly: P[], colour: string, grow = 0.6) =>
	void (s.wash += `<path fill="${colour}" opacity=".85" d="${wash(poly, s.seed++, grow, 0.8)}"/>`);

// A limb or a strand as one closed outline round the polyline, r wide on each side, with round ends.
function capsule(pts: P[], r: number | number[]): P[] {
	const n = pts.length;
	const at = (i: number) => (typeof r === 'number' ? r : (r[i] ?? r[r.length - 1] ?? 1));
	const left: P[] = [];
	const right: P[] = [];
	const dirs: P[] = [];
	for (let i = 0; i < n; i++) {
		const a = pts[Math.max(0, i - 1)]!;
		const b = pts[Math.min(n - 1, i + 1)]!;
		const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		const d: P = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
		dirs.push(d);
		const p = pts[i]!;
		left.push([p[0] - d[1] * at(i), p[1] + d[0] * at(i)]);
		right.push([p[0] + d[1] * at(i), p[1] - d[0] * at(i)]);
	}
	const cap = (c: P, from: number, rr: number): P[] =>
		Array.from({ length: 7 }, (_, k) => {
			const a = from - (Math.PI * (k + 1)) / 8;
			return [c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr] as P;
		});
	const dEnd = dirs[n - 1]!;
	const dStart = dirs[0]!;
	return [
		...left,
		...cap(pts[n - 1]!, Math.atan2(dEnd[0], -dEnd[1]), at(n - 1)),
		...right.reverse(),
		...cap(pts[0]!, Math.atan2(-dStart[0], dStart[1]), at(0)),
	];
}

type Look = {
	seed: number;
	skin: string;
	top: string;
	trim: string;
	legs: string;
	feet: 'boots' | 'bare' | 'shoes';
	hair: 'braid' | 'bun' | 'topknot' | 'bald';
	/** How much smaller than the others; the earth girl is the youngest. */
	scale?: number;
	/** Lower hem of the top: a parka and a robe come down to the knee. */
	hem: number;
};

type Pose = {
	head: P;
	neck: P;
	hip: P;
	legs: [P[], P[]];
	arms: [P[], P[]];
	/** Which way the face looks: 0 straight out, 1 to the right. */
	turn: number;
	mood: 'calm' | 'fierce';
};

// One bender in a 200 x 300 cell, the feet on y 288. Back limbs, body, front limbs, head.
function bender(s: Sheet, look: Look, pose: Pose, extra: (s: Sheet) => string = () => '', behind = false): string {
	const k = look.scale ?? 1;
	const f = ([x, y]: P): P => [100 + (x - 100) * k, 288 - (288 - y) * k];
	const F = (pts: P[]) => pts.map(f);
	const marks: string[] = [];
	// Each part is its fill then its outline, so a part in front hides the one behind.
	const part = (poly: P[], colour: string, w = 1.5, hatched = false) => {
		marks.push(`<path fill="${colour}" d="${wash(poly, s.seed++, 0.4, 0.5)}"/>`);
		marks.push(
			onAccent(s, () => {
				loop(s, poly, w);
				if (hatched) shade(s, poly, -0.9, 3);
			}),
		);
	};
	const limb = (pts: P[], colour: string, r: number) => part(capsule(F(pts), r * k), colour, 1.4);
	const footOf = (leg: P[]) => {
		const ankle = f(leg[leg.length - 1]!);
		const knee = f(leg[leg.length - 2]!);
		const side = ankle[0] >= knee[0] - 2 ? 1 : -1;
		const sole = ellipse(ankle[0] + side * 6 * k, ankle[1] + 3 * k, 11 * k, 5.5 * k, 14);
		part(sole, look.feet === 'bare' ? look.skin : look.feet === 'boots' ? HAIR : WOOD, 1.3);
		if (look.feet === 'bare') marks.push(onAccent(s, () => draw(s, [[ankle[0] + side * 12 * k, ankle[1] + 1], [ankle[0] + side * 15 * k, ankle[1] + 3]], 0.7)));
	};
	const armOf = (arm: P[], _front: boolean) => {
		const sleeve = arm.slice(0, -1).concat([[arm[arm.length - 2]![0] * 0.25 + arm[arm.length - 1]![0] * 0.75, arm[arm.length - 2]![1] * 0.25 + arm[arm.length - 1]![1] * 0.75]]);
		limb(sleeve, look.top, 8);
		const hand = f(arm[arm.length - 1]!);
		part(ellipse(hand[0], hand[1], 7 * k, 7 * k, 14), look.skin, 1.3);
		if (look.hair === 'bald') {
			const [x, y] = hand;
			marks.push(`<path fill="${DEEP_BLUE}" d="${wash([[x - 2, y - 4 * k], [x + 2, y - 4 * k], [x + 1, y + 1], [x - 1, y + 1]], s.seed++, 0.2, 0.3)}"/>`);
		}
	};

	if (behind) marks.push(extra(s));
	const [backLeg, frontLeg] = pose.legs;
	const [backArm, frontArm] = pose.arms;
	limb(backLeg, look.legs, 9);
	footOf(backLeg);
	armOf(backArm, false);

	// The body: shoulders to hem, a little wider at the hem.
	const [nx, ny] = pose.neck;
	const [hx, hy] = pose.hip;
	const hem = hy + look.hem;
	const lean = (hx - nx) / (hy - ny);
	const body: P[] = F([
		[nx - 19, ny + 4],
		[nx + 19, ny + 4],
		[hx + 21 + lean * 6, hy],
		[hx + 24 + lean * look.hem, hem],
		[hx - 24 + lean * look.hem, hem],
		[hx - 21 + lean * 6, hy],
	]);
	limb(frontLeg, look.legs, 9);
	footOf(frontLeg);
	part(body, look.top, 1.6);
	// The trim: a hem band, and a sash at the waist.
	const band = (y0: number, y1: number): P[] => {
		const along = (y: number) => (y - (ny + 4)) / (hem - (ny + 4));
		const xl = (y: number) => nx - 19 + (hx - 24 + lean * look.hem - (nx - 19)) * along(y);
		const xr = (y: number) => nx + 19 + (hx + 24 + lean * look.hem - (nx + 19)) * along(y);
		return F([[xl(y0), y0], [xr(y0), y0], [xr(y1), y1], [xl(y1), y1]]);
	};
	part(band(hem - 9, hem), look.trim, 1.2);
	part(band(hy - 12, hy - 4), look.trim, 1.2);
	armOf(frontArm, true);

	// The head.
	const [cx, cy] = f(pose.head);
	const rx = 21 * k;
	const ry = 23 * k;
	const t = pose.turn;
	if (look.hair === 'braid') {
		const braid = capsule(F([[pose.head[0] - 16 - t * 6, pose.head[1] - 4], [pose.head[0] - 26 - t * 8, pose.head[1] + 30], [pose.head[0] - 26 - t * 12, pose.head[1] + 64]]), [8 * k, 6.5 * k, 4 * k]);
		part(braid, HAIR, 1.3);
		marks.push(onAccent(s, () => {
			for (let i = 1; i < 5; i++) {
				const y = cy + 14 * k + i * 11 * k;
				const x = cx - 24 * k - t * 8 * k - i * 0.8;
				draw(s, [[x - 5 * k, y - 3 * k], [x + 4 * k, y + 2 * k]], 0.8);
			}
		}));
	}
	if (look.hair === 'bun') part(ellipse(cx, cy - ry - 6 * k, 10 * k, 9 * k, 16), HAIR, 1.3);
	if (look.hair === 'topknot') {
		part(ellipse(cx - t * 4, cy - ry - 5 * k, 7 * k, 7 * k, 14), HAIR, 1.3);
		part(capsule([[cx - t * 4, cy - ry - 13 * k], [cx - t * 4, cy - ry - 3 * k]], 2.5 * k), YELLOW, 1);
	}
	const face = ellipse(cx, cy, rx, ry, 36);
	part(face, look.skin, 1.6);
	// Ears, then the hair over the top of the head.
	for (const side of [-1, 1]) {
		const ex = cx + side * (rx + 1) - t * 4;
		if (side === 1 && t > 0.5) continue;
		marks.push(onAccent(s, () => draw(s, arc(ex, cy + 2, 4 * k, 6 * k, side < 0 ? 100 : -80, side < 0 ? 260 : 80, 8), 1.1)));
	}
	if (look.hair !== 'bald') {
		const cap: P[] = [...arc(cx, cy - 2 * k, rx + 2, ry + 3, 180, 360, 18), [cx + rx, cy - 4 * k], [cx + rx * 0.5 + t * 4, cy - 12 * k], [cx - rx * 0.2 + t * 4, cy - 15 * k], [cx - rx * 0.8, cy - 9 * k], [cx - rx - 1, cy - 2 * k]];
		part(cap, HAIR, 1.4);
		if (look.hair === 'braid') {
			// Two strands that loop down by the cheeks, the water tribe way.
			for (const side of [-1, 1]) {
				const x = cx + side * (rx - 3) + t * 4;
				part(capsule([[x, cy - 8 * k], [x + side * 3, cy + 6 * k], [x - side * 1, cy + 14 * k]], 2.2 * k), HAIR, 1);
			}
		}
	}
	if (look.hair === 'bun') part(capsule([[cx - rx + 1, cy - 11 * k], [cx, cy - 14 * k], [cx + rx - 1, cy - 11 * k]], 3 * k), GREEN, 1.1);
	if (look.hair === 'bald') {
		// The arrow: down the middle of the head to a point above the brows.
		const ax = cx + t * 6;
		const shaft: P[] = [[ax - 3.5 * k, cy - ry + 1], [ax + 3.5 * k, cy - ry + 1], [ax + 3.5 * k, cy - 12 * k], [ax - 3.5 * k, cy - 12 * k]];
		const head: P[] = [[ax - 9 * k, cy - 14 * k], [ax + 9 * k, cy - 14 * k], [ax, cy - 5 * k]];
		marks.push(`<path fill="${DEEP_BLUE}" d="${wash(shaft, s.seed++, 0.3, 0.3)}${wash(head, s.seed++, 0.3, 0.3)}"/>`);
		marks.push(onAccent(s, () => {
			loop(s, shaft.concat(), 0.8);
			loop(s, head, 0.9);
		}));
	}

	// The face: eyes looking where the body turns, brows, mouth.
	marks.push(
		onAccent(s, () => {
			const fx = cx + t * 6 * k;
			const ey = cy + 1 * k;
			for (const side of [-1, 1]) {
				const x = fx + side * 8 * k;
				dot(s, x + t * 1.5, ey, 2.1 * k);
				const brow = pose.mood === 'fierce' ? [[x - side * 5 * k, ey - 9 * k], [x + side * 4 * k, ey - 6 * k]] : [[x - 4 * k, ey - 7 * k], [x, ey - 8.5 * k], [x + 4 * k, ey - 7 * k]];
				draw(s, brow as P[], 1.1);
			}
			draw(s, [[fx + 1 * k, ey + 4 * k], [fx - 1 * k + t * 3, ey + 9 * k], [fx + 2 * k + t * 2, ey + 9.5 * k]], 0.9);
			const my = cy + 14 * k;
			if (pose.mood === 'calm') draw(s, arc(fx, my - 3 * k, 6 * k, 3 * k, 20, 160, 8), 1.1);
			else draw(s, [[fx - 5 * k, my], [fx + 5 * k, my - 0.5]], 1.2);
		}),
	);
	if (!behind) marks.push(extra(s));
	return marks.join('');
}

const WATER: Look = { seed: 7101, skin: '#a56c48', top: BLUE, trim: CREAM, legs: DEEP_BLUE, feet: 'boots', hair: 'braid', hem: 40 };
const EARTH: Look = { seed: 7201, skin: '#f4d8bd', top: GREEN, trim: YELLOW, legs: LEAF, feet: 'bare', hair: 'bun', scale: 0.86, hem: 22 };
const FIRE: Look = { seed: 7301, skin: '#e2b48a', top: RED, trim: '#b8584c', legs: '#6f5a4c', feet: 'boots', hair: 'topknot', hem: 24 };
const AIR: Look = { seed: 7401, skin: '#c98f62', top: YELLOW, trim: ORANGE, legs: ORANGE, feet: 'shoes', hair: 'bald', hem: 34 };

// Standing, front-on, arms down.
const STAND = (lift = 0): Pose => ({
	head: [100, 92 + lift],
	neck: [100, 118 + lift],
	hip: [100, 196],
	legs: [
		[[90, 196], [88, 240], [86, 280]],
		[[110, 196], [112, 240], [114, 280]],
	],
	arms: [
		[[82, 124 + lift], [74, 160], [72, 190]],
		[[118, 124 + lift], [126, 160], [128, 190]],
	],
	turn: 0,
	mood: 'calm',
});

// The air monk at rest, his staff upright in his hand.
function staff(s: Sheet, top: P, foot: P): string {
	const pole = capsule([top, foot], 3.2);
	return `<path fill="${WOOD}" d="${wash(pole, s.seed++, 0.3, 0.4)}"/>` + onAccent(s, () => {
		loop(s, pole, 1.2);
		draw(s, [[top[0] - 2, top[1] + 30], [top[0] + 2, top[1] + 31]], 0.8);
	});
}

const POSES: Record<'water' | 'earth' | 'fire' | 'air', Pose> = {
	// Weight on the front knee, both arms pushing the water out.
	water: {
		head: [114, 92],
		neck: [108, 120],
		hip: [98, 196],
		legs: [
			[[90, 196], [72, 236], [56, 280]],
			[[108, 196], [130, 230], [134, 280]],
		],
		arms: [
			[[98, 128], [128, 132], [156, 122]],
			[[114, 128], [138, 144], [164, 142]],
		],
		turn: 1,
		mood: 'fierce',
	},
	// Low horse stance, one fist driven straight out, the other at the hip.
	earth: {
		head: [100, 104],
		neck: [100, 130],
		hip: [100, 204],
		legs: [
			[[90, 204], [64, 236], [54, 280]],
			[[110, 204], [138, 236], [148, 280]],
		],
		arms: [
			[[84, 136], [70, 160], [84, 178]],
			[[114, 134], [142, 134], [170, 132]],
		],
		turn: 0.6,
		mood: 'fierce',
	},
	// A deep lunge, the front fist punching, the back arm drawn behind.
	fire: {
		head: [118, 96],
		neck: [110, 122],
		hip: [96, 198],
		legs: [
			[[88, 198], [64, 234], [44, 280]],
			[[106, 198], [134, 228], [146, 280]],
		],
		arms: [
			[[96, 128], [74, 136], [56, 122]],
			[[118, 128], [146, 124], [174, 120]],
		],
		turn: 1,
		mood: 'fierce',
	},
	// One knee up, an open palm pushing the air, the staff swept back.
	air: {
		head: [102, 88],
		neck: [100, 116],
		hip: [98, 192],
		legs: [
			[[92, 192], [92, 236], [90, 280]],
			[[106, 192], [134, 206], [126, 244]],
		],
		arms: [
			[[84, 124], [64, 142], [52, 172]],
			[[116, 122], [140, 118], [164, 104]],
		],
		turn: 0.8,
		mood: 'fierce',
	},
};

// The sheet: four columns (water, earth, fire, air), row 0 at rest, row 1 mid-bend, each cell 200 x 250 with the top 50 of the figure's frame cut off. 800 x 500.
function benders(): string {
	const s = sheet(7001);
	const all: string[] = [];
	const looks = [WATER, EARTH, FIRE, AIR];
	const kinds = ['water', 'earth', 'fire', 'air'] as const;
	looks.forEach((look, i) => {
		for (const row of [0, 1]) {
			s.seed = look.seed + row * 50;
			const pose = row ? POSES[kinds[i]!] : STAND(i === 3 ? 0 : 0);
			const extra =
				kinds[i] === 'air'
					? (sheet: Sheet) => (row ? staff(sheet, [36, 92], [72, 262]) : staff(sheet, [134, 70], [138, 286]))
					: kinds[i] === 'water' && !row
						? (sheet: Sheet) => pouch(sheet, [72, 214])
						: kinds[i] === 'water'
							? (sheet: Sheet) => pouch(sheet, [86, 206])
							: undefined;
			const before = { ink: s.ink.length, hatch: s.hatch.length, wash: s.wash.length };
			const marks = bender(s, look, pose, extra, kinds[i] === 'air' && row === 1);
			const dx = i * 200;
			const dy = row * 250 - 50;
			const g = (t: string) => `<g transform="translate(${dx} ${dy})">${t}</g>`;
			// Lift what this bender drew into its own cell.
			const wash = s.wash.slice(before.wash);
			const hatch = s.hatch.slice(before.hatch);
			const ink = s.ink.slice(before.ink);
			s.wash = s.wash.slice(0, before.wash);
			s.hatch = s.hatch.slice(0, before.hatch);
			s.ink = s.ink.slice(0, before.ink);
			all.push(g(`${wash}<path class="h" d="${hatch}"/><path class="i" d="${ink}"/>${marks}`));
		}
	});
	return finish(s, '0 0 800 500', [], all.join(''));
}

// The water skin she carries at her hip.
function pouch(s: Sheet, at: P): string {
	const bag = ellipse(at[0], at[1], 9, 12, 16);
	return `<path fill="#9a8a74" d="${wash(bag, s.seed++, 0.3, 0.4)}"/>` + onAccent(s, () => {
		loop(s, bag, 1.2);
		draw(s, [[at[0] - 4, at[1] - 11], [at[0] + 4, at[1] - 11]], 1);
	});
}

// What each one throws, in a 120 x 120 cell with the hands at its left middle (0, 60). 480 x 120.
function moves(): string {
	const s = sheet(7501);
	const marks: string[] = [];
	// Water: a whip that leaves the hands and curls over at the end.
	const stream: P[] = [];
	const under: P[] = [];
	for (let i = 0; i <= 16; i++) {
		const t = i / 16;
		const x = 4 + t * 96;
		const y = 62 - Math.sin(t * Math.PI * 0.9) * 34 + t * 6;
		const w = 4 + t * 9;
		stream.push([x, y - w]);
		under.push([x + 2, y + w * 0.7]);
	}
	const curl = arc(100, 36, 14, 14, -100, 160, 10);
	const water: P[] = [...stream, ...curl, ...under.reverse()];
	tint(s, water, SKY, 0.8);
	marks.push(
		onAccent(s, () => {
			loop(s, water, 1.4);
			for (const [x, y] of [[34, 40], [56, 30], [80, 28]] as P[]) draw(s, arc(x, y + 8, 8, 3, 200, 330, 6), 0.8);
		}),
	);
	for (const [x, y] of [[20, 84], [60, 78], [108, 64], [116, 22]] as P[]) loop(s, ellipse(x, y, 2.6, 3.4, 10), 0.9);
	// Earth: a block torn out of the floor, flying, crumbs behind it.
	const rock: P[] = [[184, 42], [214, 36], [226, 58], [218, 84], [186, 86], [176, 64]];
	tint(s, rock, STONE, 0.6);
	marks.push(
		onAccent(s, () => {
			loop(s, rock, 1.6);
			draw(s, [[192, 52], [204, 62], [200, 76]], 0.9);
			shade(s, [[208, 46], [224, 60], [216, 82], [200, 80]], -0.9, 2.6);
		}),
	);
	for (const [x, y, r] of [[160, 56, 4], [150, 72, 3], [166, 80, 3.5], [140, 62, 2.5]] as const) loop(s, ellipse(x, y, r * 1.2, r, 8), 1);
	for (const y of [46, 62, 78]) draw(s, [[128, y], [146, y]], 0.9);
	// Fire: a blast off the fist, red outside, yellow in.
	const outer: P[] = [[244, 60], [262, 44], [276, 50], [290, 30], [302, 44], [324, 34], [318, 52], [358, 58], [320, 70], [328, 88], [302, 78], [290, 92], [276, 74], [260, 78]];
	const inner: P[] = [[252, 60], [270, 52], [284, 56], [298, 46], [304, 56], [330, 60], [304, 66], [296, 78], [282, 66], [266, 70]];
	tint(s, outer, RED, 0.8);
	tint(s, inner, YELLOW, 0.6);
	marks.push(
		onAccent(s, () => {
			loop(s, outer, 1.4);
			draw(s, inner.concat([inner[0]!]), 1);
		}),
	);
	// Air: a gust that spins off the palm, with two leaves caught in it.
	const swirl = (cx: number, cy: number, r: number, turns: number): P[] =>
		Array.from({ length: 40 }, (_, i) => {
			const t = i / 39;
			const a = t * turns * Math.PI * 2;
			return [cx + Math.cos(a) * r * (1 - t * 0.75), cy + Math.sin(a) * r * (1 - t * 0.75) * 0.8] as P;
		});
	draw(s, [[364, 60], [384, 56], [404, 52]], 1.3);
	draw(s, [[366, 72], [392, 70], [412, 64]], 1);
	draw(s, [[368, 46], [394, 40]], 0.9);
	draw(s, swirl(434, 56, 32, 1.6), 1.4);
	draw(s, swirl(436, 58, 20, 1.2), 1);
	for (const [x, y, a] of [[412, 28, 0.6], [462, 86, -0.4]] as const) {
		const leaf: P[] = [[x, y], [x + 7 * Math.cos(a), y + 7 * Math.sin(a) - 4], [x + 14 * Math.cos(a), y + 14 * Math.sin(a)], [x + 7 * Math.cos(a), y + 7 * Math.sin(a) + 4]];
		tint(s, leaf, GREEN, 0.3);
		marks.push(onAccent(s, () => loop(s, leaf, 0.9)));
	}
	return finish(s, '0 0 480 120', [], marks.join(''));
}

// The courtyard's far side at dusk, 400 x 132 from y 20 on paper: hills, the sun going down, a low wall with a tiled top and a lantern at each end, the floor from y 150.
function courtyard(): string {
	const s = sheet(7601);
	const marks: string[] = [];
	const FLOOR = 150;
	const WALL = 126;
	const sun = arc(292, WALL - 14, 22, 22, 180, 360, 16).concat([[270, WALL - 14]]);
	tint(s, sun, YELLOW, 1);
	marks.push(onAccent(s, () => draw(s, arc(292, WALL - 14, 22, 22, 180, 360, 16), 1.3)));
	for (const [x, y, w] of [[96, 50, 46], [236, 62, 36]] as const) {
		const cloud: P[] = [...arc(x, y, w * 0.5, 7, 180, 360, 10), ...arc(x + w * 0.45, y + 1, w * 0.3, 6, 270, 450, 8), [x - w * 0.5, y + 7]];
		tint(s, cloud, PINKISH, 1);
		marks.push(onAccent(s, () => loop(s, cloud, 1)));
	}
	draw(s, [[30, 106], [60, 92], [96, 100], [130, 80], [168, 98], [206, 88], [240, 104]], 1);
	draw(s, [[318, 100], [346, 88], [370, 98]], 1);
	// The wall, its tiled top turned up at both ends.
	draw(s, [[30, WALL - 4], [44, WALL], [356, WALL], [370, WALL - 4]], 1.6);
	for (let x = 46; x < 352; x += 10) draw(s, arc(x + 5, WALL, 5, 3, 0, 180, 6), 0.7);
	draw(s, [[34, WALL + 5], [366, WALL + 5]], 1.2);
	shade(s, box(36, WALL + 7, 364, FLOOR - 2), 0.4, 6);
	draw(s, [[0, FLOOR], [400, FLOOR]], 1.6);
	// The lanterns on their posts at the two ends.
	for (const x of [16, 384]) {
		const out = x < 200 ? 1 : -1;
		draw(s, [[x, FLOOR], [x + 0.5, 70]], 2.4);
		draw(s, [[x, 72], [x + out * 12, 72]], 1.6);
		const lx = x + out * 12;
		draw(s, [[lx, 72], [lx, 80]], 0.9);
		const lamp = ellipse(lx, 92, 8, 11, 18);
		tint(s, lamp, ORANGE, 0.8);
		marks.push(
			onAccent(s, () => {
				loop(s, lamp, 1.2);
				draw(s, [[lx - 5, 82], [lx + 5, 82]], 1);
				draw(s, [[lx - 5, 102], [lx + 5, 102]], 1);
				draw(s, [[lx, 81], [lx, 103]], 0.6);
			}),
		);
	}
	return finish(s, '0 20 400 132', [box(0, 20, 400, 152)], marks.join(''));
}

// The flagstones the benders stand on, 400 x 120: one row of wide slabs, repeated down the courtyard as far as it goes.
function flagstones(): string {
	const s = sheet(7701);
	draw(s, [[0, 1], [130, 2.5], [260, 0.5], [400, 1]], 0.7);
	for (let x = 40; x < 400; x += 140) draw(s, [[x, 6], [x - 3, 50], [x + 1, 114]], 0.7);
	for (const [x, y] of [[70, 24], [196, 44], [330, 92], [262, 18], [120, 100]] as P[]) draw(s, [[x, y], [x + 7, y + 2], [x + 11, y + 1]], 0.5);
	for (const [x, y] of [[150, 80], [300, 40], [36, 66]] as P[]) loop(s, ellipse(x, y, 1.6, 1.1, 8), 0.5);
	return finish(s, '0 0 400 120', []);
}

write('cp-courtyard', courtyard());
write('cp-flagstones', flagstones());
write('cp-benders', benders());
write('cp-moves', moves());
