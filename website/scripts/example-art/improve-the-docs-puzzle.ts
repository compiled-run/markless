// A jigsaw of a sunny hill with a cottage on a wooden table: one piece, half the cottage, lies loose beside the board.
// Run from website/: node --experimental-strip-types scripts/example-art/improve-the-docs-puzzle.ts
import { outline, pathOf, stroke } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { finish } from './computed-chain-kit.ts';

const NAME = 'improve-the-docs-puzzle';
const VIEW = '0 0 200 96';

// Each shape is its own layer: an opaque fill, then its dark ink, so later shapes cover earlier lines; colors stay the same in both themes.
function layers(s: Sheet) {
	const out: string[] = [];
	const take = (fill: string, marks: () => void) => {
		const [ink, hatch] = [s.ink.length, s.hatch.length];
		marks();
		const i = s.ink.slice(ink);
		const h = s.hatch.slice(hatch);
		s.ink = s.ink.slice(0, ink);
		s.hatch = s.hatch.slice(0, hatch);
		out.push(fill + (h ? `<path class="oah" d="${h}"/>` : '') + (i ? `<path class="oa" d="${i}"/>` : ''));
	};
	const ring = (pts: P[], w: number) => void (s.ink += outline(pts, { w, seed: s.seed++, heavy: 0.6, over: 0.3 }));
	const ink = (pts: P[], w: number) => void (s.ink += stroke(pts, { w, seed: s.seed++, over: 0 }));
	return {
		out,
		ring,
		ink,
		hatch: (poly: P[], angle: number, gap: number) => shade(s, poly, angle, gap),
		piece: (pts: P[], color: string, w: number, extra: () => void = () => {}) =>
			take(`<path fill="${color}" d="${pathOf(pts, true)}"/>`, () => {
				if (w) ring(pts, w);
				extra();
			}),
		bare: (marks: () => void) => take('', marks),
	};
}

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const FRAME = roundRect(2, 2, 198, 94, 6);
const BOARD = { x: 12, y: 8, cols: 4, rows: 3, w: 34, h: 80 / 3 };
const HOLE = { col: 2, row: 1 };
const KNOB = 3.6;

const colX = (c: number) => BOARD.x + c * BOARD.w;
const rowY = (r: number) => BOARD.y + r * BOARD.h;

// One cut between two pieces, from a to b, with a round knob in the middle bulging toward +x or +y when `side` is 1.
function cut(a: P, b: P, side: number): P[] {
	const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
	const u: P = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
	const n: P = a[0] === b[0] ? [side, 0] : [0, side];
	const at = (along: number, out: number): P => [a[0] + u[0] * along + n[0] * out, a[1] + u[1] * along + n[1] * out];
	const mid = length / 2;
	const knob: P[] = [];
	const from = Math.atan2(-0.8, -0.6);
	for (let i = 0; i <= 14; i++) {
		const t = from - (i / 14) * ((286.26 * Math.PI) / 180);
		knob.push(at(mid + Math.cos(t) * KNOB, KNOB * 0.8 + Math.sin(t) * KNOB));
	}
	return [a, at(mid - KNOB * 0.6, 0), ...knob, at(mid + KNOB * 0.6, 0), b];
}

// Knobs alternate like a real puzzle; the border stays straight.
const vertical = (c: number, r: number) => cut([colX(c), rowY(r)], [colX(c), rowY(r + 1)], (c + r) % 2 ? 1 : -1);
const horizontal = (c: number, r: number) => cut([colX(c), rowY(r)], [colX(c + 1), rowY(r)], (c + r) % 2 ? -1 : 1);

function pieceOutline(c: number, r: number): P[] {
	const top = r === 0 ? [[colX(c), rowY(r)], [colX(c + 1), rowY(r)]] as P[] : horizontal(c, r);
	const right = c === BOARD.cols - 1 ? [[colX(c + 1), rowY(r)], [colX(c + 1), rowY(r + 1)]] as P[] : vertical(c + 1, r);
	const bottom = r === BOARD.rows - 1 ? [[colX(c), rowY(r + 1)], [colX(c + 1), rowY(r + 1)]] as P[] : horizontal(c, r + 1);
	const left = c === 0 ? [[colX(c), rowY(r)], [colX(c), rowY(r + 1)]] as P[] : vertical(c, r);
	return [...top, ...right.slice(1), ...bottom.slice().reverse().slice(1), ...left.slice().reverse().slice(1, -1)];
}

