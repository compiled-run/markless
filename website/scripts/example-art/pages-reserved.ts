// The two reserved pages, each a small file with an arrow to a browser window holding a painted scene: 404.tsrx a lost traveler at a signpost, 500.tsrx a car broken down at the roadside. The parts that move on hover are their own layers on the same box.
// Run from website/: node --experimental-strip-types scripts/example-art/pages-reserved.ts
import { line, outline, pathOf, stroke } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { arc, dot, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { finish } from './computed-chain-kit.ts';

const NAME = 'pages-reserved';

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
	let map = (pts: P[]): P[] => pts;
	const ring = (pts: P[], w: number) => void (s.ink += outline(map(pts), { w, seed: s.seed++, heavy: 0.6, over: 0.3 }));
	const ink = (pts: P[], w: number) => void (s.ink += stroke(map(pts), { w, seed: s.seed++, over: 0 }));
	return {
		out,
		ring,
		ink,
		/** Draws what follows `k` times larger about `c`, until called with 1. */
		zoom: (k: number, [cx, cy]: P) => void (map = (pts) => pts.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k])),
		pen: (pts: P[], w: number) => void (s.ink += line(map(pts), { w, seed: s.seed++, over: 0.2 })),
		hatch: (poly: P[], angle: number, gap: number) => shade(s, map(poly), angle, gap),
		dot: (x: number, y: number, r: number) => {
			const [[mx, my]] = map([[x, y]]) as [P];
			dot(s, mx, my, r);
		},
		paper: (pts: P[], w: number, extra: () => void = () => {}) =>
			take(false, `<path class="p" d="${pathOf(map(pts), true)}"/>`, () => {
				ring(pts, w);
				extra();
			}),
		piece: (pts: P[], colour: string, w: number, extra: () => void = () => {}) =>
			take(true, `<path fill="${colour}" d="${pathOf(map(pts), true)}"/>`, () => {
				if (w) ring(pts, w);
				extra();
			}),
		bare: (marks: () => void) => take(false, '', marks),
		dark: (marks: () => void) => take(true, '', marks),
	};
}
type Layers = ReturnType<typeof layers>;

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const turn = (pts: P[], [cx, cy]: P, deg: number): P[] => {
	const a = (deg * Math.PI) / 180;
	const [c, n] = [Math.cos(a), Math.sin(a)];
	return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * n, cy + (x - cx) * n + (y - cy) * c]);
};
function capsule(a: P, b: P, r: number): P[] {
	const deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
	return [...arc(b[0], b[1], r, r, deg - 90, deg + 90, 7), ...arc(a[0], a[1], r, r, deg + 90, deg + 270, 7)];
}

// The window's page, under the bar: x 41.5 to 176.5, y 13 to 80.5; the scene is clipped to it.
const PAGE = { x0: 41.5, y0: 13, x1: 176.5, y1: 80.5 };
const CLIP = pathOf([[PAGE.x0, PAGE.y0], [PAGE.x1, PAGE.y0], ...arc(PAGE.x1 - 4, PAGE.y1 - 4, 4, 4, 0, 90, 6), ...arc(PAGE.x0 + 4, PAGE.y1 - 4, 4, 4, 90, 180, 6)], true);

// One half, 180 x 84: a small file at (9, 27) to (23, 45), its name set below it by the page, an arrow, and the window (40, 2) to (178, 82) with its scene.
function half(seed: number, scene: (l: Layers) => void): string {
	const s = sheet(seed);
	const l = layers(s);
	const file: P[] = [[9, 27], [18, 27], [23, 32], [23, 45], [9, 45]];
	l.paper(file, 1.1, () => {
		l.ink([[18, 27.3], [18, 32], [22.7, 32]], 0.7);
		for (const [y, end] of [[36, 19], [40, 17]] as const) l.ink([[12, y], [end, y]], 0.55);
	});
	l.bare(() => {
		l.ink([[26.6, 36.4], [31, 34.8], [37.4, 36.2]], 1.1);
		l.ink([[37.8, 36.3], [33.4, 32.8]], 1.1);
		l.ink([[37.8, 36.3], [33.2, 39.4]], 1.1);
	});
	const frame = roundRect(40, 2, 178, 82, 5);
	l.paper(frame, 0);
	const from = l.out.length;
	scene(l);
	const painted = l.out.splice(from).join('');
	l.out.push(`<clipPath id="page"><path d="${CLIP}"/></clipPath><g clip-path="url(#page)">${painted}</g>`);
	l.bare(() => {
		l.ring(frame, 1.6);
		l.pen([[40.4, 13], [177.6, 13.2]], 1.2);
		for (const x of [46, 50.5, 55]) l.dot(x, 7.6, 1);
		l.ring(roundRect(60, 4.6, 172, 10.6, 3), 0.7);
	});
	return finish(s, '0 0 180 84', [], l.out.join(''));
}

