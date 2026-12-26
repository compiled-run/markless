// The log and the saw for the Pages "slice the address" round: a yard with a long saw bench and an iron fire bowl, a bark strip cut into rounds by CSS, the end cap, a ring face, the handsaw, the woodpile and the flames. Painted: the same colors and dark ink in both themes.
// Run from website/: node --experimental-strip-types scripts/example-art/pages-slice-6.ts
import { outline, pathOf, stroke } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { arc, dot, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { finish } from './computed-chain-kit.ts';

const NAME = 'pages-slice-6';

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
		marks: (marks: () => void) => take('', marks),
	};
}
type Layers = ReturnType<typeof layers>;

function picture(seed: number, view: string, paint: (l: Layers) => void): string {
	const s = sheet(seed);
	const l = layers(s);
	paint(l);
	return finish(s, view, [], l.out.join(''));
}

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

const BARK = '#8a5a36';
const BARK_LIGHT = '#a06c43';
const WOOD = '#f1d49a';
const GRASS = '#a7cf6e';
const PINE = '#3f7a52';

// The yard, 200 x 192: sky, hills and pines down to the horizon at y 56, grass, the bare earth where rounds land, the saw bench (beam y 94 to 101, x 4 to 168), and the fire bowl on the ground at the front right (rim y 158).
write(
	`${NAME}-yard`,
	picture(81001, '0 0 200 192', (l) => {
		l.piece(box(-2, -2, 202, 66), '#9fd0ea', 0);
		for (const [cx, cy, k] of [[84, 14, 0.9], [170, 10, 0.75]] as const)
			l.piece([...arc(cx - 7 * k, cy + 1, 5 * k, 4 * k, 90, 270, 6), ...arc(cx, cy - 2 * k, 7 * k, 5.6 * k, 180, 360, 8), ...arc(cx + 8 * k, cy + 1, 4.6 * k, 4 * k, 270, 450, 6)], '#fbf7ee', 0.9);
		l.piece([[-2, 46], [30, 39], [70, 44], [112, 36], [150, 42], [202, 35], [202, 66], [-2, 66]], '#8cbf7a', 1.1);
		const pines: [number, number, number][] = [[8, 58, 26], [30, 58, 20], [66, 58, 30], [82, 58, 18], [128, 58, 24], [140, 58, 32], [186, 58, 30], [198, 58, 20]];
		for (const [x, y, h] of pines) {
			const w = h * 0.36;
			l.piece([[x, y - h], [x + w * 0.55, y - h * 0.55], [x + w * 0.35, y - h * 0.55], [x + w, y], [x - w, y], [x - w * 0.35, y - h * 0.55], [x - w * 0.55, y - h * 0.55]], PINE, 1.1);
		}
		l.piece([[-2, 56], [60, 54.5], [140, 56], [202, 54.5], [202, 194], [-2, 194]], GRASS, 1.2, () => {
			for (const [x, y] of [[24, 70], [110, 106], [8, 176], [192, 184], [44, 106], [150, 182], [100, 186]] as const) {
				l.ink([[x, y], [x - 1.4, y - 3]], 0.6);
				l.ink([[x + 2, y], [x + 2.4, y - 3.6]], 0.6);
			}
		});
		l.piece(ellipse(86, 147, 86, 19, 48), '#d9b57f', 0, () => {
			for (const [x, y] of [[20, 146], [50, 162], [128, 162], [150, 140], [90, 164]] as const) l.dot(x, y, 0.7);
		});
		l.piece(ellipse(88, 127, 84, 2.6, 36), '#8eb45c', 0);
		// The saw bench: two A-legs at each end, then the beam across them.
		for (const x of [18, 158]) {
			for (const [top, foot] of [[x - 3, x - 11], [x + 3, x + 11]] as const)
				l.piece([[top - 2, 99], [top + 2, 99], [foot + 2.2, 128], [foot - 2.2, 128]], '#b57a45', 1.1);
			l.piece(box(x - 9, 112, x + 9, 115.4), '#b57a45', 0.9);
		}
		l.piece(box(4, 94, 168, 101.4), '#c98f55', 1.4, () => {
			l.ink([[12, 97.6], [60, 97.4]], 0.45);
			l.ink([[110, 97.8], [162, 97.5]], 0.45);
			for (const x of [18, 158]) {
				l.dot(x - 4, 98, 0.6);
				l.dot(x + 4, 98, 0.6);
			}
		});
		// The fire bowl on its three legs, under the flames.
		l.piece(ellipse(179, 176, 17, 2.4, 24), '#8eb45c', 0);
		for (const [a, b] of [[[170, 166], [166, 176]], [[188, 166], [192, 176]], [[179, 168], [179, 177]]] as [P, P][])
			l.piece([a, b, [b[0] + 1.8, b[1]], [a[0] + 1.8, a[1]]], '#3b3734', 0.9);
		l.piece([[162, 158], [196, 158], [192, 166], [185, 169], [173, 169], [166, 166]], '#3b3734', 1.4, () => {
			l.ink([[165, 161.4], [193, 161.4]], 0.5);
		});
		l.piece(ellipse(179, 158, 17, 2.4, 24), '#5a524c', 1.1);
	}),
);

