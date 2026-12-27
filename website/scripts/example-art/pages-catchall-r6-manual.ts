// The flat-pack manual in a ring binder, for "One file for addresses of any length": the open binder, its paper tabs, and one page drawing per address.
// Run from website/: node --experimental-strip-types scripts/example-art/pages-catchall-r6-manual.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish } from './computed-chain-kit.ts';
import { part } from './storage-key2-browser.ts';

const WOOD = '#ecc995';
const W = 140;
const H = 86;
const FLOOR = 79;

// Every drawing below is placed in its own 140 x 86 frame of one sheet; `ox` is the frame's left edge.
let ox = 0;
const at = (pts: P[]): P[] => pts.map(([x, y]) => [x + ox, y] as P);
const ln = (s: Sheet, pts: P[], w = 1.4) => draw(s, at(pts), w);
const lp = (s: Sheet, pts: P[], w = 1.4) => loop(s, at(pts), w);
const hat = (s: Sheet, poly: P[], angle = -0.9, gap = 2.2) => shade(s, at(poly), angle, gap);
const wsh = (s: Sheet, poly: P[], colour: string) => dab(s, at(poly), colour);
const pt = (s: Sheet, x: number, y: number, r = 1.4) => dot(s, x + ox, y, r);

const turn = (pts: P[], pivot: P, degrees: number): P[] => {
	const a = (degrees * Math.PI) / 180;
	return pts.map(([x, y]) => {
		const [dx, dy] = [x - pivot[0], y - pivot[1]];
		return [pivot[0] + dx * Math.cos(a) - dy * Math.sin(a), pivot[1] + dx * Math.sin(a) + dy * Math.cos(a)] as P;
	});
};

// Hand-lettered digits and marks in a 4 x 6 box, for the manual's part counts.
const GLYPHS: Record<string, P[][]> = {
	'1': [[[1, 1.2], [2.3, 0], [2.3, 6]]],
	'2': [[[0.4, 1.4], [1.2, 0.2], [2.8, 0.2], [3.6, 1.4], [3.2, 2.8], [0.3, 6], [3.8, 6]]],
	'3': [[[0.4, 0.6], [1.6, 0], [3.2, 0.4], [3.4, 1.8], [2, 2.9], [3.6, 4], [3.4, 5.6], [1.8, 6.1], [0.3, 5.4]]],
	'4': [[[2.8, 6], [2.8, 0], [0.2, 4.2], [3.9, 4.2]]],
	'5': [[[3.6, 0], [0.8, 0], [0.5, 2.8], [2.2, 2.4], [3.6, 3.4], [3.5, 5.2], [2, 6.1], [0.3, 5.4]]],
	'6': [[[3.2, 0.3], [1.6, 0.6], [0.5, 3], [0.6, 5.2], [2, 6.1], [3.4, 5.3], [3.4, 3.8], [2, 3.1], [0.6, 3.8]]],
	x: [[[0.7, 2.4], [3.3, 5.4]], [[3.3, 2.4], [0.7, 5.4]]],
	'?': [[[0.5, 1.4], [1.4, 0.1], [3, 0.2], [3.6, 1.5], [2.2, 3.1], [2, 4.4]]],
	z: [[[0.4, 0.4], [3.6, 0.4], [0.4, 5.6], [3.6, 5.6]]],
};

function letter(s: Sheet, text: string, x: number, y: number, size = 1.3, w = 1.1) {
	let left = x;
	for (const char of text) {
		for (const stroke of GLYPHS[char] ?? []) ln(s, stroke.map(([gx, gy]) => [left + gx * size, y + gy * size] as P), w);
		if (char === '?') pt(s, left + 2 * size, y + 5.9 * size, 0.55 * size + 0.3);
		left += (char === 'x' ? 4.2 : 4.8) * size;
	}
}

interface Pose {
	head: P;
	hip: P;
	elbows: [P, P];
	hands: [P, P];
	knees: [P, P];
	feet: [P, P];
	face?: 'smile' | 'o' | 'flat' | 'shut';
}

// The manual's little person, all in pastel fills under dark ink so he reads on paper and on wood in both themes.
const SKIN = '#f8e4cf';
const TROUSERS = '#c9bda8';

