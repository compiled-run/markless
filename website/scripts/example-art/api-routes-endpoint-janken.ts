// Rock, paper, scissors on a hilltop: the field, the rival's poses, his throwing arm, your hand, the hand cards, the stars and the bubble.
// Run from website/: node --experimental-strip-types scripts/example-art/api-routes-endpoint-janken.ts
import { PINK, YELLOW, arc, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, box, finish } from './computed-chain-kit.ts';
import { part } from './storage-key2-browser.ts';

const CREAM = '#fbf3e2';
const SKY = '#cfe4ef';
const HILL = '#a8cf8c';
const MEADOW = '#c4e2a4';
const JACKET = '#86bd6e';
const SHORTS = '#5f8f52';
const BOOT = '#eaa45c';
const HAIR = '#3b342d';
const SKIN = '#f0c9a0';
const MINE = '#e3b98f';
const AURA = '#ffe98a';

let s: Sheet = sheet(1);
let ox = 0;
let oy = 0;
let out = '';

const at = (pts: P[]): P[] => pts.map(([x, y]) => [x + ox, y + oy] as P);
const fill = (poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(at(poly), true)}"/>`);
const ink = (pts: P[], w = 1.2) => draw(s, at(pts), w);
const ring = (pts: P[], w = 1.4) => loop(s, at(pts), w);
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
	const poly = capsule(a, b, ra, rb);
	const deg = Math.atan2(b[1] - a[1], b[0] - a[0]);
	const [nx, ny] = [-Math.sin(deg), Math.cos(deg)];
	piece(poly, colour, () => {
		hatchIn([[a[0] + nx * ra * 0.25, a[1] + ny * ra * 0.25], [b[0] + nx * rb * 0.25, b[1] + ny * rb * 0.25], [b[0] + nx * rb, b[1] + ny * rb], [a[0] + nx * ra, a[1] + ny * ra]], deg + 0.9, 1.8);
		extra();
	});
}

function fist([x, y]: P, r: number, colour: string, side: number) {
	piece(arc(x, y, r * 1.05, r, 0, 360, 16), colour, () => {
		for (const dy of [-0.4, 0.05, 0.5]) ink([[x + side * r * 0.2, y + dy * r], [x + side * r * 0.95, y + dy * r]], 0.7);
		ink([[x - side * r * 0.7, y - r * 0.2], [x - side * r * 0.15, y + r * 0.45]], 0.8);
	});
}

type Kind = 'rock' | 'paper' | 'scissors';

/** A bent tube along `pts`, its radius running from r0 to r1, rounded at both ends: one outline for a thumb. */
function tube(pts: P[], r0: number, r1: number): P[] {
	const n = pts.length;
	const dir = (i: number) => {
		const [p, q] = [pts[Math.max(0, i - 1)], pts[Math.min(n - 1, i + 1)]];
		return Math.atan2(q[1] - p[1], q[0] - p[0]);
	};
	const side = (i: number, s: number): P => {
		const r = r0 + ((r1 - r0) * i) / (n - 1);
		const d = dir(i) + (s * Math.PI) / 2;
		return [pts[i][0] + Math.cos(d) * r, pts[i][1] + Math.sin(d) * r];
	};
	const deg = (i: number) => (dir(i) * 180) / Math.PI;
	const left = pts.map((_, i) => side(i, -1));
	const right = pts.map((_, i) => side(i, 1)).reverse();
	return [...left, ...arc(pts[n - 1][0], pts[n - 1][1], r1, r1, deg(n - 1) - 90, deg(n - 1) + 90, 7), ...right, ...arc(pts[0][0], pts[0][1], r0, r0, deg(0) + 90, deg(0) + 270, 7)];
}

/**
 * A right hand thrown on its side, thumb up, seen from the back (`palm` false) or the palm, wrist at `wrist`,
 * fingers pointing `angle` degrees; drawn at 34 units wrist to fingertip times `k`. `cut` leaves the wrist edge open to join an arm.
 */
