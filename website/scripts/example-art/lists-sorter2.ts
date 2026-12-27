// The shape sorter, one at a time, for the Lists drag and drop sample: a playroom, a toy box at three-quarter view with three holes on its lid and a clear front, a play mat for the shapes still to come, and the grown-up holding the next shape out.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 320. The lid's back edge is y 140, its front edge y 176, slanting 30 to the right going back; the box front spans x 10 to 196 and y 176 to 314, in three columns of 62, with the clear window y 184 to 280 and a solid band below it. Hole k sits at (56 + 62k, 158).
const LID_BACK = 140;
const LID_FRONT = 176;
const SLANT = 30;
const LEFT = 10;
const RIGHT = 196;
const BOTTOM = 314;
const COL = 62;
const WINDOW = [184, 280] as const;
const LILAC = '#c3b1e1';
const CORAL = '#f2998a';
const INK = '#2d2a24';

type Outline = (cx: number, cy: number, r: number) => P[];

const poly = (cx: number, cy: number, r: number, n: number, turn: number): P[] =>
	Array.from({ length: n }, (_, i) => {
		const a = turn + (i * Math.PI * 2) / n;
		return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as P;
	});
const star = (cx: number, cy: number, r: number): P[] =>
	Array.from({ length: 10 }, (_, i) => {
		const a = -Math.PI / 2 + (i * Math.PI) / 5;
		const k = i % 2 ? r * 0.47 : r;
		return [cx + Math.cos(a) * k, cy + Math.sin(a) * k] as P;
	});
const heart = (cx: number, cy: number, r: number): P[] =>
	Array.from({ length: 28 }, (_, i) => {
		const t = (i / 28) * Math.PI * 2;
		const x = 16 * Math.sin(t) ** 3;
		const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
		return [cx + (x / 17) * r, cy + (y / 17) * r + r * 0.1] as P;
	});

// In the order of the shapes sheet: circle, triangle, star, square, heart, hexagon.
const outlines: Outline[] = [
	(cx, cy, r) => ellipse(cx, cy, r, r, 26),
	(cx, cy, r) => [[cx, cy - r * 1.05], [cx + r * 1.12, cy + r * 0.85], [cx - r * 1.12, cy + r * 0.85]],
	(cx, cy, r) => star(cx, cy, r * 1.15),
	(cx, cy, r) => box(cx - r * 0.88, cy - r * 0.88, cx + r * 0.88, cy + r * 0.88),
	heart,
	(cx, cy, r) => poly(cx, cy, r * 1.02, 6, 0),
];
const COLOURS = [PINK, YELLOW, LILAC, BLUE, CORAL, GREEN];

// The holes in lid order (circle, square, triangle) and where each shape sits in the sheet.
const HOLES = [0, 3, 1];

// A point on the lid: flattened by half and pushed right the further back it is.
const onLid = (cx: number, cy: number, pts: P[]): P[] =>
	pts.map(([x, y]) => {
		const dy = (y - cy) * 0.5;
		return [x - dy * (SLANT / 36), cy + dy] as P;
	});

