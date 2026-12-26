// The caddie up close, twice: on a bright morning he grins and holds a club out grip first; at dusk he stands arms folded, eyebrows up, beside a bag zipped shut and padlocked. The parts that move on hover are their own layers on the same box.
// Run from website/: node --experimental-strip-types scripts/example-art/links-prefetch-off-1.ts
import { outline, pathOf, stroke } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { arc, dot, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { GREEN, RED, finish } from './computed-chain-kit.ts';

const NAME = 'links-prefetch-off-1';
const PALE = '#f0c9a8';
const TAN = '#d9b98a';
const WHITE = '#fffaf0';
const DEEP = '#4a4858';
const NAVY = '#55608f';
const STEEL = '#cfcac1';

// Each shape is its own layer: an opaque fill, then its ink, so later shapes cover earlier lines. Paper takes the theme's sheet and chalk; the scene keeps its colours and dark ink in both themes.
function layers(s: Sheet) {
	const out: string[] = [];
	const take = (dark: boolean, fill: string, marks: () => void) => {
		const [ink, hatch] = [s.ink.length, s.hatch.length];
		marks();
		const i = s.ink.slice(ink);
		const h = s.hatch.slice(hatch);
		s.ink = s.ink.slice(0, ink);
		s.hatch = s.hatch.slice(0, hatch);
		const [hc, ic] = dark ? ['oah', 'oa'] : ['h', 'i'];
		out.push(fill + (h ? `<path class="${hc}" d="${h}"/>` : '') + (i ? `<path class="${ic}" d="${i}"/>` : ''));
	};
	const ring = (pts: P[], w: number) => void (s.ink += outline(pts, { w, seed: s.seed++, heavy: 0.6, over: 0.3 }));
	const ink = (pts: P[], w: number) => void (s.ink += stroke(pts, { w, seed: s.seed++, over: 0 }));
	return {
		out,
		ring,
		ink,
		dot: (x: number, y: number, r: number) => dot(s, x, y, r),
		paper: (pts: P[], w: number, extra: () => void = () => {}) =>
			take(false, `<path class="p" d="${pathOf(pts, true)}"/>`, () => {
				ring(pts, w);
				extra();
			}),
		piece: (pts: P[], colour: string, w: number, extra: () => void = () => {}) =>
			take(true, `<path fill="${colour}" d="${pathOf(pts, true)}"/>`, () => {
				if (w) ring(pts, w);
				extra();
			}),
		bare: (marks: () => void) => take(false, '', marks),
		dark: (marks: () => void) => take(true, '', marks),
	};
}
type Layers = ReturnType<typeof layers>;

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** Rounds a polygon's corners, for soft things: heads, hats, cloth. */
function soft(pts: P[]): P[] {
	let out = pts;
	for (let pass = 0; pass < 2; pass++)
		out = out.flatMap(([ax, ay], i) => {
			const [bx, by] = out[(i + 1) % out.length]!;
			return [[ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]] as P[];
		});
	return out;
}

/** A thick limb along a polyline, `w` half-width, round at both ends. */
function limbShape(pts: P[], w: number): P[] {
	const edge = (sign: number) =>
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
	return [...edge(1), ...arc(ex, ey, w, w, endAngle + 90, endAngle - 90, 6).slice(1, -1), ...edge(-1).reverse(), ...arc(sx, sy, w, w, startAngle + 90, startAngle - 90, 6).slice(1, -1)];
}

// One half, 204 x 84: room for a code label on the left, an arrow, and the window (64, 2) to (202, 82) with its scene.
const PAGE = { x0: 65.5, y0: 13, x1: 200.5, y1: 80.5 };
const CLIP = pathOf([[PAGE.x0, PAGE.y0], [PAGE.x1, PAGE.y0], ...arc(PAGE.x1 - 4, PAGE.y1 - 4, 4, 4, 0, 90, 6), ...arc(PAGE.x0 + 4, PAGE.y1 - 4, 4, 4, 90, 180, 6)], true);
const VIEW = '0 0 204 84';

function half(seed: number, scene: (l: Layers) => void): string {
	const s = sheet(seed);
	const l = layers(s);
	l.bare(() => {
		l.ink([[52.2, 42.4], [56.6, 40.8], [61.4, 42.2]], 1.1);
		l.ink([[61.8, 42.3], [57.4, 38.8]], 1.1);
		l.ink([[61.8, 42.3], [57.2, 45.4]], 1.1);
	});
	const frame = roundRect(64, 2, 202, 82, 5);
	l.paper(frame, 0);
	const from = l.out.length;
	scene(l);
	const painted = l.out.splice(from).join('');
	l.out.push(`<clipPath id="page"><path d="${CLIP}"/></clipPath><g clip-path="url(#page)">${painted}</g>`);
	l.bare(() => {
		l.ring(frame, 1.6);
		l.ink([[64.4, 13], [201.6, 13.2]], 1.2);
		for (const x of [70, 74.5, 79]) l.dot(x, 7.6, 1);
		l.ring(roundRect(84, 4.6, 196, 10.6, 3), 0.7);
	});
	return finish(s, VIEW, [], l.out.join(''));
}

/** A moving part of a scene, on the same 204 x 84 box as its half so the page can stack it over the still picture. */
function layer(seed: number, draw: (l: Layers) => void): string {
	const s = sheet(seed);
	const l = layers(s);
	draw(l);
	return finish(s, VIEW, [], l.out.join(''));
}

// The caddie is the one from the tee figure, drawn in its own units (48 wide, hat top at 1.2) and set larger on the page.
const K = 1.06;
const placed = (cx: number) => (pts: P[]): P[] => pts.map(([x, y]) => [cx + (x - 24) * K, 13.2 + (y - 1.2) * K]);

type Face = { mouth: 'grin' | 'flat'; look: number };

function body(l: Layers, cx: number) {
	const at = placed(cx);
	const limb = (pts: P[], w: number, colour: string, line = 1) => l.piece(at(limbShape(pts, w)), colour, line * K);
	limb([[20, 55], [19.6, 92]], 4.2, TAN);
	limb([[28, 55], [28.4, 92]], 4.2, TAN);
	l.piece(at(box(21.4, 22, 26.6, 29)), PALE, 0.8);
	l.piece(at(soft([[13, 30], [20, 27.5], [24, 30], [28, 27.5], [35, 30], [36, 44], [34.4, 59], [13.6, 59], [12, 44]])), GREEN, 1.4);
	l.piece(at([[16.4, 31.4], [31.6, 31.4], [32.4, 46], [31.6, 58], [16.4, 58], [15.6, 46]]), WHITE, 1.1, () => l.ink(at([[20.4, 37.8], [27.6, 37.4], [23.4, 49.6]]), 1.6));
	l.piece(at([[13.8, 57.4], [34.2, 57.4], [34.4, 61], [13.6, 61]]), DEEP, 1);
}

function head(l: Layers, cx: number, f: Face) {
	const at = placed(cx);
	const [hx] = at([[24, 0]])[0]!;
	l.piece(at(ellipse(24, 16.4, 7.4, 8.6, 40)), PALE, 1.3, () => {
		for (const side of [-1, 1]) {
			const [[x, y]] = at([[24 + side * 3 + f.look, 16.2]]) as [P];
			l.dot(x, y, 0.95);
		}
		const [[mx, my]] = at([[24 + f.look * 0.6, 20.6]]) as [P];
		if (f.mouth === 'flat') l.ink([[mx - 1.7, my], [mx + 1.7, my + 0.1]], 0.9);
	});
	if (f.mouth === 'grin') {
		const [[mx, my]] = at([[24 + f.look * 0.6, 19.6]]) as [P];
		l.piece([[mx - 3.2, my], [mx + 3.2, my], ...arc(mx, my, 3.2, 2.5, 0, 180, 8).slice(1, -1)], WHITE, 0.8);
	}
	l.piece(at(soft([[14, 11.6], [17.4, 9.4], [18.4, 3], [24, 1.2], [29.6, 3], [30.6, 9.4], [34, 11.6], [24, 10.8]])), TAN, 1.2, () =>
		l.ink([[hx - 5.2, 13.2 + 8.4 * K], [hx + 5.4, 13.2 + 8.2 * K]], 0.6),
	);
}

const hang = (l: Layers, cx: number, arm: P[]) => {
	const at = placed(cx);
	l.piece(at(limbShape(arm, 2.7)), PALE, K);
	l.piece(at(limbShape([arm[0]!, [arm[0]![0] + (arm[1]![0] - arm[0]![0]) * 0.45, arm[0]![1] + (arm[1]![1] - arm[0]![1]) * 0.45]], 3.5)), GREEN, K);
};

// Ready: a bright morning fairway under a yellow sun; the caddie grins, his bag open beside him with its clubs up. His offering arm and the club are a layer.
const READY = 131;
write(
	`${NAME}-ready`,
	half(71001, (l) => {
		const { x0, y0, x1, y1 } = PAGE;
		l.piece(box(x0 - 2, y0 - 2, x1 + 2, y1 + 2), '#b6e0f5', 0);
		l.piece(ellipse(86, 28, 7.6, 7.6, 24), '#ffe07a', 1);
		l.piece([[x0 - 2, 63], [100, 59.4], [150, 62], [x1 + 2, 58.6], [x1 + 2, y1 + 2], [x0 - 2, y1 + 2]], '#b2df86', 1.1);
		l.piece([[x0 - 2, 71], [120, 68.4], [x1 + 2, 70.4], [x1 + 2, y1 + 2], [x0 - 2, y1 + 2]], '#8fcc6c', 1.1);
		// The open bag: a driver and a putter up out of the collar.
		l.dark(() => {
			l.ink([[170, 48], [167.4, 33]], 1.1);
			l.ink([[181, 48], [183.6, 35]], 1.1);
		});
		l.piece(soft([[159, 27.6], [164, 26.2], [170.4, 27.4], [173, 31], [172, 35], [166.6, 36.6], [160.6, 35.4], [158.2, 31.4]]), NAVY, 1.3);
		l.piece([[178.4, 32], [189.6, 31.6], [189.8, 35.6], [178.2, 36]], STEEL, 1.2);
		l.piece([[160.6, 50], [188.4, 50], [188, 84], [161, 84]], RED, 1.4);
		l.piece([[160.8, 60], [188.2, 60], [188.2, 66.4], [160.8, 66.4]], WHITE, 0.9);
		l.piece(roundRect(158.6, 45.4, 190.4, 51.4, 1.4), DEEP, 1.3);
		body(l, READY);
		hang(l, READY, [[33, 30], [36, 42], [35, 53]]);
		const [[hx, hy]] = placed(READY)([[35, 53]]) as [P];
		l.piece(ellipse(hx, hy, 3.1, 2.8, 16), PALE, 0.9);
		head(l, READY, { mouth: 'grin', look: -1.4 });
	}),
);

// The club held out grip first: the iron's head up by his shoulder, the grip toward you, and his arm under it.
const CLUB = { head: [6, 26.6] as P, end: [-20, 48] as P };
const along = (t: number): P => [CLUB.head[0] + (CLUB.end[0] - CLUB.head[0]) * t, CLUB.head[1] + (CLUB.end[1] - CLUB.head[1]) * t];
write(
	`${NAME}-ready-arm`,
	layer(71501, (l) => {
		const at = placed(READY);
		const hand = along(0.3);
		l.piece(at(limbShape([[15, 30], [9.6, 41.6], [hand[0] + 0.6, hand[1] + 1]], 2.7)), PALE, K);
		l.piece(at(limbShape([[15, 30], [12.6, 35.2]], 3.5)), GREEN, K);
		l.piece(at([[2.4, 22.6], [10.4, 21.4], [11.2, 25.6], [4.4, 28.2], [2.6, 27]]), STEEL, 1.2, () => {
			for (const d of [0, 1.6]) l.ink(at([[4.6, 23.8 + d], [9.6, 23 + d]]), 0.45);
		});
		const grip = along(0.68);
		l.piece(at(limbShape([along(0.06), grip], 0.75)), STEEL, 0.8);
		const [dx, dy] = [CLUB.end[0] - grip[0], CLUB.end[1] - grip[1]];
		const len = Math.hypot(dx, dy);
		const [nx, ny] = [-dy / len, dx / len];
		const w0 = 1.3;
		const w1 = 2.3;
		l.piece(at([[grip[0] + nx * w0, grip[1] + ny * w0], [CLUB.end[0] + nx * w1, CLUB.end[1] + ny * w1], [CLUB.end[0] - nx * w1, CLUB.end[1] - ny * w1], [grip[0] - nx * w0, grip[1] - ny * w0]]), RED, 1.2);
		const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
		const cap = ellipse(0, 0, 1.3, w1 + 0.3, 18).map(([x, y]): P => {
			const a = (deg * Math.PI) / 180;
			return [CLUB.end[0] + x * Math.cos(a) - y * Math.sin(a), CLUB.end[1] + x * Math.sin(a) + y * Math.cos(a)];
		});
		l.piece(at(cap), '#c45a4c', 1.1);
		l.piece(at(ellipse(hand[0], hand[1], 3.3, 3, 16)), PALE, 0.9, () => {
			l.ink(at([[hand[0] - 1.4, hand[1] - 1.8], [hand[0] + 1.6, hand[1] - 1]]), 0.5);
			l.ink(at([[hand[0] - 1.6, hand[1] - 0.2], [hand[0] + 1.6, hand[1] + 0.6]]), 0.5);
		});
	}),
);

// A glint at the grip's end, flashing on hover.
const GLINT = placed(READY)([[-24.6, 44]])[0]!;
write(
	`${NAME}-ready-glint`,
	layer(71601, (l) => {
		const [gx, gy] = GLINT;
		const star: P[] = [];
		for (let i = 0; i < 8; i++) {
			const r = i % 2 ? 1.1 : 4.2;
			const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
			star.push([gx + Math.cos(a) * r, gy + Math.sin(a) * r]);
		}
		l.piece(star, '#fff6c8', 0.9);
	}),
);

// Asked first: a calm evening fairway, a low sun behind plum hills; arms folded, the caddie waits beside his bag zipped shut, a tag on it reading /logout. His eyebrows and the padlock are layers.
const ASK = 113;
const LOCK: P = [163.6, 49.6];
write(
	`${NAME}-asked`,
	half(72001, (l) => {
		const { x0, y0, x1, y1 } = PAGE;
		l.piece(box(x0 - 2, y0 - 2, x1 + 2, y1 + 2), '#f3ae8c', 0);
		l.piece(ellipse(86, 62, 12, 12, 30), '#ffd88a', 1);
		l.piece([[x0 - 2, 62], [96, 58.4], [138, 62.4], [x1 + 2, 58.8], [x1 + 2, y1 + 2], [x0 - 2, y1 + 2]], '#b97a95', 1.1);
		l.piece([[x0 - 2, 71], [130, 69.4], [x1 + 2, 71], [x1 + 2, y1 + 2], [x0 - 2, y1 + 2]], '#86986f', 1.1);
		// The bag, its hood zipped shut over the clubs.
		l.piece([[149.6, 52], [177.6, 52], [177.2, 84], [150, 84]], RED, 1.4);
		l.piece([[149.8, 56.4], [177.4, 56.4], [177.4, 61.6], [149.8, 61.6]], WHITE, 0.9);
		l.piece([[148.2, 50.6], ...soft([[148.6, 48], [150.6, 34], [157, 28.6], [163.6, 27.6], [170.2, 28.6], [176.6, 34], [178.6, 48]]), [179, 50.6]], '#5d6f9e', 1.4, () => {
			l.ink([[154.4, 33.4], [157.8, 37.6]], 0.5);
			l.ink([[166, 30.6], [167.6, 35.6]], 0.5);
		});
		l.piece(roundRect(147.6, 46.6, 179.6, 52.4, 1.4), DEEP, 1.3, () => {
			l.ink([[150, 49.5], [177.2, 49.5]], 0.6);
			for (let x = 151; x < 177; x += 1.6) l.ink([[x, 48.5], [x + 0.2, 50.5]], 0.35);
		});
		l.piece(roundRect(160.6, 47.8, 166.6, 51.4, 1), STEEL, 0.9);
		// The tag hangs from the collar: its string, then the card the page writes on.
		l.dark(() => l.ink([[152, 51.6], [151.2, 63.2]], 0.7));
		l.piece(roundRect(149.4, 63.4, 176.4, 72.6, 1.6), '#fbf3df', 1.1, () => l.dot(152, 68, 0.8));
		body(l, ASK);
		const at = placed(ASK);
		hang(l, ASK, [[15, 30], [12.2, 42], [13, 53.4]]);
		hang(l, ASK, [[33, 30], [35.8, 42], [35, 53.4]]);
		l.piece(at(limbShape([[35.8, 54.6], [17, 53.6]], 2.8)), PALE, K);
		l.piece(at(limbShape([[12.2, 54], [31, 51.6]], 2.8)), PALE, K);
		l.piece(at(ellipse(31.4, 51.4, 3, 2.7, 16)), PALE, 0.9);
		head(l, ASK, { mouth: 'flat', look: 0 });
	}),
);

// His eyebrows, raised, lifting again on hover.
write(
	`${NAME}-asked-brows`,
	layer(72501, (l) => {
		const at = placed(ASK);
		l.dark(() => {
			for (const side of [-1, 1]) l.ink(at(arc(24 + side * 3.2, 13.6, 1.9, 1.1, 200, 340, 8)), 0.8);
		});
	}),
);

// The padlock through the zipper pulls, swinging on hover.
write(
	`${NAME}-asked-lock`,
	layer(72601, (l) => {
		const [lx, ly] = LOCK;
		l.dark(() => l.ink(arc(lx, ly + 3.4, 2.4, 3, 180, 360, 12), 1.3));
		l.piece(roundRect(lx - 3.6, ly + 3, lx + 3.6, ly + 9, 1.2), '#f2c14e', 1.1, () => {
			l.dot(lx, ly + 5.4, 0.7);
			l.ink([[lx, ly + 5.8], [lx, ly + 7.4]], 0.6);
		});
	}),
);