function hand(kind: Kind, wrist: P, angle: number, k: number, colour: string, palm = false, cut = false) {
	const a = (angle * Math.PI) / 180;
	const flip = palm ? -1 : 1;
	const T = ([x, y]: P): P => {
		const [u, v] = [x * k, y * k * flip];
		return [wrist[0] + Math.cos(a) * u - Math.sin(a) * v, wrist[1] + Math.sin(a) * u + Math.cos(a) * v];
	};
	const map = (pts: P[]) => pts.map(T);
	const small = k < 0.9;
	const w = Math.max(0.9, 1.25 * k);
	const fine = Math.max(0.55, 0.65 * k);
	const shadeSide = (poly: P[]) => hatchIn(map(poly), a - 0.9, Math.max(1.2, 1.6 * k));

	// One straight finger from its knuckle: a crease at the middle joint and, on the back, a nail.
	const finger = (base: P, deg: number, len: number, r: number) => {
		const d = (deg * Math.PI) / 180;
		const [dx, dy] = [Math.cos(d), Math.sin(d)];
		const tip: P = [base[0] + dx * len, base[1] + dy * len];
		piece(map(capsule(base, tip, r, r * 0.88)), colour, () => {
			if (small) return;
			const [cx, cy] = [base[0] + dx * len * 0.62, base[1] + dy * len * 0.62];
			ink(map([[cx + dy * r * 0.6, cy - dx * r * 0.6], [cx - dy * r * 0.6, cy + dx * r * 0.6]]), fine);
			if (!palm) ink(map(arc(tip[0] - dx * r * 0.5, tip[1] - dy * r * 0.5, r * 0.5, r * 0.5, deg + 100, deg + 260, 5)), fine);
		}, w * 0.9);
	};
	const thumb = (pts: P[], r: number, nail = true) =>
		piece(map(tube(pts, r, r * 0.86)), colour, () => {
			const [p, q] = [pts[pts.length - 2], pts[pts.length - 1]];
			const deg = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
			if (nail && !small) ink(map(arc(q[0] - Math.cos((deg * Math.PI) / 180) * r * 0.5, q[1] - Math.sin((deg * Math.PI) / 180) * r * 0.5, r * 0.5, r * 0.5, deg + 100, deg + 260, 5)), fine);
		}, w * 0.9);

	// The palm or fist: closed for a card, open at the wrist where it joins an arm.
	const whole = (poly: P[], extra: () => void) =>
		cut ? void (out += part(s, () => { fill(map(poly), colour); ink(map(poly), w); extra(); })) : piece(map(poly), colour, extra, w);
	const palmShape: P[] = [[0, -5.6], [5, -7.6], [14.6, -8.2], [16.2, -5], [16.2, 0], [15, 5], [12.6, 7.8], [5, 7.2], [0, 5.6]];
	const back = () => whole(palmShape, () => shadeSide([[2, 3.4], [15, 3.4], [12.6, 7.8], [3, 7.2]]));

	if (kind === 'paper') {
		// Flat, fingers together and straight, the thumb alongside.
		thumb([[2.6, -4.8], [8.6, -8.4], [13.6, -9.8], [18, -10.2]], 2.8);
		const bands: [top: number, bottom: number, tip: number][] = [[-7.8, -3.9, 31.6], [-3.9, 0, 33.6], [0, 3.8, 32], [3.8, 7.4, 27]];
		const flat: P[] = [[0, -5.6], [5, -7.6], [14, -7.8]];
		for (const [top, bottom, tip] of bands) {
			const r = (bottom - top) / 2;
			flat.push(...arc(tip - r, top + r, r, r, -90, 90, 6));
		}
		flat.push([13, 7.6], [5, 7.2], [0, 5.6]);
		whole(flat, () => {
			bands.slice(1).forEach(([top, , tip], i) => {
				ink(map([[12.4 + i * 0.4, top + 0.2], [Math.min(tip, bands[i][2]) - 2.4, top]]), fine * 1.1);
			});
			if (!small) for (const [top, bottom, tip] of bands) ink(map([[tip - 7.6, top + 0.8], [tip - 7.2, bottom - 0.8]]), fine);
			shadeSide([[2, 3.6], [27, 3.8], [25, 7.4], [3, 7.2]]);
		});
		return;
	}

	if (kind === 'rock') {
		// A fist: the four fingers folded in a stack at the front, the thumb wrapped over them.
		const fistShape: P[] = [[0, -5.6], [5, -7.8], [13, -8.8], [18.6, -8.8], [21.6, -6.6], [22.6, -1.2], [22, 4.4], [19.6, 7.8], [12.6, 8], [5, 7.2], [0, 5.6]];
		whole(fistShape, () => {
			for (const y of [-4.6, -0.6, 3.6]) ink(map([[16.4, y], [21, y + 0.2], [22.4, y + 0.9]]), fine * 1.2);
			ink(map([[15.6, -4.6], [15.2, 1], [15.8, 7.4]]), fine);
			shadeSide([[2, 3.6], [22, 4.2], [19.6, 7.8], [3, 7.2]]);
		});
		thumb([[5, -6.2], [10.6, -9.6], [16, -8.8], [19.8, -5.8]], 2.7);
		return;
	}

	// Scissors: index and middle finger open in a V, ring and little finger curled into the palm, the thumb folded over them.
	back();
	const curled: P[] = [[12.4, -0.6], [17.4, -0.8], [20.2, 1.2], [20.6, 4.8], [18.6, 7.8], [12.4, 7.9]];
	piece(map(curled), colour, () => {
		ink(map([[15, 3.7], [19.6, 3.9], [20.6, 4.5]]), fine * 1.2);
		shadeSide([[13, 4], [20.6, 4.8], [18.6, 7.8], [12.4, 7.9]]);
	}, w);
	if (palm) thumb([[3.6, -5], [9, -2.6], [13.6, 0.2], [17.4, 2]], 2.5);
	else thumb([[14.6, -0.4], [18.8, 1.4]], 2.2, false);
	finger([14.4, -2], 13, 19.4, 2.2);
	finger([13.6, -5.8], -17, 18.4, 2.15);
}

