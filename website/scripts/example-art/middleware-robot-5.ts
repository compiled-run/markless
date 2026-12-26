// The kettle robot: an enamel kettle for a body, bottle-cap eyes and a thermometer taped where its mouth should be; tin-can legs, dryer-hose arms with oven mitts, a saucer of things to pop in its lid, a to-do list, a teddy, an easel.
// Run from website/: node --experimental-strip-types scripts/example-art/middleware-robot-5.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { finish } from './shared-kit.ts';

const NAME = 'middleware-robot-5';
const ENAMEL = '#9fd6c2';
const STEEL = '#cfd6dd';
const GRIP = '#4a4039';
const GLASS = '#eef6fb';
const MERCURY = '#e0574a';
const MITT = '#f0957a';
const WHITE = '#fffaf0';
const TAPE = '#efdfae';
const TIN = '#c4ccd4';
const ICE = '#cfe9f7';
const FROST = '#e4f3fc';
const TEABAG = '#dcbc8c';
const CHILI = '#e0473c';
const GREEN = '#8fc07a';
const BLUE = '#7fb0d8';
const SKY = '#a9d4f0';
const BEAR = '#c8935f';
const MUZZLE = '#ecd2a8';
const WOOD = '#c89464';
const RIM = '#a9cbe8';

type Box = readonly [x: number, y: number, w: number, h: number];
type At = (pts: P[]) => P[];

// Each filled shape is its own wash-then-ink layer, so a shape drawn later covers the lines under it; marks on pastels stay dark ink in both themes.
let chunks: string[] | undefined;
let base = { ink: 0, hatch: 0, wash: 0 };
function flush(s: Sheet) {
	if (!chunks) return;
	const wash = s.wash.slice(base.wash);
	const ink = s.ink.slice(base.ink);
	const hatch = s.hatch.slice(base.hatch);
	s.wash = s.wash.slice(0, base.wash);
	s.ink = s.ink.slice(0, base.ink);
	s.hatch = s.hatch.slice(0, base.hatch);
	if (wash || ink || hatch) chunks.push(wash + (hatch ? `<path class="oah" d="${hatch}"/>` : '') + (ink ? `<path class="oa" d="${ink}"/>` : ''));
}
function layered(s: Sheet, marks: () => void): string {
	chunks = [];
	base = { ink: s.ink.length, hatch: s.hatch.length, wash: s.wash.length };
	marks();
	flush(s);
	const out = chunks.join('');
	chunks = undefined;
	return out;
}

const fill = (s: Sheet, pts: P[], colour: string, w = 1.1) => {
	flush(s);
	s.wash += `<path fill="${colour}" d="${pathOf(pts, true)}"/>`;
	dab(s, pts, colour);
	loop(s, pts, w);
	flush(s);
};

/** The outline of a thick limb along a polyline, `w` half-width, round at both ends. */
function limbShape(pts: P[], w: number): P[] {
	const side = (sign: number) =>
		pts.map(([x, y], i) => {
			const [ax, ay] = pts[Math.max(0, i - 1)] ?? [x, y];
			const [bx, by] = pts[Math.min(pts.length - 1, i + 1)] ?? [x, y];
			const len = Math.hypot(bx - ax, by - ay) || 1;
			return [x - ((by - ay) / len) * w * sign, y + ((bx - ax) / len) * w * sign] as P;
		});
	const [sx, sy] = pts[0] ?? [0, 0];
	const [ex, ey] = pts[pts.length - 1] ?? [0, 0];
	const [px, py] = pts[pts.length - 2] ?? [sx, sy];
	const [qx, qy] = pts[1] ?? [ex, ey];
	const endAngle = (Math.atan2(ey - py, ex - px) * 180) / Math.PI;
	const startAngle = (Math.atan2(sy - qy, sx - qx) * 180) / Math.PI;
	return [...side(1), ...arc(ex, ey, w, w, endAngle + 90, endAngle - 90, 6), ...side(-1).reverse(), ...arc(sx, sy, w, w, startAngle + 90, startAngle - 90, 6)];
}

const rect = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0 + 0.2], [x1 + 0.2, y1], [x0 - 0.2, y1 - 0.1]];
const mirror = (pts: P[]): P[] => pts.map(([x, y]) => [184 - x, y]);