// A limb as a closed outline `r` either side of its joints.
function limb(chain: P[], r: number): P[] {
	const left: P[] = [];
	const right: P[] = [];
	chain.forEach((p, i) => {
		const a = chain[Math.max(0, i - 1)]!;
		const b = chain[Math.min(chain.length - 1, i + 1)]!;
		const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		const [nx, ny] = [(-(b[1] - a[1]) / l) * r, ((b[0] - a[0]) / l) * r];
		left.push([p[0] + nx, p[1] + ny]);
		right.push([p[0] - nx, p[1] - ny]);
	});
	return [...left, ...right.reverse()];
}

function person(s: Sheet, pose: Pose): string {
	return part(s, () => {
		const { head, hip } = pose;
		const [dx, dy] = [hip[0] - head[0], hip[1] - head[1]];
		const len = Math.hypot(dx, dy);
		const [ux, uy] = [dx / len, dy / len];
		const neck: P = [head[0] + ux * 6.5, head[1] + uy * 6.5];
		const [nx, ny] = [-uy, ux];
		const torso: P[] = [
			[neck[0] + nx * 4.6, neck[1] + ny * 4.6],
			[hip[0] + nx * 4.2, hip[1] + ny * 4.2],
			[hip[0] - nx * 4.2, hip[1] - ny * 4.2],
			[neck[0] - nx * 4.6, neck[1] - ny * 4.6],
		];
		for (const side of [0, 1] as const) {
			const foot = pose.feet[side];
			const toe: P = [foot[0] + (side === 0 ? -2.6 : 2.6), foot[1] + 0.3];
			const leg = limb([[hip[0] + nx * (side === 0 ? 2 : -2), hip[1] + ny * (side === 0 ? 2 : -2)], pose.knees[side], foot], 1.9);
			wsh(s, leg, TROUSERS);
			lp(s, leg, 1);
			ln(s, [[foot[0], foot[1] - 0.6], toe], 2);
		}
		wsh(s, torso, BLUE);
		lp(s, torso, 1.3);
		for (const side of [0, 1] as const) {
			const shoulder: P = [neck[0] + nx * (side === 0 ? 3.4 : -3.4) + ux * 1.6, neck[1] + ny * (side === 0 ? 3.4 : -3.4) + uy * 1.6];
			const arm = limb([shoulder, pose.elbows[side], pose.hands[side]], 1.5);
			wsh(s, arm, SKIN);
			lp(s, arm, 0.9);
			const [hx, hy] = pose.hands[side];
			wsh(s, ellipse(hx, hy, 2, 2, 10), SKIN);
			lp(s, ellipse(hx, hy, 2, 2, 10), 0.9);
		}
		wsh(s, ellipse(head[0], head[1], 5.4, 5.8, 22), SKIN);
		lp(s, ellipse(head[0], head[1], 5.4, 5.8, 22), 1.3);
		const face = pose.face ?? 'smile';
		if (face === 'shut') {
			ln(s, [[head[0] - 3, head[1] - 0.6], [head[0] - 1, head[1] - 0.4]], 0.8);
			ln(s, [[head[0] + 1, head[1] - 0.4], [head[0] + 3, head[1] - 0.6]], 0.8);
		} else {
			pt(s, head[0] - 2, head[1] - 1, 0.75);
			pt(s, head[0] + 2, head[1] - 1, 0.75);
		}
		if (face === 'smile') ln(s, arc(head[0], head[1] + 1.2, 2.4, 1.6, 20, 160, 6), 0.8);
		if (face === 'flat') ln(s, [[head[0] - 1.6, head[1] + 2.6], [head[0] + 1.6, head[1] + 2.6]], 0.8);
		if (face === 'o') lp(s, ellipse(head[0], head[1] + 2.6, 1, 1.2, 8), 0.7);
	});
}

/** A person standing with feet at (x, FLOOR); hands and face can be changed. */
const standing = (x: number, change: Partial<Pose> = {}): Pose => ({
	head: [x, FLOOR - 39],
	hip: [x, FLOOR - 19],
	elbows: [[x - 6, FLOOR - 24], [x + 6, FLOOR - 24]],
	hands: [[x - 6, FLOOR - 16], [x + 6, FLOOR - 16]],
	knees: [[x - 3, FLOOR - 9], [x + 3, FLOOR - 9]],
	feet: [[x - 3.5, FLOOR], [x + 3.5, FLOOR]],
	...change,
});

