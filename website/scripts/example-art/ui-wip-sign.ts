// The UI docs' cover: a crooked wooden sign on two posts in a sandy building site, a hard hat on one post, planks, a cone, a paint pot and a hammer.
// Run from website/: node --experimental-strip-types scripts/example-art/ui-wip-sign.ts
import { line, outline, pathOf, stroke } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { arc, dot, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { finish } from './computed-chain-kit.ts';

const NAME = 'ui-wip-sign';
const W = 240;
const H = 150;
const VIEW = `0 0 ${W} ${H}`;
// The sign leans about its middle foot; the page tilts its painted words by the same angle about the same point.
const FOOT: P = [120, 128];
const LEAN = -3;

// Each shape is an opaque fill with its own ink on top, so later shapes cover earlier lines; the scene keeps its colours and dark ink in both themes.
// `into` routes the shapes that follow to a named part the page moves on its own; the seed order stays the still drawing's.
function layers(s: Sheet) {
	const out = new Map<string, string[]>();
	let part = 'main';
	const take = (themed: boolean, fill: string, marks: () => void) => {
		const [ink, hatch] = [s.ink.length, s.hatch.length];
		marks();
		const i = s.ink.slice(ink);
		const h = s.hatch.slice(hatch);
		s.ink = s.ink.slice(0, ink);
		s.hatch = s.hatch.slice(0, hatch);
		const [hc, ic] = themed ? ['h', 'i'] : ['oah', 'oa'];
		out.set(part, [...(out.get(part) ?? []), fill + (h ? `<path class="${hc}" d="${h}"/>` : '') + (i ? `<path class="${ic}" d="${i}"/>` : '')]);
	};
	const ring = (pts: P[], w: number) => void (s.ink += outline(pts, { w, seed: s.seed++, heavy: 0.6, over: 0.3 }));
	return {
		out,
		into: (name: string) => void (part = name),
		ring,
		ink: (pts: P[], w: number) => void (s.ink += stroke(pts, { w, seed: s.seed++, over: 0 })),
		pen: (pts: P[], w: number) => void (s.ink += line(pts, { w, seed: s.seed++, over: 0.2 })),
		hatch: (poly: P[], angle: number, gap: number) => shade(s, poly, angle, gap),
		dot: (x: number, y: number, r: number) => dot(s, x, y, r),
		piece: (pts: P[], colour: string, w: number, extra: () => void = () => {}) =>
			take(false, `<path fill="${colour}" d="${pathOf(pts, true)}"/>`, () => {
				if (w) ring(pts, w);
				extra();
			}),
		dark: (marks: () => void) => take(false, '', marks),
		themed: (marks: () => void) => take(true, '', marks),
	};
}
type Layers = ReturnType<typeof layers>;

/** Draws one sheet and writes each part as its own full-frame file; loose hatching stays with the `main` part. */
function drawing(seed: number, names: Record<string, string>, draw: (l: Layers) => void) {
	const s = sheet(seed);
	const l = layers(s);
	draw(l);
	for (const [part, name] of Object.entries(names)) {
		const marks = (l.out.get(part) ?? []).join('');
		const svgText = part === 'main' ? finish(s, VIEW, [], marks) : finish(sheet(0), VIEW, [], marks);
		write(`${NAME}-${name}`, name === 'scene' ? frameScene(svgText) : svgText);
	}
}

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const turn = (pts: P[], [cx, cy]: P, deg: number): P[] => {
	const a = (deg * Math.PI) / 180;
	const [c, n] = [Math.cos(a), Math.sin(a)];
	return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * n, cy + (x - cx) * n + (y - cy) * c]);
};
const lean = (pts: P[]) => turn(pts, FOOT, LEAN);
function capsule(a: P, b: P, r: number): P[] {
	const deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
	return [...arc(b[0], b[1], r, r, deg - 90, deg + 90, 7), ...arc(a[0], a[1], r, r, deg + 90, deg + 270, 7)];
}
const puff = (cx: number, cy: number, k: number): P[] => [
	...arc(cx - 7 * k, cy + 1, 5 * k, 4.4 * k, 90, 270, 7),
	...arc(cx, cy - 2.6 * k, 7 * k, 6 * k, 180, 360, 9),
	...arc(cx + 8 * k, cy + 1, 4.6 * k, 4.2 * k, 270, 450, 7),
];

