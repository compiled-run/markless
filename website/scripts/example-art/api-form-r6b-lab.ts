// The mad scientist's lab for API routes "a form can post straight to an endpoint": the room, the sheet over the shape on the slab, the knife switches, the lever, what each switch lights, and the creature that sits up at /alive.
// Run from website/: node --experimental-strip-types scripts/example-art/api-form-r6b-lab.ts
import { PINK, YELLOW, arc, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { line, pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish } from './computed-chain-kit.ts';
import { part } from './storage-key2-browser.ts';

const WHITE = '#fbf8ef';
const SLATE = '#3e4a44';
const CHALK = '#ece8da';
const WOOD = '#d9a66c';
const SKY = '#b7c3d6';
const CLOUD = '#8f9bb0';
const COPPER = '#e3a978';
const METAL = '#c9d3d9';
const STEEL = '#9aa6b2';
const BRASS = '#ecc874';
const GLASS = '#e3f0f1';
const BRINE = '#cfe6c4';
const BRAIN = '#f0c3a6';
const SHEET = '#f4f0e4';
const SKIN = '#dccff2';
const PATCH = '#bfe3cf';
const GOWN = '#cfe0f1';
const BOOT = '#b48a64';
const SOCK = '#ffe9a6';

let s: Sheet = sheet(1);
let out = '';
let place = (p: P): P => p;
let scale = 1;

const at = (pts: P[]): P[] => pts.map(place);
const fill = (poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(at(poly), true)}"/>`);
const ink = (pts: P[], w = 1) => draw(s, at(pts), w * scale);
const ring = (pts: P[], w = 1.2) => loop(s, at(pts), w * scale);
const hatchIn = (poly: P[], angle = -0.9, gap = 1.8) => shade(s, at(poly), angle, gap * scale);
const spot = (x: number, y: number, r: number) => {
	const [cx, cy] = place([x, y]);
	s.ink += pathOf(ellipse(cx, cy, r * scale, r * scale * 1.1, 10), true);
};

/** One opaque piece in dark ink on its pastel: later pieces cover earlier ones. */
function piece(poly: P[], colour: string, extra: () => void = () => {}, w = 1.2) {
	out += part(s, () => {
		fill(poly, colour);
		ring(poly, w);
		extra();
	});
}

function marks(extra: () => void) {
	out += part(s, extra);
}

/** A chalk line in a fixed cream, the same in both themes. */
function chalk(pts: P[], w = 1) {
	out += `<path fill="${CHALK}" opacity=".9" d="${line(at(pts), { w: w * scale, seed: s.seed++, over: 1 })}"/>`;
}

/** A soft glow in a fixed colour, the same in both themes. */
function glow(poly: P[], colour: string, opacity: number, hole?: P[]) {
	const cut = hole ? pathOf(at(hole), true) : '';
	out += `<path fill="${colour}" fill-rule="evenodd" opacity="${opacity}" d="${pathOf(at(poly), true)}${cut}"/>`;
}

function moveTo(dx: number, dy: number, k = 1) {
	place = ([x, y]) => [x * k + dx, y * k + dy];
	scale = k;
}

function reset() {
	place = (p) => p;
	scale = 1;
}

function zigzag(a: P, b: P, kinks: number, sway: number, seed: number): P[] {
	const pts: P[] = [a];
	const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
	const len = Math.hypot(dx, dy);
	const [nx, ny] = [-dy / len, dx / len];
	for (let i = 1; i < kinks; i++) {
		const t = i / kinks;
		const side = (i % 2 ? 1 : -1) * sway * (0.6 + ((seed * (i + 3)) % 7) / 10);
		pts.push([a[0] + dx * t + nx * side, a[1] + dy * t + ny * side]);
	}
	pts.push(b);
	return pts;
}

/** A thin bolt as a filled polygon: wide at `a`, a point at `b`. */
function bolt(a: P, b: P, kinks: number, sway: number, width: number, seed: number): P[] {
	const spine = zigzag(a, b, kinks, sway, seed);
	const left: P[] = [];
	const right: P[] = [];
	spine.forEach(([x, y], i) => {
		const w = width * (1 - i / (spine.length - 1)) + 0.4;
		left.push([x - w, y]);
		right.push([x + w, y]);
	});
	return [...left, ...right.reverse()];
}

function star(x: number, y: number, r: number, points = 4): P[] {
	return Array.from({ length: points * 2 }, (_, i) => {
		const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
		const k = i % 2 ? r * 0.32 : r;
		return [x + Math.cos(a) * k, y + Math.sin(a) * k] as P;
	});
}

// The room: chalkboard, skylight, the shelf of jars, two coils, the slab, the floor, and the control panel with its switch bases, plates and the lever's slot.
const FLOOR = 188;
const COILS = [16, 184];
const SWITCH_X = [6, 42, 78, 114];

function chalkboard() {
	piece(roundRect(6, 6, 80, 64, 2), WOOD, () => {
		hatchIn([[74, 8], [79, 8], [79, 63], [74, 63]], -0.9, 1.8);
	}, 1.4);
	piece(box(10, 10, 76, 59), SLATE, () => {}, 1);
	// The chalk sums: a lump on a slab, a bolt, and a question.
	chalk([[16, 34], [44, 34]], 1.2);
	chalk([[18, 34], [20, 27], [26, 25], [31, 29], [36, 27], [41, 29], [43, 34]], 0.9);
	chalk([[20, 34], [20, 40]], 0.8);
	chalk([[40, 34], [40, 40]], 0.8);
	chalk([[48, 18], [44, 24], [49, 24], [45, 31]], 1);
	chalk([[52, 30], [58, 30]], 0.9);
	chalk([[55, 27], [55, 33]], 0.9);
	chalk([[62, 24], [64, 21], [68, 21], [69, 24], [66, 27], [66, 30]], 1);
	chalk([[66, 33], [66, 34]], 1.4);
	chalk([[16, 48], [24, 46], [30, 49], [38, 46], [44, 48]], 0.7);
	chalk([[48, 50], [56, 48], [66, 50]], 0.7);
	// A ledge and a stub of chalk.
	piece(box(12, 59, 74, 63), WOOD, () => {}, 1);
	piece(roundRect(58, 56.5, 66, 59.5, 1.2), WHITE, () => {}, 0.7);
}

function skylight() {
	const pane: P[] = [...arc(119, 28, 26, 26, 180, 360, 24), [145, 54], [93, 54]];
	piece(pane, SKY, () => {
		// Clouds and rain behind the glass.
		for (const [cx, cy, rx] of [[104, 22, 10], [116, 16, 12], [132, 22, 11], [124, 30, 13], [100, 33, 8]] as const) fill(ellipse(cx, cy, rx, rx * 0.55, 18), CLOUD);
		for (const [cx, cy, rx] of [[104, 22, 10], [116, 16, 12], [132, 22, 11], [124, 30, 13]] as const) ink(arc(cx, cy, rx, rx * 0.55, 180, 360, 10), 0.6);
		for (let i = 0; i < 12; i++) {
			const x = 97 + ((i * 37) % 46);
			const y = 36 + ((i * 13) % 15);
			ink([[x, y], [x - 2, y + 5]], 0.5);
		}
	}, 1.2);
	// The frame: bars and the arch.
	marks(() => {
		ink([[119, 2], [119, 54]], 1.4);
		ink([[93, 36], [145, 36]], 1.4);
		ink(arc(119, 28, 26, 26, 180, 360, 24), 2.2);
		ink([[93, 28], [93, 55]], 2.2);
		ink([[145, 28], [145, 55]], 2.2);
		ink([[90, 56], [148, 56]], 2.2);
		ink([[92, 58.5], [146, 58.5]], 0.8);
	});
}

function jar(cx: number, top: number, brain: boolean) {
	const body = roundRect(cx - 9, top + 4, cx + 9, top + 30, 4);
	piece(body, GLASS, () => {
		fill(roundRect(cx - 8.4, top + 11, cx + 8.4, top + 29.4, 3.6), BRINE);
		ink([[cx - 8.4, top + 11], [cx + 8.4, top + 11]], 0.6);
		ink([[cx - 6, top + 8], [cx - 6, top + 22]], 0.6);
	}, 1.1);
	if (brain) piece(ellipse(cx, top + 20, 6, 4.6, 20), BRAIN, () => brainFolds(cx, top + 20, 6), 0.9);
	piece(box(cx - 10, top, cx + 10, top + 5), STEEL, () => {}, 1);
	marks(() => {
		ink([[cx, top], [cx, top - 4]], 1.2);
		spot(cx, top - 4.5, 1.4);
	});
}

function brainFolds(cx: number, cy: number, r: number) {
	ink([[cx, cy - r * 0.75], [cx, cy + r * 0.7]], 0.6);
	for (const side of [-1, 1]) {
		ink([[cx + side * r * 0.2, cy - r * 0.4], [cx + side * r * 0.55, cy - r * 0.3], [cx + side * r * 0.4, cy]], 0.5);
		ink([[cx + side * r * 0.25, cy + r * 0.35], [cx + side * r * 0.65, cy + r * 0.2]], 0.5);
	}
}

function shelf() {
	draw(s, [[150, 62], [198, 62]], 1.4);
	draw(s, [[150, 65], [198, 65]], 1);
	for (const x of [156, 192]) draw(s, [[x, 65], [x, 71], [x + 4, 65]], 0.9);
	jar(162, 32, true);
	jar(186, 32, true);
}

function coil(cx: number) {
	piece(box(cx - 10, 176, cx + 10, FLOOR), STEEL, () => {
		hatchIn([[cx + 4, 177], [cx + 9, 177], [cx + 9, FLOOR - 1], [cx + 4, FLOOR - 1]], -0.9, 1.6);
	}, 1.2);
	piece(box(cx - 3, 100, cx + 3, 176), METAL, () => {}, 1);
	piece(roundRect(cx - 8, 108, cx + 8, 170, 2), COPPER, () => {
		for (let y = 112; y < 168; y += 3.5) ink(arc(cx, y, 8, 1.6, 0, 180, 8), 0.55);
		hatchIn([[cx + 3, 109], [cx + 7.5, 109], [cx + 7.5, 169], [cx + 3, 169]], -0.9, 1.5);
	}, 1.2);
	piece(ellipse(cx, 94, 10, 7, 28), METAL, () => {
		ink(arc(cx - 2, 92, 5, 3, 200, 300, 6), 0.8);
		hatchIn([[cx + 2, 96], [cx + 9, 93], [cx + 8, 99], [cx + 2, 100]], -0.9, 1.4);
	}, 1.3);
}

function slab() {
	const top = roundRect(32, 150, 168, 160, 1.5);
	const legs = [box(44, 160, 54, FLOOR), box(146, 160, 156, FLOOR)];
	loop(s, top, 1.6);
	shade(s, [[34, 156], [166, 156], [166, 159], [34, 159]], -0.3, 2);
	for (const leg of legs) {
		loop(s, leg, 1.4);
		shade(s, [[leg[1]![0] - 4, 161], [leg[1]![0] - 1, 161], [leg[1]![0] - 1, FLOOR - 1], [leg[1]![0] - 4, FLOOR - 1]], -0.9, 1.6);
	}
	draw(s, [[54, 176], [146, 176]], 1.1);
	return [top, ...legs];
}

function panel() {
	const board = roundRect(2, 194, 198, 308, 3);
	loop(s, board, 1.8);
	for (const [x, y] of [[7, 199], [193, 199], [7, 303], [193, 303]] as const) loop(s, ellipse(x, y, 1.6, 1.6, 10), 0.8);
	shade(s, [[4, 304], [196, 304], [196, 307], [4, 307]], -0.3, 2);
	for (const x0 of SWITCH_X) {
		piece(roundRect(x0 + 6, 204, x0 + 30, 272, 3), WHITE, () => {
			for (const [x, y] of [[x0 + 9, 207], [x0 + 27, 207], [x0 + 9, 269], [x0 + 27, 269]] as const) ring(ellipse(x, y, 1.1, 1.1, 8), 0.6);
			hatchIn([[x0 + 26, 206], [x0 + 29, 206], [x0 + 29, 270], [x0 + 26, 270]], -0.9, 1.5);
		}, 1.3);
		piece(roundRect(x0 + 1, 279, x0 + 35, 303, 2), BRASS, () => {
			for (const x of [x0 + 3.6, x0 + 32.4]) ring(ellipse(x, 281.6, 0.8, 0.8, 8), 0.5);
		}, 1.1);
		// The cable from each switch up into the room.
		draw(s, [[x0 + 18, 204], [x0 + 18, 196]], 1.2);
	}
	// The lever's mount: a steel plate with a slot.
	piece(roundRect(154, 200, 196, 302, 3), STEEL, () => {
		hatchIn([[190, 202], [195, 202], [195, 300], [190, 300]], -0.9, 1.6);
		for (const [x, y] of [[158, 204], [192, 204], [158, 298], [192, 298]] as const) ring(ellipse(x, y, 1.2, 1.2, 8), 0.6);
	}, 1.5);
	piece(roundRect(170.5, 206, 181.5, 294, 5), '#5b6470', () => {}, 1);
	piece(ellipse(176, 250, 8, 8, 24), METAL, () => spot(176, 250, 2), 1.2);
	return [board];
}

function room(): string {
	s = sheet(7101);
	out = '';
	draw(s, [[0, FLOOR], [200, FLOOR]], 1.3);
	shade(s, [[0, FLOOR], [200, FLOOR], [200, FLOOR + 3], [0, FLOOR + 3]], -0.3, 2.4);
	chalkboard();
	skylight();
	shelf();
	for (const x of COILS) coil(x);
	const paper = [...slab(), ...panel()];
	reset();
	return finish(s, '0 0 200 310', [box(0, 0, 200, 310), ...paper], out);
}

// The sheet over the shape on the slab: a head, the chest, the knees and two feet.
function sheetLump(): string {
	s = sheet(7201);
	out = '';
	const top: P[] = [[32, 151], [33, 138], [36, 128], [44, 119], [56, 114], [68, 113], [80, 117], [88, 124], [100, 122], [114, 120], [128, 122], [140, 127], [148, 126], [151, 123], ...arc(156.5, 120, 5.5, 7, 180, 360, 10), [162.5, 121], ...arc(167.5, 121, 5, 6, 180, 360, 10), [172, 126], [171, 138], [172, 151]];
	const drape: P[] = [...top, [172, 160], [160, 166], [140, 162], [120, 167], [100, 162], [80, 167], [60, 162], [40, 166], [30, 160]];
	piece(drape, SHEET, () => {
		// Folds where the sheet drops off the slab, and its shading.
		for (const x of [46, 74, 104, 132, 158]) ink([[x, 152], [x + 2, 162]], 0.6);
		ink([[84, 128], [90, 140], [94, 150]], 0.6);
		ink([[118, 124], [124, 138]], 0.6);
		ink([[150, 126], [148, 140]], 0.5);
		hatchIn([[34, 146], [168, 146], [168, 151], [34, 151]], -0.4, 2);
		hatchIn([[160, 112], [164, 112], [164, 124], [160, 124]], -0.9, 1.4);
		ink(arc(66, 120, 9, 5, 200, 340, 8), 0.5);
	}, 1.4);
	return finish(s, '0 0 200 310', [], out);
}

// What LIGHTNING lights: a bolt in the skylight, the coils' balls glowing, and an arc jumping between them over the sheet.
function lightning(): string {
	s = sheet(7301);
	out = '';
	glow(pathOfBolt(), YELLOW, 1);
	for (const cx of COILS) glow(ellipse(cx, 94, 16, 12, 24), YELLOW, 0.7, ellipse(cx, 94, 10.5, 7.5, 24));
	const arcs: [P, P, number][] = [[[26, 90], [100, 76], 7], [[100, 76], [174, 90], 7]];
	for (const [a, b, kinks] of arcs) glow(bolt(a, b, kinks, 5, 1.6, 3), YELLOW, 1);
	marks(() => {
		ink(pathOfBoltSpine(), 0.6);
		for (const [a, b, kinks] of arcs) ink(zigzag(a, b, kinks, 5, 3), 0.7);
		for (const cx of COILS)
			for (const angle of [200, 250, 290, 340]) {
				const rad = (angle * Math.PI) / 180;
				ink([[cx + Math.cos(rad) * 13, 94 + Math.sin(rad) * 9.5], [cx + Math.cos(rad) * 17, 94 + Math.sin(rad) * 12.5]], 0.9);
			}
	});
	return finish(s, '0 0 200 310', [], out);
}

function pathOfBolt(): P[] {
	return [[118, 4], [128, 4], [122, 18], [130, 18], [112, 46], [117, 26], [109, 26]];
}

function pathOfBoltSpine(): P[] {
	return [...pathOfBolt(), [118, 4]];
}

// A jar lit up: a halo and bubbles rising round the brain. 30 x 40, the jar's lid top at y 6.
function jarGlow(): string {
	s = sheet(7401);
	out = '';
	glow(roundRect(1, 2, 29, 40, 9), YELLOW, 0.75, roundRect(5.5, 5.5, 24.5, 36.5, 4));
	marks(() => {
		for (const [x, y, r] of [[9, 20, 1.4], [20, 17, 1.1], [12, 28, 1], [22, 26, 1.5], [16, 14, 0.9]] as const) ring(ellipse(x, y, r, r, 10), 0.6);
		for (const [x, y] of [[2, 10], [28, 10], [1, 34], [29, 34]] as const) {
			ink([[x, y], [x, y - 3]], 0.7);
		}
	});
	return finish(s, '0 0 30 42', [], out);
}

// GLITTER: sparkles over the sheet, in the room's coordinates from y 96.
function glitter(box0: [number, number, number, number], seed: number, count: number): string {
	s = sheet(seed);
	out = '';
	const [x0, y0, x1, y1] = box0;
	const colours = [YELLOW, PINK, '#9fd3f0', '#c9f0a8'];
	for (let i = 0; i < count; i++) {
		const x = x0 + ((i * 53 + seed) % (x1 - x0));
		const y = y0 + ((i * 29 + seed * 3) % (y1 - y0));
		const r = 2 + (i % 3);
		piece(star(x, y, r), colours[i % colours.length]!, () => {}, 0.5);
	}
	return finish(s, `${x0} ${y0} ${x1 - x0} ${y1 - y0}`, [], out);
}

// A knife switch's blade and handle, 36 x 90 from y 196: 0 thrown down (off), 1 home in its jaws with a spark (on).
function switches(): string {
	s = sheet(7501);
	out = '';
	for (let frame = 0; frame < 2; frame++) {
		moveTo(frame * 36, 0);
		const y0 = frame ? 12 : 46;
		const y1 = frame ? 46 : 74;
		const grip = frame ? roundRect(9, -1, 27, 13, 5) : roundRect(9, 72, 27, 86, 5);
		if (frame) for (const [a, b] of [[[13, 18], [2, 8]], [[23, 18], [34, 8]], [[12, 22], [1, 26]], [[24, 22], [35, 27]]] as [P, P][]) glow(bolt(a, b, 3, 1.8, 1, 5).map(place), YELLOW, 1);
		for (const x of [12, 21]) piece(box(x, y0, x + 3, y1), COPPER, () => {}, 1);
		piece(frame ? box(11, 11, 25, 16) : box(11, 70, 25, 75), STEEL, () => {}, 1);
		piece(grip, PINK, () => {
			const g = grip[0]![1];
			hatchIn([[21, g], [26, g + 2], [26, g + 12], [21, g + 12]], -0.9, 1.4);
			ink(arc(15, g + 5, 3, 2.5, 200, 290, 5), 0.7);
		}, 1.5);
		// The jaws the blades close into, and the hinge they turn on.
		for (const x of [10, 19.5]) piece(box(x, 17, x + 6.5, 27), COPPER, () => ink([[x + 3.25, 17.5], [x + 3.25, 26.5]], 1.2), 0.9);
		piece(box(10, 42, 26, 50), COPPER, () => spot(18, 46, 1.4), 1);
		if (frame)
			marks(() => {
				for (const [x, y] of [[2, 8], [34, 8], [1, 26], [35, 27]] as const) spot(x, y, 0.7);
			});
	}
	reset();
	return finish(s, '-1 -3 74 92', [], out);
}

// The lever: a steel arm from its hub and a big pink ball, 40 x 70, the hub at (20, 62).
function lever(): string {
	s = sheet(7601);
	out = '';
	piece([[17, 62], [16, 18], [24, 18], [23, 62]], METAL, () => {
		hatchIn([[21, 20], [23, 20], [22.6, 60], [21, 60]], -0.9, 1.4);
	}, 1.4);
	piece(box(13, 16, 27, 22), STEEL, () => {}, 1.1);
	piece(ellipse(20, 12, 13, 11.5, 30), PINK, () => {
		ink(arc(16, 8, 6, 4.5, 200, 290, 6), 0.9);
		hatchIn([[24, 6], [31, 10], [30, 18], [22, 22]], -0.9, 1.6);
	}, 1.6);
	return finish(s, '0 0 40 70', [], out);
}

// A clean patch of board, wiped for the endpoint's words: 66 x 49 over the board at (10, 10).
function boardWiped(): string {
	s = sheet(7701);
	out = '';
	piece(box(0, 0, 66, 49), SLATE, () => {}, 0.01);
	for (const [y, x0, x1] of [[8, 4, 30], [20, 36, 62], [40, 6, 40]] as const) out += `<path fill="${CHALK}" opacity=".06" d="${pathOf([[x0, y], [x1, y - 2], [x1, y + 5], [x0, y + 7]], true)}"/>`;
	return finish(s, '0 0 66 49', [], out);
}

// The creature upright, in a 64 x 96 box whose bottom middle sits on the slab: patchwork lilac, a gown, a glass dome on its head, one arm down on the slab.
function torso(): string {
	s = sheet(7801);
	out = '';
	// The arm resting down its right side (our left), hand on the slab.
	piece([[14, 52], [8, 72], [6, 88], [12, 88], [14, 72], [20, 58]], SKIN, () => {
		ink([[8, 70], [13, 71]], 0.6);
		for (const x of [8, 10]) ink([[x, 69], [x + 0.6, 72.5]], 0.5);
	}, 1.2);
	piece(ellipse(9, 90, 5, 3.6, 16), SKIN, () => {
		for (const x of [6.5, 9, 11.5]) ink([[x, 91], [x, 93.4]], 0.5);
	}, 1);
	// The gown.
	piece([[12, 96], [14, 62], [18, 50], [32, 46], [46, 50], [50, 62], [52, 96]], GOWN, () => {
		for (const [x, y] of [[22, 60], [38, 58], [28, 72], [44, 74], [20, 84], [34, 88]] as const) ring(ellipse(x, y, 1.4, 1.4, 8), 0.6);
		ink([[32, 48], [32, 56]], 0.6);
		hatchIn([[42, 52], [49, 62], [51, 95], [43, 95]], -0.9, 1.7);
	}, 1.4);
	// Neck with a stitched seam.
	piece([[27, 38], [37, 38], [38, 49], [26, 49]], SKIN, () => {
		ink([[26.5, 44], [37.5, 44]], 0.7);
		for (const x of [28.5, 31, 33.5, 36]) ink([[x, 42.4], [x, 45.6]], 0.6);
	}, 1.1);
	// The head: lilac with a mint patch and stitches, mismatched ears.
	piece(ellipse(16, 30, 4, 6, 14), SKIN, () => ink(arc(16, 30, 2, 3.5, 100, 260, 6), 0.6), 1);
	piece(ellipse(49, 28, 7, 9, 18), SKIN, () => ink(arc(49, 28, 4, 6, -80, 80, 6), 0.6), 1.1);
	const head = ellipse(32, 28, 17, 15, 36);
	piece(head, SKIN, () => {
		fill([[34, 30], [46, 26], [48, 36], [38, 40]], PATCH);
		ring([[34, 30], [46, 26], [48, 36], [38, 40]], 0.6);
		for (const [a, b] of [[[34, 30], [46, 26]], [[38, 40], [34, 30]]] as [P, P][])
			for (let t = 0.2; t < 1; t += 0.3) {
				const x = a[0] + (b[0] - a[0]) * t;
				const y = a[1] + (b[1] - a[1]) * t;
				ink([[x - 1, y - 1.2], [x + 1, y + 1.2]], 0.5);
			}
		hatchIn([[43, 20], [48, 26], [48, 33], [45, 38]], -0.9, 2.2);
	}, 1.5);
	// Eyes wide awake, one bigger; a grin with one tooth.
	marks(() => {
		ring(ellipse(25, 27, 5, 5.4, 18), 1);
		spot(26, 27.5, 1.8);
		ring(ellipse(38, 28, 3.2, 3.4, 14), 0.9);
		spot(38.4, 28.4, 1.2);
		ink([[21, 20], [25, 19], [29, 20.5]], 1);
		ink([[35, 23], [38, 22], [41, 23.5]], 1);
		ink([[31, 30], [30, 34], [32.5, 34.5]], 0.8);
		ink(arc(31, 35, 8, 4.5, 15, 165, 10), 1.2);
		ink([[23.5, 36.4], [38.5, 36.4]], 0.6);
	});
	piece(box(29, 36.6, 32.4, 39.6), WHITE, () => {}, 0.6);
	// The brass ring and the glass dome where its brains go.
	piece(arc(32, 17, 16, 16, 180, 360, 28), GLASS, () => {
		ink(arc(26, 12, 8, 8, 200, 250, 6), 1);
	}, 1.2);
	piece(roundRect(14, 15, 50, 19.5, 1.5), STEEL, () => {
		for (const x of [18, 26, 34, 42, 48]) spot(x, 17.2, 0.6);
	}, 1.1);
	return finish(s, '0 0 64 96', [], out);
}

// The waving arm, raised, 28 x 42 with the shoulder at (6, 38).
function arm(): string {
	s = sheet(7901);
	out = '';
	piece([[2, 40], [10, 40], [16, 24], [20, 12], [14, 10], [8, 22]], SKIN, () => {
		ink([[11, 27], [16, 29]], 0.6);
		for (const x of [12, 14.5]) ink([[x, 25.5], [x + 0.6, 29.5]], 0.5);
	}, 1.2);
	piece([[12, 12], [10, 4], [12, 3], [14, 8], [15, 1], [17, 1], [17, 7], [19, 2], [21, 3], [20, 9], [23, 6], [24, 8], [21, 14]], SKIN, () => {}, 1);
	return finish(s, '0 0 28 42', [], out);
}

// Its legs along the slab, in the room's coordinates: striped socks, one big boot, one fluffy slipper.
function legs(): string {
	s = sheet(8001);
	out = '';
	piece([[124, 131], [148, 133], [148, 148], [124, 150]], GOWN, () => {
		hatchIn([[126, 144], [146, 144], [146, 148], [126, 149]], -0.4, 1.8);
	}, 1.3);
	for (const [y0, y1] of [[132, 140.5], [140.5, 149.5]] as const)
		piece([[144, y0], [158, y0], [158, y1], [144, y1]], SOCK, () => {
			for (const x of [148.5, 153]) ink([[x, y0 + 0.4], [x, y1 - 0.4]], 1.4);
		}, 1.1);
	// The boot, toe up, and the slipper.
	piece([[156, 141], [157, 124], [161, 118], [168, 118], [170, 126], [169, 150], [156, 150]], BOOT, () => {
		for (const y of [128, 134]) ink([[159, y], [167, y]], 0.7);
		hatchIn([[165, 120], [169.5, 126], [168.5, 149], [165, 149]], -0.9, 1.6);
	}, 1.4);
	piece(ellipse(163, 133, 6.5, 8, 20), WHITE, () => {
		for (const [x, y] of [[159, 129], [165, 130], [161, 137], [166, 138]] as const) ink([[x, y], [x + 1.5, y - 1.5]], 0.6);
	}, 1.1);
	return finish(s, '0 0 200 310', [], out);
}

// A brain for the dome, 16 x 13.
function brain(): string {
	s = sheet(8101);
	out = '';
	piece(ellipse(8, 7, 7, 5.6, 22), BRAIN, () => brainFolds(8, 7, 7), 1);
	return finish(s, '0 0 16 14', [], out);
}

// The moth that flies out of an empty dome, 14 x 10.
function moth(): string {
	s = sheet(8201);
	out = '';
	piece([[7, 5], [1, 1], [0, 7], [6, 7]], '#e6dcc4', () => {}, 0.8);
	piece([[7, 5], [13, 1], [14, 7], [8, 7]], '#e6dcc4', () => {}, 0.8);
	marks(() => {
		ink([[7, 3], [7, 9]], 1.4);
		ink([[7, 3], [5, 0]], 0.5);
		ink([[7, 3], [9, 0]], 0.5);
	});
	return finish(s, '0 0 14 10', [], out);
}

// LIGHTNING on the creature: sparks crackling round the dome's ring, in the torso's 64 x 96 box.
function crackle(): string {
	s = sheet(8301);
	out = '';
	for (const [a, b] of [[[15, 17], [2, 12]], [[49, 17], [62, 12]]] as [P, P][]) glow(bolt(a, b, 3, 1.8, 1.2, 4), YELLOW, 1);
	marks(() => {
		for (const [a, b] of [[[15, 17], [2, 12]], [[49, 17], [62, 12]]] as [P, P][]) ink(zigzag(a, b, 3, 1.8, 4), 0.5);
	});
	return finish(s, '0 0 64 96', [], out);
}

// A jar whose brain has gone into the creature, in the room's coordinates.
function emptyJar(): string {
	s = sheet(8401);
	out = '';
	jar(162, 32, false);
	return finish(s, '151 26 22 37', [], out);
}

write('madlab-room', room());
write('madlab-jar-empty', emptyJar());
write('madlab-sheet', sheetLump());
write('madlab-lightning', lightning());
write('madlab-jar-glow', jarGlow());
write('madlab-glitter', glitter([30, 100, 172, 160], 7, 18));
write('madlab-switch', switches());
write('madlab-lever', lever());
write('madlab-board', boardWiped());
write('madlab-torso', torso());
write('madlab-arm', arm());
write('madlab-legs', legs());
write('madlab-brain', brain());
write('madlab-moth', moth());
write('madlab-crackle', crackle());
write('madlab-sparkle', glitter([0, 0, 64, 96], 11, 14));