const floor = (s: Sheet, x0: number, x1: number) => ln(s, [[x0, FLOOR + 0.5], [(x0 + x1) / 2, FLOOR + 0.2], [x1, FLOOR + 0.6]], 1);

// A panel of wood: wash, outline, hatched on its right edge.
function board(s: Sheet, poly: P[], hatchEdge?: P[], details = () => {}): string {
	return part(s, () => {
		wsh(s, poly, WOOD);
		lp(s, poly, 1.4);
		if (hatchEdge) hat(s, hatchEdge, -0.9, 1.6);
		details();
	});
}

function screwAt(s: Sheet, x: number, y: number, k = 1, tilt = 0) {
	const body = turn([[x, y], [x + 7 * k, y]], [x, y], tilt);
	const head = turn(arc(x - 1.2 * k, y, 1.4 * k, 2.2 * k, 90, 270, 8), [x, y], tilt);
	ln(s, head, 1);
	ln(s, body, 1.2);
	for (let i = 1; i < 4; i++) {
		const [tx, ty] = turn([[x + i * 1.6 * k, y - 1.1 * k], [x + i * 1.6 * k + 0.8 * k, y + 1.1 * k]], [x, y], tilt);
		ln(s, [tx!, ty!], 0.6);
	}
}

function hinge(s: Sheet, x: number, y: number) {
	lp(s, box(x, y, x + 5, y + 9), 1);
	lp(s, box(x + 5, y + 1, x + 9, y + 8), 1);
	pt(s, x + 2.5, y + 2.5, 0.6);
	pt(s, x + 2.5, y + 6.5, 0.6);
}

const knob = (s: Sheet, x: number, y: number, r = 1.8) => lp(s, ellipse(x, y, r, r, 10), 1);

// The closed wardrobe front, 48 wide and 66 tall, standing at x; `handles` false leaves the doors bare.
function wardrobe(s: Sheet, x: number, handles = true, doors = true, knobs = 2, inside = () => {}): string {
	const carcass = box(x, FLOOR - 68, x + 48, FLOOR - 3);
	ln(s, [[x - 2, FLOOR - 68], [x + 50, FLOOR - 68.3]], 1.6);
	for (const fx of [x + 3, x + 42]) ln(s, [[fx, FLOOR - 3], [fx, FLOOR], [fx + 3, FLOOR]], 1.2);
	const split = x + 24;
	return board(s, carcass, [[x + 44, FLOOR - 66], [x + 48, FLOOR - 66], [x + 48, FLOOR - 3], [x + 44, FLOOR - 3]], () => {
	if (doors) {
		ln(s, [[split, FLOOR - 64], [split, FLOOR - 26]], 1.1);
		ln(s, [[x + 2.5, FLOOR - 26], [x + 45.5, FLOOR - 26]], 1.1);
		if (handles) {
			ln(s, [[split - 3, FLOOR - 50], [split - 3, FLOOR - 42]], 1.5);
			ln(s, [[split + 3, FLOOR - 50], [split + 3, FLOOR - 42]], 1.5);
		}
	} else {
		lp(s, box(x + 3, FLOOR - 64, x + 45, FLOOR - 27), 0.9);
		ln(s, [[x + 4, FLOOR - 56], [x + 44, FLOOR - 56]], 0.8);
		ln(s, [[split, FLOOR - 56], [split, FLOOR - 52]], 0.8);
		hat(s, box(x + 4, FLOOR - 63, x + 44, FLOOR - 28), 1.2, 2.6);
	}
	ln(s, [[x + 2.5, FLOOR - 14.5], [x + 45.5, FLOOR - 14.5]], 1.1);
	if (knobs > 1) knob(s, split, FLOOR - 20);
	else for (const hx of [split - 0.6, split + 0.6]) pt(s, hx, FLOOR - 20, 0.5);
	knob(s, split, FLOOR - 9);
	inside();
	});
}