/** Five rays of a burst, centred on (x, y). */
function sweat([x, y]: P) {
	piece([[x, y - 5], [x + 2.6, y + 1], [x, y + 3.4], [x - 2.6, y + 1]], '#bfe2f2', () => {}, 0.9);
}

// ---------------------------------------------------------------------------------------------
// The field, 200 x 230: sky, far hills and the sea, a tree on the right, the meadow you stand in.
{
	s = sheet(51001);
	out = '';
	ox = 0;
	oy = 0;
	piece(box(-2, -62, 202, 232), SKY, () => {}, 0.1);
	for (const [cx, cy, w] of [[24, -40, 13], [56, -12, 8], [174, -4, 9]] as const) {
		const cloud: P[] = [
			...arc(cx - w * 0.7, cy + 2, w * 0.55, w * 0.45, 90, 270, 8),
			...arc(cx, cy - 1, w * 0.75, w * 0.6, 180, 360, 10),
			...arc(cx + w * 0.75, cy + 2, w * 0.5, w * 0.42, 270, 450, 8),
		];
		piece(cloud, '#fbfbf6', () => ink([[cx - w * 0.9, cy + 4.6], [cx + w, cy + 4.6]], 0.6), 1.1);
	}
	// The horizon sits high, so the hilltop fills the pane behind the two players.
	const sea: P[] = [[-2, -4], [202, -8], [202, 8], [-2, 10]];
	piece(sea, '#a9cfe6', () => {
		for (const [x, y] of [[20, 0], [70, -2], [130, -3], [176, -4]] as const) ink([[x, y], [x + 8, y - 0.6]], 0.6);
	}, 1);
	const far: P[] = [[-2, 8], [30, -2], [62, 4], [104, -6], [150, 2], [202, -4], [202, 24], [-2, 26]];
	piece(far, HILL, () => hatchIn([[104, -4], [150, 4], [202, -2], [202, 22], [120, 22]], -0.9, 2.6), 1.2);
	const meadow: P[] = [[-2, 22], [60, 16], [130, 18], [202, 12], [202, 232], [-2, 232]];
	piece(meadow, MEADOW, () => {
		for (const [x, y] of [[14, 60], [40, 120], [176, 54], [186, 120], [22, 176], [176, 178], [70, 40], [8, 140], [192, 150]] as const) {
			ink([[x - 3, y], [x - 4, y - 5]], 0.7);
			ink([[x, y], [x, y - 6.5]], 0.7);
			ink([[x + 3, y], [x + 4.4, y - 5]], 0.7);
		}
	}, 1.2);
	// A lone tree on the right edge.
	piece([[182, 44], [185, 4], [190, 4], [194, 46]], '#b48a5c', () => {
		ink([[186, 12], [187, 40]], 0.6);
		hatchIn([[189, 6], [192, 6], [194, 44], [190, 44]], -0.9, 1.4);
	}, 1.3);
	const crown: P[] = arc(188, -10, 22, 20, 100, 440, 24).map(([x, y], i) => [x + Math.sin(i * 1.7) * 2, y + Math.cos(i * 2.3) * 1.8] as P);
	piece(crown, '#7fb26a', () => {
		for (const [x, y] of [[176, -16], [186, -24], [196, -12], [180, 0]] as const) ink(arc(x, y, 4.4, 2.6, 200, 340, 6), 0.7);
		hatchIn([[188, -22], [210, -14], [206, 8], [188, 8]], -0.9, 1.8);
	}, 1.3);
	// Flowers in the grass.
	for (const [x, y, c] of [[24, 90, PINK], [178, 84, YELLOW], [12, 150, YELLOW], [190, 136, PINK], [60, 30, YELLOW]] as const) {
		piece(ellipse(x, y, 2.6, 2.4, 10), c, () => {}, 0.9);
	}
	for (const [x, y] of [[66, -40], [76, -44]] as const) {
		out += part(s, () => ink([[x - 4, y], [x - 1, y - 2.4], [x, y], [x + 1, y - 2.4], [x + 4, y]], 0.9));
	}
	write('api-janken-field', finish(s, '0 -60 200 290', [], out));
}

