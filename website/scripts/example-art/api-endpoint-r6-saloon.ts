// A saloon bar seen along its length: the bar, the far counter and the shelf, your coins, the bartender's poses, and what slides on the bar.
// Run from website/: node --experimental-strip-types scripts/example-art/api-endpoint-r6-saloon.ts
import { arc, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { RED, finish } from './computed-chain-kit.ts';
import { part } from './storage-key2-browser.ts';

// The room is 200 x 280. Seen from your end: a point d along the bar sits at y = VY + RISE * s, s = NEAR / (NEAR + d).
// The page's style.css uses the same numbers.
const VX = 100;
const VY = 20;
const RISE = 240;
const NEAR = 60;
const scaleAt = (d: number) => NEAR / (NEAR + d);
const yAt = (d: number) => VY + RISE * scaleAt(d);
const xAt = (x: number, d: number) => VX + (x - VX) * scaleAt(d);
const sAtY = (y: number) => (y - VY) / RISE;
const HALF = 90;
const FAR = 128;
// The bartender's cell is drawn 90 wide and shown 126 wide, so his lines are drawn thinner.
let wk = 1;

const SILVER = '#d8dde4';
const AMBER = '#e8a54b';
const BOTTLE = '#9cc58a';
const SKIN = '#f0c9a0';
const HAIR = '#3b342d';
const SHIRT = '#fbf3e2';
const VEST = '#c97a6a';
const GARTER = RED;
const HORN = '#c99c6e';
const THREAD = '#e07a6a';
const SPOOL = '#e3c08f';

let s: Sheet = sheet(1);
let ox = 0;
let oy = 0;
let out = '';

const at = (pts: P[]): P[] => pts.map(([x, y]) => [x + ox, y + oy] as P);
const fill = (poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(at(poly), true)}"/>`);
const ink = (pts: P[], w = 1.2) => draw(s, at(pts), w * wk);
const ring = (pts: P[], w = 1.4) => loop(s, at(pts), w * wk);
const hatchIn = (poly: P[], angle = -0.9, gap = 2) => shade(s, at(poly), angle, gap);

/** One opaque piece in dark ink: later pieces cover earlier ones. */
function piece(poly: P[], colour: string, extra: () => void = () => {}, w = 1.4) {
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

function limb(a: P, b: P, ra: number, rb: number, colour: string, extra: () => void = () => {}) {
	piece(capsule(a, b, ra, rb), colour, extra, 1.2);
}

// ---------------------------------------------------------------------------------------------
// The room: the shelf on the back wall, the counter across the far end, then the bar running to it.
{
	s = sheet(66001);
	out = '';
	const top = yAt(FAR);
	const back = top - 5;
	const shelf = 62;
	ink([[8, shelf], [192, shelf]], 1.6);
	ink([[8, shelf + 3], [192, shelf + 3]], 0.9);
	for (const x of [16, 184]) ink([[x, shelf + 3], [x + (x < 100 ? 5 : -5), shelf + 11]], 1);
	const bottles: [x: number, h: number, colour: string][] = [
		[14, 24, AMBER], [27, 19, BOTTLE], [39, 27, AMBER], [161, 27, BOTTLE], [173, 19, AMBER], [186, 24, BOTTLE],
	];
	for (const [x, h, colour] of bottles) {
		const body: P[] = [[x - 4.6, shelf], [x - 4.6, shelf - h * 0.6], [x - 1.8, shelf - h * 0.78], [x - 1.6, shelf - h], [x + 1.6, shelf - h], [x + 1.8, shelf - h * 0.78], [x + 4.6, shelf - h * 0.6], [x + 4.6, shelf]];
		piece(body, colour, () => {
			piece([[x - 3.4, shelf - h * 0.48], [x + 3.4, shelf - h * 0.48], [x + 3.4, shelf - h * 0.2], [x - 3.4, shelf - h * 0.2]], SHIRT, () => {}, 0.6);
			hatchIn([[x + 1.4, shelf - h * 0.55], [x + 4.6, shelf - h * 0.55], [x + 4.6, shelf], [x + 1.4, shelf]], -0.9, 1.4);
		}, 1.1);
	}
	// The counter: its top, then its front in planks either side of the bar.
	const [left, right] = [22, 178];
	ink([[left + 3, back], [right - 3, back]], 1.5);
	ink([[left + 3, back], [left, top]], 1.3);
	ink([[right - 3, back], [right, top]], 1.3);
	const foot = top + 26;
	const inner = (side: number, y: number) => VX + side * HALF * sAtY(y);
	for (const side of [-1, 1]) {
		const outer = side < 0 ? left : right;
		ink([[outer, top], [inner(side, top), top]], 1.5);
		ink([[outer, top], [outer, foot]], 1.4);
		ink([[outer, foot], [inner(side, foot), foot]], 1.3);
		for (let x = outer - side * 9; side < 0 ? x < inner(side, top) - 2 : x > inner(side, top) + 2; x -= side * 9) {
			const yEnd = Math.min(foot, VY + RISE * (((x - VX) * side) / HALF));
			ink([[x, top + 1.5], [x, yEnd - 0.5]], 0.7);
		}
		const shadow: P[] = side < 0 ? [[left, top + 1], [inner(-1, top + 1), top + 1], [inner(-1, foot), foot], [left, foot]] : [[inner(1, top + 1), top + 1], [right, top + 1], [right, foot], [inner(1, foot), foot]];
		hatchIn(shadow, -0.9, 2.6);
	}
	// The bar top, from below the frame to the counter.
	const nearY = 284;
	const edge = (k: number): P[] => [[VX + HALF * k * sAtY(nearY), nearY], [VX + HALF * k * scaleAt(FAR), top]];
	for (const side of [-1, 1]) {
		ink(edge(side), 1.8);
		ink(edge(side * 0.92), 0.8);
		const a = edge(side);
		const b = edge(side * 0.92);
		hatchIn([a[0], a[1], b[1], b[0]], side < 0 ? -0.4 : 0.4, 2.2);
	}
	// Planks along its length, a butt joint now and then, a knot or two.
	for (const k of [-0.62, -0.3, 0.02, 0.34, 0.64]) ink(edge(k), 0.55);
	for (const [k0, k1, d] of [[-0.92, -0.62, 46], [-0.3, 0.02, 14], [0.34, 0.64, 80], [0.02, 0.34, 110], [-0.62, -0.3, 96], [0.64, 0.92, 22]] as const) {
		ink([[xAt(VX + HALF * k0, d), yAt(d)], [xAt(VX + HALF * k1, d), yAt(d)]], 0.55);
	}
	for (const [k, d] of [[-0.46, 34], [0.18, 60], [0.8, 8], [-0.78, 90], [0.5, 120]] as const) {
		const s0 = scaleAt(d);
		ink(arc(VX + HALF * k * s0, yAt(d), 6 * s0, 1.6 * s0, 200, 340, 6), 0.5);
	}
	// Your coins under each top one: two dollars, two dimes, and a loose button.
	const under = (x: number, y: number, rx: number, ry: number, depth: number, colour: string) => {
		piece([...arc(x, y + depth, rx, ry, 0, 180, 14), ...arc(x, y, rx, ry, 180, 360, 14)], colour, () => {
			ink(arc(x, y, rx, ry, 0, 180, 14), 0.8);
			for (let i = 1; i < 8; i++) {
				const a = Math.PI * (i / 8);
				ink([[x + Math.cos(a) * rx, y + Math.sin(a) * ry], [x + Math.cos(a) * rx, y + Math.sin(a) * ry + depth]], 0.4);
			}
		}, 1.1);
	};
	under(62, 264.6, 13, 6.5, 2.4, SILVER);
	under(62, 261.6, 13, 6.5, 2.4, SILVER);
	under(100, 266, 7.5, 3.8, 1.4, SILVER);
	under(100, 264, 7.5, 3.8, 1.4, SILVER);
	under(149, 266, 9, 5, 1.6, HORN);
	write('api-saloon-room', finish(s, '0 0 200 280', [], out));
}

// ---------------------------------------------------------------------------------------------
// What slides on the bar, one 32 x 32 cell each, resting on (16, 28): the dollar, the dime, the
// button, the whiskey and the spool of thread.
function coin(cx: number, rx: number, ry: number, depth: number, colour: string, face: () => void) {
	const y = 28 - depth - ry;
	piece([...arc(cx, y + depth, rx, ry, 0, 180, 18), ...arc(cx, y, rx, ry, 180, 360, 18)], colour, () => {
		ink(arc(cx, y, rx, ry, 0, 180, 18), 0.9);
		for (let i = 1; i < 10; i++) {
			const a = Math.PI * (i / 10);
			ink([[cx + Math.cos(a) * rx, y + Math.sin(a) * ry], [cx + Math.cos(a) * rx, y + Math.sin(a) * ry + depth]], 0.4);
		}
		face();
	}, 1.3);
	return y;
}

const things: Array<() => void> = [
	() => {
		const y = coin(16, 13, 6.5, 2.4, SILVER, () => {});
		out += part(s, () => {
			ring(ellipse(16, y, 10.4, 5, 24), 0.7);
			for (let i = 0; i < 9; i++) {
				const a = Math.PI * (0.95 + (i / 8) * 1.1);
				const r: P = [16 + Math.cos(a) * 8.6, y + Math.sin(a) * 4];
				ink([[r[0] - 0.5, r[1]], [r[0] + 0.5, r[1]]], 0.7);
			}
			const star: P[] = Array.from({ length: 10 }, (_, i) => {
				const a = -Math.PI / 2 + (i * Math.PI) / 5;
				const r = i % 2 ? 1.5 : 3.6;
				return [16 + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 0.62] as P;
			});
			fill(star, '#9aa3ad');
			ring(star, 0.6);
		});
	},
	() => {
		const y = coin(16, 7.5, 3.8, 1.4, SILVER, () => {});
		out += part(s, () => {
			ring(ellipse(16, y, 5.6, 2.7, 18), 0.6);
			ink([[14.4, y + 1.2], [15, y - 1.4], [17.2, y - 1.2], [17.4, y + 1]], 0.6);
		});
	},
	() => {
		const y = coin(16, 9, 5, 1.6, HORN, () => {});
		out += part(s, () => {
			ring(ellipse(16, y, 6.4, 3.4, 18), 0.8);
			for (const [dx, dy] of [[-2, -1], [2, -1], [-2, 1.1], [2, 1.1]] as const) {
				fill(ellipse(16 + dx, y + dy, 0.95, 0.7, 8), HAIR);
			}
		});
	},
	// The whiskey, a short glass two fingers full.
	() => {
		const glass: P[] = [[7, 4], [25, 4], [23.4, 26], [8.6, 26]];
		const whiskey: P[] = [[8, 13], [24, 13], [23.4, 25.4], [8.6, 25.4]];
		piece(glass, '#eef4f6', () => {}, 1.3);
		piece(whiskey, AMBER, () => {
			ring(ellipse(16, 13, 8, 1.8, 18), 0.8);
			hatchIn([[18, 14], [23.4, 14], [23, 25], [18.6, 25]], -0.9, 1.5);
		}, 0.9);
		out += part(s, () => {
			ring(ellipse(16, 4, 9, 2, 20), 1.2);
			ink(arc(16, 26, 7.4, 1.6, 0, 180, 12), 1.3);
			ink([[10, 6.4], [10.6, 22]], 0.7);
		});
		ink([[24, 26.8], [8, 26.8]], 1.4);
	},
	// A wooden spool of red thread, a needle through the loose end.
	() => {
		piece([[10, 8], [22, 8], [22, 22], [10, 22]], THREAD, () => {
			for (let y = 10; y < 22; y += 2) ink([[10, y], [22, y + 0.6]], 0.5);
			hatchIn([[18, 9], [22, 9], [22, 22], [18, 22]], -0.9, 1.4);
		}, 1.1);
		piece(ellipse(16, 24.5, 9.4, 3.2, 20), SPOOL, () => ink(arc(16, 24.5, 9.4, 3.2, 0, 180, 12), 0.6), 1.2);
		piece(ellipse(16, 6, 9.4, 3.2, 20), SPOOL, () => {
			fill(ellipse(16, 6, 2.2, 0.9, 10), HAIR);
		}, 1.2);
		ink([[22, 14], [26, 12], [27, 16], [25, 22], [27, 27]], 0.7);
		ink([[20.5, 2.5], [29.5, 11]], 1.1);
		ring(ellipse(21.2, 3.2, 0.9, 0.6, 8), 0.5);
	},
];

{
	s = sheet(67001);
	out = '';
	things.forEach((thing, index) => {
		ox = index * 32;
		oy = 0;
		thing();
	});
	ox = 0;
	write('api-saloon-things', finish(s, `0 0 ${32 * things.length} 32`, [], out));
}

// ---------------------------------------------------------------------------------------------
// The bartender behind the far counter, one 90 x 90 cell a pose. The cell sits on the room at
// (55, 6): the counter's back edge is y 73 here, and the far end of the bar is (45, 82).
type Brows = 'level' | 'look' | 'down' | 'squint';

function face(brows: Brows, smile: boolean) {
	const [cx, cy] = [45, 23];
	piece(ellipse(cx, cy, 10.5, 12, 30), SKIN, () => {
		for (const side of [-1, 1]) ink(arc(cx + side * 10.6, cy + 1, 2, 3.4, side < 0 ? 90 : -90, side < 0 ? 270 : 90, 6), 1);
		hatchIn(arc(cx, cy, 10.5, 12, 330, 420, 10).concat([[cx + 6, cy + 5]]), -0.9, 1.7);
	}, 1.5);
	// Hair slicked flat, parted in the middle.
	const hair: P[] = [[cx - 10.6, cy - 1], [cx - 10, cy - 8], [cx - 6, cy - 12], [cx - 1, cy - 12.6], [cx, cy - 10.6], [cx + 1, cy - 12.6], [cx + 6, cy - 12], [cx + 10, cy - 8], [cx + 10.6, cy - 1], [cx + 8, cy - 7], [cx + 2, cy - 9], [cx, cy - 10], [cx - 2, cy - 9], [cx - 8, cy - 7]];
	piece(hair, HAIR, () => {
		for (const side of [-1, 1]) ink([[cx + side * 2, cy - 11], [cx + side * 8, cy - 8.6]], 0.5);
	}, 1.2);
	out += part(s, () => {
		const ey = cy + 0.5;
		for (const side of [-1, 1]) {
			const ex = cx + side * 4.4;
			const squinted = brows === 'squint' && side > 0;
			if (brows === 'down') ink(arc(ex, ey + 0.6, 2.2, 1.2, 20, 160, 6), 1.2);
			else if (squinted) ink([[ex - 2, ey], [ex + 2, ey - 0.4]], 1.3);
			else fill(ellipse(ex, ey, 1.25, 1.55, 10), HAIR);
			let brow: P[] = [[ex - side * 2.6, ey - 4.2], [ex + side * 2.8, ey - 4.6]];
			if (brows === 'look') brow = side < 0 ? [[ex - 2.8, ey - 3.2], [ex + 2.6, ey - 2.2]] : [[ex - 2.6, ey - 6.4], [ex, ey - 7.4], [ex + 2.8, ey - 6.2]];
			if (brows === 'squint') brow = side > 0 ? [[ex - 2.8, ey - 2.4], [ex + 2.6, ey - 3]] : [[ex - 2.6, ey - 6.2], [ex, ey - 7.2], [ex + 2.8, ey - 6]];
			if (brows === 'down') brow = [[ex - side * 2.6, ey - 3.4], [ex + side * 2.8, ey - 3.6]];
			ink(brow, 1.5);
		}
		ink([[cx + 0.4, cy + 2], [cx - 1, cy + 5.6], [cx + 1.2, cy + 6]], 0.8);
		if (smile) ink(arc(cx, cy + 8.4, 3.4, 1.6, 20, 160, 8), 0.9);
		else ink([[cx - 2.6, cy + 9.6], [cx + 2.6, cy + 9.6]], 0.9);
	});
	// The handlebar moustache, its ends curled up.
	const tash: P[] = [
		[cx, cy + 6.2], [cx - 4, cy + 6], [cx - 8, cy + 7.4], [cx - 11.4, cy + 6.4], [cx - 13, cy + 3.6], [cx - 12, cy + 2.4], [cx - 11.4, cy + 4.4], [cx - 8.6, cy + 5.4],
		[cx - 4.4, cy + 4.2], [cx, cy + 4.8], [cx + 4.4, cy + 4.2], [cx + 8.6, cy + 5.4], [cx + 11.4, cy + 4.4], [cx + 12, cy + 2.4], [cx + 13, cy + 3.6], [cx + 11.4, cy + 6.4], [cx + 8, cy + 7.4], [cx + 4, cy + 6],
	];
	piece(tash, HAIR, () => {}, 1.1);
}

function body(towel: boolean) {
	// Shirt, then the vest open over it, the bow tie on top.
	piece([[40, 33], [50, 33], [51, 40], [39, 40]], SKIN, () => {}, 1.1);
	const shirt: P[] = [[26, 44], [33, 38], [45, 36], [57, 38], [64, 44], [62, 72.6], [28, 72.6]];
	piece(shirt, SHIRT, () => {}, 1.4);
	for (const side of [-1, 1]) {
		const panel: P[] = side < 0 ? [[28, 46], [34, 39.6], [40, 38.6], [44, 56], [42, 72.6], [29, 72.6]] : [[62, 46], [56, 39.6], [50, 38.6], [46, 56], [48, 72.6], [61, 72.6]];
		piece(panel, VEST, () => {
			if (side > 0) hatchIn([[54, 42], [61, 46], [61, 72], [52, 72]], -0.9, 1.8);
			ink([[side < 0 ? 36 : 54, 64], [side < 0 ? 40 : 50, 64]], 0.7);
		}, 1.3);
	}
	for (const y of [56, 62, 68]) out += part(s, () => fill(ellipse(43, y, 0.9, 0.9, 8), HAIR));
	piece([[39, 38], [45, 40.6], [51, 38], [51, 44], [45, 41.6], [39, 44]], HAIR, () => {}, 1);
	if (towel) {
		const cloth: P[] = [[54, 39], [60, 38], [65, 44], [66, 60], [60, 61], [59, 46]];
		piece(cloth, SHIRT, () => {
			for (const y of [50, 54]) ink([[59.4, y], [65.6, y + 0.4]], 0.9);
		}, 1.1);
	}
}

/** An arm from the shoulder: sleeve with its garter, forearm and hand. */
function arm(shoulder: P, elbow: P, wrist: P, hand: () => void) {
	limb(shoulder, elbow, 5, 4.4, SHIRT);
	const mid: P = [shoulder[0] + (elbow[0] - shoulder[0]) * 0.55, shoulder[1] + (elbow[1] - shoulder[1]) * 0.55];
	const deg = Math.atan2(elbow[1] - shoulder[1], elbow[0] - shoulder[0]);
	const [nx, ny] = [-Math.sin(deg) * 5.2, Math.cos(deg) * 5.2];
	const [tx, ty] = [Math.cos(deg) * 1.4, Math.sin(deg) * 1.4];
	piece([[mid[0] + nx - tx, mid[1] + ny - ty], [mid[0] + nx + tx, mid[1] + ny + ty], [mid[0] - nx + tx, mid[1] - ny + ty], [mid[0] - nx - tx, mid[1] - ny - ty]], GARTER, () => {}, 0.9);
	limb(elbow, wrist, 4.4, 3.6, SHIRT);
	hand();
}

/** A flat hand on the bar, seen from the front, fingers toward you. */
function flatHand([x, y]: P) {
	piece([[x - 5, y - 4], [x + 5, y - 4], [x + 6, y + 2], [x + 4, y + 4.4], [x - 4, y + 4.4], [x - 6, y + 2]], SKIN, () => {
		for (const dx of [-2.4, 0, 2.4]) ink([[x + dx, y + 1], [x + dx, y + 4]], 0.6);
	}, 1.2);
}

/** A hand up, palm toward you, as if it has just pushed something. */
function pushHand([x, y]: P) {
	piece([[x - 5, y + 3], [x - 5.4, y - 4], [x - 4, y - 8], [x + 4, y - 8], [x + 5.4, y - 4], [x + 5, y + 3]], SKIN, () => {
		for (const dx of [-2.6, 0, 2.6]) ink([[x + dx, y - 7.6], [x + dx, y - 3.6]], 0.6);
	}, 1.2);
}

/** The flick: a fist, the forefinger straight out toward you. */
function flickHand([x, y]: P) {
	piece(ellipse(x, y, 4.6, 4, 16), SKIN, () => {
		ink([[x - 3, y - 1], [x + 3, y - 1]], 0.6);
		ink([[x - 3, y + 1.4], [x + 3, y + 1.4]], 0.6);
	}, 1.2);
	piece(capsule([x + 2, y + 2], [x + 6, y + 8], 1.6, 1.5), SKIN, () => {}, 1);
	for (const [dx, dy] of [[9, 7], [9.6, 10.6], [6.4, 11.6]] as const) ink([[x + dx, y + dy], [x + dx + 2, y + dy + 1]], 0.8);
}

/** A hand resting on the counter, seen from above. */
function restHand([x, y]: P) {
	piece(ellipse(x, y, 4.6, 3.4, 16), SKIN, () => {
		for (const dx of [-2, 0, 2]) ink([[x + dx, y + 0.6], [x + dx, y + 3]], 0.5);
	}, 1.1);
}

const RIGHT: P = [29, 44];
const LEFT: P = [61, 44];

const poses: Array<() => void> = [
	// 0: polishing a glass with his towel, waiting.
	() => {
		body(false);
		arm(RIGHT, [27, 62], [38, 60], () => {});
		arm(LEFT, [63, 62], [52, 60], () => {});
		piece([[38, 48], [52, 48], [50.6, 62], [39.4, 62]], '#eef4f6', () => ink(ellipse(45, 48, 7, 1.6, 14), 0.8), 1.2);
		piece([[36, 56], [44, 52], [54, 54], [56, 62], [46, 66], [36, 64]], SHIRT, () => {
			for (const x of [42, 48]) ink([[x, 54], [x + 1, 65]], 0.9);
		}, 1.2);
		face('level', false);
	},
	// 1: his hand slaps down on your coin.
	() => {
		body(true);
		arm(LEFT, [66, 60], [68, 70], () => restHand([67, 74]));
		arm(RIGHT, [30, 62], [42, 76], () => flatHand([45, 82]));
		face('down', false);
	},
	// 2: he has slid you a whiskey.
	() => {
		body(true);
		arm(LEFT, [66, 60], [68, 70], () => restHand([67, 74]));
		arm(RIGHT, [30, 62], [42, 76], () => pushHand([45, 82]));
		face('level', true);
	},
	// 3: he flicks your coin back, with a look.
	() => {
		body(true);
		arm(LEFT, [66, 60], [68, 70], () => restHand([67, 74]));
		arm(RIGHT, [30, 62], [40, 74], () => flickHand([42, 78]));
		face('look', false);
	},
	// 4: he holds your button up to his eye, and slides you thread.
	() => {
		body(false);
		arm(RIGHT, [30, 62], [42, 76], () => pushHand([45, 82]));
		face('squint', false);
		arm(LEFT, [66, 56], [60, 36], () => {
			piece(ellipse(57, 30, 4.2, 3.8, 16), SKIN, () => {}, 1.1);
			piece(ellipse(55, 24.6, 3.4, 3.4, 16), HORN, () => {
				for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) fill(ellipse(55 + dx, 24.6 + dy, 0.5, 0.5, 6), HAIR);
			}, 1);
		});
	},
];

{
	s = sheet(68001);
	out = '';
	wk = 0.72;
	poses.forEach((pose, index) => {
		ox = index * 90;
		oy = 0;
		pose();
	});
	ox = 0;
	write('api-saloon-keeper', finish(s, `0 0 ${90 * poses.length} 90`, [], out));
	wk = 1;
}

