// Small ink drawings for the language keyword cards, in the glossary sketches' hand, and the mask sheet each one is served as.
import { hatch, line, outline, type P, stroke, wash } from '../figures/ink/ink.ts';
import { IDEAS, type Keyword, type Term, TERM_IDEAS } from './card-ink-picks.ts';
import { box, HEIGHT, ring, type Sketch, WIDTH, wavy } from './term-ink.ts';

export { HEIGHT, WIDTH };

const rad = (deg: number) => (deg * Math.PI) / 180;
const place = (pts: readonly P[], dx: number, dy: number, k = 1, flip = false): P[] => pts.map(([x, y]) => [dx + (flip ? -x : x) * k, dy + y * k]);
const ellipse = (cx: number, cy: number, rx: number, ry: number, turn = 0, steps = 28): P[] =>
	Array.from({ length: steps }, (_, i) => {
		const a = (i / steps) * Math.PI * 2;
		const [x, y] = [Math.cos(a) * rx, Math.sin(a) * ry];
		return [cx + x * Math.cos(rad(turn)) - y * Math.sin(rad(turn)), cy + x * Math.sin(rad(turn)) + y * Math.cos(rad(turn))] as P;
	});
const poly = (pts: readonly P[]) => 'M' + pts.map(([x, y]) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`).join('L') + 'Z';

/** One drawing built up pass by pass, each mark with its own fixed seed. */
class Pad {
	#seed: number;
	#ink = '';
	#fine = '';
	#hatch = '';
	#pink = '';
	#cover = '';

	constructor(seed: number) {
		this.#seed = seed * 100;
	}

	#next() {
		return ++this.#seed;
	}

	shape(pts: P[], w = 1.4, heavy = 0.6) {
		this.#ink += outline(pts, { w, heavy, seed: this.#next() });
		return this;
	}

	line(pts: P[], w = 1, over = 0.3) {
		this.#ink += line(pts, { w, seed: this.#next(), over });
		return this;
	}

	thin(pts: P[], w = 0.6, over = 0.2) {
		this.#fine += line(pts, { w, seed: this.#next(), over });
		return this;
	}

	dot(at: P, r = 1.2) {
		this.#ink += stroke([[at[0] - r * 0.45, at[1]], [at[0] + r * 0.45, at[1] + 0.15]], { w: r * 1.7, seed: this.#next(), over: 0, wobble: 0.1 });
		return this;
	}

	tone(area: P[], angle = -0.6, gap = 1.9, skip = 0.08) {
		this.#hatch += hatch(area, angle, gap, this.#next(), { cluster: 3, skip, trim: 0.12 });
		return this;
	}

	/** The darkest places: two passes at different angles, never a solid fill. */
	shade(area: P[], angle = -0.6, gap = 1.5) {
		this.tone(area, angle, gap, 0.05);
		this.tone(area, angle + 1.1, gap * 1.2, 0.15);
		return this;
	}

	wash(area: P[], grow = 1.2, rough = 1.8) {
		this.#pink += wash(area, this.#next(), grow, rough);
		return this;
	}

	/** Paper over the washes and hatching drawn so far, for a shape in front of them. */
	hide(area: P[]) {
		this.#cover += poly(area);
		return this;
	}

	arrow(pts: P[], w = 0.9, barb = 5) {
		const end = pts.at(-1)!;
		const from = pts.at(-2)!;
		const back = Math.atan2(from[1] - end[1], from[0] - end[0]);
		const tip = (turn: number): P => [end[0] + Math.cos(back + turn) * barb, end[1] + Math.sin(back + turn) * barb];
		this.line(pts, w, 0.2);
		this.line([tip(0.5), end, tip(-0.5)], w, 0.1);
		return this;
	}

	done(): Sketch {
		return { paper: '', cover: this.#cover, pink: this.#pink, hatch: this.#hatch, ink: this.#ink, fine: this.#fine, labels: [] };
	}
}

/** Short quick strokes trailing behind something moving left to right. */
function speed(pad: Pad, x: number, ys: number[], length: number) {
	ys.forEach((y, i) => pad.thin([[x - length + (i % 2) * 4, y], [x - (i % 2) * 3, y - 0.4]], 0.7));
}

/** A loop arrow, the try-again mark: most of a circle and a barb at its end. */
function loop(pad: Pad, cx: number, cy: number, r: number, w = 1.2) {
	const arc = ring(cx, cy, r, rad(-60), rad(230), 22);
	pad.line(arc, w, 0.2);
	const end = arc.at(-1)!;
	const a = rad(230);
	const along: P = [-Math.sin(a), Math.cos(a)];
	const out: P = [Math.cos(a), Math.sin(a)];
	const barb = r * 0.55;
	pad.line(
		[
			[end[0] - along[0] * barb * 0.2 + out[0] * barb * 0.7, end[1] - along[1] * barb * 0.2 + out[1] * barb * 0.7],
			[end[0] + along[0] * barb * 0.5, end[1] + along[1] * barb * 0.5],
			[end[0] - along[0] * barb * 0.2 - out[0] * barb * 0.7, end[1] - along[1] * barb * 0.2 - out[1] * barb * 0.7],
		],
		w,
		0.1,
	);
}

// ---------------------------------------------------------------------------
// Rex, the dog from the Async page's opener: running for the stick, back with it, lost.

const RUNNING: P[] = [
	[44, -17], [40, -20.5], [34, -21.5], [30, -25], [25, -28], [19, -27], [15, -22], [11, -15],
	[4, -12], [-8, -11], [-18, -12], [-24, -10], [-28, -8], [-30, -2], [-38, 4], [-46, 8.5], [-49, 10], [-48, 13],
	[-44, 12.5], [-34, 9], [-24, 6], [-14, 6.5], [-2, 5.5], [6, 4.5], [16, 6], [28, 10], [38, 12],
	[41, 12], [40, 9], [30, 5], [21, 0], [22, -5], [26, -10], [33, -13], [40, -13], [44, -15],
];

const SITTING: P[] = [
	[37, -50], [32, -54], [23, -55.5], [18, -59.5], [12, -63], [5, -62], [1, -57], [-1, -48],
	[-6, -38], [-13, -28], [-19, -17], [-22, -8], [-21, -2], [-16, 0], [-3, 0], [3, -1], [4, -6],
	[8, -2], [9, 0], [17, 0], [16, -3], [14, -14], [14.5, -25], [16, -32], [19, -39], [24, -44], [31, -46], [36, -47.5],
];

interface Dog {
	readonly at: P;
	readonly k: number;
	readonly flip?: boolean;
}

function runner(pad: Pad, { at, k, flip = false }: Dog) {
	const p = (pts: P[]) => place(pts, at[0], at[1], k, flip);
	pad.tone(p([[-26, 1], [14, 1], [16, 6], [-2, 5.5], [-24, 6]]), -0.7, 1.7);
	pad.shape(p(RUNNING), 1.4, 0.7);
	pad.line(p([[22, -26], [14, -29], [9, -27], [12, -23], [18, -21]]), 1.1);
	pad.tone(p([[21, -25.5], [14, -28.5], [10, -26.5], [13, -23.5], [18, -21.5]]), 0.4, 1.4);
	pad.dot(p([[29, -22]])[0]!, 1.3);
	pad.dot(p([[44, -17]])[0]!, 1.6);
	pad.line(p([[12, -14], [17, -7.5]]), 1.6);
	pad.thin(p([[14, 5], [24, 11], [31, 14]]), 0.9);
	pad.thin(p([[-24, 6.5], [-36, 11], [-41, 14]]), 0.9);
}

function sitter(pad: Pad, { at, k, flip = false }: Dog) {
	const p = (pts: P[]) => place(pts, at[0], at[1], k, flip);
	pad.tone(p([[-20, -16], [-6, -24], [2, -6], [-3, -0.5], [-16, -0.5], [-21, -6]]), -0.4, 1.8);
	pad.shape(p(SITTING), 1.4, 0.7);
	pad.line(p([[8, -61], [2, -58], [-1, -47], [3, -44], [7, -52]]), 1.1);
	pad.tone(p([[7.5, -60], [2.5, -57.5], [0, -47.5], [3, -45], [6.5, -52]]), 0.4, 1.4);
	pad.dot(p([[17, -56]])[0]!, 1.3);
	pad.dot(p([[37, -50]])[0]!, 1.7);
	pad.line(p([[1, -48], [11.5, -42]]), 1.6);
	pad.thin(p([[-4, -14], [-2, -8], [3, -5]]), 0.8);
}

/** Rex at full stretch, the stick still lying far off at the field's end. */
function pendingRex(): Sketch {
	const pad = new Pad(11);
	pad.thin(wavy(8, 192, 112, 0.6), 0.7);
	runner(pad, { at: [78, 82], k: 1.25 });
	speed(pad, 18, [68, 76, 84], 12);
	pad.thin([[30, 103], [26, 101], [22, 103], [19, 101.5]], 0.7);
	pad.thin([[40, 107], [35, 104.5], [31, 106.5]], 0.6);
	const stick: P[] = [[160, 108], [189, 104], [190, 107], [161, 111]];
	pad.shape(stick, 1.1, 0.4).thin([[176, 106], [180, 101]], 0.7);
	pad.tone(stick, 0.2, 1.6);
	return pad.done();
}

/** Rex sitting up, the stick in his mouth and his tail going. */
function tryRex(): Sketch {
	const pad = new Pad(12);
	pad.thin(wavy(30, 170, 116, 0.5), 0.7);
	sitter(pad, { at: [98, 115], k: 1.45 });
	const stick: P[] = [[112, 47], [176, 40], [177, 45], [113, 52]];
	pad.wash(stick, 1.6, 1.6);
	pad.shape(stick, 1.2, 0.5).thin([[164, 41.5], [170, 34]], 0.8);
	pad.line(place([[-22, -6], [-30, -8], [-37, -14], [-40, -22]], 98, 115, 1.45), 1.2);
	pad.thin([[30, 82], [36, 79]], 0.7).thin([[28, 92], [35, 91]], 0.7).thin([[33, 72], [37, 75]], 0.7);
	return pad.done();
}

/** Rex sat at a fork in the path with no stick, his own tracks going round in a loop behind him. */
function catchRex(): Sketch {
	const pad = new Pad(13);
	pad.thin(wavy(8, 192, 116, 0.5), 0.7);
	sitter(pad, { at: [134, 115], k: 1.35, flip: true });
	pad.line(place([[-22, -4], [-28, -2], [-34, -1]], 134, 115, 1.35, true), 1.2);
	const prints = ring(56, 84, 26, rad(-20), rad(300), 9);
	prints.forEach(([x, y], i) => {
		pad.dot([x, y], 1.6);
		pad.dot([x - 2.4, y - 2.6 + (i % 2)], 0.8).dot([x + 0.2, y - 3.6], 0.8).dot([x + 2.6, y - 2.4], 0.8);
	});
	pad.line([[158, 26], [162, 20], [169, 18.5], [174, 22], [173, 28], [167, 32], [166, 38]], 1.6, 0.2).dot([166, 45], 1.7);
	return pad.done();
}

// ---------------------------------------------------------------------------
// A parcel: on the van, on the doorstep, dropped.

function parcelBox(pad: Pad, x: number, y: number, w: number, h: number, pink: boolean) {
	const front: P[] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
	const top: P[] = [[x, y], [x + w * 0.28, y - h * 0.32], [x + w * 1.28, y - h * 0.32], [x + w, y]];
	const side: P[] = [[x + w, y], [x + w * 1.28, y - h * 0.32], [x + w * 1.28, y + h * 0.68], [x + w, y + h]];
	if (pink) pad.wash([...front, ...top.slice(1, 3)], 1.4, 1.8);
	pad.tone(side, -0.9, 1.6);
	pad.shape(front, 1.3, 0.6).line(top.slice(0, 3).concat([top[3]!]), 1.1).line(side.slice(1, 4), 1.2);
	pad.thin([[x + w * 0.5, y], [x + w * 0.5, y + h]], 0.9).thin([[x + w * 0.64, y - h * 0.32], [x + w * 0.5, y]], 0.8);
}

/** A delivery van halfway along the dotted road to the house, a parcel painted on its side. */
function pendingParcel(): Sketch {
	const pad = new Pad(21);
	const road = Array.from({ length: 16 }, (_, i) => 10 + i * 9.5);
	road.forEach((x) => pad.thin([[x, 108 + Math.sin(x / 30)], [x + 4.5, 108 + Math.sin(x / 30)]], 0.9));
	pad.shape([[148, 108], [148, 70], [168, 54], [188, 70], [188, 108]], 1.4, 0.7);
	pad.shape(box(162, 86, 174, 108, 1.5), 1);
	pad.shape(box(152, 76, 160, 84, 1), 0.8);
	pad.tone([[168, 54], [188, 70], [188, 108], [178, 108], [178, 66]], -0.9, 2);
	const van: P[] = [[34, 98], [34, 62], [92, 62], [94, 64], [94, 74], [110, 76], [120, 86], [120, 98]];
	pad.tone([[34, 92], [120, 92], [120, 98], [34, 98]], -0.5, 1.6);
	pad.shape(van, 1.5, 0.8);
	pad.line([[96, 76], [96, 90]], 0.9).line([[97, 77], [108, 78], [115, 86], [97, 86]], 1);
	for (const cx of [50, 104]) {
		pad.hide(ring(cx, 99, 8.5).slice(0, -1));
		pad.shape(ring(cx, 99, 8).slice(0, -1), 1.4, 0.8).shape(ring(cx, 99, 2.8).slice(0, -1), 0.8, 0);
	}
	parcelBox(pad, 50, 72, 24, 14, false);
	speed(pad, 28, [70, 78, 86], 14);
	return pad.done();
}

/** The parcel waiting on the mat outside a front door. */
function tryParcel(): Sketch {
	const pad = new Pad(22);
	pad.shape([[56, 118], [56, 14], [128, 14], [128, 118]], 1.5, 0.7);
	pad.shape(box(64, 22, 120, 118, 2), 1.2);
	pad.tone([[64, 22], [120, 22], [120, 30], [64, 30]], -0.5, 1.6);
	pad.shape(box(72, 36, 112, 62, 2), 0.9).shape(box(72, 72, 112, 106, 2), 0.9);
	pad.dot([114, 72], 1.8);
	pad.thin(wavy(10, 192, 118, 0.4), 0.8);
	pad.shape([[66, 118], [124, 118], [132, 124], [58, 124]], 1, 0.3);
	pad.tone([[66, 118.5], [124, 118.5], [131, 123.5], [59, 123.5]], -1.2, 2.4);
	pad.hide([[118, 82], [178, 82], [190, 72], [190, 116], [178, 118], [118, 118]]);
	parcelBox(pad, 128, 86, 46, 31, true);
	return pad.done();
}

/** The parcel dropped on its corner, its lid burst open and the contents out on the floor, and a pink try-again loop. */
function catchParcel(): Sketch {
	const pad = new Pad(23);
	pad.thin(wavy(8, 192, 112, 0.5), 0.7);
	const turn = (pts: P[]): P[] => pts.map(([x, y]) => {
		const [c, n] = [Math.cos(rad(-18)), Math.sin(rad(-18))];
		const [dx, dy] = [x - 70, y - 112];
		return [70 + dx * c - dy * n, 112 + dx * n + dy * c];
	});
	const front = turn([[40, 112], [86, 112], [88, 96], [84, 78], [40, 80]]);
	const side = turn([[86, 112], [98, 102], [98, 70], [84, 78], [88, 96]]);
	pad.tone(side, -0.9, 1.6);
	pad.shape(front, 1.4, 0.7).shape(side, 1.2, 0.4);
	pad.line(turn([[40, 80], [30, 62], [70, 60], [84, 78]]), 1.1).line(turn([[84, 78], [92, 56], [98, 70]]), 1.1);
	pad.thin(turn([[63, 112], [63, 80]]), 0.9).thin(turn([[84, 92], [80, 96], [86, 99]]), 0.8);
	pad.shape(ellipse(112, 108, 7, 3.5, -10, 14), 0.9, 0).shape(ellipse(126, 106, 4.5, 4.5, 0, 12), 0.9, 0).shape(box(102, 98, 110, 104, 1), 0.8, 0);
	pad.thin([[70, 44], [74, 38]], 0.8).thin([[82, 46], [88, 41]], 0.8).thin([[60, 46], [58, 39]], 0.8);
	pad.wash(ring(162, 58, 20, 0, Math.PI * 2, 24).slice(0, -1), 1, 1.4);
	pad.shape(ring(162, 58, 20, 0, Math.PI * 2, 30).slice(0, -1), 1.4, 0.7);
	loop(pad, 162, 58, 10, 1.5);
	return pad.done();
}

// ---------------------------------------------------------------------------
// A page card: its grey placeholders and a spinner, filled in, torn.

function card(pad: Pad) {
	const frame = box(30, 10, 170, 118, 6);
	pad.shape(frame, 1.5, 0.7);
	pad.thin([[30, 24], [170, 24]], 0.8);
	for (const x of [40, 47, 54]) pad.shape(ring(x, 17, 2, 0, Math.PI * 2, 10).slice(0, -1), 0.7, 0);
}

/** A page still loading: grey placeholders where the photo, heading and text will go, and a spinner over them. */
function pendingPage(): Sketch {
	const pad = new Pad(31);
	card(pad);
	const bars: P[][] = [box(42, 34, 158, 66, 3), box(42, 74, 120, 82, 3), box(42, 88, 152, 95, 3), box(42, 100, 134, 107, 3)];
	bars.forEach((bar, i) => pad.tone(bar, -0.8, i === 0 ? 2.6 : 2, 0.25));
	bars.forEach((bar) => pad.thin(bar.concat([bar[0]!]), 0.5));
	pad.hide(circle(100, 50, 17, 22));
	pad.thin(ring(100, 50, 11, 0, Math.PI * 2, 28), 1);
	pad.line(ring(100, 50, 11, rad(-90), rad(10), 12), 3.2, 0.1);
	pad.thin(ring(100, 50, 15.5, rad(-80), rad(-20), 6), 0.7).thin(ring(100, 50, 15.5, rad(-5), rad(20), 4), 0.6);
	return pad.done();
}

/** The same page loaded: a photo of hills under a sun, a heading and two lines of text where the placeholders were. */
function tryPage(): Sketch {
	const pad = new Pad(32);
	card(pad);
	const photo = box(42, 34, 158, 66, 3);
	pad.wash(photo, 0.8, 1.2);
	pad.shape(photo, 1.2, 0.5);
	pad.line([[43, 62], [62, 46], [76, 56], [96, 40], [120, 58], [134, 50], [157, 62]], 1.1);
	pad.tone([[43, 63], [62, 47], [76, 57], [96, 41], [120, 59], [134, 51], [157, 63], [157, 65], [43, 65]], -0.4, 1.7);
	pad.shape(circle(138, 43, 5, 14), 1, 0);
	pad.line(wavy(42, 120, 78, 0.5), 2.8);
	pad.line(wavy(42, 152, 91.5, 0.6), 1).line(wavy(42, 134, 103.5, 0.6), 1);
	return pad.done();
}

/** The same page failed: a warning sign where the content should be, and a pink try-again button under it. */
function catchPage(): Sketch {
	const pad = new Pad(33);
	card(pad);
	const sign: P[] = [[100, 32], [124, 72], [76, 72]];
	pad.shape(sign, 1.7, 0.8);
	pad.line([[100, 44], [100, 59]], 2.6, 0.1).dot([100, 65.5], 1.8);
	const button = box(66, 84, 134, 108, 12);
	pad.wash(button, 1.2, 1.6);
	pad.shape(button, 1.5, 0.8);
	loop(pad, 100, 96, 6.5, 1.5);
	return pad.done();
}

// ---------------------------------------------------------------------------
// A toaster: lever down, toast up, toast burnt.

function slice(top: number, bottom: number, x0: number, x1: number, tilt = 0): P[] {
	const mid = (x0 + x1) / 2;
	const w = x1 - x0;
	const pts: P[] = [
		[x0 + 1, bottom], [x0, top + 10], [x0 - 1.5, top + 5], [x0 + w * 0.12, top + 0.5], [mid - w * 0.12, top - 1], [mid, top + 1.5],
		[mid + w * 0.14, top - 1], [x1 - w * 0.1, top + 0.5], [x1 + 1.5, top + 5], [x1, top + 10], [x1 - 1, bottom],
	];
	const c = Math.cos(rad(tilt));
	const s = Math.sin(rad(tilt));
	return pts.map(([x, y]) => [mid + (x - mid) * c - (y - bottom) * s, bottom + (x - mid) * s + (y - bottom) * c]);
}

function toaster(pad: Pad, lever: 'up' | 'down') {
	const body = box(46, 56, 154, 112, 14);
	pad.tone([[60, 104], [140, 104], [146, 112], [54, 112]], -0.5, 1.6);
	pad.tone([[146, 62], [154, 70], [154, 104], [146, 110]], -1.2, 1.6);
	pad.shape(body, 1.6, 0.9);
	pad.line([[64, 57], [96, 57]], 2.2).line([[104, 57], [136, 57]], 2.2);
	pad.shape([[52, 112], [60, 112], [59, 116], [53, 116]], 0.9, 0).shape([[140, 112], [148, 112], [147, 116], [141, 116]], 0.9, 0);
	pad.thin([[60, 68], [60, 100]], 0.6).thin([[64, 66], [64, 78]], 0.5);
	pad.shape(ring(100, 92, 5, 0, Math.PI * 2, 14).slice(0, -1), 0.9, 0).line([[100, 92], [102.5, 88.5]], 0.8);
	pad.line([[156, 66], [156, 102]], 0.8);
	const y = lever === 'up' ? 68 : 98;
	pad.shape(box(155, y - 3.5, 170, y + 3.5, 3), 1.2, 0.4);
}

/** The lever pressed down, the toast hidden in the slots and heat rising out of them. */
function pendingToast(): Sketch {
	const pad = new Pad(41);
	pad.shape(slice(44, 57, 68, 92), 1, 0.2).shape(slice(44, 57, 108, 132), 1, 0.2);
	pad.hide(box(46, 57.5, 154, 112, 12));
	toaster(pad, 'down');
	for (const x of [74, 86, 114, 126]) pad.thin([[x, 42], [x - 2.5, 36], [x + 1.5, 30], [x - 1.5, 23]], 0.8);
	return pad.done();
}

/** Toast popped up out of the toaster, the lever back at the top. */
function tryToast(): Sketch {
	const pad = new Pad(42);
	const left = slice(12, 57, 66, 94, -6);
	const right = slice(18, 57, 106, 134, 5);
	pad.wash(left, 0.8, 1.2).wash(right, 0.8, 1.2);
	pad.hide(box(46, 57.5, 154, 112, 12));
	pad.shape(left, 1.3, 0.5).shape(right, 1.3, 0.5);
	pad.thin(slice(16, 55, 70, 90, -6), 0.6).thin(slice(22, 55, 110, 130, 5), 0.6);
	toaster(pad, 'up');
	pad.thin([[56, 18], [50, 12]], 0.8).thin([[58, 30], [50, 28]], 0.8).thin([[144, 22], [150, 16]], 0.8).thin([[142, 34], [150, 33]], 0.8);
	return pad.done();
}

/** Toast up but burnt black, cross-hatched, with smoke curling off it. */
function catchToast(): Sketch {
	const pad = new Pad(43);
	const left = slice(26, 57, 66, 94, -3);
	const right = slice(30, 57, 106, 134, 4);
	pad.shade(left, -0.6, 1.3).shade(right, 0.5, 1.3);
	pad.hide(box(46, 57.5, 154, 112, 12));
	pad.shape(left, 1.3, 0.6).shape(right, 1.3, 0.6);
	toaster(pad, 'up');
	const curl = (x: number, y: number, k: number) => pad.thin(place([[0, 0], [-4, -5], [1, -10], [6, -14], [2, -20], [-3, -23]], x, y, k), 0.85);
	curl(78, 22, 1);
	curl(90, 18, 0.8);
	curl(118, 25, 1.05);
	curl(130, 20, 0.75);
	return pad.done();
}

// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// The other keywords, two candidates each.

const circle = (cx: number, cy: number, r: number, steps = 24) => ring(cx, cy, r, 0, Math.PI * 2, steps).slice(0, -1);

/** A desk lamp; lit, its light falls as a pink cone and its switch is up. */
function lamp(pad: Pad, x: number, lit: boolean) {
	const shade: P[] = [[x - 18, 52], [x - 6, 22], [x + 10, 22], [x + 22, 52]];
	if (lit) pad.wash([[x - 16, 56], [x + 20, 56], [x + 46, 112], [x - 42, 112]], 1, 2);
	pad.tone([[x + 4, 24], [x + 10, 22], [x + 22, 52], [x + 12, 52]], -1, 1.6);
	pad.shape(shade, 1.5, 0.8);
	pad.line([[x + 2, 22], [x + 2, 14], [x - 10, 4]], 1.2);
	pad.line([[x + 2, 52], [x + 2, 104]], 1.6).shape(box(x - 20, 104, x + 24, 114, 4), 1.4, 0.7);
	pad.shape(box(x + 30, 96, x + 44, 114, 3), 1.1, 0.4);
	pad.shape(box(x + 34, lit ? 99 : 105, x + 40, lit ? 105 : 111, 1.5), 1, 0.2);
	pad.thin([[x + 24, 110], [x + 30, 108]], 0.7);
}

/** The lamp switched off, and a candle lit beside it instead. */
function elseLamp(): Sketch {
	const pad = new Pad(52);
	pad.thin(wavy(20, 180, 114, 0.4), 0.7);
	lamp(pad, 74, false);
	const flame: P[] = [[160, 70], [156, 78], [157, 84], [160, 86], [163, 84], [164, 78]];
	pad.wash(flame, 1.6, 1.2);
	pad.shape(flame, 1, 0.2).line([[160, 86], [160, 90]], 0.8);
	pad.shape(box(152, 90, 168, 112, 2), 1.3, 0.7).tone([[162, 90], [168, 90], [168, 112], [162, 112]], -1.1, 1.5);
	pad.shape(ellipse(160, 113, 16, 3, 0, 18), 1.1, 0.4);
	return pad.done();
}

/** A road forking at a signpost: the left way carries on to the horizon untaken, the right way is the one walked. */
function elseFork(): Sketch {
	const pad = new Pad(54);
	pad.thin([[4, 34], [196, 34]], 0.6);
	const leftOuter: P[] = [[34, 128], [76, 84], [40, 54], [14, 36]];
	const rightOuter: P[] = [[166, 128], [124, 84], [160, 54], [186, 36]];
	const inner: P[] = [[44, 36], [70, 54], [100, 90], [130, 54], [156, 36]];
	pad.wash([[124, 84], [160, 54], [186, 36], [156, 36], [130, 54], [100, 90]], 0.4, 1);
	pad.line(leftOuter, 1.5, 0.2).line(rightOuter, 1.5, 0.2).line(inner, 1.3, 0.2);
	for (const [y, w] of [[124, 2.6], [110, 2.2], [98, 1.8]] as P[]) pad.line([[100, y], [100, y - 7 + (124 - y) * 0.15]], w, 0.1);
	const lane = (from: P, to: P) => {
		for (const t of [0.12, 0.42, 0.7]) {
			const at = (u: number): P => [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u];
			pad.line([at(t), at(t + 0.14)], 1.8 - t * 1.4, 0.1);
		}
	};
	lane([88, 84], [30, 36]);
	lane([112, 84], [170, 36]);
	pad.line([[100, 90], [100, 38]], 2.6);
	pad.shape([[98, 42], [78, 42], [72, 47], [78, 52], [98, 52]], 1.3, 0.5);
	pad.shape([[102, 56], [122, 56], [128, 61], [122, 66], [102, 66]], 1.3, 0.5);
	pad.tone([[78, 49], [98, 49], [98, 52], [78, 52]], -0.3, 1.2).tone([[102, 63], [122, 63], [122, 66], [102, 66]], -0.3, 1.2);
	for (const [x, y] of [[16, 74], [28, 108], [184, 76], [174, 110]] as P[]) pad.thin([[x - 3, y], [x - 1, y - 5], [x, y], [x + 2, y - 6], [x + 3, y]], 0.7);
	return pad.done();
}

/** Three doors in a row: the first is padlocked, the second stands open, the third is never tried. */
function elseIfDoors(): Sketch {
	const pad = new Pad(55);
	pad.thin(wavy(8, 192, 118, 0.4), 0.7);
	const door = (x: number) => box(x, 30, x + 40, 118, 2);
	pad.shape(door(16), 1.4, 0.6).shape(door(80), 1.4, 0.6).shape(door(144), 1.4, 0.6);
	pad.dot([50, 76], 1.6).dot([178, 76], 1.6);
	pad.shape(box(29, 70, 43, 82, 2), 1.1, 0.3).line(ring(36, 70, 4.5, Math.PI, Math.PI * 2, 10), 1.1);
	pad.line([[20, 34], [52, 114]], 0.9).line([[52, 34], [20, 114]], 0.9);
	pad.shade([[82, 32], [118, 32], [118, 116], [82, 116]], -0.8, 1.8);
	const open: P[] = [[82, 32], [100, 40], [100, 112], [82, 116]];
	pad.hide(open);
	pad.wash([[100, 34], [118, 32], [118, 116], [100, 116]], 0.6, 1);
	pad.shape(open, 1.3, 0.5).dot([96, 76], 1.4);
	return pad.done();
}

/** A coin rolling down a sorter: too big for the first slot, it drops through the second. */
function elseIfCoins(): Sketch {
	const pad = new Pad(56);
	pad.line([[16, 40], [180, 80]], 1.5).line([[16, 52], [44, 59]], 1.4).line([[64, 64], [104, 74]], 1.4).line([[124, 79], [180, 92]], 1.4);
	pad.tone([[16, 52], [44, 59], [44, 62], [16, 55]], -0.5, 1.4);
	for (const [x0, x1] of [[44, 64], [104, 124]] as P[]) {
		pad.line([[x0, 60 + (x0 - 44) * 0.25], [x0, 120]], 1.1).line([[x1, 64 + (x1 - 64) * 0.25], [x1, 120]], 1.1);
	}
	pad.thin(wavy(10, 190, 120, 0.4), 0.7);
	pad.shape(circle(54, 112, 5, 14), 0.9, 0).shape(circle(54, 102, 5, 14), 0.9, 0);
	pad.shape(circle(30, 37, 9, 20), 1.2, 0.4).arrow([[42, 34], [52, 37], [60, 44]], 0.8, 4);
	const coin = circle(114, 96, 9.5, 20);
	pad.wash(coin, 0.8, 1);
	pad.shape(coin, 1.3, 0.5).shape(circle(114, 96, 5, 12), 0.7, 0);
	pad.thin([[110, 80], [110, 70]], 0.8).thin([[118, 80], [118, 72]], 0.8);
	return pad.done();
}

function tray(pad: Pad) {
	pad.shape([[28, 44], [172, 44], [184, 112], [16, 112]], 1.5, 0.8);
	pad.line([[34, 50], [166, 50], [176, 106], [24, 106]], 0.8);
	pad.tone([[16, 108], [184, 108], [184, 112], [16, 112]], -0.3, 1.3);
}

/** The same tray, empty but for a few crumbs. */
function emptyTray(): Sketch {
	const pad = new Pad(58);
	tray(pad);
	for (const [x, y, r] of [[70, 80, 1.8], [75, 84, 1.2], [128, 66, 1.6], [132, 70, 1], [110, 96, 1.4], [60, 96, 1]] as const) pad.dot([x, y], r);
	pad.thin([[56, 30], [62, 24]], 0.8);
	return pad.done();
}

/** A bookshelf with nothing on it but a cobweb. */
function emptyShelf(): Sketch {
	const pad = new Pad(60);
	pad.shape([[30, 8], [170, 8], [170, 120], [30, 120]], 1.5, 0.8);
	pad.line([[38, 16], [162, 16], [162, 112], [38, 112]], 0.8);
	pad.line([[38, 62], [162, 62]], 1.4).line([[38, 68], [162, 68]], 0.8);
	pad.tone([[38, 62], [162, 62], [162, 68], [38, 68]], -0.3, 1.4);
	pad.tone([[150, 16], [162, 16], [162, 112], [150, 112]], -1.2, 2);
	const web: P = [38, 16];
	for (const a of [5, 30, 55, 80]) pad.thin([web, [38 + Math.cos(rad(a)) * 22, 16 + Math.sin(rad(a)) * 22]], 0.5);
	for (const r of [8, 15, 21]) pad.thin(ring(38, 16, r, rad(5), rad(80), 6), 0.45);
	pad.thin([[120, 112], [124, 109], [128, 112]], 0.6).thin([[80, 62], [83, 60], [86, 62]], 0.6);
	return pad.done();
}

/** Railway points: one track in, three out, and the lever sets which one the train takes. */
function points(pad: Pad, to: number) {
	const branches: P[][] = [
		[[70, 70], [120, 40], [190, 26]],
		[[70, 70], [130, 68], [190, 66]],
		[[70, 70], [120, 98], [190, 110]],
	];
	pad.line([[8, 72], [70, 70]], 1.3).line([[8, 80], [70, 78]], 1.3);
	branches.forEach((b, i) => {
		const lit = i === to;
		if (lit) pad.wash([...b, ...b.slice().reverse().map(([x, y]) => [x, y + 8] as P)], 0.6, 1);
		pad.line(b, lit ? 1.4 : 0.9);
		pad.line(b.map(([x, y]) => [x, y + 8] as P), lit ? 1.4 : 0.9);
	});
	for (let x = 14; x < 66; x += 8) pad.thin([[x, 68], [x, 84]], 0.8);
	pad.line([[60, 112], [66, 92]], 1.4).shape(circle(67, 89, 3, 10), 1, 0).shape(box(52, 112, 70, 118, 2), 1.1, 0.3);
}

function switchPoints(): Sketch {
	const pad = new Pad(61);
	points(pad, 1);
	return pad.done();
}

/** The same points set to none of the branches: the train runs on into the siding at the buffer. */
function defaultSiding(): Sketch {
	const pad = new Pad(62);
	points(pad, -1);
	pad.line([[70, 78], [110, 104], [120, 122]], 1.4).line([[78, 76], [118, 98], [130, 118]], 1.4);
	const buffer = box(114, 112, 138, 124, 2);
	pad.wash(buffer, 0.8, 1);
	pad.shape(buffer, 1.3, 0.5).thin([[110, 106], [104, 100]], 0.8);
	return pad.done();
}

/** A program dial pointing at one mark of several. */
function switchDial(): Sketch {
	const pad = new Pad(63);
	const marks = [-150, -110, -70, -30, 10];
	marks.forEach((a, i) => {
		const [c, s] = [Math.cos(rad(a)), Math.sin(rad(a))];
		const at: P = [100 + c * 50, 82 + s * 50];
		if (i === 2) pad.wash(circle(at[0], at[1], 6, 14), 0.8, 1);
		pad.shape(circle(at[0], at[1], 4.5, 12), 1, 0.2);
	});
	pad.shape(circle(100, 82, 34, 32), 1.6, 0.9);
	pad.tone([[100, 116], [132, 92], [134, 82], [120, 110]], -0.4, 1.6);
	pad.shape([[96, 82], [98, 54], [102, 54], [104, 82]], 1.2, 0.3).dot([100, 82], 2.4);
	return pad.done();
}

/** A shape sorter: the star block going into the star hole. */
function sorter(pad: Pad, piece: 'star' | 'blob') {
	pad.shape([[30, 76], [170, 76], [170, 120], [30, 120]], 1.5, 0.8);
	pad.line([[30, 76], [50, 60], [190, 60], [170, 76]], 1.2).line([[190, 60], [190, 104], [170, 120]], 1.2);
	pad.tone([[170, 76], [190, 60], [190, 104], [170, 120]], -1, 1.6);
	pad.shape(ellipse(70, 68, 10, 4, 0, 16), 0.9, 0);
	pad.shape([[100, 64], [114, 64], [114, 72], [100, 72]], 0.9, 0);
	const star = (cx: number, cy: number, r: number, squash = 1): P[] =>
		Array.from({ length: 10 }, (_, i) => {
			const a = rad(-90 + i * 36);
			const k = i % 2 ? 0.45 : 1;
			return [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k * squash] as P;
		});
	pad.shape(star(146, 68, 11, 0.35), 0.9, 0);
	if (piece === 'star') {
		const block = star(146, 34, 14);
		pad.wash(block, 0.8, 1);
		pad.shape(block, 1.4, 0.6).arrow([[146, 50], [146, 58]], 0.8, 3.5);
	} else {
		const blob: P[] = [[60, 22], [74, 14], [90, 20], [88, 34], [96, 44], [76, 48], [62, 40]];
		pad.wash(blob, 0.8, 1.2);
		pad.shape(blob, 1.4, 0.6);
		pad.shape([[120, 32], [180, 32], [174, 54], [126, 54]], 1.2, 0.4).line([[118, 32], [182, 32]], 1.4);
		pad.tone([[160, 34], [178, 34], [173, 52], [162, 52]], -1.1, 1.6);
		pad.arrow([[96, 26], [108, 22], [118, 30]], 0.8, 4);
	}
}

function caseStar(): Sketch {
	const pad = new Pad(64);
	sorter(pad, 'star');
	return pad.done();
}

function defaultBlob(): Sketch {
	const pad = new Pad(65);
	sorter(pad, 'blob');
	return pad.done();
}

/** A puzzle with one gap, and the piece that matches it dropping in. */
function casePuzzle(): Sketch {
	const pad = new Pad(66);
	pad.shape([[24, 50], [176, 50], [176, 118], [24, 118]], 1.5, 0.8);
	pad.line([[76, 50], [76, 118]], 0.9).line([[124, 50], [124, 118]], 0.9).line([[24, 84], [76, 84]], 0.9).line([[124, 84], [176, 84]], 0.9);
	const gap: P[] = [[76, 50], [92, 50], [92, 44], [100, 40], [108, 44], [108, 50], [124, 50], [124, 84], [76, 84]];
	pad.shade([[78, 52], [122, 52], [122, 82], [78, 82]], -0.7, 1.8);
	pad.hide([[80, 54], [92, 54], [100, 50], [108, 54], [120, 54], [120, 80], [80, 80]]);
	pad.line([[80, 54], [120, 54], [120, 80], [80, 80], [80, 54]], 0.7);
	const piece = gap.map(([x, y]) => [x, y - 38] as P);
	pad.wash(piece, 0.8, 1);
	pad.shape(piece, 1.4, 0.6).arrow([[100, 50], [100, 56]], 0.8, 3.5);
	return pad.done();
}

/** A hand-drawn numeral, about 6 wide and 10 tall from its top-left corner. */
function digit(pad: Pad, n: 1 | 2 | 3 | 4, x: number, y: number, k = 1, w = 1.1) {
	const shapes: Record<number, P[]> = {
		1: [[1, 2.2], [3.2, 0], [3.2, 10]],
		2: [[0, 2.4], [2, 0], [4.6, 0], [6, 2], [5.6, 4.4], [0, 10], [6.2, 10]],
		3: [[0, 1], [4.4, 0], [6, 2.4], [2.6, 4.8], [6, 7], [4.8, 10], [0, 9.2]],
		4: [[4.4, 10], [4.4, 0], [0, 7], [6.4, 7]],
	};
	pad.line(shapes[n]!.map(([a, b]) => [x + a * k, y + b * k] as P), w, 0.1);
}

/** The same page drawn twice: with its switch on it carries a pink banner, with the switch off the banner's place is empty. */
function ifPages(): Sketch {
	const pad = new Pad(71);
	for (const [x, on] of [[18, true], [110, false]] as const) {
		pad.shape(box(x, 8, x + 72, 92, 4), 1.4, 0.7);
		const banner = box(x + 8, 18, x + 64, 38, 3);
		if (on) pad.wash(banner, 1, 1.4).shape(banner, 1.3, 0.5);
		else for (let i = 0; i < 6; i++) pad.thin([[x + 8 + i * 10, 18], [x + 13 + i * 10, 18]], 0.6).thin([[x + 8 + i * 10, 38], [x + 13 + i * 10, 38]], 0.6);
		if (!on) pad.thin([[x + 8, 21], [x + 8, 26]], 0.6).thin([[x + 64, 30], [x + 64, 35]], 0.6);
		[50, 62, 74].forEach((y, i) => pad.line(wavy(x + 8, x + 60 - i * 8, y, 0.4), 0.9));
		const pill = box(x + 18, 100, x + 54, 118, 9);
		pad.shape(pill, 1.3, 0.6);
		const knob = circle(on ? x + 45 : x + 27, 109, 6, 16);
		pad.tone(knob, -0.7, 1.3).shape(knob, 1.2, 0.3);
	}
	return pad.done();
}

/** A fridge with its door swung open: the light is on inside, and the food shows only now. */
function ifFridge(): Sketch {
	const pad = new Pad(72);
	pad.thin(wavy(10, 190, 122, 0.4), 0.7);
	const inside = box(84, 14, 140, 116, 3);
	pad.wash(inside, 0.4, 1);
	pad.shape(box(78, 8, 146, 122, 6), 1.6, 0.9).shape(inside, 1, 0.2);
	pad.tone([[140, 14], [146, 10], [146, 120], [140, 116]], -1.1, 1.4);
	const door: P[] = [[78, 8], [44, 20], [44, 112], [78, 122]];
	pad.shape(door, 1.5, 0.7).line([[52, 46], [52, 70]], 2);
	pad.tone([[44, 20], [50, 18], [50, 114], [44, 112]], -1.1, 1.4);
	pad.line([[84, 44], [140, 44]], 1).line([[84, 76], [140, 76]], 1);
	pad.dot([112, 18], 1.8);
	pad.shape([[92, 44], [92, 30], [96, 26], [96, 22], [100, 22], [100, 26], [104, 30], [104, 44]], 1, 0.3);
	pad.shape(box(112, 26, 132, 44, 1.5), 1, 0.3);
	pad.shape(circle(96, 69, 6, 14), 1, 0.3).shape(circle(110, 70, 5, 12), 1, 0.3).shape(ellipse(126, 70, 10, 5, 0, 16), 1, 0.3);
	pad.shape(box(90, 92, 134, 112, 3), 1, 0.3);
	for (const a of [-20, 0, 20]) pad.thin([[152, 64 + a], [168, 60 + a * 1.4]], 0.8);
	return pad.done();
}

/** A ticket barrier whose paddles have swung open, because the pink ticket went in. */
function ifBarrier(): Sketch {
	const pad = new Pad(73);
	pad.thin(wavy(10, 190, 120, 0.4), 0.7);
	for (const x of [26, 128]) {
		pad.shape([[x, 118], [x, 54], [x + 8, 46], [x + 46, 46], [x + 46, 118]], 1.5, 0.8);
		pad.tone([[x + 38, 48], [x + 46, 46], [x + 46, 118], [x + 38, 118]], -1.1, 1.5);
		pad.line([[x + 8, 46], [x + 8, 118]], 0.7);
	}
	pad.shape([[72, 64], [80, 60], [80, 92], [72, 96]], 1.1, 0.3).shape([[128, 64], [120, 60], [120, 92], [128, 96]], 1.1, 0.3);
	pad.line([[40, 50], [60, 50]], 1.8);
	const ticket: P[] = [[44, 22], [62, 30], [56, 46], [38, 38]];
	pad.wash(ticket, 0.8, 1).shape(ticket, 1.2, 0.4).thin([[48, 28], [58, 33]], 0.6);
	pad.arrow([[100, 116], [100, 96], [100, 66]], 1.2, 6);
	pad.dot([160, 56], 2);
	return pad.done();
}

/** A mailbox with its flag up and a letter in its open door: the flag shows only when there is mail. */
function ifMailbox(): Sketch {
	const pad = new Pad(74);
	pad.thin(wavy(20, 180, 122, 0.4), 0.7);
	pad.shape(box(84, 78, 96, 122, 2), 1.3, 0.6).tone([[91, 80], [96, 80], [96, 120], [91, 120]], -1.1, 1.4);
	pad.shape(box(44, 40, 146, 80, 18), 1.6, 0.9);
	pad.tone([[50, 72], [140, 72], [146, 80], [44, 80]], -0.4, 1.4);
	pad.shape([[44, 52], [44, 80], [24, 96], [24, 66]], 1.4, 0.6);
	const letter: P[] = [[34, 54], [66, 46], [70, 62], [38, 70]];
	pad.hide(letter).shape(letter, 1.1, 0.3).thin([[34, 54], [52, 60], [66, 46]], 0.7);
	pad.line([[132, 64], [132, 20]], 1.8);
	const flag = box(132, 18, 156, 32, 1.5);
	pad.wash(flag, 1, 1.2).shape(flag, 1.3, 0.5);
	return pad.done();
}

/** A list on the left, and the same card written out once for each of its rows. */
function forCards(): Sketch {
	const pad = new Pad(75);
	pad.shape(box(10, 22, 70, 110, 4), 1.4, 0.7);
	const rows = [42, 66, 90];
	rows.forEach((y, i) => {
		pad.dot([20, y], 1.7).line(wavy(28, 62 - i * 6, y, 0.3), 1);
		const top = 10 + i * 38;
		const card = box(112, top, 188, top + 30, 4);
		pad.shape(card, 1.3, 0.6);
		pad.shape(circle(126, top + 15, 7, 16), 1.1, 0.3);
		pad.line(wavy(138, 178 - i * 8, top + 11, 0.3), 1.1).line(wavy(138, 168, top + 20, 0.3), 0.8);
		pad.arrow([[72, y], [92, (y + top + 15) / 2], [106, top + 15]], 0.8, 4.5);
	});
	pad.wash(circle(126, 25, 7, 16), 0.6, 0.8).wash(circle(126, 63, 7, 16), 0.6, 0.8).wash(circle(126, 101, 7, 16), 0.6, 0.8);
	return pad.done();
}

/** A row of the same mailbox, each door with its own number: one per flat, and the number is how the postie tells them apart. */
function forMailboxes(): Sketch {
	const pad = new Pad(76);
	pad.shape(box(8, 26, 192, 104, 4), 1.5, 0.8);
	pad.tone([[8, 98], [192, 98], [192, 104], [8, 104]], -0.3, 1.3);
	[16, 61, 106, 151].forEach((x, i) => {
		pad.shape(box(x, 34, x + 34, 92, 3), 1.3, 0.6);
		pad.line([[x + 6, 44], [x + 28, 44]], 1.4);
		const plate = box(x + 10, 54, x + 24, 72, 2);
		pad.wash(plate, 0.4, 0.8).shape(plate, 0.9, 0.2);
		digit(pad, (i + 1) as 1 | 2 | 3 | 4, x + 14, 58, 1, 1.2);
		pad.dot([x + 17, 82], 1.3);
	});
	return pad.done();
}

/** A long table laid for four: the same plate, knife and fork at every seat, and a place card with each guest's own name. */
function forPlaces(): Sketch {
	const pad = new Pad(77);
	pad.shape([[6, 60], [194, 60], [194, 118], [6, 118]], 1.5, 0.8);
	pad.tone([[6, 112], [194, 112], [194, 118], [6, 118]], -0.3, 1.3);
	[28, 76, 124, 172].forEach((cx, i) => {
		pad.shape(ellipse(cx, 92, 16, 9, 0, 22), 1.2, 0.5).shape(ellipse(cx, 92, 10, 5.5, 0, 18), 0.7, 0);
		pad.line([[cx - 21, 84], [cx - 21, 102]], 1).line([[cx + 21, 84], [cx + 21, 102]], 1);
		const tent: P[] = [[cx - 13, 52], [cx - 9, 34], [cx + 9, 34], [cx + 13, 52]];
		pad.wash(tent, 0.4, 0.8).shape(tent, 1.2, 0.4);
		pad.line(wavy(cx - 7, cx + 3 + (i % 2) * 4, 44, 0.8 + i * 0.3), 0.9);
	});
	return pad.done();
}

/** A muffin tin filled from one scoop, cup by cup: five done, the sixth being filled. */
function forMuffins(): Sketch {
	const pad = new Pad(78);
	pad.shape([[24, 68], [176, 68], [190, 120], [10, 120]], 1.5, 0.8);
	pad.tone([[10, 114], [190, 114], [190, 120], [10, 120]], -0.3, 1.3);
	const cups: P[] = [[48, 82], [100, 82], [152, 82], [42, 104], [100, 104], [158, 104]];
	cups.forEach(([cx, cy], i) => {
		pad.shape(ellipse(cx, cy, 17, 6, 0, 20), 1.1, 0.4);
		if (i < 5) {
			const dome: P[] = ring(cx, cy - 1, 15, Math.PI, Math.PI * 2, 14).map(([x, y]) => [x, cy - 1 + (y - cy + 1) * 0.7] as P);
			pad.wash(dome, 0.4, 0.8).line(dome, 1.1);
		}
	});
	pad.shape([[146, 54], [168, 54], [164, 66], [150, 66]], 1.3, 0.5).line([[166, 56], [190, 20]], 1.8);
	pad.line([[157, 68], [157, 80]], 1.2).dot([157, 84], 1.6);
	return pad.done();
}

/** A recipe card: three numbered steps, top to bottom, and under them the one dish they make. */
function blockRecipe(): Sketch {
	const pad = new Pad(79);
	pad.shape(box(44, 6, 156, 122, 4), 1.5, 0.7);
	[14, 32, 50].forEach((y, i) => {
		digit(pad, (i + 1) as 1 | 2 | 3, 54, y, 1, 1.2);
		pad.line(wavy(68, 140 - i * 14, y + 5, 0.4), 0.95);
	});
	pad.thin([[52, 70], [148, 70]], 0.6);
	const dish = ellipse(100, 106, 34, 9, 0, 24);
	pad.shape(dish, 1.3, 0.6);
	const pie: P[] = ring(100, 104, 24, Math.PI, Math.PI * 2, 14).map(([x, y]) => [x, 104 + (y - 104) * 0.8] as P);
	pad.wash(pie, 0.8, 1).line(pie, 1.2);
	for (const x of [90, 100, 110]) pad.thin([[x, 84], [x + 2, 79], [x, 74]], 0.7);
	return pad.done();
}

/** A to-do list ticked off from the top, and the packed suitcase it ends in. */
function blockChecklist(): Sketch {
	const pad = new Pad(80);
	pad.shape(box(14, 10, 96, 120, 4), 1.5, 0.7);
	[28, 54, 80].forEach((y, i) => {
		pad.shape(box(24, y - 7, 38, y + 7, 2), 1.1, 0.3);
		if (i < 3) pad.line([[26, y], [30, y + 4], [38, y - 8]], 1.6, 0.1);
		pad.line(wavy(46, 86 - i * 6, y, 0.4), 0.95);
	});
	pad.arrow([[100, 64], [118, 72], [128, 82]], 1, 5);
	const bag = box(128, 66, 188, 114, 6);
	pad.wash(bag, 1, 1.4).shape(bag, 1.5, 0.8);
	pad.shape([[148, 66], [148, 56], [168, 56], [168, 66]], 1.2, 0.3);
	pad.line([[144, 66], [144, 114]], 0.9).line([[172, 66], [172, 114]], 0.9);
	return pad.done();
}

/** Code above, the page below: three setup lines, then the one element they end in, drawn as it shows. */
function blockCode(): Sketch {
	const pad = new Pad(81);
	pad.shape(box(18, 6, 182, 60, 4), 1.4, 0.7);
	pad.line([[28, 12], [24, 14], [24, 52], [28, 54]], 1.5);
	[18, 28, 38].forEach((y, i) => pad.line(wavy(34, 130 - i * 18, y, 0.4), 0.95));
	pad.line([[34, 48], [40, 46]], 1).line(wavy(44, 92, 48, 0.4), 1.4).line([[96, 46], [100, 48]], 1);
	pad.arrow([[100, 62], [100, 76]], 1, 4.5);
	pad.shape(box(18, 80, 182, 122, 4), 1.4, 0.7);
	const shown = box(52, 90, 148, 112, 6);
	pad.wash(shown, 1, 1.4).shape(shown, 1.3, 0.6);
	pad.line(wavy(66, 134, 101, 0.4), 1);
	return pad.done();
}

/** The instructions sketch at card size: lines held in a bracket, numbered in the order they run, ending in the one element shown. */
function blockOrder(): Sketch {
	const pad = new Pad(82);
	pad.shape(box(30, 6, 170, 122, 5), 1.5, 0.7);
	[18, 40, 62].forEach((y, i) => {
		digit(pad, (i + 1) as 1 | 2 | 3, 46, y, 1, 1.2);
		pad.line(wavy(62, 136 - i * 12, y + 5, 0.5), 0.95);
	});
	pad.line([[58, 12], [52, 14], [51, 46], [47, 47], [51, 48], [52, 76], [58, 78]], 1.6);
	pad.thin([[150, 22], [154, 50], [150, 78]], 0.8).thin([[146, 72], [150, 79], [155, 73]], 0.8);
	const shown = box(52, 88, 146, 112, 6);
	pad.wash(shown, 1, 1.4).shape(shown, 1.3, 0.6);
	pad.line(wavy(66, 132, 100, 0.4), 1);
	return pad.done();
}

export interface Candidate {
	/** What the drawing shows, in one line. */
	readonly idea: string;
	readonly sketch: Sketch;
}

/** Every keyword's candidates, in the trial page's order. */
export function candidates(): Record<Keyword, readonly Candidate[]> {
	const drawn: Record<Keyword, readonly Sketch[]> = {
		'@pending': [pendingRex(), pendingParcel(), pendingPage(), pendingToast()],
		'@try': [tryRex(), tryParcel(), tryPage(), tryToast()],
		'@catch': [catchRex(), catchParcel(), catchPage(), catchToast()],
		'@{': [blockRecipe(), blockChecklist(), blockCode(), blockOrder()],
		'@if': [ifPages(), ifFridge(), ifBarrier(), ifMailbox()],
		'@else': [elseLamp(), elseFork()],
		'@else if': [elseIfDoors(), elseIfCoins()],
		'@for': [forCards(), forMailboxes(), forPlaces(), forMuffins()],
		'@empty': [emptyTray(), emptyShelf()],
		'@switch': [switchPoints(), switchDial()],
		'@case': [caseStar(), casePuzzle()],
		'@default': [defaultSiding(), defaultBlob()],
	};
	const all = {} as Record<Keyword, readonly Candidate[]>;
	for (const keyword of Object.keys(drawn) as Keyword[]) all[keyword] = drawn[keyword].map((sketch, i) => ({ idea: IDEAS[keyword][i]!, sketch }));
	return all;
}

// ---------------------------------------------------------------------------
// The glossary terms, two candidates each.

/** A value box with its number, the pink one the page watches. */
function valueBox(pad: Pad, x: number, y: number, n: 1 | 2 | 3 | 4, pink = false) {
	const b = box(x, y, x + 22, y + 22, 3);
	if (pink) pad.wash(b, 0.8, 1);
	pad.shape(b, 1.3, 0.5);
	digit(pad, n, x + 8, y + 6, 1, 1.3);
}

/** One watched value, and every place on the page that shows it changing with it. */
function stateValue(): Sketch {
	const pad = new Pad(101);
	valueBox(pad, 16, 52, 3, true);
	pad.shape(box(100, 8, 188, 120, 4), 1.4, 0.7);
	pad.line(wavy(110, 150, 24, 0.4), 2.2);
	digit(pad, 3, 158, 18, 1, 1.4);
	pad.shape(box(110, 52, 178, 72, 8), 1.2, 0.4);
	digit(pad, 3, 140, 57, 1, 1.2);
	pad.line(wavy(110, 176, 92, 0.4), 0.9);
	pad.shape(circle(170, 104, 8, 16), 1.1, 0.3);
	digit(pad, 3, 167, 99, 1, 1);
	pad.arrow([[40, 58], [90, 30], [150, 26]], 0.8, 4.5).arrow([[40, 64], [90, 62], [126, 62]], 0.8, 4.5).arrow([[40, 70], [100, 100], [158, 104]], 0.8, 4.5);
	return pad.done();
}

/** A scoreboard with one flip digit going over from 3 to 4, and the crowd's heads in front of it. */
function stateScoreboard(): Sketch {
	const pad = new Pad(102);
	pad.shape(box(40, 8, 160, 80, 4), 1.6, 0.8).line([[70, 80], [70, 104]], 1.6).line([[130, 80], [130, 104]], 1.6);
	pad.shape(box(56, 20, 92, 68, 3), 1.2, 0.4);
	digit(pad, 2, 66, 30, 2.4, 2);
	const flip = box(108, 20, 144, 68, 3);
	pad.wash(flip, 0.6, 1).shape(flip, 1.2, 0.4).line([[108, 44], [144, 44]], 0.8);
	digit(pad, 4, 118, 30, 2.4, 2);
	pad.thin([[150, 30], [156, 24]], 0.8).thin([[152, 40], [160, 38]], 0.8);
	for (let i = 0; i < 7; i++) pad.line(ring(18 + i * 28, 126, 12, Math.PI, Math.PI * 2, 10), 1.2);
	return pad.done();
}

/** Two values going into one box: 1 and 3 make 4, and change either and the 4 changes with it. */
function computedSum(): Sketch {
	const pad = new Pad(103);
	valueBox(pad, 24, 22, 1);
	valueBox(pad, 24, 82, 3);
	pad.arrow([[50, 33], [90, 50], [110, 60]], 0.9, 4.5).arrow([[50, 93], [90, 78], [110, 70]], 0.9, 4.5);
	pad.shape(box(112, 44, 136, 86, 4), 1.2, 0.4).thin([[118, 56], [130, 56]], 0.7).thin([[118, 66], [130, 66]], 0.7).thin([[118, 76], [130, 76]], 0.7);
	pad.arrow([[138, 65], [152, 65]], 0.9, 4.5);
	const out = box(156, 50, 186, 80, 4);
	pad.wash(out, 0.8, 1).shape(out, 1.4, 0.6);
	digit(pad, 4, 166, 58, 1.4, 1.5);
	return pad.done();
}

/** A campfire: more logs make more heat, and the heat decides the marshmallow. */
function computedFire(): Sketch {
	const pad = new Pad(104);
	pad.thin(wavy(10, 190, 118, 0.4), 0.7);
	for (const [a, b] of [[[44, 116], [104, 98]], [[52, 98], [110, 116]], [[64, 110], [96, 92]]] as [P, P][]) pad.line([a, b], 4.2, 0.2);
	const flame: P[] = [[60, 96], [56, 74], [66, 60], [70, 72], [78, 46], [88, 68], [94, 58], [100, 76], [96, 96]];
	pad.wash(flame, 1.2, 2).shape(flame, 1.3, 0.4);
	pad.line([[188, 16], [112, 52]], 1.5);
	const mallow = box(100, 48, 116, 62, 4);
	pad.hide(mallow).shade(mallow, -0.6, 1.4).shape(mallow, 1.3, 0.4);
	for (const x of [104, 112]) pad.thin([[x, 40], [x - 2, 34], [x + 1, 28]], 0.8);
	return pad.done();
}

/** A parent card sliding a pink tag into the slot of the child card inside it. */
function propSlot(): Sketch {
	const pad = new Pad(131);
	pad.shape(box(8, 8, 192, 120, 5), 1.4, 0.6).line(wavy(18, 64, 20, 0.4), 1.6);
	pad.shape(box(84, 40, 182, 112, 4), 1.3, 0.5);
	pad.shape(box(96, 52, 150, 64, 2), 1.1, 0.2).tone(box(97, 53, 149, 63, 1), -0.2, 1.4);
	pad.shape(circle(108, 90, 9, 18), 1.1, 0.3).line(wavy(124, 172, 86, 0.4), 0.9).line(wavy(124, 160, 98, 0.4), 0.8);
	const tag: P[] = [[22, 52], [70, 52], [80, 58], [70, 64], [22, 64]];
	pad.wash(tag, 0.6, 1).shape(tag, 1.3, 0.5).dot([28, 58], 1.3).line(wavy(36, 64, 58, 0.4), 0.9);
	pad.arrow([[82, 58], [92, 58]], 1, 4);
	return pad.done();
}

/** A relay baton passed from one runner's hand into the next runner's open hand. */
function propBaton(): Sketch {
	const pad = new Pad(132);
	const left: P[] = [[4, 92], [62, 66], [70, 82], [4, 114]];
	const right: P[] = [[196, 40], [140, 56], [146, 72], [196, 62]];
	pad.tone([[4, 106], [66, 76], [70, 82], [4, 114]], -0.4, 1.5).tone([[196, 56], [144, 66], [146, 72], [196, 62]], -0.3, 1.5);
	pad.shape(left, 1.5, 0.8).shape(right, 1.5, 0.8);
	const fist = ellipse(76, 72, 11, 12, -20, 18);
	const open: P[] = [[140, 52], [126, 50], [114, 54], [124, 60], [112, 64], [126, 68], [140, 74]];
	const baton: P[] = [[70, 66], [130, 56], [132, 66], [72, 76]];
	pad.wash(baton, 0.8, 1).shape(baton, 1.4, 0.6);
	pad.hide(fist).shape(fist, 1.4, 0.6).line([[70, 68], [80, 66]], 0.8).line([[70, 74], [82, 72]], 0.8);
	pad.shape(open, 1.3, 0.5);
	for (const [x, y] of [[30, 76], [22, 84], [170, 32], [180, 26]] as P[]) pad.thin([[x, y], [x - 8, y + 2]], 0.8);
	return pad.done();
}

/** A photo handed into an empty picture frame: the frame is the component, the photo is what it is given to show. */
function propFrame(): Sketch {
	const pad = new Pad(133);
	pad.shape(box(92, 14, 188, 114, 3), 1.8, 1).shape(box(104, 26, 176, 102, 2), 1, 0.2);
	pad.tone([[176, 26], [188, 14], [188, 114], [176, 102]], -1.1, 1.4);
	const photo: P[] = [[12, 44], [78, 34], [86, 92], [20, 102]];
	pad.wash(photo, 0.6, 1).shape(photo, 1.3, 0.5);
	pad.line([[22, 92], [38, 72], [50, 82], [64, 62], [80, 84]], 1).shape(circle(66, 48, 4.5, 12), 0.9, 0);
	pad.arrow([[88, 64], [100, 64]], 1, 4.5);
	return pad.done();
}

/** A name sticker peeled off its sheet and stuck on a badge: the badge prints whatever it is handed. */
function propSticker(): Sketch {
	const pad = new Pad(134);
	pad.shape(box(10, 24, 66, 104, 3), 1.3, 0.5);
	pad.thin(box(18, 32, 58, 52, 3).concat([[58 - 3, 32]]), 0.6).thin(box(18, 80, 58, 96, 3).concat([[55, 80]]), 0.6);
	const sticker = box(78, 38, 128, 60, 4);
	pad.wash(sticker, 0.6, 1).shape(sticker, 1.3, 0.5).line(wavy(86, 120, 50, 0.6), 1);
	pad.arrow([[60, 58], [72, 52]], 0.9, 4);
	pad.shape(box(132, 18, 192, 112, 4), 1.4, 0.7).shape(circle(162, 42, 11, 20), 1.1, 0.3).line([[146, 70], [178, 70]], 0.9);
	pad.arrow([[130, 50], [140, 66]], 0.9, 4);
	pad.shape(box(140, 76, 184, 96, 3), 1, 0.3);
	return pad.done();
}

/** A name label on a string tied to one button on the page. */
function handleString(): Sketch {
	const pad = new Pad(135);
	pad.shape(box(78, 8, 192, 120, 4), 1.4, 0.7);
	pad.line(wavy(90, 150, 24, 0.4), 1.6).line(wavy(90, 180, 40, 0.4), 0.9).line(wavy(90, 170, 104, 0.4), 0.9);
	pad.shape(box(96, 62, 172, 86, 10), 1.4, 0.7).line(wavy(110, 158, 74, 0.3), 0.9);
	const tag: P[] = [[8, 66], [44, 60], [52, 70], [44, 80], [10, 82]];
	pad.wash(tag, 0.6, 1).shape(tag, 1.3, 0.5).dot([44, 70], 1.3).line(wavy(14, 36, 72, 0.6), 0.9);
	pad.line([[46, 70], [62, 60], [80, 78], [98, 74]], 0.9);
	return pad.done();
}

/** A remote pointed at one of three televisions: only that one answers. */
function handleRemote(): Sketch {
	const pad = new Pad(136);
	[[10, 20], [74, 20], [138, 20]].forEach(([x, y], i) => {
		const screen = box(x!, y!, x! + 52, y! + 38, 3);
		if (i === 1) pad.wash(box(x! + 4, y! + 4, x! + 48, y! + 34, 2), 0.4, 0.8);
		pad.shape(screen, 1.4, 0.7).line([[x! + 18, y! + 38], [x! + 14, y! + 46]], 1).line([[x! + 34, y! + 38], [x! + 38, y! + 46]], 1);
	});
	pad.shape([[92, 124], [88, 92], [108, 90], [112, 122]], 1.4, 0.6).dot([99, 98], 1.6);
	for (const [x, y] of [[96, 106], [104, 106], [96, 114], [104, 114]] as P[]) pad.dot([x, y], 1);
	for (const r of [8, 14, 20]) pad.thin(ring(98, 82, r, rad(240), rad(300), 6), 0.8);
	return pad.done();
}

/** A kite on its string: one string, one kite, held from below. */
function handleKite(): Sketch {
	const pad = new Pad(137);
	const kite: P[] = [[140, 10], [168, 38], [140, 76], [116, 38]];
	pad.wash(kite, 0.6, 1).shape(kite, 1.4, 0.6).line([[140, 10], [140, 76]], 0.8).line([[116, 38], [168, 38]], 0.8);
	pad.line([[140, 76], [132, 88], [146, 98], [136, 112]], 0.8);
	for (const [x, y] of [[133, 88], [145, 98]] as P[]) pad.line([[x - 4, y - 3], [x + 4, y + 3]], 1.2).line([[x - 4, y + 3], [x + 4, y - 3]], 1.2);
	pad.line([[140, 56], [96, 84], [44, 104]], 0.7);
	pad.shape(circle(36, 108, 7, 14), 1.3, 0.5).line([[26, 104], [20, 96]], 2);
	pad.thin(wavy(4, 100, 124, 0.4), 0.7);
	return pad.done();
}

/** A name with nothing to hold yet, then the same name tied to the button once it is on the page. */
function handleOnceThere(): Sketch {
	const pad = new Pad(138);
	for (const [x, there] of [[6, false], [104, true]] as const) {
		pad.shape(box(x + 30, 10, x + 90, 118, 4), 1.3, 0.6);
		const button = box(x + 40, 60, x + 82, 80, 8);
		if (there) pad.shape(button, 1.4, 0.7).line(wavy(x + 50, x + 72, 70, 0.3), 0.9);
		else for (let i = 0; i < 5; i++) pad.thin([[x + 42 + i * 8, 60], [x + 46 + i * 8, 60]], 0.6).thin([[x + 42 + i * 8, 80], [x + 46 + i * 8, 80]], 0.6);
		const tag: P[] = [[x, 24], [x + 22, 20], [x + 28, 28], [x + 22, 36], [x + 2, 38]];
		if (there) pad.wash(tag, 0.6, 1);
		pad.shape(tag, 1.2, 0.4).dot([x + 22, 28], 1.1);
		pad.line(there ? [[x + 24, 30], [x + 34, 46], [x + 42, 66]] : [[x + 24, 30], [x + 22, 52], [x + 14, 62], [x + 18, 70]], 0.8);
	}
	pad.arrow([[98, 64], [104, 64]], 0.9, 3.5);
	return pad.done();
}

/** A memory card: the value is written to it and stays on it when the page goes away. */
function storageCard(): Sketch {
	const pad = new Pad(109);
	const cardShape: P[] = [[60, 10], [124, 10], [140, 26], [140, 118], [60, 118]];
	pad.tone([[132, 22], [140, 26], [140, 118], [132, 118]], -1.1, 1.5);
	pad.shape(cardShape, 1.6, 0.9);
	for (let i = 0; i < 6; i++) pad.shape(box(68 + i * 10, 16, 74 + i * 10, 34, 1), 0.9, 0.1);
	const label = box(68, 54, 132, 108, 3);
	pad.wash(label, 0.8, 1.2).shape(label, 1.2, 0.4);
	pad.line(wavy(76, 124, 70, 0.4), 1.4).line(wavy(76, 112, 86, 0.4), 0.9);
	loop(pad, 168, 64, 10, 1.3);
	return pad.done();
}

/** A page window with a drawer pulled out of its bottom, a note kept in it across the reload. */
function storageDrawer(): Sketch {
	const pad = new Pad(110);
	pad.shape(box(30, 6, 170, 76, 5), 1.4, 0.7).thin([[30, 18], [170, 18]], 0.7);
	loop(pad, 44, 12, 3.4, 0.8);
	pad.line(wavy(44, 130, 40, 0.4), 0.9).line(wavy(44, 110, 54, 0.4), 0.9);
	const drawer: P[] = [[38, 76], [162, 76], [172, 112], [28, 112]];
	pad.tone([[28, 106], [172, 106], [172, 112], [28, 112]], -0.3, 1.3);
	pad.shape(drawer, 1.5, 0.8).line([[86, 98], [114, 98]], 2);
	const note: P[] = [[64, 64], [106, 58], [110, 84], [68, 90]];
	pad.hide(note).wash(note, 0.6, 1).shape(note, 1.2, 0.4).line(wavy(72, 100, 70, 0.6), 0.9);
	return pad.done();
}

/** One value in the middle and two components reading it: change it in one, and the other sees it. */
function sharedValue(): Sketch {
	const pad = new Pad(111);
	valueBox(pad, 89, 50, 2, true);
	for (const x of [10, 136]) {
		pad.shape(box(x, 30, x + 54, 98, 4), 1.4, 0.7);
		pad.shape(circle(x + 27, 50, 8, 16), 1.1, 0.3);
		digit(pad, 2, x + 24, 72, 1.2, 1.2);
	}
	pad.arrow([[88, 56], [76, 56], [66, 58]], 0.9, 4.5).arrow([[112, 56], [124, 56], [134, 58]], 0.9, 4.5);
	return pad.done();
}

/** Two friends sharing one milkshake through two straws. */
function sharedShake(): Sketch {
	const pad = new Pad(112);
	pad.thin(wavy(20, 180, 120, 0.4), 0.7);
	const glass: P[] = [[78, 46], [122, 46], [114, 116], [86, 116]];
	pad.wash([[80, 60], [120, 60], [114, 114], [86, 114]], 0.6, 1);
	pad.shape(glass, 1.5, 0.8).line(wavy(80, 120, 60, 1), 1);
	pad.line([[92, 50], [70, 20], [52, 30]], 1.3).line([[108, 50], [130, 20], [148, 30]], 1.3);
	sitterHead(pad, 34, 44, false);
	sitterHead(pad, 166, 44, true);
	return pad.done();
}

function sitterHead(pad: Pad, cx: number, cy: number, flip: boolean) {
	pad.shape(circle(cx, cy, 16, 22), 1.3, 0.5);
	const s = flip ? -1 : 1;
	pad.dot([cx + s * 6, cy - 4], 1.3).line([[cx + s * 8, cy + 6], [cx + s * 14, cy + 4]], 1);
	pad.line([[cx - 10, cy + 16], [cx - 16, cy + 50]], 1.3).line([[cx + 10, cy + 16], [cx + 16, cy + 50]], 1.3);
}

/** An address bar over a page file: the address and the file that answers it. */
function routeBar(): Sketch {
	const pad = new Pad(113);
	pad.shape(box(10, 10, 190, 34, 12), 1.4, 0.6);
	const part = box(70, 14, 138, 30, 6);
	pad.wash(part, 0.6, 1);
	pad.line([[24, 22], [30, 16], [36, 22]], 0.9).line(wavy(44, 64, 22, 0.3), 1).line([[68, 28], [72, 16]], 1).line(wavy(76, 132, 22, 0.3), 1.2);
	pad.arrow([[104, 38], [104, 54]], 0.9, 4.5);
	const file: P[] = [[66, 58], [124, 58], [140, 74], [140, 122], [66, 122]];
	pad.shape(file, 1.5, 0.8).line([[124, 58], [124, 74], [140, 74]], 0.9);
	[84, 96, 108].forEach((y, i) => pad.line(wavy(76, 126 - i * 10, y, 0.4), 0.9));
	return pad.done();
}

/** A house with its street sign: the sign is the address, the house is the page that answers it. */
function routeStreet(): Sketch {
	const pad = new Pad(114);
	pad.thin(wavy(8, 192, 118, 0.4), 0.7);
	pad.shape([[90, 118], [90, 62], [136, 30], [182, 62], [182, 118]], 1.5, 0.8);
	pad.shape(box(124, 86, 148, 118, 2), 1.1, 0.3).shape(box(100, 72, 116, 88, 1.5), 1, 0.2).shape(box(156, 72, 172, 88, 1.5), 1, 0.2);
	pad.tone([[136, 30], [182, 62], [182, 118], [172, 118], [172, 58]], -0.9, 2);
	pad.line([[40, 118], [40, 30]], 2);
	const sign: P[] = [[14, 30], [72, 30], [80, 40], [72, 50], [14, 50]];
	pad.wash(sign, 0.6, 1).shape(sign, 1.3, 0.5).line(wavy(22, 66, 40, 0.5), 1);
	return pad.done();
}

/** An address with its last part washed pink: the readable name of one item. */
function slugBar(): Sketch {
	const pad = new Pad(115);
	pad.shape(box(8, 48, 192, 80, 15), 1.5, 0.7);
	pad.line([[22, 64], [28, 58], [34, 64]], 1);
	pad.line(wavy(42, 66, 64, 0.3), 1).line([[70, 72], [74, 56]], 1.1).line(wavy(78, 104, 64, 0.3), 1).line([[108, 72], [112, 56]], 1.1);
	const slug = box(116, 54, 180, 74, 6);
	pad.wash(slug, 0.6, 1).line(wavy(120, 176, 64, 0.5), 1.4);
	pad.arrow([[148, 108], [148, 84]], 0.9, 4.5);
	pad.shape(box(120, 96, 176, 122, 3), 1.2, 0.4);
	return pad.done();
}

/** Doors along a corridor, each with its own nameplate: the plate names the one flat behind it. */
function slugDoors(): Sketch {
	const pad = new Pad(116);
	pad.thin(wavy(8, 192, 120, 0.4), 0.7);
	[16, 76, 136].forEach((x, i) => {
		pad.shape(box(x, 24, x + 48, 120, 2), 1.4, 0.6).dot([x + 40, 74], 1.5);
		const plate = box(x + 8, 36, x + 40, 48, 2);
		if (i === 1) pad.wash(plate, 0.6, 1);
		pad.shape(plate, 1, 0.2).line(wavy(x + 12, x + 36, 42, 0.5), 0.8);
	});
	return pad.done();
}

/** A page arriving in parts: the top is drawn, the next part is coming down, the rest is still dotted. */
function streamPage(): Sketch {
	const pad = new Pad(117);
	pad.shape([[40, 50], [40, 8], [160, 8], [160, 50]], 1.5, 0.7);
	pad.line(wavy(52, 120, 22, 0.4), 1.8).line(wavy(52, 148, 38, 0.4), 0.9);
	const part = box(40, 58, 160, 84, 2);
	pad.wash(part, 0.6, 1).shape(part, 1.3, 0.5).line(wavy(52, 136, 71, 0.4), 0.9);
	pad.arrow([[100, 46], [100, 56]], 0.8, 3.5);
	for (let x = 40; x < 160; x += 8) pad.thin([[x, 96], [x + 4, 96]], 0.6).thin([[x, 120], [x + 4, 120]], 0.6);
	pad.thin([[40, 96], [40, 120]], 0.5).thin([[160, 96], [160, 120]], 0.5);
	return pad.done();
}

/** A tap running into a glass: the first of it is there to drink before the glass is full. */
function streamTap(): Sketch {
	const pad = new Pad(118);
	pad.thin(wavy(20, 180, 120, 0.4), 0.7);
	pad.shape([[40, 20], [120, 20], [120, 36], [96, 36], [96, 44], [80, 44], [80, 36], [40, 36]], 1.5, 0.7);
	pad.line([[60, 20], [60, 8]], 2).line([[50, 8], [70, 8]], 2);
	pad.thin([[88, 46], [88, 100]], 1.2).thin([[86, 60], [86, 74]], 0.6);
	const glass: P[] = [[66, 64], [110, 64], [104, 118], [72, 118]];
	pad.wash([[70, 96], [106, 96], [104, 116], [72, 116]], 0.4, 0.8);
	pad.shape(glass, 1.4, 0.7).line(wavy(70, 106, 96, 0.6), 1);
	return pad.done();
}

/** Code split into separate files that come down one at a time, each only when it is needed. */
function chunkFiles(): Sketch {
	const pad = new Pad(119);
	pad.shape([[60, 40], [56, 24], [72, 14], [90, 18], [104, 8], [128, 14], [142, 30], [140, 42]], 1.4, 0.6).line([[60, 40], [140, 42]], 1);
	[[30, 70], [86, 78], [142, 70]].forEach(([x, y], i) => {
		const file: P[] = [[x!, y!], [x! + 22, y!], [x! + 30, y! + 8], [x! + 30, y! + 44], [x!, y! + 44]];
		if (i === 1) pad.wash(file, 0.6, 1);
		pad.shape(file, 1.3, 0.5);
		pad.line(wavy(x! + 6, x! + 22, y! + 20, 0.3), 0.8).line(wavy(x! + 6, x! + 18, y! + 30, 0.3), 0.8);
	});
	pad.arrow([[100, 46], [100, 72]], 1, 4.5);
	pad.thin([[70, 46], [52, 64]], 0.6).thin([[130, 46], [150, 64]], 0.6);
	return pad.done();
}

/** A chocolate bar with one piece snapped off: taken on its own, the rest left in the wrapper. */
function chunkBar(): Sketch {
	const pad = new Pad(120);
	pad.shape(box(20, 30, 120, 100, 3), 1.5, 0.8);
	for (const x of [45, 70, 95]) pad.line([[x, 30], [x, 100]], 0.8);
	pad.line([[20, 65], [120, 65]], 0.8);
	pad.shape([[120, 24], [152, 28], [150, 104], [120, 106]], 1.2, 0.4).tone([[120, 24], [152, 28], [150, 104], [120, 106]], -1, 2);
	const piece = box(140, 44, 168, 72, 2);
	pad.hide([[136, 40], [172, 40], [172, 76], [136, 76]]);
	pad.wash(piece, 0.6, 1).shape(piece, 1.4, 0.5);
	pad.thin([[124, 46], [134, 50]], 0.8).thin([[126, 62], [134, 60]], 0.8);
	return pad.done();
}

/** A page with a sealed envelope clipped to it: the data that comes with the page, so the compiled code carries on from it. */
function payloadEnvelope(): Sketch {
	const pad = new Pad(121);
	pad.shape(box(30, 8, 122, 120, 4), 1.5, 0.7);
	[24, 38, 52, 66].forEach((y, i) => pad.line(wavy(42, 110 - i * 10, y, 0.4), 0.9));
	const env = box(92, 70, 176, 118, 3);
	pad.hide(env).wash(env, 0.6, 1).shape(env, 1.4, 0.6).line([[92, 70], [134, 98], [176, 70]], 1);
	pad.line([[100, 64], [100, 80], [108, 80], [108, 66]], 1.2);
	return pad.done();
}

/** A rocket with its capsule on top: the capsule is what the launch is for. */
function payloadRocket(): Sketch {
	const pad = new Pad(122);
	const capsule: P[] = [[88, 30], [100, 8], [112, 30]];
	pad.wash(capsule, 0.6, 1).shape(capsule, 1.4, 0.5);
	pad.shape(box(88, 30, 112, 100, 3), 1.5, 0.8).shape(circle(100, 50, 6, 14), 1, 0.2);
	pad.shape([[88, 76], [72, 100], [88, 100]], 1.2, 0.4).shape([[112, 76], [128, 100], [112, 100]], 1.2, 0.4);
	pad.tone([[104, 32], [112, 32], [112, 98], [104, 98]], -1.1, 1.4);
	const flame: P[] = [[92, 100], [100, 124], [108, 100]];
	pad.shape(flame, 1, 0.2);
	for (const [x, y] of [[50, 30], [150, 20], [160, 70], [40, 80]] as P[]) pad.dot([x, y], 1.2);
	return pad.done();
}

/** A chess game left mid-move, and a play button: the compiled code carries on from this position, not from the start. */
function resumeChess(): Sketch {
	const pad = new Pad(123);
	const x0 = 22;
	const y0 = 16;
	const s = 24;
	pad.shape(box(x0, y0, x0 + s * 4, y0 + s * 4, 2), 1.5, 0.7);
	for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if ((r + c) % 2) pad.tone(box(x0 + c * s, y0 + r * s, x0 + (c + 1) * s, y0 + (r + 1) * s, 0), -0.8, 2.4, 0.3);
	const pawn = (cx: number, cy: number, pink: boolean) => {
		const body: P[] = [[cx - 7, cy + 9], [cx - 3, cy - 1], [cx + 3, cy - 1], [cx + 7, cy + 9]];
		const head = circle(cx, cy - 4, 4, 12);
		pad.hide([...body]).hide(head);
		if (pink) pad.wash(body, 0.6, 0.8).wash(head, 0.6, 0.8);
		pad.shape(body, 1.2, 0.4).shape(head, 1.1, 0.2);
	};
	pawn(46, 40, false);
	pawn(70, 88, false);
	pawn(94, 64, true);
	pad.arrow([[70, 76], [84, 64]], 0.8, 3.5);
	const play: P[] = [[150, 46], [182, 64], [150, 82]];
	pad.shape(circle(162, 64, 26, 30), 1.4, 0.7).shape(play, 1.4, 0.4);
	return pad.done();
}

/** A book left open in the middle with a bookmark: it opens again at the same page. */
function resumeBook(): Sketch {
	const pad = new Pad(124);
	pad.shape([[100, 34], [60, 24], [16, 30], [16, 110], [60, 104], [100, 114]], 1.5, 0.8);
	pad.shape([[100, 34], [140, 24], [184, 30], [184, 110], [140, 104], [100, 114]], 1.5, 0.8);
	pad.line([[100, 34], [100, 114]], 1);
	[46, 58, 70, 82].forEach((y) => pad.line(wavy(28, 88, y, 0.5), 0.8).line(wavy(112, 172, y, 0.5), 0.8));
	const mark: P[] = [[150, 24], [166, 26], [166, 6], [158, 12], [150, 4]];
	pad.wash([[150, 26], [166, 28], [166, 122], [158, 116], [150, 124]], 0.4, 0.6);
	pad.shape([[150, 24], [166, 26], [166, 122], [158, 116], [150, 124]], 1.1, 0.2);
	void mark;
	return pad.done();
}

/** Source pages going into a press and coming out as one compact block that runs. */
function compilePress(): Sketch {
	const pad = new Pad(125);
	for (const [x, y] of [[8, 30], [16, 38], [24, 46]] as P[]) {
		pad.hide(box(x, y, x + 40, y + 52, 2)).shape(box(x, y, x + 40, y + 52, 2), 1.2, 0.4);
		pad.line(wavy(x + 6, x + 30, y + 14, 0.3), 0.7).line(wavy(x + 6, x + 26, y + 24, 0.3), 0.7);
	}
	pad.arrow([[70, 72], [84, 72]], 0.9, 4.5);
	pad.shape(box(88, 30, 140, 110, 4), 1.6, 0.9).shape(box(96, 40, 132, 58, 2), 1, 0.2);
	pad.tone([[130, 32], [140, 32], [140, 108], [130, 108]], -1.1, 1.5);
	pad.line([[114, 30], [114, 14]], 1.6).line([[104, 14], [124, 14]], 2);
	pad.arrow([[144, 72], [158, 72]], 0.9, 4.5);
	const block = box(162, 58, 192, 88, 3);
	pad.wash(block, 0.6, 1).shape(block, 1.4, 0.6);
	return pad.done();
}

/** A page of your words turned into a page in the language the machine reads. */
function compileTranslate(): Sketch {
	const pad = new Pad(126);
	pad.shape(box(12, 14, 82, 114, 4), 1.4, 0.7);
	[30, 46, 62, 78, 94].forEach((y, i) => pad.line(wavy(22, 70 - (i % 2) * 14, y, 0.6), 1));
	pad.arrow([[90, 64], [110, 64]], 1, 5);
	const out = box(118, 14, 188, 114, 4);
	pad.wash(out, 0.4, 1).shape(out, 1.4, 0.7);
	for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) if ((r * 7 + c * 3) % 5 < 3) pad.dot([128 + c * 10, 28 + r * 15], 1.1);
	return pad.done();
}

/** A magnifying glass over a map of files and the lines between them: the build reads all of it first. */
function analyzerMap(): Sketch {
	const pad = new Pad(127);
	const nodes: P[] = [[40, 30], [90, 20], [140, 36], [60, 74], [116, 80], [168, 92], [30, 108]];
	for (const [a, b] of [[0, 1], [1, 2], [0, 3], [1, 4], [3, 4], [4, 5], [3, 6], [2, 5]]) pad.thin([nodes[a]!, nodes[b]!], 0.8);
	nodes.forEach(([x, y]) => pad.hide(box(x - 9, y - 7, x + 9, y + 7, 2)).shape(box(x - 9, y - 7, x + 9, y + 7, 2), 1.1, 0.3));
	const lens = circle(104, 66, 26, 30);
	pad.wash(lens, 0.4, 0.8);
	pad.shape(lens, 1.8, 0.8).line([[122, 86], [146, 112]], 4, 0.1);
	return pad.done();
}

/** A suitcase going through the airport scanner, its whole inside shown before it goes anywhere. */
function analyzerScan(): Sketch {
	const pad = new Pad(128);
	pad.shape([[30, 20], [170, 20], [170, 96], [30, 96]], 1.5, 0.8).line([[8, 108], [192, 108]], 1.4).line([[8, 114], [192, 114]], 0.8);
	const screen = box(46, 30, 154, 88, 3);
	pad.wash(screen, 0.4, 0.8);
	pad.thin(box(60, 44, 140, 82, 6).concat([[140 - 6, 44]]), 0.8);
	pad.shape(ellipse(80, 64, 10, 6, 0, 14), 0.9, 0).shape(box(100, 52, 116, 72, 2), 0.9, 0).line([[124, 56], [132, 76]], 1);
	for (let x = 34; x < 170; x += 8) pad.thin([[x, 22], [x, 30]], 0.6);
	return pad.done();
}

/** One plug with three heads to fit: the same app, shaped for the socket of one host. */
function presetPlugs(): Sketch {
	const pad = new Pad(129);
	pad.shape(box(78, 52, 122, 96, 6), 1.5, 0.8).line([[100, 96], [100, 112], [120, 122]], 1.6);
	const head = box(84, 26, 116, 48, 3);
	pad.wash(head, 0.6, 1).shape(head, 1.3, 0.5).line([[94, 26], [94, 16]], 2).line([[106, 26], [106, 16]], 2);
	pad.shape(box(20, 30, 50, 52, 3), 1.1, 0.3).line([[30, 30], [30, 20]], 1.6).line([[40, 30], [40, 22]], 1.6).line([[35, 30], [35, 24]], 1.6);
	pad.shape(box(150, 30, 180, 52, 3), 1.1, 0.3).line([[158, 30], [158, 22]], 1.6).line([[172, 30], [172, 22]], 1.6);
	pad.thin([[54, 42], [76, 42]], 0.6).thin([[124, 42], [146, 42]], 0.6);
	return pad.done();
}

/** A row of radio preset buttons, the second pressed in: one named setting chosen. */
function presetRadio(): Sketch {
	const pad = new Pad(130);
	pad.shape(box(10, 24, 190, 112, 8), 1.6, 0.8).line([[150, 24], [176, 6]], 1.4);
	pad.shape(circle(150, 60, 20, 24), 1.3, 0.5);
	for (let i = 0; i < 6; i++) pad.thin([[136, 46 + i * 5.6], [164, 46 + i * 5.6]], 0.5);
	pad.shape(box(24, 40, 114, 62, 3), 1.1, 0.4).line([[60, 40], [60, 62]], 1.4);
	[24, 48, 72, 96].forEach((x, i) => {
		const b = box(x, 80, x + 18, 98 + (i === 1 ? 3 : 0), 3);
		if (i === 1) pad.wash(b, 0.6, 1);
		pad.shape(b, 1.2, 0.4);
		digit(pad, (i + 1) as 1 | 2 | 3 | 4, x + 6, 84, 0.9, 1);
	});
	return pad.done();
}

/** One small web page: a frame, its bar, a picture washed pink and two lines of text. */
function smallPage(pad: Pad, x: number, y: number, w: number, h: number) {
	pad.shape(box(x, y, x + w, y + h, 1.5), 1.1, 0.4);
	pad.thin([[x, y + h * 0.2], [x + w, y + h * 0.2]], 0.7, 0);
	const picture = box(x + w * 0.14, y + h * 0.32, x + w * 0.86, y + h * 0.62, 1);
	pad.wash(picture, 0.5, 1).shape(picture, 0.8, 0.3);
	pad.thin([[x + w * 0.14, y + h * 0.75], [x + w * 0.86, y + h * 0.75]], 0.7, 0);
	pad.thin([[x + w * 0.14, y + h * 0.88], [x + w * 0.6, y + h * 0.88]], 0.7, 0);
}

function hostComputer(): Sketch {
	const pad = new Pad(761);
	pad.shade(box(69, 114, 135, 120, 4), -0.4, 1.7);
	pad.shape(box(72, 10, 128, 114, 4), 1.9, 1);
	pad.tone(box(118, 14, 127, 110, 2), -0.9, 1.8, 0.05);
	smallPage(pad, 80, 20, 34, 44);
	for (const y of [74, 84, 94]) {
		pad.line([[80, y], [104, y]], 1);
		pad.dot([111, y], 1.4);
	}
	pad.shape(box(12, 44, 36, 86, 2), 1.5, 0.7);
	smallPage(pad, 15, 49, 18, 28);
	pad.dot([24, 82], 1);
	pad.shape(box(158, 48, 194, 75, 2), 1.5, 0.7);
	smallPage(pad, 163, 51, 26, 21);
	pad.shape([[154, 84], [198, 84], [194, 76], [158, 76]], 1.3, 0.5);
	pad.arrow([[68, 58], [54, 55], [42, 60]], 1.1, 5);
	pad.arrow([[132, 58], [142, 55], [152, 60]], 1.1, 5);
	return pad.done();
}

function hostHouse(): Sketch {
	const pad = new Pad(763);
	pad.shape([[60, 56], [100, 18], [140, 56]], 1.9, 0.9);
	pad.shape(box(68, 56, 132, 114, 4), 1.6, 0.8);
	pad.tone(box(122, 58, 131, 112, 2), -0.9, 1.8, 0.05);
	smallPage(pad, 78, 62, 36, 40);
	pad.line([[30, 115], [172, 115]], 1.1);
	pad.arrow([[24, 88], [40, 84], [58, 88]], 1.1, 5);
	pad.arrow([[178, 88], [160, 84], [142, 88]], 1.1, 5);
	return pad.done();
}

/** Every glossary term's candidates, in the trial page's order. */
export function termCandidates(): Record<Term, readonly Candidate[]> {
	const drawn: Record<Term, readonly Sketch[]> = {
		state: [stateValue(), stateScoreboard()],
		computed: [computedSum(), computedFire()],
		prop: [propSlot(), propBaton(), propFrame(), propSticker()],
		handle: [handleString(), handleRemote(), handleKite(), handleOnceThere()],
		storage: [storageCard(), storageDrawer()],
		shared: [sharedValue(), sharedShake()],
		route: [routeBar(), routeStreet()],
		slug: [slugBar(), slugDoors()],
		stream: [streamPage(), streamTap()],
		chunk: [chunkFiles(), chunkBar()],
		payload: [payloadEnvelope(), payloadRocket()],
		resume: [resumeChess(), resumeBook()],
		compile: [compilePress(), compileTranslate()],
		analyzer: [analyzerMap(), analyzerScan()],
		preset: [presetPlugs(), presetRadio()],
		host: [hostComputer(), hostHouse()],
	};
	const all = {} as Record<Term, readonly Candidate[]>;
	for (const term of Object.keys(drawn) as Term[]) all[term] = drawn[term].map((sketch, i) => ({ idea: TERM_IDEAS[term][i]!, sketch }));
	return all;
}

/** Room between the two halves of a sheet, so a stroke that runs past one edge never shows in the other. */
const GAP = 20;

/**
 * A drawing as one SVG mask sheet: the line work on the left, the pink wash on the right, both in black.
 * The card paints each half through `mask-image` in its own token colour, so one file serves light and dark.
 */
export function inkSheet(sketch: Sketch): string {
	if (sketch.labels.length > 0) throw new Error('A keyword drawing is a mask, so it carries no lettering.');
	const cover = sketch.cover ? `<mask id="c"><rect x="-10" y="-10" width="${WIDTH + 20}" height="${HEIGHT + 20}" fill="#fff"/><path d="${sketch.cover}"/></mask>` : '';
	const under = (body: string) => (sketch.cover ? `<g mask="url(#c)">${body}</g>` : body);
	const hatched = sketch.hatch ? under(`<path fill="none" stroke="#000" stroke-width=".8" stroke-linecap="round" d="${sketch.hatch}"/>`) : '';
	const pink = sketch.pink ? `<g transform="translate(${WIDTH + GAP})">${under(`<path stroke="#000" stroke-width="1.2" d="${sketch.pink}"/>`)}</g>` : '';
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH * 2 + GAP} ${HEIGHT}">${cover}${hatched}<path fill-opacity=".75" d="${sketch.fine}"/><path d="${sketch.ink}"/>${pink}</svg>\n`;
}