// ---------------------------------------------------------------------------------------------
// The rival, one 100 x 170 cell a pose, feet on y 164. His right arm (on our left) is its own layer,
// except when the match is over.
type Face = 'grin' | 'fierce' | 'shock' | 'joy' | 'sob';

function hair(cx: number, cy: number) {
	const spikes: P[] = [
		[cx - 16, cy + 6], [cx - 23, cy - 4], [cx - 28, cy - 20], [cx - 17, cy - 13], [cx - 20, cy - 31], [cx - 8, cy - 20],
		[cx - 3, cy - 38], [cx + 4, cy - 21], [cx + 15, cy - 34], [cx + 14, cy - 16], [cx + 28, cy - 22], [cx + 21, cy - 6],
		[cx + 17, cy + 6], [cx + 13, cy - 8], [cx + 4, cy - 11], [cx - 6, cy - 11], [cx - 13, cy - 7],
	];
	piece(spikes, HAIR, () => {
		hatchIn(spikes, 0.5, 1.3);
		for (const [x, y] of [[cx - 18, cy - 16], [cx - 2, cy - 26], [cx + 14, cy - 22]] as const) ink([[x, y], [x + 3, y + 7]], 0.6);
	}, 1.5);
}

function head(cx: number, cy: number, face: Face) {
	piece(ellipse(cx, cy, 15, 16.5, 30), SKIN, () => {
		for (const side of [-1, 1]) ink(arc(cx + side * 15.2, cy + 3, 2.4, 3.8, side < 0 ? 90 : -90, side < 0 ? 270 : 90, 6), 1.1);
		hatchIn(arc(cx, cy, 15, 16.5, 330, 420, 10).concat([[cx + 9, cy + 6]]), -0.9, 1.8);
	}, 1.6);
	hair(cx, cy);
	out += part(s, () => {
		const ey = cy + 2;
		const my = cy + 11;
		for (const side of [-1, 1]) {
			const ex = cx + side * 6.4;
			if (face === 'grin' || face === 'fierce') {
				fill(ellipse(ex, ey, 3.6, 4.8, 16), '#fffdf6');
				ring(ellipse(ex, ey, 3.6, 4.8, 16), 1.1);
				fill(ellipse(ex - side * 0.6, ey + 0.8, 2.3, 3.3, 12), HAIR);
				fill(ellipse(ex - side * 0.2, ey - 0.6, 0.8, 0.9, 8), '#fffdf6');
				const brow: P[] = face === 'fierce' ? [[ex + side * 4.6, ey - 9.4], [ex - side * 3.6, ey - 5]] : [[ex + side * 4.4, ey - 7.6], [ex - side * 3.4, ey - 6.8]];
				ink(brow, face === 'fierce' ? 2.2 : 1.7);
			}
			if (face === 'shock') {
				fill(ellipse(ex, ey, 4.2, 5.4, 16), '#fffdf6');
				ring(ellipse(ex, ey, 4.2, 5.4, 16), 1.1);
				fill(ellipse(ex, ey, 1.1, 1.1, 8), HAIR);
				ink([[ex - side * 3, ey - 10], [ex + side * 3.6, ey - 11]], 1.5);
			}
			if (face === 'joy') {
				ink(arc(ex, ey + 2, 3.6, 3.4, 200, 340, 8), 1.8);
				ink([[ex + side * 4.4, ey - 8.4], [ex - side * 3.2, ey - 7.6]], 1.5);
			}
			if (face === 'sob') {
				ink(arc(ex, ey - 1, 3.4, 2.6, 20, 160, 8), 1.7);
				ink([[ex - side * 3, ey - 7], [ex + side * 4.4, ey - 4]], 1.5);
			}
		}
		if (face === 'grin') {
			const teeth: P[] = [[cx - 6.4, my - 1.6], [cx + 6.4, my - 1.6], [cx + 4, my + 3], [cx - 4, my + 3]];
			fill(teeth, '#fffdf6');
			ring(teeth, 1.1);
			ink([[cx - 5.4, my + 0.6], [cx + 5.4, my + 0.6]], 0.6);
		}
		if (face === 'fierce') {
			fill(ellipse(cx, my + 0.6, 4.8, 3.6, 14), '#8a3b34');
			ring(ellipse(cx, my + 0.6, 4.8, 3.6, 14), 1.1);
			ink([[cx - 3.6, my - 1.2], [cx + 3.6, my - 1.2]], 0.8);
		}
		if (face === 'shock') {
			fill(ellipse(cx, my + 1, 3, 4.2, 14), '#8a3b34');
			ring(ellipse(cx, my + 1, 3, 4.2, 14), 1.1);
		}
		if (face === 'joy') {
			const mouth = arc(cx, my - 2.4, 7.4, 7, 0, 180, 12);
			fill(mouth, '#8a3b34');
			ring(mouth, 1.2);
			fill(arc(cx, my + 3.4, 3.6, 1.6, 180, 360, 8), '#e98f8f');
		}
		if (face === 'sob') {
			const mouth = arc(cx, my + 3.4, 5.4, 4, 180, 360, 10);
			fill(mouth, '#8a3b34');
			ring(mouth, 1.1);
			// Two streams running from the shut eyes down the cheeks, and drops flying off.
			for (const side of [-1, 1]) {
				const ex = cx + side * 6.4;
				const stream: P[] = [[ex - side * 1.6, cy + 2.4], [ex + side * 1.6, cy + 2.4], [ex + side * 2.6, cy + 12], [ex + side * 2, cy + 17.6], [ex - side * 1.4, cy + 17], [ex - side * 1, cy + 9]];
				fill(stream, '#8fcbed');
				ring(stream, 0.9);
				ink([[ex, cy + 5], [ex + side * 0.6, cy + 13]], 0.5);
				for (const [dx, dy, r] of [[11, 1, 2.2], [15.5, -4, 1.7], [13, 9, 1.9]] as const) {
					const [x, y] = [cx + side * dx, cy + dy];
					const drop: P[] = [[x - side * r * 1.6, y - r * 1.4], ...arc(x, y, r, r, side < 0 ? 120 : -60, side < 0 ? 400 : 220, 10)];
					fill(drop, '#8fcbed');
					ring(drop, 0.8);
				}
			}
		}
		ink([[cx + 0.6, cy + 4], [cx - 0.8, cy + 7.2], [cx + 1, cy + 7.4]], 0.8);
	});
}