/** One drawing in scene units: its viewBox is its box, so it lays over the scene 1:1. */
function sprite(name: string, seed: number, [x, y, w, h]: Box, marks: (s: Sheet, at: At) => void) {
	const s = sheet(seed);
	write(`${NAME}-${name}`, finish(s, `${x} ${y} ${w} ${h}`, [], layered(s, () => marks(s, (pts) => pts))));
}

/** Frames of one box side by side, for `background-size: N00% 100%`; each frame is drawn in scene units. */
function frames(name: string, seed: number, [x, y, w, h]: Box, count: number, marks: (s: Sheet, at: At, i: number) => void) {
	const s = sheet(seed);
	let out = '';
	for (let i = 0; i < count; i++) {
		const at: At = (pts) => pts.map(([px, py]) => [px - x + i * w, py - y]);
		out += layered(s, () => marks(s, at, i));
	}
	write(`${NAME}-${name}`, finish(s, `0 0 ${w * count} ${h}`, [], out));
}

// The floor line in the page's ink, the to-do list taped to the wall, the saucer on the floor.
{
	const s = sheet(55001);
	draw(s, [[0, 156], [70, 156.3], [140, 155.8], [200, 156]], 1.5);
	const paper = layered(s, () => {
		fill(s, [[4, 4], [57, 3.4], [57.6, 77], [4.4, 77.6]], WHITE, 1.3);
		for (const y of [26, 47, 68]) draw(s, [[9, y], [53, y - 0.3]], 0.5);
		fill(s, [[23, 0.4], [38, 1.2], [37.4, 7], [22.6, 6.4]], TAPE, 0.8);
		fill(s, ellipse(72, 184, 50, 9.4, 36), RIM, 1.3);
		fill(s, ellipse(72, 183.4, 45.6, 7.6, 36), WHITE, 0.8);
		draw(s, arc(72, 183.2, 30, 4.6, 0, 360, 30), 0.5);
	});
	write(`${NAME}-back`, finish(s, '0 0 200 200', [], paper));
}

// The kettle: legs, body, the spout with its whistle cap, the handle on top, two shoulder bolts.
const BODY: P[] = [[112, 68], [120, 72], [127, 79], [132, 88], [136, 98], [138, 108], [137, 118], [134, 126], [128, 131], [120, 133]];
const body: P[] = [...BODY, ...mirror(BODY).reverse()];
sprite('body', 55101, [38, 30, 124, 128], (s) => {
	for (const x of [70, 100]) {
		fill(s, rect(x, 129, x + 14, 152), TIN, 1.2);
		for (const y of [135, 141, 147]) draw(s, [[x + 0.6, y], [x + 13.4, y + 0.2]], 0.5);
		fill(s, ellipse(x + 7, 153.4, 10, 2.8, 16), GRIP, 1);
	}
	fill(s, body, ENAMEL, 1.5);
	shade(s, [[124, 80], [133, 92], [136.6, 108], [134, 123], [127, 129.6], [130, 112], [129.4, 96]], -0.9, 2.4);
	draw(s, [[56, 127.6], [92, 128.6], [128, 127.6]], 0.7);
	for (const [x, y] of [[58, 84], [126, 84], [55, 117], [129, 117]] as const) dot(s, x, y, 1.1);
	fill(s, [[54, 94], [63, 90], [66, 94.4], [57, 98.6]], TAPE, 0.8);
	for (const [x, y] of [[48, 112], [136, 112]] as const) {
		fill(s, ellipse(x, y, 4.2, 4.2, 14), STEEL, 1);
		draw(s, [[x - 2, y], [x + 2, y]], 0.7);
	}
	fill(s, [[127.6, 85], [140, 77.4], [150.6, 67.4], [155, 64.4], [159.4, 69.2], [151, 80.4], [138.6, 99.6]], ENAMEL, 1.3);
	shade(s, [[133, 97], [149, 79], [157.4, 70.4], [151, 80.4], [138.6, 99]], -0.6, 1.8);
	fill(s, ellipse(156.6, 66.4, 4, 3.4, 14), STEEL, 1.1);
	dot(s, 157.2, 65.6, 0.9);
	for (const [from, to] of [[[79, 69], [77, 44]], [[105, 69], [107, 44]]] as const) fill(s, limbShape([from, to], 2), STEEL, 1);
	fill(s, [[70, 37.6], [114, 37], [114.6, 45.6], [70.4, 46.2]], GRIP, 1.2);
	// The thermometer taped on as a mouth, its bulb at the left, and the tape the reading is written on; the mercury is its own drawing.
	fill(s, [[66, 108.6], [118, 108.6], [120.4, 111.6], [118, 114.6], [66, 114.6]], GLASS, 1.1);
	for (let x = 72; x <= 114; x += 6) draw(s, [[x, 108.9], [x, 110.4]], 0.5);
	fill(s, ellipse(63, 111.6, 5.6, 5.4, 18), MERCURY, 1.2);
	fill(s, [[113, 106], [120.6, 106.6], [119.6, 117], [112, 116.4]], TAPE, 0.8);
	fill(s, [[80.6, 118], [105.4, 117.4], [105.2, 127.2], [80.8, 127.6]], TAPE, 0.9);
});