// The bunk bed, 76 wide, its left post at x; returns the pastel marks.
function bunk(s: Sheet, x: number, ladder = true): string {
	let marks = '';
	for (const top of [FLOOR - 58, FLOOR - 24]) {
		marks += part(s, () => {
			wsh(s, box(x + 4, top - 6, x + 72, top), GREEN);
			lp(s, roundRect(x + 4, top - 6, x + 72, top, 2), 1.1);
		});
		marks += board(s, box(x + 2, top, x + 74, top + 6));
	}
	for (const px of [x, x + 72]) marks += board(s, box(px, FLOOR - 72, px + 4, FLOOR));
	ln(s, [[x + 4, FLOOR - 72 + 4], [x + 72, FLOOR - 72 + 4]], 1.3);
	ln(s, [[x + 4, FLOOR - 72 + 8], [x + 40, FLOOR - 72 + 8]], 1.1);
	if (ladder) {
		for (const lx of [x + 78, x + 88]) ln(s, [[lx, FLOOR - 56], [lx, FLOOR]], 1.5);
		for (let y = FLOOR - 48; y < FLOOR; y += 11) ln(s, [[x + 78, y], [x + 88, y]], 1.2);
		ln(s, [[x + 78, FLOOR - 56], [x + 75, FLOOR - 58], [x + 74, FLOOR - 54]], 1.2);
		ln(s, [[x + 88, FLOOR - 56], [x + 85, FLOOR - 58], [x + 84, FLOOR - 54]], 1.2);
	}
	return marks;
}

const stars = (s: Sheet, x: number, y: number) => {
	for (const [sx, sy] of [[x, y], [x + 8, y - 4], [x + 15, y + 1]] as P[]) {
		ln(s, [[sx - 1.8, sy], [sx + 1.8, sy]], 0.8);
		ln(s, [[sx, sy - 1.8], [sx, sy + 1.8]], 0.8);
	}
};

const bang = (s: Sheet, x: number, y: number, dir: 1 | -1) => {
	for (const a of [-30, 0, 30]) {
		const r = (a * Math.PI) / 180;
		ln(s, [[x + Math.cos(r) * 3 * dir, y + Math.sin(r) * 3], [x + Math.cos(r) * 7 * dir, y + Math.sin(r) * 7]], 0.9);
	}
};