/** A moving part of a scene, on the same 180 x 84 box as its half so the page can stack it over the still picture. */
function layer(seed: number, draw: (l: Layers) => void): string {
	const s = sheet(seed);
	const l = layers(s);
	draw(l);
	return finish(s, '0 0 180 84', [], l.out.join(''));
}


const face = (l: Layers, x: number, y: number) => {
	l.dot(x - 2.6, y, 0.9);
	l.dot(x + 2.6, y, 0.9);
	l.ink([[x - 4, y - 3.2], [x - 1.4, y - 3.8]], 0.8);
	l.ink([[x + 1.4, y - 3.8], [x + 4, y - 3.2]], 0.8);
};

// Lost: a big sky, hills, an empty road to the horizon, a signpost with arms every way, and a traveler in a yellow raincoat staring at a map; the head and the question mark are layers.
const TX = 92;
write(
	`${NAME}-lost`,
	half(61001, (l) => {
		const { x0, y0, x1, y1 } = PAGE;
		l.piece(box(x0 - 2, y0 - 2, x1 + 2, y1 + 2), '#b9d9f0', 0);
		l.piece(ellipse(68, 26, 7, 7, 22), '#ffe07a', 1);
		for (const [cx, cy, k] of [[126, 20, 0.9], [160, 33, 0.7]] as const)
			l.piece([...arc(cx - 6 * k, cy + 1, 4 * k, 3.4 * k, 90, 270, 6), ...arc(cx, cy - 2 * k, 5.4 * k, 4.6 * k, 180, 360, 8), ...arc(cx + 7 * k, cy + 1, 3.6 * k, 3.4 * k, 270, 450, 6)], '#fbf7ee', 0.9);
		l.piece([[x0 - 2, 54], [70, 47], [104, 52], [138, 45], [x1 + 2, 50], [x1 + 2, y1 + 2], [x0 - 2, y1 + 2]], '#9ccf86', 1.1);
		l.piece([[x0 - 2, 62], [80, 57], [124, 60], [x1 + 2, 56], [x1 + 2, y1 + 2], [x0 - 2, y1 + 2]], '#7fbd6e', 1.1);
		const road: P[] = [[107, 50.4], [111, 50.4], [148, y1 + 2], [80, y1 + 2]];
		l.piece(road, '#ecd9ad', 1.1, () => {
			for (const [a, b] of [[54, 57], [61, 66], [70, 77]] as const) l.ink([[109 + (a - 50) * 0.06, a], [109 + (b - 50) * 0.08, b]], 1.1);
		});
		l.piece(box(140.6, 21, 144.4, 74), '#a8714a', 1.3, () => l.hatch(box(142.8, 22, 144.2, 73), 1.2, 1));
		l.piece(ellipse(142.5, 74.4, 6, 1.6, 14), '#6aa85c', 0);
		const arm = (pts: P[], colour: string) => l.piece(pts, colour, 1.3, () => {
			const [a, b, c] = [pts[0]!, pts[1]!, pts[2]!];
			l.ink([[(a[0] + b[0]) / 2 + (c[0] - b[0]) * 0.1, (a[1] + c[1]) / 2], [(a[0] + b[0]) / 2 + (c[0] - b[0]) * 0.5, (a[1] + c[1]) / 2]], 0.4);
		});
		arm(turn([[143, 24], [166, 24], [171, 28.5], [166, 33], [143, 33]], [143, 28.5], -18), '#f6e2b4');
		arm(turn([[142, 35], [119, 35], [114, 39.5], [119, 44], [142, 44]], [142, 39.5], 12), '#f2c48a');
		arm(turn([[143, 47], [164, 47], [169, 51.5], [164, 56], [143, 56]], [143, 51.5], 22), '#f2c48a');
		arm(turn([[142, 22], [127, 22], [122, 26], [127, 30], [142, 30]], [142, 26], -30), '#f6e2b4');
		const tx = TX;
		l.piece(roundRect(tx + 5, 44, tx + 15, 60, 3), '#e0705f', 1.4);
		l.piece(capsule([tx - 3, 64], [tx - 4.4, 75], 2.6), '#4f5d84', 1.4);
		l.piece(capsule([tx + 4, 64], [tx + 5.6, 75], 2.6), '#4f5d84', 1.4);
		l.piece([[tx - 9.4, 74.2], [tx - 2, 74.2], [tx - 1.6, 78.6], [tx - 10, 78.6]], '#7a4e34', 1.3);
		l.piece([[tx + 3, 74.2], [tx + 10.6, 74.2], [tx + 11.4, 78.6], [tx + 2.6, 78.6]], '#7a4e34', 1.3);
		l.piece([[tx - 7, 43], [tx + 7, 43], [tx + 11, 66], [tx - 11, 66]], '#ffd84d', 1.7, () => {
			l.ink([[tx, 46], [tx, 65.4]], 0.8);
			l.hatch([[tx + 5, 44], [tx + 7, 43.4], [tx + 11, 65.6], [tx + 7, 65.6]], -0.9, 1.5);
		});
		const map: P[] = [[tx - 15, 48], [tx - 7.4, 46], [tx, 48.4], [tx + 7.6, 46], [tx + 15, 48.4], [tx + 14, 59], [tx + 7, 57], [tx, 59.6], [tx - 7.2, 57], [tx - 14, 59.6]];
		l.piece(map, '#f8f0dc', 1.6, () => {
			l.ink([[tx - 7.4, 46.4], [tx - 7.2, 56.6]], 0.6);
			l.ink([[tx, 48.8], [tx, 59.2]], 0.6);
			l.ink([[tx + 7.6, 46.4], [tx + 7, 56.6]], 0.6);
			for (let i = 0; i < 6; i++) l.dot(tx - 12 + i * 3.4, 54 - Math.sin(i * 1.2) * 2.4, 0.5);
			l.ink([[tx + 9, 50.4], [tx + 12, 53.4]], 0.7);
			l.ink([[tx + 12, 50.4], [tx + 9, 53.4]], 0.7);
		});
		for (const hx of [tx - 14.6, tx + 14.4]) l.piece(ellipse(hx, 53.4, 2.4, 2.6, 12), '#f0c9a0', 1.1);
	}),
);