// The lid on its rim, hinged at the left, and its black knob.
sprite('lid', 55201, [66, 48, 52, 24], (s) => {
	fill(s, [...arc(92, 69, 22, 10.6, 180, 360, 20), [114, 70.6], [70, 70.6]], ENAMEL, 1.3);
	fill(s, rect(89.6, 56.6, 94.4, 60), GRIP, 0.8);
	fill(s, ellipse(92, 55.4, 4.6, 3.4, 14), GRIP, 1);
	draw(s, arc(92, 69, 16, 6, 200, 250, 6), 0.6);
});

// Bottle-cap eyes: cosy, frozen, boiling.
function cap(s: Sheet, at: At, cx: number, cy: number) {
	const crimp = Array.from({ length: 42 }, (_, i) => {
		const a = (i / 42) * Math.PI * 2;
		const r = 8 + (i % 2 ? 0.55 : -0.4);
		return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as P;
	});
	fill(s, at(crimp), YELLOW, 1);
	draw(s, at(arc(cx, cy, 5.8, 5.8, 0, 360, 22)), 0.5);
}
frames('face', 55301, [64, 64, 56, 30], 3, (s, at, i) => {
	for (const [cx, side] of [[78, -1], [106, 1]] as const) {
		const cy = 82;
		cap(s, at, cx, cy);
		if (i === 0) draw(s, at(arc(cx, cy + 2, 3.6, 3, 200, 340, 8)), 1.5);
		if (i === 1) {
			dot(s, ...(at([[cx + side * 0.6, cy - 2]])[0] ?? [0, 0]), 1.25);
			draw(s, at([[cx - 5, 70.6], [cx - 2.6, 69], [cx, 70.6], [cx + 2.6, 69], [cx + 5, 70.6]]), 1);
		}
		if (i === 2) {
			const spiral = Array.from({ length: 26 }, (_, n) => {
				const a = n * 0.55 * side;
				const r = 0.4 + n * 0.19;
				return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as P;
			});
			draw(s, at(spiral), 1.1);
			draw(s, at([[cx - side * 6, 68.4], [cx + side * 4, 72.4]]), 1.7);
		}
	}
});

sprite('mercury', 55501, [66, 110, 50, 4], (s) => {
	fill(s, [[65.4, 110.6], [115, 110.6], [115.6, 112], [115, 113.4], [65.4, 113.4]], MERCURY, 0.5);
});
// Dryer-hose arms with oven mitts; the right arm is the left one mirrored.
const ARM: P[] = [[48, 112], [42.4, 121], [38, 130]];
const MITT_SHAPE: P[] = [[28, 130], [43, 130], [45, 134], [48.4, 135.6], [49, 140], [45.4, 142.4], [43, 148], [38, 152], [32, 151.4], [28, 146.4], [26.6, 138]];
function armDraw(s: Sheet, flip: boolean) {
	const m = (pts: P[]) => (flip ? mirror(pts) : pts);
	fill(s, m(limbShape(ARM, 4.1)), STEEL, 1.1);
	for (let t = 0.12; t < 0.95; t += 0.11) {
		const seg = t < 0.5 ? 0 : 1;
		const k = seg ? (t - 0.5) * 2 : t * 2;
		const [ax, ay] = ARM[seg] ?? [0, 0];
		const [bx, by] = ARM[seg + 1] ?? [0, 0];
		const x = ax + (bx - ax) * k;
		const y = ay + (by - ay) * k;
		const len = Math.hypot(bx - ax, by - ay);
		const nx = -(by - ay) / len;
		const ny = (bx - ax) / len;
		draw(s, m([[x - nx * 3.6, y - ny * 3.6], [x + nx * 3.6, y + ny * 3.6]]), 0.5);
	}
	fill(s, m(MITT_SHAPE), MITT, 1.2);
	draw(s, m([[30, 137], [40, 149]]), 0.5);
	draw(s, m([[29, 143], [35, 150.6]]), 0.5);
	draw(s, m([[35, 134], [43.6, 144]]), 0.5);
	fill(s, m([[27.6, 128], [43.4, 128], [43.8, 133.6], [27.4, 133.6]]), WHITE, 1);
}
sprite('arm-left', 55701, [14, 104, 40, 52], (s) => armDraw(s, false));
sprite('arm-right', 55801, [130, 104, 40, 52], (s) => armDraw(s, true));