// The bark, 155 x 30: one long strip the five pieces each take their own slice of, so the whole log has one grain.
write(
	`${NAME}-bark`,
	picture(81101, '0 0 155 30', (l) => {
		l.piece(box(-1, 0.6, 156, 29.4), BARK, 0, () => {
			l.hatch(box(-1, 22, 156, 29.4), -0.25, 1.6);
		});
		l.piece(box(-1, 3.4, 156, 9.8), BARK_LIGHT, 0);
		l.marks(() => {
			l.ink([[-1, 0.8], [156, 0.8]], 1.3);
			l.ink([[-1, 29.2], [156, 29.2]], 1.3);
			for (let row = 0; row < 6; row++) {
				const y = 4.5 + row * 4.2;
				for (let x = (row % 2) * 9 + 2; x < 153; x += 17 + ((row * 7 + x) % 9)) {
					const len = 7 + ((x + row * 3) % 6);
					l.ink([[x, y + Math.sin(x) * 0.5], [x + len * 0.5, y + 0.6], [x + len, y + Math.cos(x) * 0.5]], 0.55);
				}
			}
		});
	}),
);

// The log's left end, 8 x 38: the round of bark bulging toward you, and the iron log dog that pins the first piece to the bench.
write(
	`${NAME}-cap`,
	picture(81201, '0 0 8 38', (l) => {
		l.piece([[8, 0.6], ...arc(6, 15, 5, 14.4, 270, 90, 14).reverse(), [8, 29.4]], BARK, 1.3);
		l.piece([[1.6, 20], [6.6, 20], [6.6, 37.6], [4.8, 37.6], [4.8, 21.8], [3.4, 21.8], [3.4, 31], [1.6, 31]], '#4a4642', 0.8);
	}),
);

// A cut face, 10 x 30: pale wood with its rings, inside a rim of bark.
write(
	`${NAME}-face`,
	picture(81301, '0 0 10 30', (l) => {
		l.piece(ellipse(5, 15, 4.6, 14.4, 28), BARK, 1.2);
		l.piece(ellipse(5.2, 15, 3.5, 12.8, 28), WOOD, 0.7, () => {
			for (const [rx, ry] of [[2.6, 9.4], [1.6, 6]] as const) l.ring(ellipse(5.3, 15.2, rx, ry, 22), 0.45);
			l.dot(5.4, 15.4, 0.6);
		});
	}),
);