/** Legs from the shorts' hem to the boots; `wide` spreads the knees. */
function legs(hip: number, wide: number, foot: number) {
	for (const side of [-1, 1]) {
		const knee: P = [50 + side * (9 + wide), hip + (foot - hip) * 0.5];
		const ankle: P = [50 + side * (8 + wide * 1.3), foot - 9];
		limb([50 + side * 8, hip], knee, 5.6, 5, SKIN);
		limb(knee, ankle, 5, 4.4, SKIN);
		const [ax] = ankle;
		piece([[ax - 5.4, foot - 12], [ax + 5.4, foot - 12], [ax + 5.6, foot - 4], [ax + side * 9, foot - 3], [ax + side * 9.4, foot], [ax - side * 6, foot], [ax - side * 6, foot - 4]], BOOT, () => {
			ink([[ax - 5, foot - 8.6], [ax + 5, foot - 8.6]], 0.7);
		}, 1.3);
	}
}

function body(drop: number, wide: number, leftArm: 'hip' | 'pump') {
	const top = 60 + drop;
	legs(top + 50, wide, 164);
	const shorts: P[] = [[35, top + 38], [65, top + 38], [67, top + 56], [53, top + 57], [50, top + 49], [47, top + 57], [33, top + 56]];
	piece(shorts, SHORTS, () => hatchIn([[52, top + 40], [65, top + 40], [67, top + 56], [53, top + 56]], -0.9, 2));
	piece([[45, top - 6], [55, top - 6], [56, top + 2], [44, top + 2]], SKIN);
	const jacket: P[] = [[35, top], [65, top], [68, top + 22], [66, top + 42], [34, top + 42], [32, top + 22]];
	piece(jacket, JACKET, () => {
		ink([[43, top], [50, top + 9], [57, top]], 1.1);
		ink([[50, top + 9], [50, top + 41]], 0.9);
		ink([[36, top + 36], [64, top + 36]], 0.8);
		hatchIn([[54, top + 2], [65, top + 2], [67, top + 40], [56, top + 40]], -0.9, 2.2);
	});
	// His left arm, on our right.
	if (leftArm === 'hip') {
		limb([64, top + 4], [76, top + 22], 5, 4.4, JACKET);
		limb([76, top + 22], [66, top + 34], 4.2, 3.8, SKIN);
		fist([64, top + 35], 5, SKIN, -1);
	} else {
		limb([64, top + 4], [78, top - 6], 5, 4.4, JACKET);
		limb([78, top - 6], [77, top - 24], 4.2, 3.8, SKIN);
		fist([77, top - 28], 5.2, SKIN, 1);
	}
	return top;
}

