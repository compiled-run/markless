// A young monk who bends all four elements, for the compiler page's "a change runs only the piece that shows it": a cliff-top terrace at dusk, a pond, a stone in the floor, a fire bowl, and the moving parts each element shows.
import { YELLOW, arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { RED, box, finish, onAccent } from './computed-chain-kit.ts';

const ORANGE = '#f4a259';
const SKIN = '#c98f62';
const ARROW = '#5d8fc0';
const SKY = '#a9cdea';
const STONE = '#c8bfae';
const BRONZE = '#c9a06a';
const ROOF = '#9fc3e0';
const CLOUD = '#f2b8a8';
const LEMUR = '#e6e0d2';
const KOI = '#f4a259';

// The scene is 320 x 800: a tall sky, the back wall's top at y 536, the floor from y 564.
const W = 320;
const H = 800;
const WALL = 536;
const FLOOR = 564;
const POND: P = [72, 736];
const HOLE: P = [252, 748];
// The fire bowl's rim.
const RIM = 286;

const tint = (s: Sheet, poly: P[], colour: string, grow = 0.6) =>
	void (s.wash += `<path fill="${colour}" opacity=".85" d="${wash(poly, s.seed++, grow, 0.8)}"/>`);

// A part filled then outlined, so a part in front hides the one behind.
function part(s: Sheet, poly: P[], colour: string, w = 1.5, hatched = false): string {
	return (
		`<path fill="${colour}" d="${wash(poly, s.seed++, 0.4, 0.5)}"/>` +
		onAccent(s, () => {
			loop(s, poly, w);
			if (hatched) shade(s, poly, -0.9, 3);
		})
	);
}

// A limb as one closed outline round the polyline, r wide on each side, with round ends.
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

type Pose = {
	head: P;
	neck: P;
	hip: P;
	legs: [P[], P[]];
	arms: [P[], P[]];
	/** Which way the face looks: 0 straight out, 1 to the right. */
	turn: number;
	mood: 'calm' | 'fierce' | 'glee';
	/** Open palms, not fists. */
	palms?: boolean;
};

// The monk in a 200 x 300 cell, feet on y 288: back limbs, robe, front limbs, head, the arrow.
function monk(s: Sheet, pose: Pose): string {
	const marks: string[] = [];
	const limb = (pts: P[], colour: string, r: number) => marks.push(part(s, capsule(pts, r), colour, 1.4));
	const foot = (leg: P[]) => {
		const ankle = leg[leg.length - 1]!;
		const knee = leg[leg.length - 2]!;
		const side = ankle[0] >= knee[0] - 2 ? 1 : -1;
		marks.push(part(s, ellipse(ankle[0] + side * 6, ankle[1] + 3, 11, 5.5, 14), BRONZE, 1.3));
	};
	const arm = (pts: P[]) => {
		const a = pts[pts.length - 2]!;
		const b = pts[pts.length - 1]!;
		const sleeve = pts.slice(0, -1).concat([[a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]);
		limb(sleeve, YELLOW, 8);
		marks.push(part(s, ellipse(b[0], b[1], pose.palms ? 6.5 : 7, pose.palms ? 8 : 7, 14), SKIN, 1.3));
		// The blue arrow runs down the back of each hand.
		marks.push(`<path fill="${ARROW}" d="${wash([[b[0] - 2, b[1] - 4], [b[0] + 2, b[1] - 4], [b[0] + 1, b[1] + 1], [b[0] - 1, b[1] + 1]], s.seed++, 0.2, 0.3)}"/>`);
	};
	const [backLeg, frontLeg] = pose.legs;
	const [backArm, frontArm] = pose.arms;
	limb(backLeg, ORANGE, 9);
	foot(backLeg);
	arm(backArm);

	const [nx, ny] = pose.neck;
	const [hx, hy] = pose.hip;
	const hem = hy + 34;
	const lean = (hx - nx) / (hy - ny);
	const body: P[] = [
		[nx - 19, ny + 4],
		[nx + 19, ny + 4],
		[hx + 21 + lean * 6, hy],
		[hx + 24 + lean * 34, hem],
		[hx - 24 + lean * 34, hem],
		[hx - 21 + lean * 6, hy],
	];
	limb(frontLeg, ORANGE, 9);
	foot(frontLeg);
	marks.push(part(s, body, YELLOW, 1.6));
	const band = (y0: number, y1: number): P[] => {
		const along = (y: number) => (y - (ny + 4)) / (hem - (ny + 4));
		const xl = (y: number) => nx - 19 + (hx - 24 + lean * 34 - (nx - 19)) * along(y);
		const xr = (y: number) => nx + 19 + (hx + 24 + lean * 34 - (nx + 19)) * along(y);
		return [[xl(y0), y0], [xr(y0), y0], [xr(y1), y1], [xl(y1), y1]];
	};
	marks.push(part(s, band(hem - 9, hem), ORANGE, 1.2));
	marks.push(part(s, band(hy - 12, hy - 4), ORANGE, 1.2));
	// The cape's collar across the shoulders.
	marks.push(part(s, [[nx - 21, ny + 2], [nx + 21, ny + 2], [nx + 14, ny + 14], [nx, ny + 18], [nx - 14, ny + 14]], ORANGE, 1.2));
	arm(frontArm);

	const [cx, cy] = pose.head;
	const rx = 21;
	const ry = 23;
	const t = pose.turn;
	for (const side of [-1, 1]) {
		if (side === 1 && t > 0.5) continue;
		marks.push(part(s, arc(cx + side * (rx + 1) - t * 4, cy + 2, 5, 7, side < 0 ? 90 : -90, side < 0 ? 270 : 90, 8), SKIN, 1.1));
	}
	marks.push(part(s, ellipse(cx, cy, rx, ry, 36), SKIN, 1.6));
	// The arrow: down the middle of the head to a point above the brows.
	const ax = cx + t * 6;
	const shaft: P[] = [[ax - 3.5, cy - ry + 1], [ax + 3.5, cy - ry + 1], [ax + 3.5, cy - 12], [ax - 3.5, cy - 12]];
	const tip: P[] = [[ax - 9, cy - 14], [ax + 9, cy - 14], [ax, cy - 5]];
	marks.push(`<path fill="${ARROW}" d="${wash(shaft, s.seed++, 0.3, 0.3)}${wash(tip, s.seed++, 0.3, 0.3)}"/>`);
	marks.push(onAccent(s, () => {
		loop(s, shaft, 0.8);
		loop(s, tip, 0.9);
	}));
	marks.push(
		onAccent(s, () => {
			const fx = cx + t * 6;
			const ey = cy + 1;
			for (const side of [-1, 1]) {
				const x = fx + side * 8;
				dot(s, x + t * 1.5, ey, 2.1);
				const brow: P[] = pose.mood === 'fierce' ? [[x - side * 5, ey - 9], [x + side * 4, ey - 6]] : [[x - 4, ey - 7], [x, ey - 8.5], [x + 4, ey - 7]];
				draw(s, brow, 1.1);
			}
			draw(s, [[fx + 1, ey + 4], [fx - 1 + t * 3, ey + 9], [fx + 2 + t * 2, ey + 9.5]], 0.9);
			const my = cy + 14;
			if (pose.mood === 'calm') draw(s, arc(fx, my - 3, 6, 3, 20, 160, 8), 1.1);
			else if (pose.mood === 'glee') {
				const grin: P[] = [...arc(fx, my - 4, 7, 6, 10, 170, 10)];
				draw(s, grin.concat([grin[0]!]), 1.1);
			} else draw(s, [[fx - 5, my], [fx + 5, my - 0.5]], 1.2);
		}),
	);
	return marks.join('');
}

// Rest, then the move for each element. Water and earth are low and to the sides, fire and air up high.
const POSES: Pose[] = [
	{
		head: [100, 92],
		neck: [100, 118],
		hip: [100, 196],
		legs: [[[90, 196], [84, 240], [80, 280]], [[110, 196], [116, 240], [120, 280]]],
		arms: [[[82, 124], [72, 158], [74, 188]], [[118, 124], [128, 158], [126, 188]]],
		turn: 0,
		mood: 'calm',
	},
	// Water, drawn facing right and mirrored: both palms lifting the water up out of the pond.
	{
		head: [110, 96],
		neck: [106, 122],
		hip: [98, 198],
		legs: [[[90, 198], [70, 236], [56, 282]], [[108, 198], [128, 234], [136, 282]]],
		arms: [[[96, 130], [124, 128], [146, 104]], [[114, 130], [142, 136], [166, 114]]],
		turn: 1,
		mood: 'fierce',
		palms: true,
	},
	// Earth: a low horse stance, the front fist driven up from the hip.
	{
		head: [102, 104],
		neck: [100, 130],
		hip: [100, 206],
		legs: [[[90, 206], [62, 236], [50, 282]], [[110, 206], [140, 236], [150, 282]]],
		arms: [[[84, 136], [68, 162], [82, 182]], [[116, 134], [146, 146], [168, 122]]],
		turn: 0.7,
		mood: 'fierce',
	},
	// Fire: a lunge, the front fist punching up and out.
	{
		head: [116, 96],
		neck: [110, 122],
		hip: [96, 198],
		legs: [[[88, 198], [64, 234], [44, 282]], [[106, 198], [134, 228], [146, 282]]],
		arms: [[[96, 128], [74, 140], [58, 128]], [[118, 128], [146, 108], [168, 84]]],
		turn: 1,
		mood: 'fierce',
	},
	// Air: one knee up, an open palm swept up over the head.
	{
		head: [100, 90],
		neck: [100, 116],
		hip: [98, 192],
		legs: [[[92, 192], [92, 236], [90, 282]], [[106, 192], [134, 206], [126, 244]]],
		arms: [[[84, 124], [62, 146], [56, 172]], [[116, 122], [130, 92], [124, 62]]],
		turn: 0.3,
		mood: 'glee',
		palms: true,
	},
];

// The monk sheet: five 200 x 250 cells (the cell's top 50 cut off), rest, water, earth, fire, air. 1000 x 250.
function monks(): string {
	const s = sheet(8101);
	const cells = POSES.map((pose, i) => {
		s.seed = 8101 + i * 60;
		const before = { ink: s.ink.length, hatch: s.hatch.length };
		const marks = monk(s, pose);
		const ink = s.ink.slice(before.ink);
		const hatch = s.hatch.slice(before.hatch);
		s.ink = s.ink.slice(0, before.ink);
		s.hatch = s.hatch.slice(0, before.hatch);
		const flip = i === 1 ? ' translate(200 0) scale(-1 1)' : '';
		return `<g transform="translate(${i * 200} -50)${flip}"><path class="h" d="${hatch}"/><path class="i" d="${ink}"/>${marks}</g>`;
	});
	return finish(s, '0 0 1000 250', [], cells.join(''));
}

// The terrace at dusk: a far peak with a temple of slender blue-roofed towers, clouds, the low back wall, the flagstones, the pond and its back rim, the hole the stone sits in, and the fire bowl on its post.
function terrace(): string {
	const s = sheet(8201);
	const marks: string[] = [];
	// Clouds.
	for (const [x, y, w] of [[262, 40, 60], [176, 430, 50], [46, 300, 44]] as const) {
		const cloud: P[] = [...arc(x, y, w * 0.5, 10, 180, 360, 10), ...arc(x + w * 0.45, y + 1, w * 0.3, 8, 270, 450, 8), [x - w * 0.5, y + 10]];
		tint(s, cloud, CLOUD, 1);
		marks.push(onAccent(s, () => loop(s, cloud, 1)));
	}
	// The far ridge and the temple's peak on the left.
	draw(s, [[0, 500], [22, 462], [44, 436], [62, 428], [80, 440], [104, 470], [130, 496], [170, 506], [210, 500], [250, 518], [290, 510], [320, 516]], 1.2);
	shade(s, [[44, 436], [62, 428], [80, 440], [104, 470], [130, 496], [100, 500], [70, 500]], -0.9, 5);
	draw(s, [[150, 518], [190, 524], [230, 520]], 0.8);
	// Towers on the peak: a stone body, a cone roof and a spire.
	for (const [x, base, top, w] of [[40, 450, 396, 11], [62, 436, 370, 13], [86, 450, 410, 10]] as const) {
		const body: P[] = [[x - w * 0.7, top + 18], [x + w * 0.7, top + 18], [x + w * 0.8, base], [x - w * 0.8, base]];
		marks.push(part(s, body, '#ece4d2', 1.1));
		marks.push(onAccent(s, () => loop(s, roundRect(x - 2.5, top + 26, x + 2.5, top + 34, 2), 0.8)));
		const roof: P[] = [[x - w * 1.7, top + 21], [x, top], [x + w * 1.7, top + 21], [x, top + 24]];
		marks.push(part(s, roof, ROOF, 1.1));
		draw(s, [[x, top], [x, top - 12]], 1);
	}
	// Far off, a flying bison: a big fluffy body, a broad flat tail, six short legs and a brown arrow down its head.
	const [bx, by] = [150, 120];
	const fluff: P[] = [];
	for (let i = 0; i <= 14; i++) {
		const a = Math.PI + (i / 14) * Math.PI;
		const bump = i % 2 ? 2.4 : 0;
		fluff.push([bx + Math.cos(a) * (26 + bump), by + Math.sin(a) * (12 + bump)]);
	}
	const bison: P[] = [...fluff, ...arc(bx, by, 26, 9, 0, 180, 12)];
	for (const k of [0, 1, 2]) for (const side of [-1, 1]) draw(s, [[bx - 12 + k * 11 + side * 2, by + 7], [bx - 12 + k * 11 + side * 2, by + 14]], 1.1);
	marks.push(part(s, [[bx + 22, by - 2], [bx + 40, by - 8], [bx + 46, by - 2], [bx + 40, by + 4], [bx + 22, by + 4]], '#fbf6ea', 1.1));
	marks.push(part(s, bison, '#fbf6ea', 1.3));
	marks.push(part(s, ellipse(bx - 28, by + 1, 9, 8, 14), '#fbf6ea', 1.2));
	marks.push(`<path fill="#8a6a44" d="${wash([[bx - 26, by - 7], [bx - 4, by - 11], [bx + 12, by - 10], [bx - 4, by - 6], [bx - 26, by - 2]], s.seed++, 0.2, 0.2)}"/>`);
	marks.push(onAccent(s, () => {
		draw(s, [[bx - 32, by - 6], [bx - 36, by - 12]], 1);
		draw(s, [[bx - 24, by - 6], [bx - 21, by - 12]], 1);
		dot(s, bx - 31, by + 1, 1);
	}));
	// A pale moon, low in the sky.
	const moon = ellipse(56, 92, 30, 30, 32);
	tint(s, moon, '#fbeeb0', 0.6);
	marks.push(onAccent(s, () => {
		loop(s, moon, 1.3);
		loop(s, ellipse(46, 84, 6, 5, 12), 0.8);
		loop(s, ellipse(66, 104, 4, 3.5, 10), 0.8);
	}));
	// The back wall, its tiled top turned up at both ends.
	draw(s, [[0, WALL - 2], [W, WALL - 2]], 1.6);
	for (let x = 4; x < W; x += 14) draw(s, arc(x + 7, WALL - 2, 7, 4, 0, 180, 6), 0.7);
	draw(s, [[0, WALL + 6], [W, WALL + 6]], 1.2);
	shade(s, box(0, WALL + 8, W, FLOOR - 2), 0.4, 7);
	draw(s, [[0, FLOOR], [W, FLOOR + 0.5]], 1.6);
	// Flagstones: rows that widen toward the front.
	for (const y of [604, 656, 720, 790]) draw(s, [[0, y], [W * 0.5, y + 1], [W, y]], 0.7);
	const rows: [number, number, number][] = [[FLOOR, 604, 70], [604, 656, 90], [656, 720, 116], [720, 800, 150]];
	rows.forEach(([y0, y1, step], r) => {
		for (let x = (r % 2) * step * 0.5 + 30; x < W; x += step) draw(s, [[x, y0 + 3], [x - 1, y1 - 3]], 0.7);
	});
	// The pond: still water inside a ring of stones; the front stones are drawn over the rising water.
	const [px, py] = POND;
	const water = ellipse(px, py, 58, 15, 40);
	tint(s, water, SKY, 0.6);
	marks.push(onAccent(s, () => {
		draw(s, arc(px - 14, py + 2, 16, 3, 200, 340, 8), 0.8);
		draw(s, arc(px + 22, py - 3, 12, 2.5, 200, 340, 8), 0.8);
	}));
	for (let a = 190; a <= 350; a += 20) {
		const [x, y] = [px + Math.cos((a * Math.PI) / 180) * 64, py + Math.sin((a * Math.PI) / 180) * 18];
		marks.push(part(s, ellipse(x, y, 10, 6, 14), STONE, 1.1));
	}
	// The hole in the floor the stone sits in.
	const [hx, hy] = HOLE;
	marks.push(`<path class="d" d="${wash(ellipse(hx, hy, 42, 11, 30), s.seed++, 0.3, 0.4)}"/>`);
	draw(s, arc(hx, hy, 44, 12, 180, 360, 16), 1.3);
	// The fire bowl on its stone post.
	const post: P[] = [[261, RIM + 22], [279, RIM + 22], [284, FLOOR + 8], [256, FLOOR + 8]];
	marks.push(part(s, post, STONE, 1.4, true));
	marks.push(onAccent(s, () => {
		for (const y of [RIM + 90, RIM + 170]) draw(s, [[258, y], [282, y + 1]], 0.9);
	}));
	marks.push(part(s, roundRect(248, FLOOR + 2, 292, FLOOR + 14, 3), STONE, 1.3));
	const bowl: P[] = [...arc(270, RIM + 1, 36, 26, 0, 180, 16), [234, RIM + 1]];
	marks.push(part(s, bowl, BRONZE, 1.6));
	marks.push(onAccent(s, () => {
		draw(s, [[238, RIM + 9], [302, RIM + 9]], 0.9);
		shade(s, [[276, RIM + 3], [304, RIM + 3], [290, RIM + 21], [272, RIM + 25]], -0.9, 2.6);
	}));
	marks.push(part(s, ellipse(270, RIM, 37, 6, 24), '#8a6a44', 1.4));
	return finish(s, `0 0 ${W} ${H}`, [], marks.join(''));
}

// Drawn over the rising water and stone: the pond's front stones and the hole's front lip.
function front(): string {
	const s = sheet(8301);
	const marks: string[] = [];
	const [px, py] = POND;
	for (let a = 10; a <= 170; a += 16) {
		const [x, y] = [px + Math.cos((a * Math.PI) / 180) * 64, py + Math.sin((a * Math.PI) / 180) * 18];
		marks.push(part(s, ellipse(x, y, 11, 7, 14), STONE, 1.2));
	}
	const [hx, hy] = HOLE;
	const lip: P[] = [...arc(hx, hy, 44, 12, 0, 180, 16), ...arc(hx, hy + 8, 46, 14, 180, 0, 16)];
	marks.push(part(s, lip, STONE, 1.3));
	return finish(s, `0 0 ${W} ${H}`, [], marks.join(''));
}

// The water column, 100 x 360: a crest curling toward the monk on top, a startled koi riding inside.
function column(): string {
	const s = sheet(8401);
	const marks: string[] = [];
	const left: P[] = [];
	const right: P[] = [];
	for (let y = 40; y <= 360; y += 8) {
		const k = (y - 40) / 320;
		const half = 24 + k * 10 + Math.sin(y / 23) * 3;
		const mid = 50 + Math.sin(y / 31) * 5;
		left.push([mid - half, y]);
		right.push([mid + half + Math.sin(y / 17) * 2, y]);
	}
	const crest: P[] = [...arc(56, 40, 30, 26, 180, 360, 12), ...arc(80, 34, 12, 10, 300, 470, 8)];
	const body: P[] = [...left.reverse(), ...crest, ...right];
	tint(s, body, SKY, 0.8);
	marks.push(
		onAccent(s, () => {
			loop(s, body, 1.5);
			for (const [x, y, w] of [[40, 90, 12], [60, 140, 10], [38, 200, 14], [62, 260, 12], [44, 320, 12]] as const) draw(s, arc(x, y, w, 3, 200, 340, 6), 0.9);
			draw(s, arc(64, 34, 18, 14, 200, 330, 8), 0.9);
		}),
	);
	// Spray off the crest.
	for (const [x, y, r] of [[92, 22, 3.5], [20, 16, 3], [98, 48, 2.6], [10, 34, 2.4]] as const) {
		tint(s, ellipse(x, y, r, r * 1.3, 10), SKY, 0.3);
		marks.push(onAccent(s, () => loop(s, ellipse(x, y, r, r * 1.3, 10), 0.9)));
	}
	// The koi, nose up, very surprised.
	const fish: P[] = [[44, 104], [52, 80], [60, 104], [58, 124], [52, 132], [46, 124]];
	const tail: P[] = [[52, 130], [42, 146], [52, 140], [62, 146]];
	marks.push(part(s, tail, KOI, 1.1));
	marks.push(part(s, fish, '#fbf6ea', 1.3));
	marks.push(`<path fill="${KOI}" d="${wash([[48, 92], [56, 92], [58, 108], [50, 112]], s.seed++, 0.4, 0.4)}"/>`);
	marks.push(onAccent(s, () => {
		loop(s, ellipse(48, 96, 3.4, 3.6, 10), 0.9);
		dot(s, 48, 96.5, 1.3);
		loop(s, ellipse(56, 96, 3.4, 3.6, 10), 0.9);
		dot(s, 56, 96.5, 1.3);
		loop(s, ellipse(52, 86, 2, 2.4, 8), 0.8);
		draw(s, [[46, 116], [40, 112]], 0.9);
		draw(s, [[58, 116], [64, 112]], 0.9);
	}));
	return finish(s, '0 0 100 360', [], marks.join(''));
}

// The stone pillar, 76 x 260: its top face, then three seams where it comes up out of the floor a stage at a time.
function pillar(): string {
	const s = sheet(8501);
	const marks: string[] = [];
	const face: P[] = [[4, 12], [72, 12], [74, 260], [2, 260]];
	marks.push(part(s, face, STONE, 1.6));
	marks.push(onAccent(s, () => {
		shade(s, [[52, 14], [72, 14], [74, 258], [56, 258]], -0.9, 3);
		for (const y of [84, 156, 228]) draw(s, [[3, y], [24, y + 3], [46, y - 1], [73, y + 2]], 1);
		draw(s, [[20, 30], [26, 52], [22, 70]], 0.9);
		draw(s, [[44, 100], [38, 126], [44, 140]], 0.9);
		draw(s, [[18, 176], [26, 196]], 0.9);
	}));
	const top: P[] = [[2, 12], [10, 2], [66, 2], [74, 12]];
	marks.push(part(s, top, '#ddd5c4', 1.4));
	return finish(s, '0 0 76 260', [], marks.join(''));
}

// The flying lemur who sat on the stone, four 64 x 60 frames: dozing, ears up, holding on, wings out in alarm. 256 x 60.
function lemurs(): string {
	const s = sheet(8601);
	const cells: string[] = [];
	for (let f = 0; f < 4; f++) {
		s.seed = 8601 + f * 40;
		const marks: string[] = [];
		const lift = f === 3 ? 4 : 0;
		const cx = 32;
		const base = 58;
		// The tail: a long curl with rings.
		const tail = capsule([[cx + 10, base - 6], [cx + 24, base - 12], [cx + 26, base - 26], [cx + 18, base - 30]], 2.6);
		marks.push(part(s, tail, LEMUR, 1));
		marks.push(onAccent(s, () => {
			for (const [x, y] of [[cx + 18, base - 9], [cx + 25, base - 17], [cx + 24, base - 26]] as P[]) draw(s, [[x - 3, y - 2], [x + 3, y + 2]], 1.1);
		}));
		if (f === 3) {
			for (const side of [-1, 1]) {
				const wing: P[] = [[cx + side * 6, base - 24], [cx + side * 28, base - 40], [cx + side * 30, base - 22], [cx + side * 20, base - 18], [cx + side * 8, base - 12]];
				marks.push(part(s, wing, '#d8cbb4', 1.1));
			}
		}
		const body = ellipse(cx, base - 14 - lift, 11, 13, 20);
		marks.push(part(s, body, LEMUR, 1.3));
		const hy = base - 32 - lift - (f >= 1 ? 2 : 0);
		const earUp = f >= 1 ? 1 : 0.5;
		for (const side of [-1, 1]) {
			const ear: P[] = [[cx + side * 6, hy - 6], [cx + side * (16 + earUp * 4), hy - 10 - earUp * 10], [cx + side * 15, hy + 2]];
			marks.push(part(s, ear, LEMUR, 1.1));
			marks.push(`<path fill="#f2b8a8" d="${wash([[cx + side * 9, hy - 5], [cx + side * (15 + earUp * 3), hy - 8 - earUp * 8], [cx + side * 13, hy]], s.seed++, 0.2, 0.2)}"/>`);
		}
		marks.push(part(s, ellipse(cx, hy, 11, 9.5, 20), LEMUR, 1.3));
		marks.push(onAccent(s, () => {
			const r = f === 0 ? 0 : f === 3 ? 4.6 : 3.8;
			for (const side of [-1, 1]) {
				const ex = cx + side * 5;
				if (f === 0) draw(s, arc(ex, hy - 1, 3, 1.6, 20, 160, 6), 1);
				else {
					loop(s, ellipse(ex, hy - 1, r, r, 12), 0.9);
					dot(s, ex, hy - (f === 2 ? 0 : 1), 1.4);
				}
			}
			if (f === 3) loop(s, ellipse(cx, hy + 6, 2.2, 2.6, 8), 0.9);
			else draw(s, arc(cx, hy + 4, 2.5, 1.4, 20, 160, 6), 0.8);
			// Hands on the stone, or up in the air.
			if (f === 2) for (const side of [-1, 1]) loop(s, ellipse(cx + side * 9, base - 3, 3.4, 2.4, 8), 0.9);
			if (f === 3) draw(s, [[cx + 18, hy - 12], [cx + 20, hy - 18]], 0.9);
		}));
		cells.push(`<g transform="translate(${f * 64} 0)">${marks.join('')}</g>`);
	}
	return finish(s, '0 0 256 60', [], cells.join(''));
}

// One tongue of flame, its base at (cx, base): a bulb low down that tapers to a tip, leaning a little.
function tongue(cx: number, base: number, w: number, h: number, lean: number): P[] {
	const left: P[] = [];
	const right: P[] = [];
	for (let i = 0; i <= 16; i++) {
		const t = i / 16;
		const half = w * Math.pow(1 - t, 0.75) * Math.sin(Math.min(1, t * 2.4 + 0.25) * (Math.PI / 2));
		const off = lean * t * t * h * 0.3 + Math.sin(t * 7 + cx) * w * 0.12 * t;
		left.push([cx + off - half, base - t * h]);
		right.push([cx + off + half, base - t * h]);
	}
	return [...left, ...right.reverse()];
}

// The fire, six 90 x 200 frames from embers to a roaring blaze, the bowl's rim on y 196. 540 x 200.
function flames(): string {
	const s = sheet(8701);
	const cells: string[] = [];
	const heights = [0, 40, 70, 104, 142, 186];
	heights.forEach((h, f) => {
		s.seed = 8701 + f * 30;
		const marks: string[] = [];
		const cx = 45;
		const base = 198;
		if (h === 0) {
			for (const [x, r] of [[30, 6], [44, 7], [58, 6]] as const) {
				marks.push(part(s, ellipse(x, base - 4, r, 4, 12), RED, 1.1));
				marks.push(`<path fill="${YELLOW}" d="${wash(ellipse(x, base - 5, r * 0.45, 1.6, 8), s.seed++, 0.2, 0.2)}"/>`);
			}
		} else {
			const wide = 9 + Math.min(h, 100) * 0.1;
			marks.push(part(s, tongue(cx - wide * 0.85, base, wide, h * 0.62, -1), RED, 1.3));
			marks.push(part(s, tongue(cx + wide * 0.85, base, wide, h * 0.72, 1), RED, 1.3));
			marks.push(part(s, tongue(cx, base, wide * 1.4, h, 0.4), RED, 1.4));
			marks.push(part(s, tongue(cx, base, wide, h * 0.74, 0.3), ORANGE, 1));
			marks.push(`<path fill="${YELLOW}" d="${wash(tongue(cx, base, wide * 0.6, h * 0.46, 0.2), s.seed++, 0.2, 0.3)}"/>`);
			if (f >= 4) {
				for (const [x, y] of [[cx - 30, base - h * 0.8], [cx + 30, base - h * 0.7], [cx + 12, base - h - 6]] as P[]) {
					marks.push(part(s, ellipse(x, y, 2.6, 3.4, 8), ORANGE, 0.9));
				}
			}
		}
		cells.push(`<g transform="translate(${f * 90} 0)">${marks.join('')}</g>`);
	});
	return finish(s, '0 0 540 200', [], cells.join(''));
}

// The air ball, 120 x 120: a spiral of wind with two leaves caught in it.
function airball(): string {
	const s = sheet(8801);
	const marks: string[] = [];
	const swirl = (r: number, turns: number, from: number): P[] =>
		Array.from({ length: 48 }, (_, i) => {
			const t = i / 47;
			const a = from + t * turns * Math.PI * 2;
			return [60 + Math.cos(a) * r * (1 - t * 0.7), 60 + Math.sin(a) * r * (1 - t * 0.7)] as P;
		});
	const ball = ellipse(60, 60, 46, 46, 36);
	tint(s, ball, '#e3eef6', 0.6);
	marks.push(onAccent(s, () => {
		draw(s, swirl(52, 1.5, 0), 1.6);
		draw(s, swirl(40, 1.3, 2.1), 1.2);
		draw(s, swirl(28, 1.1, 4.2), 1);
	}));
	for (const [x, y, a] of [[22, 40, 0.6], [92, 86, -0.4]] as const) {
		const leaf: P[] = [[x, y], [x + 7 * Math.cos(a), y + 7 * Math.sin(a) - 5], [x + 16 * Math.cos(a), y + 16 * Math.sin(a)], [x + 7 * Math.cos(a), y + 7 * Math.sin(a) + 5]];
		marks.push(part(s, leaf, '#8fc07a', 1));
	}
	return finish(s, '0 0 120 120', [], marks.join(''));
}

// The four handles you drag, 64 x 64 each: a ball of water, the stone's top, an ember, a puff of air. 256 x 64.
function handles(): string {
	const s = sheet(8901);
	const marks: string[] = [];
	marks.push(part(s, [...arc(32, 36, 20, 20, -20, 200, 14), [32, 6]], SKY, 1.6));
	marks.push(onAccent(s, () => draw(s, arc(26, 36, 9, 9, 200, 260, 6), 1.2)));
	marks.push(part(s, [[64 + 4, 36], [64 + 12, 24], [64 + 52, 24], [64 + 60, 36], [64 + 52, 44], [64 + 12, 44]], '#ddd5c4', 1.6));
	marks.push(onAccent(s, () => draw(s, [[64 + 20, 34], [64 + 30, 31], [64 + 40, 36]], 1)));
	marks.push(part(s, [[128 + 32, 8], [128 + 44, 30], [128 + 48, 44], [128 + 32, 56], [128 + 16, 44], [128 + 22, 28]], ORANGE, 1.6));
	marks.push(`<path fill="${YELLOW}" d="${wash([[128 + 32, 26], [128 + 40, 40], [128 + 32, 50], [128 + 24, 40]], s.seed++, 0.3, 0.3)}"/>`);
	marks.push(part(s, ellipse(192 + 32, 32, 22, 22, 28), '#e3eef6', 1.6));
	marks.push(onAccent(s, () => {
		const spiral: P[] = Array.from({ length: 30 }, (_, i) => {
			const t = i / 29;
			const a = t * 3 * Math.PI;
			return [192 + 32 + Math.cos(a) * 18 * (1 - t * 0.8), 32 + Math.sin(a) * 18 * (1 - t * 0.8)] as P;
		});
		draw(s, spiral, 1.3);
	}));
	return finish(s, '0 0 256 64', [], marks.join(''));
}

write('compiler-bend-terrace', terrace());
write('compiler-bend-front', front());
write('compiler-bend-monk', monks());
write('compiler-bend-water', column());
write('compiler-bend-pillar', pillar());
write('compiler-bend-lemur', lemurs());
write('compiler-bend-fire', flames());
write('compiler-bend-air', airball());
write('compiler-bend-handles', handles());
