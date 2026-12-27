// The video referee: the pitch seen from the broadcast camera, the goal, four players in their poses, the ball and the two lines.
// Run from website/: node --experimental-strip-types scripts/example-art/api-endpoint-r6-offside.ts
import { arc, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { finish } from './computed-chain-kit.ts';
import { part } from './storage-key2-browser.ts';

// The goal line leans with the camera: x = 116 + 0.24 y; 3 cm along the pitch is one unit.
const goalX = (y: number) => 116 + 0.24 * y;
const H = 266;

const GRASS = '#b9dc9c';
const STRIPE = '#a9d18c';
const CHALK = '#fbf8ef';
const POST = '#fdfcf6';
const SKIN = ['#c98e63', '#f0c9a0', '#e3b98f', '#9a6644'];
const HAIR = '#3b342d';

let s: Sheet = sheet(1);
let ox = 0;
let oy = 0;
let flip = false;
let out = '';

const at = (pts: P[]): P[] => pts.map(([x, y]) => [(flip ? 80 - x : x) + ox, y + oy] as P);
const fill = (poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(at(poly), true)}"/>`);
const ink = (pts: P[], w = 1.1) => draw(s, at(pts), w);
const ring = (pts: P[], w = 1.3) => loop(s, at(pts), w);
const hatchIn = (poly: P[], angle = -0.9, gap = 1.8) => shade(s, at(poly), flip ? Math.PI - angle : angle, gap);

/** One opaque piece in dark ink: later pieces cover earlier ones. */
function piece(poly: P[], colour: string, extra: () => void = () => {}, w = 1.3) {
	out += part(s, () => {
		fill(poly, colour);
		ring(poly, w);
		extra();
	});
}

function capsule(a: P, b: P, ra: number, rb: number): P[] {
	const deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
	return [...arc(b[0], b[1], rb, rb, deg - 90, deg + 90, 7), ...arc(a[0], a[1], ra, ra, deg + 90, deg + 270, 7)];
}

function limb(a: P, b: P, ra: number, rb: number, colour: string, shaded = true) {
	const poly = capsule(a, b, ra, rb);
	const deg = Math.atan2(b[1] - a[1], b[0] - a[0]);
	const [nx, ny] = [-Math.sin(deg), Math.cos(deg)];
	piece(poly, colour, () => {
		if (shaded) hatchIn([[a[0] + nx * ra * 0.2, a[1] + ny * ra * 0.2], [b[0] + nx * rb * 0.2, b[1] + ny * rb * 0.2], [b[0] + nx * rb, b[1] + ny * rb], [a[0] + nx * ra, a[1] + ny * ra]], deg + 0.9, 1.5);
	}, 1.1);
}

// ---------------------------------------------------------------------------------------------
// The pitch, x -80 to 280 so a zoom never shows its edge: mown stripes and the chalk, leaning with the goal line.
{
	s = sheet(71001);
	out = '';
	s.wash += `<path class="g" d="${pathOf([[-80, -2], [280, -2], [280, H + 2], [-80, H + 2]], true)}"/>`;
	for (let k = -4; k < 12; k += 2) {
		const band: P[] = [[goalX(-2) - k * 26, -2], [goalX(-2) - (k + 1) * 26, -2], [goalX(H + 2) - (k + 1) * 26, H + 2], [goalX(H + 2) - k * 26, H + 2]];
		s.wash += `<path class="g2" d="${pathOf(band, true)}"/>`;
	}
	const chalk = (poly: P[]) => void (s.wash += `<path class="c" d="${pathOf(poly, true)}"/>`);
	// The goal line and the six-yard box's two sides.
	chalk([[goalX(-2) - 1.2, -2], [goalX(-2) + 1.2, -2], [goalX(H + 2) + 1.2, H + 2], [goalX(H + 2) - 1.2, H + 2]]);
	for (const y of [57]) chalk([[-80, y - 1], [goalX(y - 1), y - 1], [goalX(y + 1), y + 1], [-80, y + 1]]);
	// Tufts.
	for (const [x, y] of [[-40, 20], [20, 70], [96, 30], [60, 160], [-20, 220], [120, 240], [200, 100], [30, 250], [110, 190], [-60, 120], [230, 200]] as const) {
		draw(s, [[x - 2.4, y], [x - 3, y - 3.6]], 0.6);
		draw(s, [[x, y], [x, y - 4.6]], 0.6);
		draw(s, [[x + 2.4, y], [x + 3.4, y - 3.6]], 0.6);
	}
	// In dark the pitch is dark ground and the tufts chalk, like the paper.
	const turf = `<style>.g{fill:${GRASS}}.g2{fill:${STRIPE}}.c{fill:${CHALK}}@media(prefers-color-scheme:dark){.g{fill:#2d4530}.g2{fill:#34503a}.c{fill:#d8d2c0}}</style>`;
	write('api-offside-pitch', finish(s, `-80 0 360 ${H}`, [], out).replace('</style>', `</style>${turf}`));
}

// ---------------------------------------------------------------------------------------------
// The goal, one 110 x 200 cell a frame in scene units from x 130 and y 40: still, then the net bulging.
const NEAR = 214;
const FAR = 122;
const TALL = 80;

function goal(bulge: number) {
	const near: P = [goalX(NEAR), NEAR];
	const far: P = [goalX(FAR), FAR];
	const back = 56;
	const drop = 18;
	// The net: its roof from the crossbar back, and the side netting on our side.
	const roof: P[] = [[far[0], far[1] - TALL], [far[0] + back, far[1] - TALL + drop], [near[0] + back, near[1] - TALL + drop], [near[0], near[1] - TALL]];
	const backNet: P[] = [[far[0] + back, far[1] - TALL + drop], [far[0] + back + 6 + bulge, far[1] - 10], [far[0] + back + 4, far[1] + 4], [near[0] + back, near[1]], [near[0] + back, near[1] - TALL + drop]];
	const mesh = (poly: P[]) => {
		hatchIn(poly, 0.62, 4.4);
		hatchIn(poly, -0.62, 4.4);
	};
	// The netting is plain ink, so it turns to chalk on the dark pitch.
	{
		mesh(roof);
		mesh(backNet);
		const mouth: P[] = [[far[0], far[1] - TALL], [far[0], far[1]], [near[0], near[1]], [near[0], near[1] - TALL]];
		mesh(mouth.map(([x, y]) => [x + back * 0.5 + bulge * 0.6, y + drop * 0.3] as P));
		ink([[far[0], far[1] - TALL], [far[0] + back, far[1] - TALL + drop]], 0.8);
		ink([[near[0], near[1] - TALL], [near[0] + back, near[1] - TALL + drop]], 0.8);
		ink([[near[0], near[1]], [near[0] + back, near[1]]], 0.8);
		ink([[far[0], far[1]], [far[0] + back * 0.7, far[1] + 2]], 0.7);
		if (bulge) ink(arc(far[0] + back + 2, far[1] - 30, 6 + bulge, 16, -70, 70, 10), 0.9);
	}
	// The far post, the crossbar, then the near post in front of everything.
	piece([[far[0] - 1.6, far[1] - TALL - 1], [far[0] + 1.6, far[1] - TALL - 1], [far[0] + 1.6, far[1]], [far[0] - 1.6, far[1]]], POST, () => {}, 1);
	const bar: P[] = [[far[0] - 1.6, far[1] - TALL - 1.6], [near[0] + 1.6, near[1] - TALL - 1.6], [near[0] + 1.6, near[1] - TALL + 1.6], [far[0] + 1.6, far[1] - TALL + 1.6]];
	piece(bar, POST, () => {}, 1);
	piece([[near[0] - 1.8, near[1] - TALL - 1], [near[0] + 1.8, near[1] - TALL - 1], [near[0] + 1.8, near[1]], [near[0] - 1.8, near[1]]], POST, () => {}, 1.1);
}

{
	s = sheet(72001);
	out = '';
	[0, 7].forEach((bulge, index) => {
		ox = index * 110;
		goal(bulge);
	});
	ox = 0;
	write('api-offside-goal', finish(s, `130 40 220 200`, [], out));
}

// ---------------------------------------------------------------------------------------------
// A footballer, one 80 x 90 cell a pose, feet on y 84, facing right (the defender and keeper are mirrored).
type Kit = { shirt: string; shorts: string; socks: string; skin: string; gloves?: string; hair: 'crop' | 'curls' | 'bun' | 'bald' };
type Face = 'calm' | 'shout' | 'joy' | 'sad' | 'grit';
type Joints = {
	head: P;
	neck: P;
	hip: P;
	front: { arm: [P, P, P]; leg: [P, P, P] };
	back: { arm: [P, P, P]; leg: [P, P, P] };
	face: Face;
	lean?: number;
};

function boot([x, y]: P, kit: Kit, tip = 1) {
	const toe = x + 8.2 * tip;
	piece([[x - 3.4 * tip, y - 3.4], [x + 2 * tip, y - 3.6], [toe, y - 1.6], [toe, y + 1.6], [x - 3.6 * tip, y + 1.6]], '#3a3530', () => {
		ink([[x - 1, y + 1.9], [x + 1, y + 1.9]], 0.5);
	}, 1);
	void kit;
}

function arm([sh, el, hand]: [P, P, P], kit: Kit) {
	limb(sh, el, 3.2, 2.8, kit.shirt);
	limb(el, hand, 2.6, 2.3, kit.gloves ? kit.shirt : kit.skin, false);
	piece(ellipse(hand[0], hand[1], kit.gloves ? 3.4 : 2.5, kit.gloves ? 3.4 : 2.6, 12), kit.gloves ?? kit.skin, () => {}, 1);
}

function leg([hip, knee, ankle]: [P, P, P], kit: Kit) {
	limb(hip, knee, 3.9, 3.3, kit.skin, false);
	const sock: P = [knee[0] + (ankle[0] - knee[0]) * 0.2, knee[1] + (ankle[1] - knee[1]) * 0.2];
	limb(knee, sock, 3.3, 3.1, kit.skin, false);
	limb(sock, ankle, 3.2, 2.6, kit.socks);
	boot(ankle, kit);
}

function head([cx, cy]: P, face: Face, kit: Kit) {
	piece(ellipse(cx, cy, 6.8, 7.6, 24), kit.skin, () => {
		ink(arc(cx - 1.6, cy + 0.6, 1.8, 2.6, 90, 270, 6), 0.8);
		hatchIn([[cx - 6, cy + 1], [cx - 2, cy + 5], [cx - 1, cy + 7], [cx - 6, cy + 4]], -0.9, 1.4);
	}, 1.3);
	out += part(s, () => {
		const hair: P[] =
			kit.hair === 'curls'
				? [...arc(cx - 0.6, cy - 1.6, 7.6, 7.6, 160, 380, 14)].map(([x, y], i) => [x + (i % 2) * 0.9, y - (i % 2) * 0.9] as P).concat([[cx + 5.4, cy - 3], [cx + 1, cy - 4], [cx - 4, cy - 1], [cx - 6.6, cy + 2.4]])
				: kit.hair === 'bun'
					? [[cx - 7.2, cy + 2], [cx - 7, cy - 4], [cx - 3, cy - 8.4], [cx + 3, cy - 8.4], [cx + 6.6, cy - 4.6], [cx + 4, cy - 4.4], [cx - 2, cy - 3], [cx - 4.6, cy + 1]]
					: kit.hair === 'crop'
						? [[cx - 7, cy], [cx - 6.4, cy - 5], [cx - 1, cy - 8.2], [cx + 4.4, cy - 7.4], [cx + 6.8, cy - 4], [cx + 3, cy - 5], [cx - 3, cy - 3.6], [cx - 5, cy + 0.4]]
						: [];
		if (hair.length) {
			fill(hair, HAIR);
			ring(hair, 1);
		}
		if (kit.hair === 'bun') {
			fill(ellipse(cx - 7.6, cy - 6.4, 2.8, 2.8, 10), HAIR);
			ring(ellipse(cx - 7.6, cy - 6.4, 2.8, 2.8, 10), 0.9);
		}
		if (kit.hair === 'bald') {
			const band: P[] = [[cx - 6.6, cy - 4.6], [cx + 6, cy - 5.4], [cx + 6.6, cy - 3], [cx - 6.8, cy - 2.2]];
			fill(band, kit.shirt);
			ring(band, 0.8);
		}
		const ey = cy - 1;
		const ex = cx + 3.6;
		if (face === 'joy') ink(arc(ex, ey + 1, 1.6, 1.4, 200, 340, 6), 1.2);
		else if (face === 'sad') {
			ink([[ex - 1.4, ey - 1], [ex + 1.4, ey - 2]], 0.9);
			draw(s, at([[ex, ey + 0.6], [ex + 0.1, ey + 0.7]]), 1.6);
		} else draw(s, at([[ex, ey], [ex + 0.1, ey + 0.1]]), 2);
		if (face === 'grit' || face === 'shout') ink([[ex - 2, ey - 3.4], [ex + 1.8, ey - 2.2]], 1.1);
		else if (face !== 'sad') ink(arc(ex, ey - 3, 1.8, 0.8, 200, 340, 5), 0.8);
		// Nose, then the mouth.
		ink([[cx + 6.4, cy - 0.4], [cx + 8, cy + 1.6], [cx + 6.2, cy + 2.2]], 0.9);
		const mx = cx + 4.6;
		const my = cy + 4.4;
		if (face === 'calm') ink([[mx - 1.4, my], [mx + 1.4, my - 0.2]], 0.9);
		if (face === 'grit') ink([[mx - 1.6, my], [mx + 1.6, my - 0.6]], 1.1);
		if (face === 'sad') ink(arc(mx, my + 1.4, 1.8, 1.2, 200, 340, 6), 1);
		if (face === 'shout' || face === 'joy') {
			const open = ellipse(mx + 0.4, my + 0.6, face === 'joy' ? 2.6 : 2, face === 'joy' ? 2.2 : 2.6, 12);
			fill(open, '#8a3b34');
			ring(open, 0.9);
		}
	});
}

function torso(j: Joints, kit: Kit) {
	const [nx, ny] = j.neck;
	const [hx, hy] = j.hip;
	const shirt: P[] = [[nx - 5.4, ny + 1], [nx + 4.4, ny + 0.6], [hx + 5.2, hy - 2], [hx + 5.8, hy + 2.6], [hx - 5.6, hy + 2.6], [hx - 5.4, hy - 2]];
	piece(shirt, kit.shirt, () => {
		ink([[nx - 2.6, ny + 1], [nx, ny + 3.4], [nx + 2.2, ny + 0.8]], 0.8);
		hatchIn([[nx - 5, ny + 2], [nx - 1, ny + 2], [hx - 1, hy + 2], [hx - 5, hy + 2]], -0.9, 1.6);
	});
	const shorts: P[] = [[hx - 5.6, hy + 1.6], [hx + 5.8, hy + 1.6], [hx + 7, hy + 9], [hx + 0.6, hy + 9.6], [hx - 0.4, hy + 6], [hx - 6, hy + 9.4]];
	piece(shorts, kit.shorts, () => hatchIn([[hx - 5.4, hy + 2], [hx - 1, hy + 2], [hx - 1, hy + 9], [hx - 5.6, hy + 9]], -0.9, 1.6));
}

function footballer(j: Joints, kit: Kit) {
	arm(j.back.arm, kit);
	leg(j.back.leg, kit);
	limb([j.neck[0], j.neck[1] - 2], j.neck, 2.6, 2.6, kit.skin, false);
	torso(j, kit);
	leg(j.front.leg, kit);
	arm(j.front.arm, kit);
	head(j.head, j.face, kit);
}

const STRIKER: Kit = { shirt: '#e07a6a', shorts: '#fbf3e2', socks: '#e07a6a', skin: SKIN[0], hair: 'curls' };
const PASSER: Kit = { shirt: '#e07a6a', shorts: '#fbf3e2', socks: '#e07a6a', skin: SKIN[2], hair: 'bun' };
const DEFENDER: Kit = { shirt: '#7fb0d8', shorts: '#4f6688', socks: '#7fb0d8', skin: SKIN[1], hair: 'crop' };
const KEEPER: Kit = { shirt: '#f2d36b', shorts: '#3a3530', socks: '#f2d36b', skin: SKIN[3], gloves: '#fbf8ef', hair: 'bald' };

// Ready: on his toes, leaning; the front toe's tip at x 49.
const ready: Joints = {
	head: [39.5, 31],
	neck: [39, 40],
	hip: [37, 60],
	front: { arm: [[41, 43], [47, 51], [51, 56]], leg: [[38, 61], [43, 71], [39.6, 81.4]] },
	back: { arm: [[39, 43], [32, 49], [27, 52]], leg: [[36, 61], [32, 71], [25, 79.6]] },
	face: 'grit',
};
const strike: Joints = {
	head: [41, 31],
	neck: [39, 40],
	hip: [37, 60],
	front: { arm: [[40, 43], [47, 40], [53, 36]], leg: [[38, 61], [49, 64], [58, 70]] },
	back: { arm: [[38, 43], [30, 46], [24, 44]], leg: [[36, 61], [35, 71], [34, 81.4]] },
	face: 'shout',
};
const cheer: Joints = {
	head: [41, 30],
	neck: [40, 39],
	hip: [39, 60],
	front: { arm: [[42, 42], [49, 33], [53, 23]], leg: [[40, 61], [45, 71], [47, 81.4]] },
	back: { arm: [[38, 42], [31, 33], [27, 23]], leg: [[37, 61], [33, 71], [30, 81.4]] },
	face: 'joy',
};
const gutted: Joints = {
	head: [43, 35],
	neck: [40, 43],
	hip: [38, 62],
	front: { arm: [[42, 46], [50, 40], [45, 29]], leg: [[39, 63], [43, 72], [42, 81.4]] },
	back: { arm: [[39, 46], [33, 40], [39, 29]], leg: [[37, 63], [34, 72], [33, 81.4]] },
	face: 'sad',
};
const appeal: Joints = {
	head: [42, 30],
	neck: [40, 39],
	hip: [38, 60],
	front: { arm: [[42, 42], [44, 30], [46, 18]], leg: [[39, 61], [44, 71], [42, 81.4]] },
	back: { arm: [[38, 42], [32, 49], [30, 56]], leg: [[37, 61], [33, 71], [30, 81.4]] },
	face: 'shout',
};
const set: Joints = {
	head: [42, 36],
	neck: [40, 45],
	hip: [37, 63],
	front: { arm: [[42, 48], [50, 52], [55, 48]], leg: [[39, 64], [46, 72], [44, 81.4]] },
	back: { arm: [[38, 48], [30, 52], [25, 48]], leg: [[36, 64], [29, 72], [30, 81.4]] },
	face: 'calm',
};

function sheetOf(name: string, seed: number, kit: Kit, poses: Joints[], mirrored: boolean) {
	s = sheet(seed);
	out = '';
	flip = mirrored;
	poses.forEach((pose, index) => {
		ox = index * 80;
		footballer(pose, kit);
	});
	flip = false;
	ox = 0;
	write(name, finish(s, `0 0 ${80 * poses.length} 90`, [], out));
}

sheetOf('api-offside-striker', 73001, STRIKER, [ready, strike, cheer, gutted], false);
sheetOf('api-offside-passer', 74001, PASSER, [ready, strike, cheer, gutted], false);
sheetOf('api-offside-defender', 75001, DEFENDER, [ready, appeal, gutted, cheer], true);

// The keeper: set, then flat out the wrong way.
{
	s = sheet(76001);
	out = '';
	flip = true;
	ox = 0;
	footballer(set, KEEPER);
	ox = 80;
	const dive: Joints = {
		head: [14, 66],
		neck: [21, 68],
		hip: [42, 73],
		front: { arm: [[19, 66], [10, 62], [2, 60]], leg: [[43, 74], [55, 72], [66, 76]] },
		back: { arm: [[21, 70], [12, 71], [4, 70]], leg: [[42, 76], [53, 79], [64, 81.4]] },
		face: 'grit',
	};
	divePose(dive);
	flip = false;
	ox = 0;
	write('api-offside-keeper', finish(s, '0 0 160 90', [], out));
}

/** Lying along the grass: the torso drawn between neck and hip as a lying body. */
function divePose(j: Joints) {
	arm(j.back.arm, KEEPER);
	leg(j.back.leg, KEEPER);
	const [nx, ny] = j.neck;
	const [hx, hy] = j.hip;
	piece([[nx, ny - 5], [hx, hy - 5.4], [hx + 2, hy + 4], [nx, ny + 4.4]], KEEPER.shirt, () => hatchIn([[nx, ny + 1], [hx, hy + 1], [hx, hy + 4], [nx, ny + 4]], -0.9, 1.6));
	piece([[hx - 1, hy - 5.6], [hx + 8, hy - 4], [hx + 9, hy + 5], [hx - 1, hy + 4.4]], KEEPER.shorts);
	leg(j.front.leg, KEEPER);
	arm(j.front.arm, KEEPER);
	head(j.head, j.face, KEEPER);
}

// ---------------------------------------------------------------------------------------------
// The ball, 10 x 10, and the two lines, one 100 x 266 cell each, leaning with the goal line: x = 8 + 0.24 y.
{
	s = sheet(77001);
	out = '';
	piece(ellipse(5, 5, 3.6, 3.6, 18), '#fdfcf6', () => {
		const patch: P[] = [[5, 3.6], [6.3, 4.6], [5.8, 6.1], [4.2, 6.1], [3.7, 4.6]];
		fill(patch, '#3a3530');
		for (const [a, b] of [[[5, 3.6], [5, 1.5]], [[6.3, 4.6], [8.3, 4]], [[5.8, 6.1], [7, 7.8]], [[4.2, 6.1], [3, 7.8]], [[3.7, 4.6], [1.7, 4]]] as [P, P][]) ink([a, b], 0.5);
	}, 0.9);
	write('api-offside-ball', finish(s, '0 0 10 10', [], out));
}

{
	s = sheet(78001);
	out = '';
	['#4f8fd0', '#e0574a'].forEach((colour, index) => {
		const x0 = index * 100 + 8;
		const band: P[] = [[x0 - 1.1 - 0.48, -2], [x0 + 1.1 - 0.48, -2], [x0 + 1.1 + 0.24 * (H + 2), H + 2], [x0 - 1.1 + 0.24 * (H + 2), H + 2]];
		piece(band, colour, () => {}, 0.5);
	});
	write('api-offside-lines', finish(s, `0 0 200 ${H}`, [], out));
}

// ---------------------------------------------------------------------------------------------
// The two pink marks at rest, one 40 x 12 cell each: a double arrow under the striker's boots, and a ring round the ball.
{
	s = sheet(79001);
	out = '';
	const PINK_MARK = '#f7a8c4';
	const shaft: P[] = [[7, 4.8], [33, 4.8], [33, 7.2], [7, 7.2]];
	piece([[1, 6], [8, 1.4], [8, 10.6]], PINK_MARK, () => {}, 0.9);
	piece([[39, 6], [32, 1.4], [32, 10.6]], PINK_MARK, () => {}, 0.9);
	piece(shaft, PINK_MARK, () => {}, 0.8);
	const halo = [...arc(60, 6, 7.4, 5.2, 0, 360, 28)];
	const inner = [...arc(60, 6, 5, 3.2, 0, 360, 28)].reverse();
	out += part(s, () => {
		s.wash += `<path fill="${PINK_MARK}" fill-rule="evenodd" d="${pathOf(halo, true)}${pathOf(inner, true)}"/>`;
		loop(s, halo, 0.8);
		loop(s, inner.slice().reverse(), 0.6);
	});
	write('api-offside-marks', finish(s, '0 0 80 12', [], out));
}