function room(): string {
	const s = sheet(8101);
	const paper: P[][] = [];
	let marks = '';

	// The wall, the skirting and a string of bunting.
	draw(s, [[100, 70], [240, 70.5]], 1.4);
	draw(s, [[100, 74], [240, 74.4]], 0.7);
	const string = arc(120, -30, 150, 46, 30, 150, 24).reverse();
	draw(s, string, 0.8);
	const flags = [0.14, 0.3, 0.46, 0.62, 0.78];
	flags.forEach((t, i) => {
		const at = string[Math.round(t * (string.length - 1))];
		if (!at) return;
		const flag: P[] = [[at[0] - 7, at[1]], [at[0] + 7, at[1] + 0.6], [at[0], at[1] + 14]];
		dab(s, flag, [PINK, YELLOW, BLUE, GREEN, LILAC][i] ?? PINK);
		marks += onAccent(s, () => loop(s, flag, 1));
	});

	// The play mat the shapes wait on, quilted, stitched round its edge.
	const mat = roundRect(4, 30, 100, 108, 6);
	dab(s, mat, LILAC);
	marks += onAccent(s, () => {
		loop(s, mat, 1.6);
		const stitch = roundRect(9, 35, 95, 103, 4, 3);
		for (let i = 0; i < stitch.length; i += 1) {
			const a = stitch[i];
			const b = stitch[(i + 1) % stitch.length];
			if (!a || !b) continue;
			const steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
			for (let j = 0; j < steps; j += 1) {
				const t0 = j / steps;
				const t1 = t0 + 0.5 / steps;
				draw(s, [[a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1]], 0.6);
			}
		}
		draw(s, [[52, 36], [52.4, 102]], 0.5);
		draw(s, [[10, 69], [94, 69.5]], 0.5);
	});
	shade(s, box(6, 108, 102, 111), -0.9, 1.6);

	// The rug the box stands on.
	for (const [from, to] of [[180, 207], [334, 360]] as const) {
		draw(s, arc(118, 306, 122, 26, from, to, 12), 1.2);
		draw(s, arc(118, 306, 112, 21, from + 4, to - 2, 12), 0.6);
	}

	// The box: its clear front, the yellow lid with three holes, and the shaded right side.
	const lid: P[] = [[LEFT, LID_FRONT], [RIGHT, LID_FRONT], [RIGHT + SLANT, LID_BACK], [LEFT + SLANT, LID_BACK]];
	const side: P[] = [[RIGHT, LID_FRONT], [RIGHT + SLANT, LID_BACK], [RIGHT + SLANT, BOTTOM - 36], [RIGHT, BOTTOM]];
	const front = box(LEFT, LID_FRONT, RIGHT, BOTTOM);
	const band = box(LEFT, WINDOW[1], RIGHT, BOTTOM);
	paper.push(side, front);
	dab(s, lid, YELLOW);
	const holes = HOLES.map((sheetAt, k) => {
		const cx = 56 + COL * k;
		const r = k === 1 ? 17 : 13.5;
		const outline = outlines[sheetAt] ?? outlines[0];
		return onLid(cx, 158, outline ? outline(cx, 158, r) : []);
	});
	marks += onAccent(s, () => {
		loop(s, lid, 1.8);
		draw(s, [[LEFT + 6, LID_FRONT - 3], [RIGHT - 4, LID_FRONT - 3.2]], 0.6);
	});
	marks += `<path fill="${INK}" opacity=".85" d="${holes.map((hole) => pathOf(hole, true)).join('')}"/>`;
	marks += onAccent(s, () => {
		for (const hole of holes) loop(s, hole, 1.5);
	});
	dab(s, band, PINK);
	marks += onAccent(s, () => {
		loop(s, band, 1.4);
		for (const x of [LEFT + 6, RIGHT - 6]) loop(s, ellipse(x, BOTTOM - 6, 2, 2, 8), 0.8);
	});
	loop(s, side, 1.7);
	shade(s, side, -0.9, 2.2);
	loop(s, front, 1.9);

	// The clear window, its three bins and a glare.
	const window = box(LEFT + 6, WINDOW[0], RIGHT - 6, WINDOW[1] - 4);
	s.wash += `<path fill="${BLUE}" opacity=".22" d="${pathOf(window, true)}"/>`;
	loop(s, window, 1.2);
	for (let k = 1; k < 3; k++) {
		const x = LEFT + COL * k;
		draw(s, [[x, WINDOW[0]], [x + 0.3, WINDOW[1] - 4]], 1.1);
	}
	draw(s, [[22, 214], [36, 192]], 0.7);
	draw(s, [[22, 224], [44, 192]], 0.7);
	draw(s, [[172, 272], [186, 250]], 0.7);

	// Its shadow on the rug.
	shade(s, [[RIGHT, BOTTOM], [RIGHT + SLANT, BOTTOM - 36], [RIGHT + SLANT + 14, BOTTOM - 30], [RIGHT + 12, BOTTOM + 4]], -0.9, 1.6);

	return finish(s, '0 0 240 320', paper, marks);
}