const FRAME = roundRect(2, 2, W - 2, H - 2, 8);
const SKY = '#b9d9f0';
const SUN = '#ffe07a';
const CLOUD = '#fbf7ee';
const HILL = '#9ccf86';
const SAND = '#ecd3a0';
const PLANK = '#e1aa6c';
const PLANK_TOP = '#f3cd92';
const PLANK_END = '#c4864e';
const POST = '#a8714a';
const BOARD = ['#f6dca6', '#f0cb88'] as const;
const CONE = '#f08a3c';
const STRIPE = '#fbf7ee';
const SOOT = '#3a3330';
const MOUND = '#c9a46a';
const TIN = '#7fb0d8';
const PAINT = '#ffd84d';
const HANDLE = '#e0605a';
const STEEL = '#aab4bf';
const HAFT = '#c89464';

const HAT_PIN: P = lean([[76, 23]])[0]!;
const NAILS: readonly P[] = [[76, 38.4], [76, 83.6], [164, 38.4], [164, 83.6]];
const GRIP: P = [168, 138.6];
const FERRULE = turn(box(99, 113.6, 109, 118.4), [104, 116], -32);
// The brush's axis, pointing up out of the pot, and how far it lifts along it.
const AXIS: P = [Math.cos((-32 * Math.PI) / 180), Math.sin((-32 * Math.PI) / 180)];
const LIFT: P = [AXIS[0] * 14, AXIS[1] * 14];
const along = ([x, y]: P, k: number): P => [x + AXIS[0] * k, y + AXIS[1] * k];
const [END_A, END_B] = [FERRULE[0]!, FERRULE[3]!];
const BRISTLE_TIP = along([(END_A[0] + END_B[0]) / 2, (END_A[1] + END_B[1]) / 2], -6.4);
const BRISTLES: P[] = [along(END_A, 0.3), along(END_B, 0.3), along(END_B, -4), BRISTLE_TIP, along(END_A, -4)];
const DROP_TOP: P = [BRISTLE_TIP[0] + LIFT[0], BRISTLE_TIP[1] + LIFT[1] + 0.2];
const RIPPLE: P = [DROP_TOP[0], 120.4];

// The still scene, clipped to its rounded frame: sky, hills, sand and a stack of planks; the sun, its rays, each cloud and the cone are parts that move.
drawing(71001, { main: 'scene', sun: 'sun', rays: 'rays', 'cloud-a': 'cloud-a', 'cloud-b': 'cloud-b', 'cloud-c': 'cloud-c', cone: 'cone' }, (l) => {
	l.piece(box(0, 0, W, H), SKY, 0);
	l.into('sun');
	l.piece(ellipse(28, 28, 12, 12, 26), SUN, 1.2);
	l.into('cloud-a');
	l.piece(puff(212, 26, 1), CLOUD, 1);
	l.into('cloud-b');
	l.piece(puff(214, 64, 0.7), CLOUD, 0.9);
	l.into('cloud-c');
	l.piece(puff(34, 66, 0.6), CLOUD, 0.9);
	l.into('main');
	l.piece([[-2, 98], [40, 88], [86, 94], [130, 84], [180, 92], [W + 2, 86], [W + 2, H + 2], [-2, H + 2]], HILL, 1.1);
	l.piece([[-2, 110], [60, 106], [120, 109], [180, 105], [W + 2, 108], [W + 2, H + 2], [-2, H + 2]], SAND, 1.2, () => {
		for (const [x, y, r] of [[30, 140, 0.9], [52, 134, 0.7], [150, 120, 0.8], [178, 114, 0.6], [226, 146, 0.9], [12, 118, 0.7]] as const) l.dot(x, y, r);
		for (const [x, y] of [[140, 118], [188, 141], [20, 146]] as const) {
			l.ink([[x, y], [x - 2, y - 4]], 0.6);
			l.ink([[x + 1.4, y], [x + 1.6, y - 5]], 0.6);
			l.ink([[x + 2.8, y], [x + 4.6, y - 3.6]], 0.6);
		}
		l.hatch([[6, 132], [70, 132], [76, 136], [10, 137]], -0.9, 1.6);
		l.hatch([[192, 139], [234, 139], [236, 143], [196, 143]], -0.9, 1.6);
	});
	// Three planks, the bottom one first; each is a front face, a top face and its end grain.
	for (const [i, x0, len] of [[0, 8, 56], [1, 12, 52], [2, 6, 50]] as const) {
		const y = 126 - i * 7;
		const x1 = x0 + len;
		l.piece([[x0, y], [x1, y], [x1 + 5, y - 4], [x0 + 5, y - 4]], PLANK_TOP, 1, () => l.ink([[x0 + 10, y - 2], [x1 - 6, y - 2.2]], 0.4));
		l.piece(box(x0, y, x1, y + 6), PLANK, 1.2, () => l.ink([[x0 + 4, y + 3], [x1 - 14, y + 2.8]], 0.4));
		l.piece([[x1, y], [x1 + 5, y - 4], [x1 + 5, y + 2], [x1, y + 6]], PLANK_END, 1, () => l.hatch([[x1, y], [x1 + 5, y - 4], [x1 + 5, y + 2], [x1, y + 6]], 1.2, 1.2));
	}
	// The cone: a black foot, an orange body, two white bands.
	l.into('cone');
	const left = (y: number) => 207 - (y - 98) * 0.3;
	const right = (y: number) => 217 + (y - 98) * 0.3;
	l.piece([[192, 132], [232, 132], [236, 140], [188, 140]], SOOT, 1.2);
	l.piece([[207, 98], ...arc(212, 98, 5, 2.4, 180, 360, 6), [217, 98], [right(133), 133], [left(133), 133]], CONE, 1.4, () =>
		l.hatch([[214, 99], [217, 98], [right(132), 132], [right(132) - 4, 132]], -0.6, 1.4),
	);
	for (const [a, b] of [[107, 113], [119, 125]] as const) l.piece([[left(a), a], [right(a), a], [right(b), b], [left(b), b]], STRIPE, 1);
	// Eight short rays round the sun, drawn last so the still drawing's seeds are unchanged.
	l.into('rays');
	for (let i = 0; i < 8; i++) {
		const a = ((i * 45 + 22.5) * Math.PI) / 180;
		l.piece(capsule([28 + Math.cos(a) * 15, 28 + Math.sin(a) * 15], [28 + Math.cos(a) * 19.5, 28 + Math.sin(a) * 19.5], 1.3), SUN, 0.9);
	}
});