// A small paintbrush held in the right mitt, bristles dipped blue.
sprite('brush', 55901, [140, 126, 24, 32], (s) => {
	fill(s, limbShape([[146.6, 130], [153.4, 146.6]], 1.4), WOOD, 0.9);
	fill(s, [[151.8, 146.2], [155.4, 144.8], [156.8, 149], [153.4, 150.4]], STEEL, 0.8);
	fill(s, [[153.4, 150.2], [156.8, 148.8], [159, 154.6], [157.4, 157], [155.2, 155.6]], BLUE, 0.9);
});

// The teddy on the floor: calm, hugged and happy, squeezed with one button eye gone.
frames('teddy', 56001, [148, 104, 48, 52], 3, (s, at, i) => {
	for (const x of [161, 183]) fill(s, at(ellipse(x, 150.6, 6.4, 4.2, 14)), BEAR, 1.1);
	fill(s, at(ellipse(172, 139.4, 13, 11.6, 24)), BEAR, 1.3);
	fill(s, at(ellipse(172, 142, 7, 6.4, 16)), MUZZLE, 0.8);
	fill(s, at(limbShape([[162.4, 132], [157.6, 142.4]], 3.6)), BEAR, 1.1);
	fill(s, at(limbShape([[181.6, 132], [186.4, 142.4]], 3.6)), BEAR, 1.1);
	for (const x of [163, 181]) {
		fill(s, at(ellipse(x, 111.6, 4.8, 4.6, 14)), BEAR, 1.1);
		dab(s, at(ellipse(x, 112, 2.2, 2.2, 10)), MUZZLE);
	}
	fill(s, at(ellipse(172, 120.6, 11.4, 10.2, 26)), BEAR, 1.3);
	fill(s, at(ellipse(172, 125, 5.2, 3.8, 16)), MUZZLE, 0.8);
	fill(s, at(ellipse(172, 123.4, 1.9, 1.3, 10)), GRIP, 0.6);
	const button = (x: number, y: number) => {
		fill(s, at(ellipse(x, y, 2.1, 2.1, 12)), GRIP, 0.7);
	};
	if (i === 0) {
		button(167.4, 118);
		button(176.6, 118);
		draw(s, at(arc(172, 125.6, 2.4, 1.6, 20, 160, 6)), 0.8);
	}
	if (i === 1) {
		for (const x of [167.4, 176.6]) draw(s, at(arc(x, 119, 2.4, 2, 200, 340, 6)), 1.1);
		for (const x of [164.4, 179.6]) dab(s, at(ellipse(x, 123.6, 2.6, 1.7, 10)), PINK);
		draw(s, at(arc(172, 125.2, 3, 2.2, 20, 160, 6)), 0.9);
	}
	if (i === 2) {
		loop(s, at(ellipse(167.4, 118, 2.8, 3.1, 12)), 0.8);
		button(167.4, 118.4);
		draw(s, at([[175.2, 117], [177, 119.2], [176, 120.4], [178, 121.6]]), 0.6);
		fill(s, at(ellipse(172, 127, 1.6, 1.9, 10)), GRIP, 0.6);
	}
});
// The button eye that pops off a squeezed teddy.
sprite('button', 56101, [173.6, 115, 6, 6], (s) => {
	fill(s, ellipse(176.6, 118, 2.1, 2.1, 12), GRIP, 0.7);
});