// Six wooden shapes, 40 x 40 cells, each with its thickness showing down and to the right; the second row holds a dashed outline of the circle, triangle and square, what a bin shows while it is empty.
function shapes(): string {
	const s = sheet(8301);
	let marks = '';
	outlines.forEach((outline, k) => {
		const cx = k * 40 + 19;
		const face = outline(cx, 18, 14);
		const back = face.map(([x, y]) => [x + 2.6, y + 2.6] as P);
		dab(s, back, INK);
		dab(s, face, COLOURS[k] ?? PINK);
		marks += onAccent(s, () => {
			loop(s, back, 1.3);
			loop(s, face, 1.6);
			const shine = face.slice(0, 4).map(([x, y]) => [cx + (x - cx) * 0.6, 18 + (y - 18) * 0.6] as P);
			draw(s, shine, 0.7);
		});
	});
	for (const k of HOLES) {
		const outline = outlines[k];
		if (!outline) continue;
		const ghost = outline(k * 40 + 20, 60, 14);
		const n = ghost.length;
		const pts = [...ghost, ghost[0] ?? [0, 0]];
		for (let i = 0; i < n; i++) {
			const a = pts[i];
			const b = pts[i + 1];
			if (!a || !b) continue;
			const steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
			for (let j = 0; j < steps; j += 2) {
				const t0 = j / steps;
				const t1 = Math.min(1, (j + 1) / steps);
				draw(s, [[a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1]], 0.9);
			}
		}
	}
	return finish(s, '0 0 240 80', [], marks);
}

// A sleeve along a polyline, `r` either side of it.
function limb(points: P[], r: number): P[] {
	const side = (sign: number) =>
		points.map(([x, y], i) => {
			const a = points[Math.max(0, i - 1)] ?? [x, y];
			const b = points[Math.min(points.length - 1, i + 1)] ?? [x, y];
			const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
			return [x - ((b[1] - a[1]) / len) * r * sign, y + ((b[0] - a[0]) / len) * r * sign] as P;
		});
	return [...side(1), ...side(-1).reverse()];
}