// The two posts stand still; the board and its nails swing as one part.
drawing(72001, { posts: 'posts', board: 'board' }, (l) => {
	l.into('posts');
	for (const [x0, top] of [[72, 22], [160, 26]] as const) {
		l.piece(lean(box(x0, top, x0 + 8, 131)), POST, 1.4, () => {
			l.hatch(lean(box(x0 + 5, top + 1, x0 + 7.6, 130)), 1.3, 1.3);
			l.ink(lean([[x0 + 2.6, top + 6], [x0 + 3, top + 16]]), 0.5);
			l.ink(lean([[x0 + 2.4, 96], [x0 + 2.8, 112]]), 0.5);
			l.ring(lean(ellipse(x0 + 4, top + 1, 4, 1.4, 12)), 0.6);
		});
	}
	l.into('board');
	l.piece(lean(box(50, 34, 190, 61)), BOARD[0], 1.6, () => {
		l.ink(lean([[58, 39], [96, 38.6]]), 0.45);
		l.ink(lean([[150, 56.6], [182, 57]]), 0.45);
	});
	l.piece(lean(box(50, 61, 190, 88)), BOARD[1], 1.6, () => {
		l.ink(lean([[146, 66], [184, 65.6]]), 0.45);
		l.ink(lean([[56, 84], [92, 84.4]]), 0.45);
		l.hatch(lean(box(51, 85, 189, 87.4)), 0.1, 1.3);
	});
	for (const [x, y] of NAILS) {
		const [p] = lean([[x, y]]);
		l.piece(ellipse(p![0], p![1], 1.6, 1.6, 10), STEEL, 0.7);
	}
});

// The hard hat hung on the left post's top, tipped a little.
drawing(73001, { main: 'hat' }, (l) => {
	const tip = (pts: P[]) => turn(pts, HAT_PIN, 9);
	const [hx, hy] = HAT_PIN;
	l.piece(tip([...arc(hx, hy - 1, 13, 12, 180, 360, 16)]), PAINT, 1.6, () => {
		l.ink(tip(arc(hx, hy - 1, 3.6, 11.6, 200, 340, 8)), 0.8);
		l.hatch(tip([...arc(hx, hy - 1, 13, 12, 300, 360, 6), [hx + 5, hy - 1]]), 0.9, 1.5);
	});
	l.piece(tip([[hx - 17, hy - 1.4], [hx + 18, hy - 1.4], [hx + 17, hy + 2.2], [hx - 16, hy + 2.2]]), PAINT, 1.5);
});