const poses: Array<() => void> = [
	// 0: ready, a grin, his left fist on his hip.
	() => {
		body(0, 0, 'hip');
		head(50, 36, 'grin');
	},
	// 1: charging, knees wide, low, shouting.
	() => {
		body(6, 6, 'hip');
		head(50, 42, 'fierce');
	},
	// 2: he lost the round: rocked back, eyes wide, a bead of sweat.
	() => {
		body(0, 2, 'hip');
		head(52, 35, 'shock');
		sweat([70, 22]);
	},
	// 3: he won the round: eyes shut, a big grin, his left fist pumped.
	() => {
		body(0, 2, 'pump');
		head(50, 36, 'joy');
	},
	// 4: he lost the match: down on his knees in the grass, fists on the ground, crying.
	() => {
		const top = 112;
		for (const side of [-1, 1]) {
			piece([[50 + side * 6, 157], [50 + side * 27, 156], [50 + side * 28, 164], [50 + side * 6, 164]], BOOT, () => {}, 1.2);
			piece(ellipse(50 + side * 11, 154, 9, 7, 16), SKIN, () => hatchIn([[50 + side * 11, 150], [50 + side * 20, 152], [50 + side * 18, 160], [50 + side * 11, 160]], -0.9, 1.6), 1.3);
		}
		piece([[33, top + 22], [67, top + 22], [70, top + 40], [52, top + 42], [50, top + 36], [48, top + 42], [30, top + 40]], SHORTS);
		const jacket: P[] = [[38, top - 6], [62, top - 6], [67, top + 10], [66, top + 26], [34, top + 26], [33, top + 10]];
		piece(jacket, JACKET, () => {
			ink([[50, top], [50, top + 26]], 0.9);
			ink([[35, top + 21], [65, top + 21]], 0.8);
			hatchIn([[54, top - 4], [62, top - 4], [66, top + 24], [56, top + 24]], -0.9, 2.2);
		});
		for (const side of [-1, 1]) {
			limb([50 + side * 13, top - 2], [50 + side * 26, top + 20], 5, 4.4, JACKET);
			limb([50 + side * 26, top + 20], [50 + side * 27, top + 42], 4.2, 3.8, SKIN);
			fist([50 + side * 27, top + 47], 5.2, SKIN, side);
		}
		head(50, top - 14, 'sob');
		piece([[20, 165], [26, 158], [30, 163], [36, 159], [40, 165]], '#e9dcc0', () => {}, 0.8);
		piece([[60, 165], [64, 159], [70, 162], [74, 158], [80, 164]], '#e9dcc0', () => {}, 0.8);
	},
	// 5: he won the match: his right fist up at the sky, the aura round it.
	() => {
		const top = 60;
		piece(
			[[66, top - 26], [68, top - 48], [74, top - 38], [78, top - 54], [83, top - 38], [90, top - 46], [90, top - 22], [80, top - 12], [68, top - 14]],
			AURA,
			() => {},
			1.1,
		);
		body(0, 2, 'pump');
		limb([36, top + 4], [26, top + 22], 5, 4.4, JACKET);
		limb([26, top + 22], [32, top + 34], 4.2, 3.8, SKIN);
		fist([34, top + 36], 5, SKIN, 1);
		head(50, 36, 'joy');
	},
];