const s = sheet(52001);
let marks = '';
const frames: (() => void)[] = [
	// 0: no drawing for this address: the blank page, and a shrug.
	() => {
		marks += person(s, standing(70, { elbows: [[61, 50], [79, 50]], hands: [[57, 42], [83, 42]], face: 'flat' }));
		letter(s, '?', 66, 12, 2.2, 1.5);
		floor(s, 46, 94);
	},
	// 1: wardrobe: the finished wardrobe, its builder beside it with a thumb up.
	() => {
		marks += wardrobe(s, 36);
		marks += person(s, standing(106, { elbows: [[99, 54], [114, 46]], hands: [[100, 62], [113, 36]] }));
		ln(s, [[113, 36], [113, 31]], 1.6);
		floor(s, 24, 124);
	},
	// 2: wardrobe/doors: two doors, four hinges and a bag of screws.
	() => {
		for (const dx of [14, 42]) {
			marks += board(s, box(dx, 10, dx + 24, 70), [[dx + 21, 11], [dx + 24, 11], [dx + 24, 70], [dx + 21, 70]], () => {
				for (const hy of [16, 60]) lp(s, ellipse(dx + 3.5, hy, 1.2, 1.2, 8), 0.7);
			});
		}
		letter(s, '2x', 32, 72, 1.1);
		for (const [hx, hy] of [[84, 14], [98, 14], [84, 28], [98, 28]] as P[]) hinge(s, hx, hy);
		letter(s, '4x', 112, 22, 1.1);
		const bag: P[] = [[82, 50], [108, 50], [110, 76], [80, 76]];
		lp(s, bag, 1.2);
		ln(s, [[81, 54], [109, 54]], 0.8);
		for (const [sx, sy, t] of [[86, 62, 20], [94, 66, -30], [98, 59, 60], [88, 70, -10]] as const) screwAt(s, sx, sy, 0.8, t);
		letter(s, '16x', 112, 60, 1.1);
	},
	// 3: wardrobe/doors/hinges: one door on, hanging from its top hinge; he looks up at it.
	() => {
		marks += wardrobe(s, 18, false, false);
		const pivot: P = [66, 15];
		const door = turn(box(66, 15, 90, 53), pivot, -24);
		marks += board(s, door);
		hinge(s, 63, 13);
		for (const [a, b] of [[[94, 40], [99, 44]], [[96, 34], [101, 37]]] as [P, P][]) ln(s, [a, b], 0.8);
		marks += person(s, standing(112, { elbows: [[106, 52], [117, 44]], hands: [[104, 60], [114, 34]], face: 'o' }));
		ln(s, [[114, 34], [111, 27]], 1.8);
		floor(s, 10, 126);
	},
	// 4: wardrobe/doors/handles: the handles went on the inside, and so did he.
	() => {
		marks += wardrobe(s, 46, false, true, 2, () => {
			const gap = box(70, 16, 75, 52.5);
			wsh(s, gap, '#3b352d');
			ln(s, [[75, 15.5], [75.3, 53]], 1.2);
			for (const ex of [71.3, 73.9]) {
				wsh(s, ellipse(ex, 24, 1.3, 1.7, 10), '#fffdf8');
				pt(s, ex + 0.2, 24.4, 0.6);
			}
			for (const fy of [31, 34, 37, 40]) {
				wsh(s, ellipse(75.6, fy, 1.6, 1.3, 10), SKIN);
				lp(s, ellipse(75.6, fy, 1.6, 1.3, 10), 0.7);
			}
		});
		bang(s, 46, 30, -1);
		bang(s, 94, 40, 1);
		floor(s, 30, 112);
	},
	// 5: wardrobe/drawers: the drawer fronts, their sides and the knobs.
	() => {
		marks += board(s, box(12, 14, 62, 28));
		letter(s, '2x', 32, 30, 1.1);
		for (const sy of [46, 58]) marks += board(s, box(12, sy, 62, sy + 8));
		letter(s, '4x', 32, 69, 1.1);
		marks += board(s, [[74, 14], [122, 14], [128, 42], [80, 42]]);
		hat(s, [[74, 14], [122, 14], [128, 42], [80, 42]], 0.4, 3.4);
		letter(s, '2x', 96, 44, 1.1);
		for (const kx of [88, 104]) {
			knob(s, kx, 64, 4);
			ln(s, [[kx, 68], [kx, 72]], 1.4);
		}
		letter(s, '2x', 92, 74, 1.1);
	},
	// 6: wardrobe/drawers/runners: seen from the side, the drawer goes in at the front and out of the back.
	() => {
		marks += board(s, box(54, FLOOR - 68, 80, FLOOR - 3), [[76, FLOOR - 66], [80, FLOOR - 66], [80, FLOOR - 3], [76, FLOOR - 3]]);
		for (const fx of [56, 76]) ln(s, [[fx, FLOOR - 3], [fx, FLOOR]], 1.2);
		marks += board(s, box(40, 50, 54, 60));
		const out = turn(box(80, 50, 98, 60), [80, 60], 14);
		marks += board(s, out);
		for (const [a, b] of [[[101, 52], [107, 50]], [[102, 58], [109, 58]]] as [P, P][]) ln(s, [a, b], 0.8);
		marks += person(s, { ...standing(28, { elbows: [[33, 50], [35, 54]], hands: [[40, 52], [40, 57]], face: 'o' }), head: [26, 41], hip: [24, 60] });
		floor(s, 10, 120);
	},
	// 7: wardrobe/drawers/knobs: the knob came off in his hand, and he sat down hard.
	() => {
		marks += wardrobe(s, 16, true, true, 1);
		marks += person(s, {
			head: [96, 52],
			hip: [100, 72],
			elbows: [[90, 60], [108, 54]],
			hands: [[84, 58], [112, 46]],
			knees: [[90, 70], [108, 70]],
			feet: [[82, 78], [116, 78]],
			face: 'o',
		});
		knob(s, 112, 42, 2.4);
		stars(s, 90, 40);
		for (const [a, b] of [[[66, 59], [74, 55]], [[67, 64], [76, 64]]] as [P, P][]) ln(s, [a, b], 0.8);
		floor(s, 6, 130);
	},
	// 8: bunk-bed: the bunk bed with its ladder, someone already asleep on top.
	() => {
		marks += bunk(s, 22);
		marks += person(s, {
			head: [34, 12],
			hip: [56, 14],
			elbows: [[42, 18], [44, 10]],
			hands: [[48, 16], [40, 8]],
			knees: [[66, 13], [66, 15]],
			feet: [[76, 14], [76, 16]],
			face: 'shut',
		});
		letter(s, 'zz', 22, 2, 0.9, 0.9);
		floor(s, 14, 122);
	},
	// 9: bunk-bed/ladder: two rails, five rungs, two hooks.
	() => {
		for (const rx of [18, 34]) marks += board(s, box(rx, 6, rx + 6, 76));
		letter(s, '2x', 22, 78, 0.9);
		for (let i = 0; i < 5; i++) marks += board(s, box(56, 12 + i * 8, 92, 16 + i * 8));
		letter(s, '5x', 98, 26, 1.1);
		for (const hx of [62, 82]) ln(s, [[hx, 74], [hx, 60], [hx + 3, 56], [hx + 7, 58], [hx + 7, 62]], 1.8);
		letter(s, '2x', 98, 64, 1.1);
	},
	// 10: bunk-bed/ladder/rungs: the ladder is done, and there is one rung left over.
	() => {
		for (const rx of [30, 48]) marks += board(s, box(rx, 8, rx + 5, FLOOR));
		for (const ry of [20, 36, 52, 68]) ln(s, [[35, ry], [48, ry]], 2);
		marks += person(s, standing(94, { elbows: [[86, 54], [103, 54]], hands: [[84, 50], [106, 50]], face: 'flat' }));
		marks += board(s, turn(box(80, 46, 112, 50), [96, 48], -8));
		letter(s, '?', 92, 14, 1.8, 1.3);
		floor(s, 20, 124);
	},
	// 11: bunk-bed/ladder/hooks: the ladder holds, and he climbs straight into the ceiling.
	() => {
		ln(s, [[0, 3], [70, 3.4], [140, 3]], 1.4);
		hat(s, box(0, -4, 140, 3), 0.5, 3);
		marks += bunk(s, 10, false);
		for (const lx of [88, 98]) ln(s, [[lx, FLOOR - 58], [lx, FLOOR]], 1.5);
		for (let y = FLOOR - 48; y < FLOOR; y += 11) ln(s, [[88, y], [98, y]], 1.2);
		for (const lx of [88, 98]) ln(s, [[lx, FLOOR - 58], [lx - 3, FLOOR - 60], [lx - 4, FLOOR - 56]], 1.4);
		marks += person(s, {
			head: [93, 9.5],
			hip: [93, 30],
			elbows: [[86, 20], [100, 20]],
			hands: [[88, 26], [98, 26]],
			knees: [[86, 36], [100, 42]],
			feet: [[88, 42], [98, 53]],
			face: 'shut',
		});
		stars(s, 104, 10);
		floor(s, 4, 120);
	},
	// 12: bunk-bed/slats: a stack of fourteen slats.
	() => {
		for (let i = 0; i < 7; i++) marks += board(s, box(14 + (i % 2) * 3, 66 - i * 6, 104 + (i % 2) * 3, 70 - i * 6));
		letter(s, '14x', 114, 44, 1.3);
		floor(s, 8, 130);
	},
	// 13: bunk-bed/slats/count: the slats laid out and counted: thirteen.
	() => {
		for (let i = 0; i < 13; i++) marks += board(s, box(8 + i * 6.4, 40, 12 + i * 6.4, FLOOR - 1));
		marks += person(s, standing(112, { elbows: [[104, 52], [119, 52]], hands: [[96, 46], [118, 62]], face: 'o' }));
		letter(s, '13?', 98, 12, 1.6, 1.3);
		floor(s, 4, 132);
	},
	// 14: bunk-bed/slats/lay: one slat short, and he sinks through the gap.
	() => {
		marks += board(s, box(8, 44, 132, 50));
		for (const lx of [10, 126]) marks += board(s, box(lx, 50, lx + 4, FLOOR));
		for (let x = 12; x < 128; x += 8) if (x < 60 || x > 76) marks += board(s, box(x, 41.5, x + 6, 44));
		marks += person(s, {
			head: [34, 32],
			hip: [68, 50],
			elbows: [[44, 26], [50, 30]],
			hands: [[40, 20], [54, 24]],
			knees: [[86, 38], [88, 40]],
			feet: [[102, 34], [104, 36]],
			face: 'o',
		});
		ln(s, arc(68, 52, 8, 4, 20, 160, 8), 0.8);
		floor(s, 4, 136);
	},
];