// The easel and its blank canvas.
sprite('easel', 56201, [146, 74, 54, 84], (s) => {
	for (const pts of [[[173, 78], [173, 152]], [[170, 76], [151, 155]], [[176, 76], [195, 155]]] as P[][]) fill(s, limbShape(pts, 1.6), WOOD, 1);
	fill(s, rect(155, 79, 194, 115.6), WHITE, 1.3);
	fill(s, rect(153, 115.4, 196, 119.4), WOOD, 1);
});
// What ends up on the canvas: one frozen dot, a cosy painting, a scribble at full boil.
frames('art', 56301, [155, 79, 39, 37], 3, (s, at, i) => {
	if (i === 0) fill(s, at(ellipse(182, 108, 3.2, 3, 12)), BLUE, 0.8);
	if (i === 1) {
		fill(s, at([[156, 80], [193, 80], [193, 101], [156, 103]]), SKY, 0.4);
		fill(s, at(ellipse(183, 88, 5, 5, 16)), YELLOW, 0.9);
		fill(s, at([[156, 103], [164, 96], [173, 99], [181, 94], [193, 99], [193, 114.6], [156, 114.6]]), GREEN, 0.9);
		draw(s, at([[166, 112], [166, 104]]), 0.7);
		fill(s, at(ellipse(166, 102.6, 2.6, 2.6, 10)), PINK, 0.7);
		dot(s, ...(at([[166, 102.6]])[0] ?? [0, 0]), 0.7);
	}
	if (i === 2) {
		const jag = (colour: string, pts: P[]) => fill(s, at(limbShape(pts, 1.3)), colour, 0.5);
		jag(CHILI, [[158, 84], [170, 108], [176, 82], [184, 110], [190, 86]]);
		jag(BLUE, [[157, 110], [168, 88], [178, 112], [192, 96]]);
		jag(YELLOW, [[160, 96], [189, 104], [163, 90]]);
		for (const [x, y, r] of [[166, 96, 3.4], [186, 90, 2.6], [174, 104, 2.8]] as const) fill(s, at(ellipse(x, y, r, r * 0.9, 12)), PINK, 0.6);
	}
});

// Paint flung everywhere at full boil, in three bursts: each frame keeps the last one's splats.
const SPLATS: [number, number, number, string][][] = [
	[[146, 60, 4.6, CHILI], [196, 128, 4, BLUE], [128, 118, 3.4, YELLOW]],
	[[30, 40, 4.2, BLUE], [118, 172, 5, CHILI], [182, 40, 4.6, YELLOW], [64, 92, 3.2, PINK]],
	[[12, 120, 4.8, YELLOW], [160, 186, 5.4, BLUE], [100, 24, 3.8, CHILI], [138, 140, 3.4, PINK], [190, 168, 3.6, CHILI]],
];
frames('splats', 56401, [0, 0, 200, 200], 3, (s, at, i) => {
	for (const burst of SPLATS.slice(0, i + 1))
		for (const [x, y, r, colour] of burst) {
			const blob = Array.from({ length: 16 }, (_, n) => {
				const a = (n / 16) * Math.PI * 2;
				const k = r * (n % 3 === 0 ? 1.35 : 0.9);
				return [x + Math.cos(a) * k, y + Math.sin(a) * k * 0.9] as P;
			});
			fill(s, at(blob), colour, 0.6);
			for (const [dx, dy] of [[r + 3, -2], [-r - 2, 2.4]]) fill(s, at(ellipse(x + dx, y + dy, 1, 1, 8)), colour, 0.4);
		}
});

// Steam from the spout: a cosy wisp, the puffs of a kettle near the boil, the whistling jet, a puff of frost.
frames('steam', 56501, [146, 0, 62, 76], 4, (s, at, i) => {
	const puff = (x: number, y: number, r: number, colour = WHITE) => {
		const blob = Array.from({ length: 28 }, (_, n) => {
			const a = (n / 28) * Math.PI * 2;
			const k = r * (1 + 0.09 * Math.abs(Math.sin(a * 2.5 + x)));
			return [x + Math.cos(a) * k, y + Math.sin(a) * k * 0.84] as P;
		});
		fill(s, at(blob), colour, 0.9);
	};
	if (i === 0) {
		puff(161, 56, 3.2);
		puff(166, 45, 4.4);
		puff(171, 31, 5.6);
	}
	if (i === 1) {
		puff(162, 55, 4.2);
		puff(171, 42, 6);
		puff(181, 26, 8);
		puff(190, 10, 7);
	}
	if (i === 2) {
		fill(s, at([[157, 63], [176, 46], [192, 30], [198, 36], [182, 52], [161, 67.6]]), WHITE, 1);
		for (const [x, y] of [[172, 56], [184, 45]] as const) draw(s, at([[x, y], [x + 3, y + 2]]), 0.6);
		puff(191, 24, 7.4);
		puff(184, 12, 6);
		puff(179, 34, 4.6);
	}
	if (i === 3) {
		puff(162, 56, 4.4, FROST);
		puff(169, 52, 3.2, FROST);
		for (const [x, y] of [[166, 44], [175, 58], [157, 49]] as const) {
			draw(s, at([[x - 1.6, y], [x + 1.6, y]]), 0.7);
			draw(s, at([[x, y - 1.6], [x, y + 1.6]]), 0.7);
		}
	}
});