{
	s = sheet(52001);
	out = '';
	poses.forEach((pose, index) => {
		ox = index * 100;
		oy = 0;
		pose();
	});
	ox = 0;
	write('api-janken-rival', finish(s, `0 -40 ${100 * poses.length} 210`, [], out));
}

// ---------------------------------------------------------------------------------------------
// His right arm, one 80 x 90 cell a frame, the shoulder at (62, 40): charging, rock, paper,
// scissors, and hanging at his side.
const SHOULDER: P = [62, 40];
const arms: Array<() => void> = [
	// 0: the fist up beside his head, burning.
	() => {
		const flame: P[] = [[22, 26], [16, 8], [26, 14], [28, -2], [36, 12], [44, 0], [44, 16], [52, 10], [48, 30], [36, 38], [24, 36]];
		piece(flame, AURA, () => {
			ink([[24, 30], [20, 20]], 0.6);
			ink([[46, 26], [48, 18]], 0.6);
		}, 1.2);
		limb(SHOULDER, [50, 46], 5, 4.4, JACKET);
		limb([50, 46], [36, 30], 4.2, 3.8, SKIN);
		fist([35, 24], 6.2, SKIN, -1);
	},
	...(['rock', 'paper', 'scissors'] as const).map((kind) => () => {
		limb(SHOULDER, [46, 50], 5, 4.4, JACKET);
		limb([46, 50], [32, 52], 4.2, 4.4, SKIN);
		hand(kind, [32, 52], 172, 0.8, SKIN, true, true);
	}),
	// 4: hanging, the fist clenched.
	() => {
		limb(SHOULDER, [58, 62], 5, 4.4, JACKET);
		limb([58, 62], [58, 80], 4.2, 3.8, SKIN);
		fist([58, 84], 5, SKIN, -1);
	},
];

{
	s = sheet(53001);
	out = '';
	arms.forEach((arm, index) => {
		ox = index * 80;
		oy = 0;
		arm();
	});
	ox = 0;
	write('api-janken-arm', finish(s, `0 -4 ${80 * arms.length} 98`, [], out));
}

// ---------------------------------------------------------------------------------------------
// Your own arm, rising from the bottom edge, one 100 x 112 cell a frame: the fist you count with (and rock),
// paper, scissors.
const ELBOW: P = [34, 124];
const WRIST: P = [54, 62];
const mine: Array<() => void> = (['rock', 'paper', 'scissors'] as const).map((kind) => () => {
	sleeve();
	hand(kind, WRIST, -62, 1.3, MINE, false, true);
});