// In front of the sign: two mounds over the post feet and the paint pot; the brush stands behind the pot's front, and the hammer and its shadow move on their own.
drawing(74001, { main: 'front', brush: 'brush', bristles: 'bristles', 'hammer-shadow': 'hammer-shadow', hammer: 'hammer' }, (l) => {
	for (const [cx, cy] of lean([[76, 129], [164, 129]])) {
		l.piece([...arc(cx!, cy! + 2, 15, 7, 180, 360, 14), [cx! + 15, cy! + 3], [cx! - 15, cy! + 3]], MOUND, 1.3, () => {
			l.hatch([...arc(cx!, cy! + 2, 15, 7, 290, 360, 6), [cx! + 15, cy! + 3], [cx! + 6, cy! + 3]], 1, 1.5);
			l.dot(cx! - 6, cy!, 0.7);
			l.dot(cx! + 3, cy! - 2.4, 0.6);
		});
	}
	l.hatch([[88, 141], [114, 141], [118, 145], [92, 145]], -0.9, 1.5);
	l.piece([[90, 121], ...arc(101, 141, 11, 3, 180, 0, 10), [112, 121]], TIN, 1.5, () => {
		l.hatch([[106, 122], [112, 121], [112, 141], [106, 143]], -0.4, 1.4);
		l.ring(roundRect(94, 127, 108, 135, 1.4), 0.6);
	});
	l.into('brush');
	l.piece(capsule([108, 113], [127, 101], 1.9), HANDLE, 1.2);
	l.piece(FERRULE, STEEL, 1.1);
	l.into('main');
	l.piece(ellipse(101, 121, 11, 3.2, 22), PAINT, 1.3);
	l.piece([[93, 122], [96.4, 122.4], [96.6, 129], [95, 131.6], [93.4, 129]], PAINT, 0.9);
	l.into('hammer-shadow');
	l.themed(() => l.hatch([[132, 145], [162, 143], [164, 146], [134, 147]], -0.9, 1.5));
	l.into('hammer');
	l.piece(capsule([140, 142], [168, 138.6], 1.8), HAFT, 1.2);
	l.piece(turn(roundRect(130, 136, 144, 142, 1.4), [137, 139], -7), SOOT, 1.2, () => l.ink(turn([[131, 137.4], [131, 140.6]], [137, 139], -7), 0.4));
	// The bristles, wet with paint; the page shows them only while the brush is lifted.
	l.into('bristles');
	l.piece(BRISTLES, PAINT, 0.7);
});

// The drop that gathers on the lifted brush's tip, and the ring it leaves on the paint.
drawing(76001, { main: 'drop' }, (l) => {
	const [x, y] = DROP_TOP;
	l.piece([[x, y], [x + 0.9, y + 1.2], ...arc(x, y + 2.4, 1.5, 1.6, -40, 220, 12), [x - 0.9, y + 1.2]], PAINT, 0.7);
});
drawing(77001, { main: 'ripple' }, (l) => {
	const [x, y] = RIPPLE;
	l.dark(() => l.ring(ellipse(x, y, 3.2, 1, 18), 0.6));
});

// The points the page pivots and moves the parts about, as percentages of the frame.
const pct = ([x, y]: P) => `${((x / W) * 100).toFixed(2)}% ${((y / H) * 100).toFixed(2)}%`;
console.log({
	hatPin: pct(HAT_PIN),
	swingNail: pct(lean([NAILS[0]!])[0]!),
	knockNail: lean([NAILS[3]!])[0]!.map((n) => n.toFixed(2)).join(' '),
	sun: pct([28, 28]),
	coneFoot: pct([212, 140]),
	hammerGrip: pct(GRIP),
	brushLift: `${((LIFT[0] / W) * 100).toFixed(2)}% ${((LIFT[1] / H) * 100).toFixed(2)}%`,
	dropTop: pct(DROP_TOP),
	dropFall: `${(((RIPPLE[1] - DROP_TOP[1] - 2.4) / H) * 100).toFixed(2)}%`,
	ripple: pct(RIPPLE),
});

// The scene clips to its rounded frame and gets the frame's outline in the theme's ink.
function frameScene(svgText: string): string {
	const s = sheet(75001);
	const l = layers(s);
	l.themed(() => l.ring(FRAME, 1.8));
	const clip = `<clipPath id="ui-wip-frame"><path d="${pathOf(FRAME, true)}"/></clipPath>`;
	const open = svgText.indexOf('</style>', svgText.lastIndexOf('<style>')) + '</style>'.length;
	return svgText.slice(0, open) + `${clip}<g clip-path="url(#ui-wip-frame)">` + svgText.slice(open).replace('</svg>', `</g>${(l.out.get('main') ?? []).join('')}</svg>`);
}