// The traveler's head in its hood, turned on hover.
write(
	`${NAME}-lost-head`,
	layer(61501, (l) => {
		const tx = TX;
		l.piece(ellipse(tx, 35, 7.4, 7.8, 24), '#f0c9a0', 1.7, () => face(l, tx - 1, 36));
		l.piece(ellipse(tx - 1, 39.6, 1.1, 0.9, 10), '#8a4a3a', 0.5);
		l.piece([...arc(tx, 34.4, 9, 9.4, 180, 360, 14), [tx + 7.4, 31.6], [tx, 28.4], [tx - 7.4, 31.6]], '#ffd84d', 1.7);
	}),
);

// The question mark over the traveler, bobbing on hover.
write(
	`${NAME}-lost-mark`,
	layer(61601, (l) => {
		const tx = TX;
		l.dark(() => {
			l.ink([...arc(tx + 15, 26, 3, 2.9, 195, 395, 12), [tx + 16.2, 29.4], [tx + 15, 31.4], [tx + 15, 33]], 1.4);
			l.dot(tx + 15.1, 36.2, 1);
		});
	}),
);

// Broken: a lilac dusk over purple hills, a roadside, and a teal car stopped with its hood up, a warning triangle set out behind it; the steam and the hazard light are layers.
const ENGINE: P = [139, 51];
const HAZARD: P = [80.2, 58.6];
const CAR = { k: 1.22, at: [152, 74.8] as P };
write(
	`${NAME}-broken`,
	half(62001, (l) => {
		const { x0, y0, x1, y1 } = PAGE;
		l.piece(box(x0 - 2, y0 - 2, x1 + 2, y1 + 2), '#cdbbe6', 0);
		l.piece(ellipse(160, 46, 9, 9, 24), '#ffd9a0', 1);
		l.piece([[x0 - 2, 50], [64, 44], [92, 49], [124, 43], [152, 48], [x1 + 2, 45], [x1 + 2, y1 + 2], [x0 - 2, y1 + 2]], '#b39fd2', 1.1);
		l.piece([[x0 - 2, 58], [x1 + 2, 57], [x1 + 2, y1 + 2], [x0 - 2, y1 + 2]], '#a593c9', 1.1);
		l.piece([[x0 - 2, 64], [x1 + 2, 63], [x1 + 2, y1 + 2], [x0 - 2, y1 + 2]], '#d8cfe4', 1.2);
		l.piece(ellipse(106, 76, 46, 2.6, 30), '#b9add0', 0);
		// The warning triangle on the road behind the car.
		l.piece([[47, 74.6], [52, 73.2], [57, 74.6], [52, 75.8]], '#7c7088', 0.8);
		l.piece([[45.4, 74], [58.6, 74], [52, 61.4]], '#e0605a', 1.5);
		l.piece([[48.8, 72.2], [55.2, 72.2], [52, 66.2]], '#fbeee6', 0.8);
		l.zoom(CAR.k, CAR.at);
		// The car, side on, front to the right: the engine under the raised hood, the body, windows, wheels, lights.
		l.piece([[130.4, 51.6], [147.6, 52.6], [147.6, 57], [130.4, 57]], '#5d5866', 1.2, () => {
			l.ink([[133, 54.4], [145, 54.8]], 0.6);
			l.ink([[137, 52.4], [137, 56.6]], 0.6);
		});
		const body: P[] = [[77.6, 68], [77.6, 58], [83, 54.4], [96, 53], [101.4, 42.4], [124, 41.8], [131, 52.6], [131, 56.4], [148, 56.4], [152, 59.4], [152, 68]];
		l.piece(body, '#6fb7c9', 2, () => {
			l.ink([[112.6, 43], [112.6, 67.4]], 0.8);
			l.ink([[105, 58.6], [109, 58.6]], 1);
			l.ink([[118, 58.6], [122, 58.6]], 1);
		});
		l.piece([[102.6, 44], [111.4, 44], [111.4, 52], [98.8, 52]], '#e8f3f6', 1.1);
		l.piece([[113.8, 44], [123, 43.8], [128.4, 52], [113.8, 52]], '#e8f3f6', 1.1);
		l.piece(roundRect(78.2, 56.6, 81.6, 61, 0.8), '#f4a040', 0.9);
		l.piece(roundRect(148.6, 59, 151.6, 62.4, 0.8), '#ffe07a', 0.9);
		for (const wx of [93, 137]) {
			l.piece(ellipse(wx, 68, 6.8, 6.8, 22), '#3a3330', 1.6);
			l.piece(ellipse(wx, 68, 2.8, 2.8, 14), '#d9d4e4', 0.9);
		}
		l.piece([[129.6, 52.6], [131.8, 49.6], [148.6, 35.4], [153, 38.2]], '#6fb7c9', 1.6, () => l.ink([[133.4, 49], [149.4, 37.6]], 0.6));
		l.zoom(1, [0, 0]);
	}),
);