function sleeve() {
	limb(ELBOW, WRIST, 12, 7.6, MINE);
	// A rolled-up sleeve across the forearm, square to it.
	const d = Math.atan2(WRIST[1] - ELBOW[1], WRIST[0] - ELBOW[0]);
	const [ux, uy, nx, ny] = [Math.cos(d), Math.sin(d), -Math.sin(d), Math.cos(d)];
	const along = (t: number, w: number, side: number): P => [ELBOW[0] + ux * t + nx * w * side, ELBOW[1] + uy * t + ny * w * side];
	const cuff: P[] = [along(-2, 15, -1), along(-2, 15, 1), along(26, 13.4, 1), along(30, 12.6, 0.4), along(28, 13.4, -1)];
	piece(cuff, BLUE, () => {
		ink([along(18, 12.4, -1), along(20, 12.4, 1)], 0.8);
		hatchIn([along(0, 14, 0.2), along(0, 14, 1), along(26, 13, 1), along(26, 13, 0.2)], d - 0.9, 2);
	}, 1.5);
}

{
	s = sheet(54001);
	out = '';
	mine.forEach((frame, index) => {
		ox = index * 100;
		oy = 0;
		frame();
	});
	ox = 0;
	write('api-janken-mine', finish(s, `0 0 ${100 * mine.length} 112`, [], out));
}

// ---------------------------------------------------------------------------------------------
// The three hand buttons you throw with, one 40 x 40 cell each: a pink key on a darker lip, the hand big on it.
const LIP = '#d97ea3';
const HANDS_AT: Record<Kind, [wrist: P, angle: number]> = {
	rock: [[9, 29], -32],
	paper: [[7, 31], -38],
	scissors: [[8, 31], -40],
};
{
	s = sheet(55001);
	out = '';
	(['rock', 'paper', 'scissors'] as const).forEach((kind, index) => {
		ox = index * 40;
		oy = 0;
		piece(roundRect(2, 4.5, 38, 39, 6), LIP, () => {}, 1.6);
		piece(roundRect(2, 1.5, 38, 35, 6), PINK, () => {}, 1.6);
		const [wrist, angle] = HANDS_AT[kind];
		hand(kind, wrist, angle, kind === 'rock' ? 1.08 : 0.94, MINE);
	});
	ox = 0;
	write('api-janken-cards', finish(s, '0 0 120 40', [], out));
}

// ---------------------------------------------------------------------------------------------
// Two stars for rounds won, three frames: none, one, both.
function star([x, y]: P, r: number): P[] {
	return Array.from({ length: 10 }, (_, i) => {
		const a = (-90 + i * 36) * (Math.PI / 180);
		const k = i % 2 ? r * 0.45 : r;
		return [x + Math.cos(a) * k, y + Math.sin(a) * k] as P;
	});
}

{
	s = sheet(56001);
	out = '';
	for (let won = 0; won <= 2; won++) {
		ox = won * 48;
		oy = 0;
		for (const i of [0, 1]) piece(star([12 + i * 24, 11.6], 10.4), i < won ? YELLOW : CREAM, () => {}, 1.7);
	}
	ox = 0;
	write('api-janken-stars', finish(s, '0 0 144 22', [], out));
}

// ---------------------------------------------------------------------------------------------
// The speech bubble, stretched to its text, its tail out of the right side to his mouth; and the burst when the hands land.
{
	s = sheet(57001);
	out = '';
	ox = 0;
	oy = 0;
	const r = 12;
	const bubble: P[] = [
		...arc(2 + r, 2 + r, r, r, 180, 270, 6),
		...arc(104 - r, 2 + r, r, r, 270, 300, 3),
		...arc(104 - r, 2 + r, r, r, 300, 360, 4),
		[104, 26],
		[130, 40],
		[103, 36],
		...arc(104 - r, 46 - r, r, r, 30, 90, 4),
		...arc(2 + r, 46 - r, r, r, 90, 180, 6),
	];
	piece(bubble, '#fffdf6', () => {}, 1.4);
	write('api-janken-bubble', finish(s, '0 0 132 48', [], out));
}

{
	s = sheet(58001);
	out = '';
	ox = 0;
	oy = 0;
	const rays: P[] = Array.from({ length: 16 }, (_, i) => {
		const a = (i * 22.5 * Math.PI) / 180;
		const k = i % 2 ? 9 : 20 + (i % 4) * 2;
		return [24 + Math.cos(a) * k, 24 + Math.sin(a) * k] as P;
	});
	piece(rays, AURA, () => {}, 1.3);
	write('api-janken-burst', finish(s, '0 0 48 48', [], out));
}