frames.forEach((paint, i) => {
	ox = i * W;
	paint();
});
ox = 0;
write('flatpack-pages', finish(s, `0 0 ${W * frames.length} ${H}`, [], marks));

// The open binder, 200 x 150: back board, three rings, and the page.
{
	const b = sheet(52101);
	const board: P[] = roundRect(3, 7, 163, 147, 4);
	loop(b, board, 1.6);
	shade(b, box(4, 8, 15, 146), -0.9, 2);
	const page: P[] = box(16, 12, 158, 144);
	for (const dx of [1.6, 3.2]) draw(b, [[158 + dx, 14], [158 + dx, 143]], 0.6);
	loop(b, box(7, 24, 13, 132), 1.2);
	for (const ry of [36, 78, 120]) {
		loop(b, ellipse(22, ry, 1.9, 1.9, 10), 0.8);
		loop(b, ellipse(15.5, ry, 7.5, 2.8, 20), 1.8);
	}
	loop(b, page, 1.3);
	// A manual page is white in light and dark ground in dark, so it gets its own paper rather than the kit's tan.
	const paper = `<path class="pg" d="${pathOf(page, true)}"/>`;
	const style = '<style>.pg{fill:#fffdf8}@media(prefers-color-scheme:dark){.pg{fill:#2b2823}}</style>';
	write('flatpack-binder', svg(b, '0 0 200 150').replace('</style>', `</style>${style}${paper}`));
}