// Steam rising from the engine, drifting up and fading on hover.
write(
	`${NAME}-broken-steam`,
	layer(62501, (l) => {
		const [ex, ey] = ENGINE;
		l.zoom(CAR.k, CAR.at);
		const puff = (cx: number, cy: number, k: number) =>
			l.piece([...arc(cx - 5 * k, cy + 1, 3.8 * k, 3.6 * k, 90, 250, 7), ...arc(cx, cy - 2.4 * k, 5 * k, 4.8 * k, 200, 340, 8), ...arc(cx + 5.6 * k, cy + 0.6, 3.8 * k, 3.6 * k, 260, 450, 7)], '#f6f3fa', 1.2);
		puff(ex, ey - 3, 0.5);
		puff(ex - 4, ey - 9, 0.7);
		puff(ex - 9, ey - 15.4, 0.85);
	}),
);

// The hazard light lit, blinking slowly on hover.
write(
	`${NAME}-broken-hazard`,
	layer(62601, (l) => {
		const [hx, hy] = HAZARD;
		l.zoom(CAR.k, CAR.at);
		l.piece(ellipse(hx, hy, 4.2, 4.2, 18), '#ffc46b', 1);
		l.piece(roundRect(hx - 1.7, hy - 2.2, hx + 1.7, hy + 2.2, 0.8), '#ff9a2e', 0.9);
		l.dark(() => {
			l.ink([[hx - 5.6, hy - 4.4], [hx - 7.6, hy - 6.2]], 0.8);
			l.ink([[hx - 6.4, hy], [hx - 9, hy]], 0.8);
			l.ink([[hx - 5.6, hy + 4.4], [hx - 7.6, hy + 6.2]], 0.8);
		});
	}),
);
