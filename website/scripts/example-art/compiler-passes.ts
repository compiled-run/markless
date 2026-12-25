// The compiler's passes as a kitchen pass: a tiled wall, a steel hood whose lamps the page hangs one per pass, a ticket rail, a counter with a service bell, and three plates for the three pieces.
// Run from website/: node --experimental-strip-types scripts/example-art/compiler-passes.ts
import { outline, pathOf, stroke } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { arc, dot, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { finish } from './computed-chain-kit.ts';

const NAME = 'compiler-passes';
const VIEW = { width: 240, height: 120 };
const LAMP = { width: 12, height: 72 };
const TICKET = { width: 24, height: 34 };

// Each shape is its own layer, an opaque fill and then its dark ink, so later shapes cover earlier lines; the scene keeps its colors in both themes.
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
		dot: (x: number, y: number, r: number) => dot(s, x, y, r),
		piece: (pts: P[], colour: string, w: number, extra: () => void = () => {}) =>
			take(`<path fill="${colour}" d="${pathOf(pts, true)}"/>`, () => {
				if (w) ring(pts, w);
				extra();
			}),
		glow: (pts: P[], colour: string, opacity: number) => void out.push(`<path fill="${colour}" fill-opacity="${opacity}" d="${pathOf(pts, true)}"/>`),
		lines: (segments: P[][], colour: string, w: number) =>
			void out.push(`<path fill="none" stroke="${colour}" stroke-width="${w}" stroke-linecap="round" d="${segments.map((pts) => pathOf(pts)).join('')}"/>`),
		bare: (marks: () => void) => take('', marks),
	};
}
type Layers = ReturnType<typeof layers>;

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const drawn = (seed: number, view: string, draw: (l: Layers) => void) => {
	const s = sheet(seed);
	const l = layers(s);
	draw(l);
	return finish(s, view, [], l.out.join(''));
};

const { width: W, height: H } = VIEW;

// The still scene: wall, hood, rail, counter and bell. Lamps, ticket and plates are their own layers.
write(
	`${NAME}-scene`,
	drawn(71001, `0 0 ${W} ${H}`, (l) => {
		l.piece(box(-2, -2, W + 2, H + 2), '#bfe0d2', 0);
		const rows: P[][] = [];
		for (let y = 30; y < 90; y += 10) rows.push([[0, y], [W, y]]);
		for (let y = 20, r = 0; y < 90; y += 10, r++) for (let x = r % 2 ? 8 : 0; x < W; x += 16) rows.push([[x, y], [x, y + 10]]);
		l.lines(rows, '#a3cfbd', 0.7);
		l.piece([[12, -2], [W - 12, -2], [W - 4, 17], [4, 17]], '#c6ccd4', 1.5, () => l.hatch([[W - 40, 0], [W - 13, 0], [W - 6, 16], [W - 34, 16]], -0.9, 2.2));
		l.piece(box(3, 17, W - 3, 23), '#7d8794', 1.2);
		for (const x of [4, W - 4]) l.piece(box(x - 1.6, 23, x + 1.6, 41), '#7d8794', 0.9);
		l.piece(box(-2, 40, W + 2, 43.4), '#a9b2bd', 1.2);
		l.piece(box(-2, 92, W + 2, 122), '#8e98a5', 1.4, () => {
			for (const x of [60, 120, 180]) l.ink([[x, 97], [x, 122]], 0.7);
			l.hatch(box(0, 104, W, 120), -0.9, 3);
		});
		l.piece(box(-2, 88, W + 2, 93), '#e4e8ed', 1.4);
		// The service bell, left on the counter.
		l.piece(roundRect(14, 85, 34, 89, 1.2), '#5a4a3c', 1.1);
		l.piece([...arc(24, 85, 9, 9, 180, 360, 16)], '#f2c14e', 1.4, () => l.hatch([[27, 78], [32, 82], [32.6, 85], [28, 85]], -0.9, 1.4));
		l.piece(roundRect(22.6, 74, 25.4, 76.6, 1), '#c99a2e', 0.9);
	}),
);

