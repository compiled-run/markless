// A stonemason's yard: the headstone, the mason's poses, the order slip, the ground and grass, the plot peg and the chips.
// Run from website/: node --experimental-strip-types scripts/example-art/api-form-r6-headstone.ts
import { arc, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { GREEN, finish } from './computed-chain-kit.ts';
import { part } from './storage-key2-browser.ts';

const STONE = '#d6d2c8';
const STONE_DEEP = '#bdb7aa';
const SKIN = '#f0c9a0';
const HAIR = '#8a6a4e';
const SHIRT = '#bcd3e6';
const APRON = '#d9a86c';
const TROUSERS = '#9a9387';
const BOOT = '#6b5a4a';
const CAP = '#a39a8c';
const WOOD = '#c99c6e';
const STEEL = '#d8dde4';
const PAPER = '#fbf3e2';
const DARK = '#2d2a24';

let s: Sheet = sheet(1);
let ox = 0;
let out = '';

const at = (pts: P[]): P[] => pts.map(([x, y]) => [x + ox, y] as P);
const fill = (poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(at(poly), true)}"/>`);
const ink = (pts: P[], w = 1.1) => draw(s, at(pts), w);
const ring = (pts: P[], w = 1.3) => loop(s, at(pts), w);
const hatchIn = (poly: P[], angle = -0.9, gap = 2) => shade(s, at(poly), angle, gap);

/** One opaque piece in dark ink on its own colour, in both themes. */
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

// ---------------------------------------------------------------------------------------------
// The headstone, 90 x 140, drawn for a border-image: the arch above y 40 and the plinth below
// y 104 are fixed, and the straight middle stretches as the words take more lines.
{
	s = sheet(73001);
	out = '';
	const face: P[] = [[10, 120], [10, 36], ...arc(45, 36, 35, 30, 180, 360, 24), [80, 120]];
	piece(face, STONE, () => {
		hatchIn([[72, 30], [80, 36], [80, 120], [73, 120]], -0.9, 1.8);
		ink(arc(45, 36, 29, 24, 200, 340, 18), 0.6);
		ink([[18, 22], [22, 26], [21, 30]], 0.5);
		ink([[66, 112], [69, 108], [73, 111]], 0.5);
		for (const [x, y] of [[24, 14], [60, 18], [20, 112], [56, 115]] as const) fill(ellipse(x, y, 0.7, 0.6, 6), STONE_DEEP);
	}, 1.6);
	const plinth: P[] = [[4, 120], [86, 120], [87, 136], [3, 136]];
	piece(plinth, STONE_DEEP, () => {
		ink([[5, 124], [85, 124]], 0.6);
		hatchIn([[60, 125], [86, 125], [87, 136], [62, 136]], -0.9, 1.8);
	}, 1.5);
	// A border-image slices by the image's own size, so this one carries it.
	write('api-headstone-stone', finish(s, '0 0 90 140', [], out).replace('<svg ', '<svg width="90" height="140" '));
}

// ---------------------------------------------------------------------------------------------
// The mason, one 80 x 130 cell a pose, feet on y 128. The stone stands just left of his cell.
type Mood = 'smile' | 'focus' | 'frown' | 'grin';

function head(mood: Mood) {
	const [cx, cy] = [42, 24];
	piece(ellipse(cx, cy, 10.5, 11.5, 30), SKIN, () => {
		for (const side of [-1, 1]) ink(arc(cx + side * 10.6, cy + 2, 2, 3.2, side < 0 ? 90 : -90, side < 0 ? 270 : 90, 6), 0.9);
		hatchIn(arc(cx, cy, 10.5, 11.5, 330, 420, 10).concat([[cx + 6, cy + 5]]), -0.9, 1.7);
	}, 1.4);
	out += part(s, () => {
		const ey = cy + 1;
		for (const side of [-1, 1]) {
			const ex = cx + side * 4.2;
			if (mood === 'focus') ink([[ex - 1.6, ey], [ex + 1.6, ey]], 1.2);
			else if (mood === 'grin') ink(arc(ex, ey + 0.8, 1.8, 1.4, 200, 340, 6), 1.1);
			else fill(ellipse(ex, ey, 1.2, 1.5, 10), DARK);
			let brow: P[] = [[ex - 2.4, ey - 4], [ex + 2.4, ey - 4.2]];
			if (mood === 'frown') brow = [[ex - side * 2.6, ey - 5.4], [ex + side * 2.4, ey - 3.4]];
			if (mood === 'focus') brow = [[ex - side * 2.6, ey - 4.4], [ex + side * 2.4, ey - 3]];
			ink(brow, 1.4);
		}
		ink([[cx + 0.4, cy + 2.4], [cx - 1.2, cy + 5.6], [cx + 1, cy + 6]], 0.8);
		if (mood === 'smile' || mood === 'grin') ink(arc(cx, cy + 8.6, 3.6, 1.8, 20, 160, 8), 0.9);
		else if (mood === 'frown') ink(arc(cx, cy + 10.4, 3, 1.4, 200, 340, 8), 0.9);
		else ink([[cx - 2, cy + 9.4], [cx + 2, cy + 9.4]], 0.9);
	});
	// A bushy moustache, grey-brown.
	const tash: P[] = [[cx - 7, cy + 7.4], [cx - 5, cy + 4.6], [cx, cy + 5.4], [cx + 5, cy + 4.6], [cx + 7, cy + 7.4], [cx + 3, cy + 7.6], [cx, cy + 6.8], [cx - 3, cy + 7.6]];
	piece(tash, HAIR, () => {}, 0.9);
	// A flat cap, the peak to his left.
	const cap: P[] = [[cx - 11.4, cy - 4], [cx - 10, cy - 10], [cx - 3, cy - 13.6], [cx + 6, cy - 13], [cx + 11, cy - 8], [cx + 11.4, cy - 4]];
	piece(cap, CAP, () => {
		ink([[cx - 4, cy - 13], [cx - 2, cy - 5]], 0.6);
		hatchIn([[cx + 4, cy - 12], [cx + 11, cy - 8], [cx + 11.4, cy - 4], [cx + 4, cy - 4]], -0.9, 1.6);
	}, 1.3);
	piece([[cx - 13, cy - 4.6], [cx + 1, cy - 4.6], [cx + 1, cy - 2.4], [cx - 14, cy - 2.2]], CAP, () => {}, 1.1);
}

function body() {
	// Legs and boots, then the shirt, then the leather apron over it.
	for (const side of [-1, 1]) {
		const x = 42 + side * 7;
		piece([[x - 5.4, 88], [x + 5.4, 88], [x + 5, 118], [x - 5, 118]], TROUSERS, () => {
			if (side > 0) hatchIn([[x + 1, 90], [x + 5.4, 90], [x + 5, 118], [x + 1, 118]], -0.9, 1.8);
		}, 1.2);
		const toe = side * 4;
		piece([[x - 5.6 + Math.min(0, toe), 128], [x - 5.4, 117], [x + 5.4, 117], [x + 5.6 + Math.max(0, toe), 128]], BOOT, () => {
			ink([[x - 5, 121], [x + 5, 121]], 0.6);
		}, 1.2);
	}
	piece([[37, 34], [47, 34], [47.4, 40], [36.6, 40]], SKIN, () => {}, 1);
	const shirt: P[] = [[24, 46], [30, 40], [42, 38], [54, 40], [60, 46], [58, 90], [26, 90]];
	piece(shirt, SHIRT, () => {
		ink([[37, 39], [42, 45], [47, 39]], 0.8);
		hatchIn([[50, 44], [59, 47], [57.6, 89], [50, 89]], -0.9, 2);
	}, 1.4);
	const apron: P[] = [[32, 52], [52, 52], [54, 64], [57, 104], [27, 104], [30, 64]];
	piece(apron, APRON, () => {
		for (const x of [33, 51]) ink([[x, 52], [x === 33 ? 30 : 54, 41]], 1);
		ink([[30.4, 64], [53.6, 64]], 0.8);
		ring([[34, 72], [50, 72], [49.6, 84], [34.4, 84]], 0.8);
		ink([[42, 72], [42, 84]], 0.6);
		hatchIn([[48, 66], [54, 66], [56.6, 103], [48, 103]], -0.9, 1.8);
	}, 1.3);
}

/** An arm from the shoulder: rolled sleeve, forearm, then whatever the hand does. */
function arm(shoulder: P, elbow: P, wrist: P, hand: () => void) {
	piece(capsule(shoulder, elbow, 5.4, 4.6), SHIRT, () => {}, 1.2);
	const cuff: P = [elbow[0] + (wrist[0] - elbow[0]) * 0.12, elbow[1] + (wrist[1] - elbow[1]) * 0.12];
	piece(capsule(cuff, wrist, 4, 3.4), SKIN, () => {}, 1.1);
	piece(capsule(elbow, cuff, 4.8, 4.8), SHIRT, () => {}, 1.1);
	hand();
}

const fist = ([x, y]: P) =>
	piece(ellipse(x, y, 4.4, 4, 16), SKIN, () => {
		for (const dy of [-1.2, 1.2]) ink([[x - 2.6, y + dy], [x + 2.6, y + dy]], 0.5);
	}, 1.1);

/** An open hand held out, palm up, waiting for the slip. */
function palm([x, y]: P) {
	piece([[x + 5, y - 2], [x - 6, y - 3], [x - 9, y - 1], [x - 8, y + 2], [x + 5, y + 3]], SKIN, () => {
		for (const dx of [-6, -3.6]) ink([[x + dx, y - 0.6], [x + dx + 2, y - 0.2]], 0.5);
	}, 1.1);
	piece(capsule([x + 1, y - 2], [x - 2, y - 6.4], 1.6, 1.4), SKIN, () => {}, 0.9);
}

/** The mallet: a round wooden head on a short handle, from the hand `grip` toward `head`. */
function mallet(grip: P, head: P) {
	const deg = Math.atan2(head[1] - grip[1], head[0] - grip[0]);
	const [nx, ny] = [-Math.sin(deg), Math.cos(deg)];
	const tail: P = [grip[0] - Math.cos(deg) * 4, grip[1] - Math.sin(deg) * 4];
	piece(capsule(tail, head, 1.5, 1.5), WOOD, () => {}, 1);
	const [hx, hy] = [Math.cos(deg) * 5, Math.sin(deg) * 5];
	const body: P[] = [
		[head[0] + nx * 8 - hx, head[1] + ny * 8 - hy], [head[0] + nx * 8 + hx, head[1] + ny * 8 + hy],
		[head[0] - nx * 8 + hx, head[1] - ny * 8 + hy], [head[0] - nx * 8 - hx, head[1] - ny * 8 - hy],
	];
	piece(body, WOOD, () => {
		for (const k of [-4, 0, 4]) ink([[head[0] + nx * k - hx * 0.8, head[1] + ny * k - hy * 0.8], [head[0] + nx * k + hx * 0.8, head[1] + ny * k + hy * 0.8]], 0.45);
	}, 1.2);
}

/** The chisel, held level, its blade at x `tip`. */
function chisel(tip: number, y: number, butt: number) {
	piece([[tip, y - 1], [tip + 5, y - 3.2], [butt, y - 2.2], [butt, y + 2.2], [tip + 5, y + 3.2], [tip, y + 1]], STEEL, () => {
		hatchIn([[tip + 5, y + 0.6], [butt, y + 0.6], [butt, y + 2.2], [tip + 5, y + 3]], -0.9, 1.4);
	}, 1.1);
	piece(ellipse(butt + 1.4, y, 2, 3, 10), STEEL, () => {}, 1.1);
}

const RIGHT_SHOULDER: P = [28, 46];
const LEFT_SHOULDER: P = [56, 46];

const poses: Array<() => void> = [
	// 0: waiting for your order, mallet on his shoulder, a hand held out for the slip.
	() => {
		body();
		mallet([60, 40], [66, 22]);
		arm(LEFT_SHOULDER, [64, 60], [60, 44], () => fist([60, 41]));
		arm(RIGHT_SHOULDER, [20, 66], [14, 76], () => palm([10, 78]));
		head('smile');
	},
	// 1: the mallet up, the chisel on the stone.
	() => {
		body();
		chisel(0, 52, 20);
		arm(RIGHT_SHOULDER, [18, 56], [12, 52], () => fist([10, 52]));
		arm(LEFT_SHOULDER, [66, 40], [62, 26], () => {
			mallet([62, 24], [58, 12]);
			fist([62, 24]);
		});
		head('focus');
	},
	// 2: the mallet comes down on the chisel.
	() => {
		body();
		chisel(0, 52, 20);
		arm(RIGHT_SHOULDER, [18, 56], [12, 52], () => fist([10, 52]));
		arm(LEFT_SHOULDER, [60, 62], [42, 56], () => {
			mallet([40, 55], [27, 52]);
			fist([40, 55]);
		});
		head('focus');
	},
	// 3: arms folded: it will not fit, or there is nothing to carve.
	() => {
		body();
		mallet([66, 126], [70, 104]);
		arm(RIGHT_SHOULDER, [26, 66], [50, 62], () => fist([52, 61]));
		arm(LEFT_SHOULDER, [58, 66], [34, 60], () => fist([32, 59]));
		head('frown');
	},
	// 4: done, mallet back on his shoulder, a thumb up.
	() => {
		body();
		mallet([60, 40], [66, 22]);
		arm(LEFT_SHOULDER, [64, 60], [60, 44], () => fist([60, 41]));
		arm(RIGHT_SHOULDER, [18, 62], [16, 50], () => {
			fist([16, 48]);
			piece(capsule([15, 44.6], [15.6, 38], 1.7, 1.5), SKIN, () => {}, 0.9);
		});
		head('grin');
	},
];

{
	s = sheet(74001);
	out = '';
	poses.forEach((pose, index) => {
		ox = index * 80;
		pose();
	});
	ox = 0;
	write('api-headstone-mason', finish(s, `0 0 ${80 * poses.length} 130`, [], out));
}

// ---------------------------------------------------------------------------------------------
// The yard's ground: a line, gravel and a few chips by the mason's boots. 200 x 20, the line at y 6.
{
	s = sheet(75001);
	out = '';
	draw(s, [[4, 6], [60, 6.4], [120, 5.6], [196, 6]], 1.4);
	for (let i = 0; i < 18; i++) {
		const x = 8 + ((i * 37) % 184);
		const y = 10 + ((i * 13) % 7);
		out += part(s, () => {
			fill(ellipse(x, y, 1.6 + (i % 3) * 0.5, 1.1, 10), STONE);
			loop(s, ellipse(x, y, 1.6 + (i % 3) * 0.5, 1.1, 10), 0.5);
		});
	}
	for (const [x, y] of [[132, 4], [140, 3.6], [148, 4.4]] as const) {
		out += part(s, () => {
			fill([[x - 2, y], [x, y - 2], [x + 2.4, y - 0.6], [x + 1, y + 1.4]], STONE);
			loop(s, [[x - 2, y], [x, y - 2], [x + 2.4, y - 0.6], [x + 1, y + 1.4]], 0.6);
		});
	}
	write('api-headstone-ground', finish(s, '0 0 200 20', [], out));
}

// ---------------------------------------------------------------------------------------------
// The plot's grass: tufts along a line, 200 x 24, the soil line at y 10.
{
	s = sheet(76001);
	out = '';
	const blades: P[] = [];
	for (let x = 2; x < 198; x += 3.2) {
		const h = 4 + ((x * 7) % 5);
		blades.push([x, 12], [x + 0.8, 12 - h], [x + 1.6, 12]);
	}
	out += part(s, () => {
		fill([[0, 12], ...blades, [200, 12], [200, 24], [0, 24]], GREEN);
	});
	draw(s, blades, 0.8);
	draw(s, [[0, 12.4], [200, 12]], 1.2);
	shade(s, [[0, 13], [200, 13], [200, 22], [0, 22]], -0.9, 3);
	write('api-headstone-grass', finish(s, '0 0 200 24', [], out));
}

// ---------------------------------------------------------------------------------------------
// The plot peg: a wooden stake, 30 x 40, its board on top.
{
	s = sheet(77001);
	out = '';
	piece([[13, 22], [17, 22], [16.4, 38], [15, 40], [13.6, 38]], WOOD, () => {}, 1.1);
	piece([[2, 4], [28, 3], [28.6, 22], [1.6, 23]], WOOD, () => {
		hatchIn([[20, 4], [28, 3.4], [28.6, 22], [20, 22.4]], -0.9, 1.8);
		ink([[4, 10], [10, 9.6]], 0.4);
	}, 1.3);
	write('api-headstone-peg', finish(s, '0 0 30 40', [], out));
}

// ---------------------------------------------------------------------------------------------
// The order slip, 180 x 64: paper with a perforated stub on its left.
{
	s = sheet(78001);
	out = '';
	const sheetOf: P[] = [[3, 4], [177, 2], [178, 60], [2, 62]];
	piece(sheetOf, PAPER, () => {
		for (let y = 7; y < 58; y += 4.4) ink([[26, y], [26.2, y + 2]], 0.7);
		hatchIn([[160, 3], [177, 2.4], [178, 60], [160, 60.6]], -0.9, 2.6);
	}, 1.4);
	write('api-headstone-slip', finish(s, '0 0 180 64', [], out));
}

// ---------------------------------------------------------------------------------------------
// Chips of stone, 24 x 24: flakes for each letter as it is cut.
{
	s = sheet(79001);
	out = '';
	for (const [x, y, r] of [[5, 16, 3.4], [13, 6, 2.6], [19, 14, 3], [10, 21, 2]] as const) {
		const flake: P[] = [[x - r, y], [x - r * 0.2, y - r], [x + r, y - r * 0.3], [x + r * 0.4, y + r * 0.8]];
		piece(flake, STONE_DEEP, () => {}, 0.6);
	}
	write('api-headstone-chips', finish(s, '0 0 24 24', [], out));
}