// The handsaw, tilted 52 degrees: a wide steel blade, its teeth along the lower right edge, toe at the bottom left, and a red open grip at the top right. Its own coordinates put the point where the teeth meet the log at (0, 0).
const TILT = (52 * Math.PI) / 180;
const U: P = [Math.cos(TILT), -Math.sin(TILT)];
const N: P = [-U[1], U[0]];
const along = (s: number, t: number): P => [s * U[0] - t * N[0], s * U[1] - t * N[1]];
const BLADE: P[] = [along(-6, 0), along(42, 0), along(42, 20), along(-6.5, 10)];
const GRIP: P[] = [along(39, -2.4), along(48, -3), along(55, 1.2), along(58, 10), along(56, 19), along(50, 23.4), along(41, 22.2), along(38, 14.6)];
const HOLE: P[] = [along(43.6, 4), along(50.4, 4), along(51.6, 13.2), along(45, 15.4)];
const all = [...BLADE, ...GRIP];
const SAW_BOX = {
	x: Math.floor(Math.min(...all.map(([x]) => x)) - 2),
	y: Math.floor(Math.min(...all.map(([, y]) => y)) - 2),
	w: 0,
	h: 0,
};
SAW_BOX.w = Math.ceil(Math.max(...all.map(([x]) => x)) + 2) - SAW_BOX.x;
SAW_BOX.h = Math.ceil(Math.max(...all.map(([, y]) => y)) + 2) - SAW_BOX.y;
write(
	`${NAME}-saw`,
	picture(81401, `${SAW_BOX.x} ${SAW_BOX.y} ${SAW_BOX.w} ${SAW_BOX.h}`, (l) => {
		l.piece(BLADE, '#d6dde3', 1.4, () => {
			const teeth: P[] = [];
			for (let s = -5.6; s < 41.6; s += 2.6) teeth.push(along(s, 0), along(s + 1.3, -2));
			teeth.push(along(42, 0));
			l.ink(teeth, 0.7);
			l.ink([along(2, 8.4), along(35, 16.4)], 0.5);
			l.hatch([along(24, 3), along(41, 3), along(41, 9), along(24, 6.4)], 0.4, 1.5);
		});
		l.piece(GRIP, '#c0452e', 1.6, () => {
			for (const t of [6.4, 15.6]) l.dot(...along(40.4, t), 1);
		});
		l.piece(HOLE, '#7d2618', 1);
	}),
);

// The woodpile, 28 x 50: log ends stacked two wide between two stakes, at the bench's right end.
write(
	`${NAME}-pile`,
	picture(81501, '0 0 28 50', (l) => {
		for (const x of [1, 24.4]) l.piece(box(x, 2, x + 2.6, 49.4), '#7a4e30', 1);
		const R = 5.4;
		for (let row = 0; row < 4; row++)
			for (const col of [0, 1]) {
				const x = 8.6 + col * 10.8;
				const y = 43.6 - row * 10.6;
				l.piece(ellipse(x, y, R, R, 22), BARK, 1.2);
				l.piece(ellipse(x + 0.3, y + 0.2, R - 1.4, R - 1.4, 20), WOOD, 0.6, () => {
					l.ring(ellipse(x + 0.4, y + 0.3, R - 3.2, R - 3.3, 16), 0.4);
					l.dot(x + 0.5, y + 0.4, 0.45);
				});
			}
	}),
);

// The flames in the bowl, 36 x 34; the bowl's rim sits at y 30.
write(
	`${NAME}-flame`,
	picture(81601, '0 0 36 34', (l) => {
		l.piece([[3, 32], [5, 22], [9, 25], [10, 12], [15, 19], [18, 2], [22, 17], [26, 9], [28, 22], [32, 18], [33, 32]], '#e8643a', 1.3);
		l.piece([[8, 32], [10, 24], [13, 26], [15, 16], [18, 22], [21, 12], [24, 24], [27, 21], [28, 32]], '#ff9a2e', 1);
		l.piece([[13, 32], [15, 26], [18, 28], [20, 21], [23, 32]], '#ffd84d', 0.8);
	}),
);

const pct = (pts: P[]) => pts.map(([x, y]) => `${Math.round(((x - SAW_BOX.x) / SAW_BOX.w) * 100)}% ${Math.round(((y - SAW_BOX.y) / SAW_BOX.h) * 100)}%`).join(', ');
console.log('saw box', SAW_BOX, 'contact at', -SAW_BOX.x, -SAW_BOX.y, '; 4 along u =', along(4, 0).map((v) => v.toFixed(2)).join(' '));
console.log('saw hit polygon', pct([along(-8, -3.5), along(60, -5), along(59, 26), along(-8, 12)]));