// The grown-up, six frames of 140 x 140 covering the scene's x 100 to 240 and y 0 to 140, cheerful to despairing. The near hand always holds out at (24, 122), under the shape on offer.
function grownUp(): string {
	const s = sheet(8501);
	let marks = '';
	const heads: P[][] = [];
	for (let f = 0; f < 6; f++) {
		const ox = f * 140;
		const slump = [0, 0, 1, 2, 3, 6][f] ?? 0;
		const cx = ox + 96;
		const cy = 50 + slump;
		const K = 1.4;
		const at = (dx: number, dy: number): P => [cx + dx * K, cy + dy * K];
		const ring = (dx: number, dy: number, rx: number, ry: number, n = 14) => ellipse(cx + dx * K, cy + dy * K, rx * K, ry * K, n);

		// The striped jumper and the near arm reaching out to the palm.
		const jumper: P[] = [[ox + 58, 140], [ox + 60, 102 + slump], [ox + 70, 88 + slump], [cx - 14, 82 + slump], [cx + 14, 82 + slump], [ox + 124, 90 + slump], [ox + 134, 104 + slump], [ox + 136, 140]];
		dab(s, jumper, GREEN);
		const sleeve: P[] = [[ox + 72, 88 + slump], [ox + 46, 106], [ox + 38, 116], [ox + 32, 106], [ox + 42, 96], [ox + 64, 86 + slump]];
		dab(s, sleeve, GREEN);
		marks += onAccent(s, () => {
			loop(s, jumper, 1.4);
			loop(s, sleeve, 1.3);
			for (const y of [108, 120, 132]) draw(s, [[ox + 61, y + slump * 0.4], [ox + 135, y + 1 + slump * 0.4]], 0.6);
			draw(s, arc(cx, 82 + slump, 10, 4, 10, 170, 8), 1);
		});
		const palm: P[] = [[ox + 4, 121], [ox + 8, 116.5], [ox + 24, 115], [ox + 38, 114.5], [ox + 44, 119], [ox + 40, 126], [ox + 22, 128], [ox + 8, 126.5]];
		dab(s, palm, '#fbf3e4');
		marks += onAccent(s, () => {
			loop(s, palm, 1.3);
			for (const y of [119.5, 122.5, 125]) draw(s, [[ox + 5, y], [ox + 13, y + 0.3]], 0.6);
			draw(s, [[ox + 38, 116], [ox + 43, 109], [ox + 47, 110], [ox + 45, 118]], 1.2);
		});

		// The head, the bun on top and the round glasses.
		const head = ring(0, 0, 17, 20, 30);
		heads.push(head);
		loop(s, head, 1.7);
		const bun = ring(1.5, -25 + (f === 5 ? 3 : 0), 8, 7, 18);
		heads.push(bun);
		loop(s, bun, 1.4);
		shade(s, bun, 0.5, 1.6);
		const hair: P[] = [at(-17, 3), at(-16, -12), at(-6, -20), at(8, -20), at(16, -12), at(17, 3), at(12, -8), at(0, -11), at(-11, -8)];
		draw(s, hair.slice(0, 6), 1.4);
		shade(s, hair, 1.2, 1.7);
		for (const side of [-1, 1]) loop(s, ring(side * 17.6, 3, 2.2, 3.4, 8), 1);
		const tilt = f === 5 ? 2 : 0;
		for (const side of [-1, 1]) loop(s, ring(side * 7, 1 + side * tilt, 5.4, 4.8, 16), 1.1);
		draw(s, [at(-1.6, 0), at(1.6, 0)], 1);

		// Brows: easy, one up, both up, then knitted.
		const brow = [0, 1, 3, 3, 4, 2][f] ?? 0;
		for (const side of [-1, 1]) {
			const up = f === 1 && side === 1 ? 3 : brow;
			const knit = f >= 3 ? 2.4 : 0;
			draw(s, [at(side * 11, -7 - up + knit * 0.4), at(side * 3.5, -7 - up - knit)], 1.2);
		}

		// Eyes behind the glasses; shut tight at the end.
		for (const side of [-1, 1]) {
			const [ex, ey] = at(side * 7, 1.5);
			if (f === 5) {
				draw(s, [[ex - 3.4 * side, ey - 2], [ex + 3.4 * side, ey], [ex - 3.4 * side, ey + 2]], 1.1);
				continue;
			}
			dot(s, ex, ey, f === 2 || f === 4 ? 2 : 1.6);
		}

		// The mouth: a smile, a smaller one, an o, a frown, a wobble, a wail.
		if (f === 0) draw(s, arc(cx, cy + 9 * K, 6 * K, 4 * K, 20, 160, 8), 1.3);
		if (f === 1) draw(s, arc(cx + K, cy + 11 * K, 4 * K, 2 * K, 20, 160, 6), 1.2);
		if (f === 2) loop(s, ring(0, 12, 1.8, 2.4, 10), 1.1);
		if (f === 3) draw(s, arc(cx, cy + 15 * K, 5 * K, 3 * K, 200, 340, 8), 1.2);
		if (f === 4) draw(s, Array.from({ length: 9 }, (_, i) => at(-4 + i, 12 + (i % 2 ? -1 : 1) * 0.9)), 1.1);
		if (f === 5) {
			const wail = ring(0, 13, 4, 3.2, 12);
			dab(s, wail, INK);
			loop(s, wail, 1);
		}

		// A bead of sweat, then the far hand to the cheek, then to the forehead.
		if (f === 3 || f === 4) loop(s, [at(20, -10), at(22, -5), at(20, -3.6), at(18, -5)], 0.9);
		if (f >= 4) {
			const [hx, hy] = f === 4 ? at(16, 8) : at(12, -4);
			const path: P[] = f === 4 ? [[ox + 124, 140], [hx + 3, hy + 7]] : [[ox + 124, 96 + slump], [ox + 133, 76], [hx + 3, hy + 6]];
			const arm = limb(path, 5.5);
			dab(s, arm, GREEN);
			const hand = ellipse(hx, hy, 8, 9.5, 14);
			dab(s, hand, '#fbf3e4');
			marks += onAccent(s, () => {
				loop(s, arm, 1.2);
				loop(s, hand, 1.3);
				for (const dx of [-2.8, 0, 2.8]) draw(s, [[hx + dx, hy - 8], [hx + dx, hy - 2]], 0.7);
			});
		}
	}
	return finish(s, '0 0 840 140', heads, marks);
}

write('ls-sorter2-room', room());
write('ls-sorter2-shapes', shapes());
write('ls-sorter2-grown-up', grownUp());