// The divider tabs, 40 x 16 each: yellow, then blue, side by side.
{
	const t = sheet(52201);
	let tabMarks = '';
	[YELLOW, BLUE].forEach((colour, i) => {
		const shape = [...roundRect(i * 40 - 4, 1, i * 40 + 39, 15, 3.5)].map(([x, y]) => [Math.max(x, i * 40), y] as P);
		tabMarks += part(t, () => {
			dab(t, shape, colour);
			loop(t, shape, 1.1);
		});
	});
	write('flatpack-tabs', finish(t, '0 0 80 16', [], tabMarks));
}

// The sticky flags, 36 x 18 each: pink, then green, with a curled corner.
{
	const f = sheet(52301);
	let flagMarks = '';
	[PINK, GREEN].forEach((colour, i) => {
		const x = i * 36;
		const shape: P[] = [[x + 1, 17], [x + 1, 1.5], [x + 29, 1], [x + 35, 6.5], [x + 35, 17]];
		flagMarks += part(f, () => {
			dab(f, shape, colour);
			loop(f, shape, 1.1);
			draw(f, [[x + 29, 1.2], [x + 29.5, 6.5], [x + 34.8, 6.5]], 0.8);
		});
	});
	write('flatpack-flags', finish(f, '0 0 72 18', [], flagMarks));
}

// A step number's ring, 14 x 14.
{
	const r = sheet(52401);
	loop(r, ellipse(7, 7, 5.8, 5.8, 22), 1.4);
	write('flatpack-ring', finish(r, '0 0 14 14', []));
}

// The leftover screw, 20 x 10: steel grey under dark ink, so it reads in both themes.
{
	const c = sheet(52501);
	const head = [...arc(4.5, 5, 3, 4.2, 90, 270, 10)];
	const shank: P[] = [[4.5, 3.1], [14, 3.5], [18.8, 5], [14, 6.5], [4.5, 6.9]];
	const steel = part(c, () => {
		dab(c, [...head, [4.5, 1], [4.5, 9]], '#d5d8dc');
		dab(c, shank, '#d5d8dc');
		loop(c, [...head], 1.1);
		draw(c, [[4.5, 0.9], [4.5, 9.1]], 1.1);
		draw(c, [[1.9, 5], [3.8, 5]], 0.9);
		loop(c, shank, 1.1);
		for (const tx of [6.5, 8.8, 11.1, 13.4]) draw(c, [[tx, 3.4], [tx + 1.4, 6.7]], 0.7);
	});
	write('flatpack-screw', finish(c, '0 0 20 10', [], steel));
}