// Frost on a frozen robot: icicles on the handle and under the kettle, frost on its shoulders and mitts.
const icicle = (s: Sheet, x: number, y: number, len: number) => fill(s, [[x - 1.8, y], [x + 1.8, y], [x + 0.2, y + len], [x - 0.3, y + len - 0.4]], ICE, 0.8);
sprite('frost', 56601, [14, 30, 156, 124], (s) => {
	for (const [x, len] of [[74, 6], [82, 8], [96, 5], [108, 7.4]] as const) icicle(s, x, 45.6, len);
	for (const [x, len] of [[62, 6.4], [92, 8], [122, 5.6]] as const) icicle(s, x, 129.6, len);
	for (const pts of [
		[[60, 76], [70, 70.6], [74, 74], [64, 80], [56, 82]],
		[[114, 70.6], [124, 76], [128, 82], [120, 79], [112, 74]],
	] as P[][])
		fill(s, pts, FROST, 0.7);
	for (const x of [29, 155]) fill(s, [[x - 2.6, 150], [x + 4, 151.4], [x + 1, 154.6], [x - 3, 153.6]], FROST, 0.7);
});
// The icicle on the spout's whistle, which snaps off.
sprite('icicle', 56701, [153, 68, 8, 14], (s) => icicle(s, 157, 69, 11));

// Things to pop in the lid: an ice cube, a tea bag, a chili.
frames('food', 56801, [0, 0, 26, 26], 3, (s, at, i) => {
	if (i === 0) {
		fill(s, at([[6, 10.6], [10.4, 6], [22, 6.4], [18, 11]]), FROST, 0.9);
		fill(s, at([[18, 11], [22, 6.4], [22.4, 18.6], [18.4, 23]]), BLUE, 0.9);
		fill(s, at([[6, 10.6], [18, 11], [18.4, 23], [6.2, 22.6]]), ICE, 1.1);
		draw(s, at([[8.6, 13.4], [8.6, 17]]), 0.8);
	}
	if (i === 1) {
		draw(s, at([[13, 8], [15, 5], [18, 3.6]]), 0.6);
		fill(s, at([[6.4, 9], [19.6, 8.6], [20.4, 23.4], [6, 23.6]]), TEABAG, 1.1);
		fill(s, at([[10.4, 7.6], [15.6, 7.4], [15.8, 10], [10.4, 10.2]]), STEEL, 0.6);
		for (const [x, y] of [[10, 15], [15, 18], [12, 20.4], [16.4, 13.6]] as const) dot(s, ...(at([[x, y]])[0] ?? [0, 0]), 0.55);
		fill(s, at([[17, 0.8], [24.6, 1.4], [24.2, 7.2], [16.6, 6.6]]), YELLOW, 0.8);
	}
	if (i === 2) {
		fill(s, at(limbShape([[4.6, 21.4], [9.6, 19.4], [15.4, 14.6], [19.4, 9.6]], 3.8)), CHILI, 1.2);
		draw(s, at([[8, 18.6], [14, 14]]), 0.5);
		fill(s, at(ellipse(20.4, 8.4, 3.4, 2.6, 12)), GREEN, 0.9);
		fill(s, at(limbShape([[21.6, 6.8], [23.4, 3.4], [22.6, 1.6]], 0.8)), GREEN, 0.6);
	}
});

// The to-do list's tick boxes: empty, ticked.
frames('tick', 57001, [0, 0, 12, 12], 2, (s, at, i) => {
	loop(s, at(rect(2, 2.4, 10, 10.2)), 0.9);
	if (i === 1) draw(s, at([[2.6, 5.4], [5.4, 9], [11.4, 0.8]]), 1.5);
});
