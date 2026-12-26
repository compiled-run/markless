// A code file on a green cutting mat, its four pieces marked as coupons to cut out; a pink tag for each piece and a pair of scissors. Wide and narrow layouts.
// Run from website/: node --experimental-strip-types scripts/example-art/lazy-chunks-pieces.ts
// The numbers here are the ones the figure's CSS places its parts with (components/figures/lazy-chunks-pieces/pieces.tsui).
import { line, outline, pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { finish } from './computed-chain-kit.ts';

const NAME = 'lazy-chunks-pieces';
const MAT = '#3d8a6f';
const GRID = '#5fa88c';
const PAPER = '#fbf3df';
const TAG = '#f7a8c4';
const STEEL = '#cfd8de';
const HANDLE = '#f08a3c';

const STRIP = { w: 154, h: 18 };
const LAYOUTS = {
	wide: { w: 320, h: 150, sheet: [10, 8, 178, 142], stripX: 17, rows: [48, 70, 92, 114] },
	narrow: { w: 180, h: 262, sheet: [6, 6, 174, 226], stripX: 13, rows: [50, 94, 138, 182] },
} as const;

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

function marks(s: Sheet) {
	const out: string[] = [];
	return {
		out,
		fill: (d: string, colour: string, rule = '') => out.push(`<path fill="${colour}"${rule ? ` fill-rule="${rule}"` : ''} d="${d}"/>`),
		ring: (pts: P[], w: number) => out.push(`<path class="oa" d="${outline(pts, { w, seed: s.seed++, heavy: 0.6, over: 0.3 })}"/>`),
		pen: (pts: P[], w: number) => out.push(`<path class="oa" d="${line(pts, { w, seed: s.seed++, over: 0.2 })}"/>`),
		// A dashed cut line round a box, as on a coupon.
		dashes: (x0: number, y0: number, x1: number, y1: number, w: number) => {
			let d = '';
			const run = (a: P, b: P) => {
				const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
				const n = Math.max(2, Math.round(len / 5));
				const [ux, uy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
				const [nx, ny] = [-uy * w * 0.5, ux * w * 0.5];
				for (let i = 0; i < n; i++) {
					const t0 = (i + 0.2) / n;
					const t1 = (i + 0.75) / n;
					const p0: P = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0];
					const p1: P = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1];
					d += pathOf([[p0[0] + nx, p0[1] + ny], [p1[0] + nx, p1[1] + ny], [p1[0] - nx, p1[1] - ny], [p0[0] - nx, p0[1] - ny]], true);
				}
			};
			run([x0, y0], [x1, y0]);
			run([x1, y0], [x1, y1]);
			run([x1, y1], [x0, y1]);
			run([x0, y1], [x0, y0]);
			out.push(`<path class="oa" d="${d}"/>`);
		},
	};
}

// The mat edge to edge, its printed grid and 45 degree guides, and the sheet with a hole where each piece is cut from.
function board(layout: keyof typeof LAYOUTS, seed: number): string {
	const L = LAYOUTS[layout];
	const s = sheet(seed);
	const m = marks(s);
	m.fill(pathOf(box(0, 0, L.w, L.h), true), MAT);
	let grid = '';
	for (let x = 10; x < L.w; x += 10) grid += `M${x} 0V${L.h}`;
	for (let y = 10; y < L.h; y += 10) grid += `M0 ${y}H${L.w}`;
	m.out.push(`<path fill="none" stroke="${GRID}" stroke-width=".35" d="${grid}"/>`);
	let guides = '';
	for (let k = -L.h; k < L.w; k += 60) guides += `M${k} ${L.h}L${k + L.h} 0`;
	m.out.push(`<path fill="none" stroke="${GRID}" stroke-width=".6" d="${guides}"/>`);
	const [x0, y0, x1, y1] = L.sheet;
	const paper = roundRect(x0, y0, x1, y1, 3, 4);
	const holes = L.rows.map((y) => box(L.stripX, y, L.stripX + STRIP.w, y + STRIP.h));
	m.fill(pathOf(paper.map(([x, y]) => [x + 2.5, y + 2.5] as P), true) + holes.map((h) => pathOf(h, true)).join(''), '#1f4a3b', 'evenodd');
	m.fill(pathOf(paper, true) + holes.map((h) => pathOf(h, true)).join(''), PAPER, 'evenodd');
	m.ring(paper, 1.3);
	for (const h of holes) m.ring(h, 0.6);
	m.pen([[x0 + 6, y0 + 15], [x1 - 6, y0 + 15.3]], 0.7);
	return finish(s, `0 0 ${L.w} ${L.h}`, [], m.out.join(''));
}

// One piece of the sheet, cut on its dashed line.
function strip(seed: number): string {
	const s = sheet(seed);
	const m = marks(s);
	m.fill(pathOf(box(0, 0, STRIP.w, STRIP.h), true), PAPER);
	m.dashes(1.2, 1.2, STRIP.w - 1.2, STRIP.h - 1.2, 0.7);
	return finish(s, `0 0 ${STRIP.w} ${STRIP.h}`, [], m.out.join(''));
}

// A pink luggage tag, pointed at the end that faces its piece, with a hole and a loop of string.
function tag(seed: number): string {
	const s = sheet(seed);
	const m = marks(s);
	const shape: P[] = [[7, 1], [99, 1], [99, 15], [7, 15], [1, 8]];
	m.fill(pathOf(shape, true), TAG);
	m.ring(shape, 0.9);
	const hole = ellipse(8, 8, 1.6, 1.6, 10);
	m.fill(pathOf(hole, true), PAPER);
	m.ring(hole, 0.5);
	return finish(s, '0 0 100 16', [], m.out.join(''));
}

// Scissors lying open, blades to the left: orange handles, steel blades, a pivot screw.
function scissors(seed: number): string {
	const s = sheet(seed);
	const m = marks(s);
	const upper: P[] = [[2, 8], [35, 14.6], [35, 18], [4, 11.4]];
	const lower: P[] = [[2, 26], [4, 22.6], [35, 16], [35, 19.4]];
	for (const blade of [lower, upper]) {
		m.fill(pathOf(blade, true), STEEL);
		m.ring(blade, 0.9);
	}
	for (const [cx, cy] of [[46, 9], [46, 25]] as const) {
		const ringOut = ellipse(cx, cy, 10, 7.4, 24);
		const ringIn = ellipse(cx + 0.6, cy, 6, 3.8, 20);
		m.fill(pathOf(ringOut, true) + pathOf(ringIn, true), HANDLE, 'evenodd');
		m.ring(ringOut, 1);
		m.ring(ringIn, 0.7);
		m.fill(pathOf([[34, 15], [cx - 8, cy - (cy < 17 ? -3 : 3)], [cx - 6, cy + (cy < 17 ? 5 : -5)], [36, 19]], true), HANDLE);
	}
	const screw = ellipse(33.6, 17, 1.7, 1.7, 12);
	m.fill(pathOf(screw, true), STEEL);
	m.ring(screw, 0.6);
	return finish(s, '0 0 58 34', [], m.out.join(''));
}

write(`${NAME}-wide`, board('wide', 71001));
write(`${NAME}-narrow`, board('narrow', 71101));
write(`${NAME}-strip`, strip(71201));
write(`${NAME}-tag`, tag(71301));
write(`${NAME}-scissors`, scissors(71401));