// One lamp, in two frames side by side: off, then on with its light falling to the counter.
const LW = LAMP.width;
const lamp = (l: Layers, x0: number, on: boolean) => {
	const cx = x0 + LW / 2;
	if (on) l.glow([[cx - 2.4, 11], [cx + 2.4, 11], [cx + 6, LAMP.height - 3], [cx - 6, LAMP.height - 3]], '#fff1a8', 0.55);
	l.bare(() => l.ink([[cx, 0], [cx, 4]], 0.9));
	l.piece([...arc(cx, 9.4, 5.2, 5.4, 180, 360, 12)], '#d9534a', 1.2);
	l.piece(ellipse(cx, 10.4, 2.4, 2.1, 12), on ? '#ffe55c' : '#a59a86', 1);
};
write(
	`${NAME}-lamp`,
	drawn(71101, `0 0 ${LW * 2} ${LAMP.height}`, (l) => {
		lamp(l, 0, false);
		lamp(l, LW, true);
	}),
);

// The order ticket on its clip: chat.tsrx, three lines washed in the colors of its three pieces.
write(
	`${NAME}-ticket`,
	drawn(71201, `0 0 ${TICKET.width} ${TICKET.height}`, (l) => {
		l.piece([[2, 4], [22, 4], [22, 30], [19, 32], [16, 30], [13, 32], [10, 30], [7, 32], [4, 30], [2, 32]], '#fbf7ee', 1.2, () => {
			for (const [y, x1] of [[10, 18], [14, 15], [22, 17]] as const) l.ink([[5, y], [x1, y]], 0.6);
		});
		l.piece(roundRect(5, 16.6, 19, 19.4, 1), '#ffd84d', 0.6);
		l.piece(roundRect(5, 24.6, 15, 27.4, 1), '#b9dc9a', 0.6);
		l.piece(roundRect(13, 20.6, 20, 23.4 - 0.4, 1), '#f7a8c4', 0.6);
		l.piece(roundRect(8, 0.4, 16, 6, 1.4), '#7d8794', 1.1);
	}),
);

// Three plates on the counter, in the colors of the pieces: a yellow flan, a green salad, a pink cake.
write(
	`${NAME}-plates`,
	drawn(71301, `0 0 ${W} ${H}`, (l) => {
		const plate = (cx: number) => {
			l.piece(ellipse(cx, 89, 13, 3.4, 24), '#fbf7ee', 1);
		};
		plate(150);
		l.piece([[141, 88.4], [143.6, 78], [156.4, 78], [159, 88.4]], '#ffd84d', 1.1, () => l.hatch([[153, 79], [156.4, 78.4], [158.6, 88], [155, 88]], -0.9, 1.6));
		l.piece([...arc(150, 78.4, 6.4, 2, 180, 360, 10), [156.4, 78.4], [150, 79.6], [143.6, 78.4]], '#d9963f', 0.9);
		plate(182);
		for (const [x, y, r] of [[176, 85, 5], [187, 85, 5.4], [181.6, 80.6, 5.2]] as const) l.piece(ellipse(x, y, r, r * 0.8, 14), '#8fc07a', 1, () => l.ink([[x - r * 0.4, y], [x + r * 0.4, y - r * 0.3]], 0.6));
		l.piece(ellipse(184, 82.6, 1.8, 1.8, 10), '#e0605a', 0.8);
		plate(214);
		l.piece([[204, 88], [224, 88], [224, 80], [207, 76.6]], '#f7a8c4', 1.1, () => {
			l.ink([[204.6, 84], [224, 84]], 0.8);
			l.hatch([[219, 80], [224, 80], [224, 87.6], [219, 87.6]], -0.9, 1.6);
		});
		l.piece([[206, 76.4], [224, 79.6], [224, 81], [205.4, 77.8]], '#fbf7ee', 1);
		l.piece(ellipse(216, 76.4, 2.2, 2, 10), '#e0605a', 0.9);
	}),
);