const HOLE_SHAPE = pieceOutline(HOLE.col, HOLE.row);
const BOARD_BOX = box(colX(0), rowY(0), colX(BOARD.cols), rowY(BOARD.rows));

// The picture on the puzzle: sky, sun, two hills, a tree and a cottage with a red roof.
function picture(l: ReturnType<typeof layers>) {
	l.piece(BOARD_BOX, '#8fd0f0', 0);
	l.piece(ellipse(128, 24, 9, 9, 28), '#ffd84d', 1.2);
	l.piece([[12, 62], [40, 44], [74, 40], [108, 48], [148, 40], [148, 88], [12, 88]], '#8fc07a', 1.2);
	l.piece([[12, 74], [50, 62], [90, 60], [126, 66], [148, 62], [148, 88], [12, 88]], '#4f9a5a', 1.2, () => l.hatch(box(14, 76, 146, 87), 0.2, 3));
	l.piece(box(37, 44, 41, 58), '#7a4e34', 1);
	l.piece(ellipse(39, 38, 9, 9, 24), '#3f8a4c', 1.2);
	const x = 89.5;
	l.piece(box(x - 9, 47, x + 9, 61), '#f4efe4', 1.2);
	l.piece([[x - 12.5, 47.5], [x, 37], [x + 12.5, 47.5]], '#d9534f', 1.3, () => l.hatch([[x - 7.5, 45], [x, 39], [x + 7.5, 45]], -0.9, 1.6));
	l.piece(box(x - 3, 53, x + 3, 61), '#3f7fbf', 1);
	l.piece(box(x + 4, 50, x + 7.5, 53.5), '#ffd84d', 0.9);
	l.piece(box(x - 7.5, 50, x - 4, 53.5), '#ffd84d', 0.9);
}

write(
	`${NAME}-scene`,
	(() => {
		const s = sheet(72001);
		const l = layers(s);
		l.piece(box(0, 0, 200, 96), '#c98f5a', 0, () => {
			for (const y of [14, 31, 47, 63, 80]) l.ink([[2, y], [60, y + 0.6], [130, y - 0.4], [198, y + 0.3]], 0.45);
		});
		l.piece(box(colX(0) + 2.4, rowY(0) + 2.4, colX(BOARD.cols) + 2.4, rowY(BOARD.rows) + 2.4), '#7a4e34', 0);
		picture(l);
		l.bare(() => {
			for (let c = 1; c < BOARD.cols; c++) for (let r = 0; r < BOARD.rows; r++) l.ink(vertical(c, r), 0.7);
			for (let r = 1; r < BOARD.rows; r++) for (let c = 0; c < BOARD.cols; c++) l.ink(horizontal(c, r), 0.7);
		});
		l.piece(HOLE_SHAPE, '#6d4428', 1.2, () => l.hatch(box(colX(HOLE.col) + 5, rowY(HOLE.row) + 5, colX(HOLE.col + 1) - 5, rowY(HOLE.row + 1) - 5), -0.9, 2.2));
		l.bare(() => l.ring(BOARD_BOX, 1.6));
		l.bare(() => l.ring(FRAME, 1.6));
		const clip = `<clipPath id="itdpz"><path d="${pathOf(FRAME, true)}"/></clipPath>`;
		const last = l.out.pop()!;
		return finish(s, VIEW, [], `${clip}<g clip-path="url(#itdpz)">${l.out.join('')}</g>${last}`);
	})(),
);

// The loose piece, drawn where it fits; the page slides it from the table into place.
write(
	`${NAME}-piece`,
	(() => {
		const s = sheet(72501);
		const l = layers(s);
		l.piece(HOLE_SHAPE.map(([x, y]) => [x + 1.6, y + 1.6] as P), '#7a4e34', 0);
		picture(l);
		const art = l.out.join('');
		l.out.length = 0;
		l.bare(() => l.ring(HOLE_SHAPE, 1.4));
		const shadow = art.slice(0, art.indexOf('/>') + 2);
		const clip = `<clipPath id="itdpp"><path d="${pathOf(HOLE_SHAPE, true)}"/></clipPath>`;
		return finish(s, VIEW, [], `${clip}${shadow}<g clip-path="url(#itdpp)">${art.slice(shadow.length)}</g>${l.out.join('')}`);
	})(),
);
