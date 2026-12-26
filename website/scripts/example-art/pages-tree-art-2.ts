import { hatch, outline, pathOf, stroke } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, jitter, roundRect } from '../../components/figures/ink/desk.ts';
import { PINK, arc, write } from './kit.ts';

const NAME = 'pages-tree-art-2';

const PAPER = 'paper';
const WOOD = 'wood';
const SHIRT = '#ec907b';
const DENIM = '#97b6d6';
const SKIN = '#ffe4c8';
const STEEL = 'steel';
const BEARD = 'beard';
const GREEN = '#a8db9d';
const YELLOW = '#eedc65';
const FRESH = '#f1dda1';
const INK = '#2c2921';
// Only strokes on the bare page turn to chalk.
const STYLE =
	`<style>.paper,.wood,.steel{fill:#f7efe4}.action{fill:${PINK}}.ground,.ink{fill:${INK}}.beard{fill:#955c39}` +
	`.h{fill:none;stroke:${INK};stroke-width:.55;stroke-linecap:round;opacity:.8}.accent{opacity:.72}` +
	'@media(prefers-color-scheme:dark){.ground{fill:#ebe2cc}.wood{fill:#dfb888}.steel{fill:#c0d8e8}.action{fill:#c4a9dc}}</style>';

function layers(first: number) {
	let seed = first;
	const out: string[] = [];
	let buf = { ink: '', hatch: '', solid: '' };
	const take = (fill: string, tone: string, marks: () => void) => {
		buf = { ink: '', hatch: '', solid: '' };
		marks();
		const line = !fill && tone === PAPER ? 'ground' : 'ink';
		const shade = tone === GREEN || tone === PINK || tone === YELLOW || tone === FRESH ? 'h accent' : 'h';
		const solid = tone === BEARD ? 'beard' : 'ink';
		out.push(fill);
		if (buf.solid) out.push(`<path class="${solid}" d="${buf.solid}"/>`);
		if (buf.hatch) out.push(`<path class="${shade}" d="${buf.hatch}"/>`);
		if (buf.ink) out.push(`<path class="${line}" d="${buf.ink}"/>`);
	};
	const fillOf = (pts: P[], tone: string) => {
		const paint = tone === PINK ? 'class="action"' : tone.startsWith('#') ? `fill="${tone}"` : `class="${tone}"`;
		return `<path ${paint} d="${pathOf(pts, true)}"/>`;
	};
	const l = {
		ring: (pts: P[], w: number) => void (buf.ink += outline(pts, { w, seed: seed++, heavy: 0.7, over: 0.4 })),
		ink: (pts: P[], w: number) => void (buf.ink += stroke(pts, { w, seed: seed++, over: 0.2 })),
		hatch: (poly: P[], angle: number, gap: number) => void (buf.hatch += hatch(poly, angle, gap, seed++, { cluster: 4, skip: 0.08 })),
		cross: (poly: P[], gap: number) => {
			l.hatch(poly, -0.85, gap);
			l.hatch(poly, 0.7, gap * 1.15);
		},
		solid: (pts: P[]) => void (buf.solid += pathOf(jitter(pts, seed++, 0.25), true)),
		dot: (x: number, y: number, r: number) => void (buf.ink += pathOf(jitter(ellipse(x, y, r, r * 1.12, 10), seed++, 0.15), true)),
		piece: (pts: P[], tone: string, w: number, extra: () => void = () => {}) =>
			take(fillOf(pts, tone), tone, () => {
				extra();
				if (w) l.ring(pts, w);
			}),
		bare: (tone: string, marks: () => void) => take('', tone, marks),
		out,
	};
	return l;
}
type Layers = ReturnType<typeof layers>;

function art(seed: number, view: string, paint: (l: Layers) => void, stretch = false): string {
	const l = layers(seed);
	paint(l);
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}"${stretch ? ' preserveAspectRatio="none"' : ''}>${STYLE}${l.out.join('')}</svg>`;
}

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const turn = (pts: P[], cx: number, cy: number, degrees: number): P[] => {
	const a = (degrees * Math.PI) / 180;
	return pts.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)] as P);
};
const blob = (cx: number, cy: number, r: number, bumps: number, seed: number): P[] =>
	Array.from({ length: bumps * 6 }, (_, i) => {
		const a = (i / (bumps * 6)) * Math.PI * 2;
		const wob = 1 + 0.08 * Math.abs(Math.sin((i / 6) * Math.PI)) - 0.04 * Math.sin(seed + i);
		return [cx + Math.cos(a) * r * wob, cy + Math.sin(a) * r * wob] as P;
	});
const leaf = (cx: number, cy: number, len: number, degrees: number): P[] => turn([...arc(cx, cy, len, len * 0.42, 0, 180, 8), ...arc(cx, cy, len, len * 0.42, 180, 360, 8)], cx, cy, degrees);

// Match the playground's limb at y 96–118 and ground at y 166.
write(
	`${NAME}-scene`,
	art(92001, '0 0 200 200', (l) => {
		l.bare(PAPER, () => {
			l.ink([[-2, 167], [30, 166.2], [70, 167.4], [110, 166.4], [150, 167.2], [202, 166.4]], 2.2);
			for (const [x, y, w] of [[78, 174, 14], [118, 178, 10], [150, 173, 16], [184, 179, 9], [98, 184, 8], [170, 186, 7], [8, 178, 10]] as const) l.ink([[x, y], [x + w, y - 0.3]], 0.55);
			l.solid([[20, 167], [52, 165.6], [86, 166], [104, 167.6], [80, 172], [36, 172]]);
		});
		for (const [x, s] of [[66, 1.2], [96, 0.9], [112, 0.7], [138, 1.2], [164, 0.9], [186, 1.3], [200, 0.8]] as const)
			l.piece([[x - 5 * s, 167], [x - 4 * s, 161], [x - 2.4 * s, 165], [x - 0.6 * s, 158.6], [x + 1.2 * s, 164.6], [x + 3.4 * s, 160.4], [x + 4 * s, 165], [x + 6 * s, 162], [x + 5.6 * s, 167]], GREEN, 1.1);
		for (const [cx, cy, r] of [[-6, -6, 32], [40, -12, 30], [86, -10, 28], [126, -2, 22], [-12, 38, 22], [30, 30, 20], [70, 18, 18]] as const)
			l.piece(blob(cx, cy, r, 7, cx + cy), GREEN, 1.8, () => l.cross(blob(cx, cy, r, 7, cx + cy), 1.35));
		l.bare(PAPER, () => l.solid([[-14, 20], [20, 14], [56, 22], [66, 34], [48, 50], [30, 70], [-14, 74]]));
		l.piece([[18, 60], [40, 22], [58, 10], [62, 14], [46, 30], [34, 62]], WOOD, 1.6, () => l.cross([[30, 60], [46, 28], [60, 12], [62, 14], [46, 30], [34, 62]], 1.4));
		const trunk: P[] = [[1, 40], [36, 40], [34, 70], [38, 90], [38, 126], [36, 142], [42, 158], [60, 168], [44, 167.4], [34, 163], [24, 170], [14, 164.6], [2, 170.4], [-10, 170], [-4, 160], [2, 140], [0, 110], [3, 70]];
		l.piece(trunk, WOOD, 0, () => {
			l.cross([[9, 40], [36, 40], [34, 70], [36, 84], [30, 90], [20, 93.4], [10, 92], [10, 70]], 1.25);
			l.cross([[10, 123], [20, 121], [30, 124], [36, 130], [36, 142], [42, 158], [58, 167.6], [44, 167.4], [34, 163], [24, 169], [14, 164.6], [10, 150]], 1.25);
			l.hatch([[10, 92], [20, 93.4], [30, 90], [36, 86], [38, 96], [26, 97], [14, 96.4], [8, 98]], -0.85, 2.2);
			l.hatch([[8, 119], [16, 117.6], [28, 118.4], [38, 118], [38, 126], [30, 124], [20, 121], [10, 123]], -0.85, 2.2);
			l.hatch([[3, 70], [9, 70], [8, 110], [9, 150], [2, 168], [-4, 160], [2, 140], [0, 110]], 0.7, 2.4);
			l.solid([[28, 40], [36, 40], [34, 70], [37, 84], [31, 80], [29, 64]]);
			l.solid([[31, 130], [37.6, 126], [36, 142], [41, 157], [56, 166.6], [42, 164], [33, 157], [31, 142]]);
			l.solid([[12, 125], [24, 126], [36, 129], [36, 135], [24, 133], [14, 130]]);
			l.solid([[4, 40], [36, 40], [34, 52], [20, 56], [6, 52]]);
			for (const x of [5, 14, 22]) {
				l.ink([[x, 58], [x + 1, 72], [x - 0.4, 88]], 0.7);
				l.ink([[x + 1, 136], [x, 148], [x + 1.4, 160]], 0.7);
			}
			l.ink([[3, 40], [3, 70], [0, 110], [2, 140], [-4, 160], [-10, 170]], 2.8);
			l.ink([[36, 40], [34, 70], [35, 82]], 2.8);
			l.ink([[35, 132], [36, 142], [42, 158], [60, 168], [44, 167.4], [34, 163], [24, 170], [14, 164.6], [2, 170.4], [-10, 170]], 2.8);
		});
		l.piece(ellipse(9, 150, 3.4, 4.6, 16), WOOD, 1.4, () => l.solid(ellipse(9.6, 150.8, 2.2, 3.4, 12)));
		const collar: P[] = [[34, 81], [40, 88], [45, 94], [52, 96], [52, 118], [45, 120], [40, 124], [34, 133]];
		l.piece(collar, WOOD, 0, () => {
			l.cross([[36, 114], [52, 114], [52, 118], [45, 120], [40, 124], [34, 133]], 1.2);
			l.solid([[40, 120.6], [45, 119], [52, 118], [52, 119.6], [46, 121.6], [41, 125.4], [35, 131.6], [34, 130]]);
			l.ink([[34, 86], [42, 93], [50, 99]], 0.55);
			l.ink([[35, 127], [42, 120], [50, 115]], 0.55);
			l.ink([[34.6, 81], [40, 88.4], [45, 94], [53, 96]], 2.4);
			l.ink([[53, 118], [45, 120], [40, 124], [35.4, 132.6]], 2.6);
		});
		for (const [cx, cy, r] of [[8, 14, 24], [52, 10, 24], [96, 6, 22], [134, 10, 16], [-4, 50, 18], [24, 54, 14]] as const) {
			const lump = blob(cx, cy, r, 7, cx * 3 + cy);
			l.piece(lump, GREEN, 1.8, () => {
				l.hatch([...arc(cx, cy, r, r, -10, 170, 12), ...arc(cx + r * 0.25, cy - r * 0.1, r * 0.8, r * 0.62, 170, -10, 12)], -0.85, 1.3);
				l.solid([...arc(cx, cy, r * 1.02, r * 1.02, 40, 130, 10), ...arc(cx + r * 0.05, cy - r * 0.08, r * 0.95, r * 0.95, 130, 40, 10)]);
				l.ink(arc(cx - r * 0.25, cy - r * 0.15, r * 0.4, r * 0.3, 200, 300, 6), 0.6);
				l.ink(arc(cx + r * 0.3, cy + r * 0.05, r * 0.3, r * 0.25, 190, 290, 6), 0.6);
			});
		}
		l.piece([[140, 10], [160, 16], [175.4, 22], [177, 28.6], [175.4, 29], [173.4, 24.6], [158, 19.6], [140, 15]], WOOD, 1.2, () => l.hatch([[146, 15], [174, 24], [174, 26], [146, 16.6]], -0.85, 1));
		l.piece(leaf(163, 13.4, 5, -25), GREEN, 0.9, () => l.ink([[159, 15.4], [167, 11.4]], 0.4));
	}),
);

// Open ends let the address segments join into one limb.
function bark(l: Layers, tone: string) {
	const top = (x: number) => 0.8 + (x / 40) * 0.65;
	const bottom = (x: number) => 21.2 - (x / 40) * 0.65;
	l.piece([[-1, top(-1)], [41, top(41)], [41, bottom(41)], [-1, bottom(-1)]], tone, 0, () => {
		l.cross([[-1, 14.4], [41, 14.6], [41, bottom(41)], [-1, bottom(-1)]], 1.05);
		l.solid([[-1, 18.4], [41, 18.4], [41, bottom(41)], [-1, bottom(-1)]]);
		l.ink([[2, 4.2], [12, 4.6], [17, 4.3]], 0.45);
		l.ink([[23, 5.4], [36, 5.6]], 0.45);
		l.ink([[6, 13.6], [19, 13.9]], 0.4);
		l.ink([[-1, top(-1)], [41, top(41)]], 2);
		l.ink([[-1, bottom(-1)], [41, bottom(41)]], 2.4);
	});
}
write(`${NAME}-bark`, art(92101, '0 0 40 22', (l) => bark(l, WOOD), true));
write(`${NAME}-bark-off`, art(92101, '0 0 40 22', (l) => bark(l, PINK), true));

function tip(l: Layers, tone: string) {
	l.piece([[3, 7], [7, 2.6], [10.6, 0.8], [11, 1.8], [8, 4], [5.6, 8]], tone, 0.8);
	l.piece(leaf(13.4, 2.6, 3.2, -20), GREEN, 0.8, () => l.ink([[10.6, 3.6], [16, 1.6]], 0.3));
	l.piece(leaf(6.6, 25, 3, 64), GREEN, 0.8, () => l.ink([[5.4, 22.4], [7.8, 27.6]], 0.3));
	const end: P[] = [[-1.5, 6], [4, 6.8], [9, 9.4], [13.4, 13.6], [14.4, 15], [13, 16], [8.6, 19.4], [4, 22.6], [-1.5, 24]];
	l.piece(end, tone, 0, () => {
		l.cross([[-1.5, 17.6], [10, 17.6], [8.6, 19.4], [4, 22.6], [-1.5, 24]], 1.1);
		l.solid([[-1.5, 22], [4, 21], [8, 19], [8.6, 19.4], [4, 22.6], [-1.5, 24]]);
		l.ink([[2, 12], [9, 13.4]], 0.4);
		l.ink([[-1.5, 6], [4, 6.8], [9, 9.4], [13.4, 13.6], [14.6, 15.2], [13, 16], [8.6, 19.4], [4, 22.6], [-1.5, 24]], 1.6);
	});
	l.piece(leaf(16.4, 15.4, 3, 12), GREEN, 0.8, () => l.ink([[13.6, 15], [19, 16]], 0.3));
}
write(`${NAME}-tip`, art(92201, '0 0 18 30', (l) => tip(l, WOOD)));
write(`${NAME}-tip-off`, art(92201, '0 0 18 30', (l) => tip(l, PINK)));

write(
	`${NAME}-stump`,
	art(92301, '0 0 8 22', (l) => {
		l.piece(arc(1, 11, 4.8, 10.4, 270, 450, 14), FRESH, 1.3, () => {
			l.ink(arc(1, 11, 2.6, 6.2, 280, 440, 10), 0.45);
			l.ink(arc(1, 11, 1, 2.6, 290, 430, 8), 0.4);
		});
	}),
);

write(
	`${NAME}-end`,
	art(92401, '0 0 4 22', (l) => {
		l.piece([[4.4, 0.6], ...arc(4.4, 11, 2.6, 10.4, 270, 90, 12), [4.4, 21.4]], FRESH, 1.1, () => l.ink(arc(4.4, 11, 1.2, 6, 250, 110, 8), 0.4));
	}),
);

write(
	`${NAME}-saw`,
	art(92501, '0 0 30 44', (l) => {
		const at = (pts: P[]) => turn(pts, 15, 22, 20);
		const teeth: P[] = [];
		for (let y = 41; y > 15; y -= 2.6) teeth.push([10 + (41 - y) * -0.1, y], [8.4 + (41 - y) * -0.1, y - 1.3]);
		l.piece(at([[12, 14], [21, 14], [16, 43], [10.4, 43], ...teeth]), STEEL, 1.3, () => {
			l.ink(at([[19, 17], [15.6, 40]]), 0.45);
			l.cross(at([[17.4, 15], [21, 15], [16.4, 42], [14.4, 42]]), 1.1);
		});
		l.piece(at(roundRect(9, 1, 24, 15.6, 4)), PINK, 1.5, () => l.hatch(at([[19, 2], [24, 2], [24, 15], [20, 15]]), -0.85, 1.2));
		l.piece(at(ellipse(16.4, 7.6, 3.6, 2.4, 16)), PAPER, 1);
		l.piece(at(ellipse(12.2, 11.6, 0.9, 0.9, 8)), PAPER, 0.5);
	}),
);

// The landing frame (4) plays before the dazed pose (3).
const sleeve = (l: Layers, from: P, hand: P, raised: boolean) => {
	const [sx, sy] = from;
	const [hx, hy] = hand;
	const len = Math.hypot(hx - sx, hy - sy) || 1;
	const [nx, ny] = [-(hy - sy) / len, (hx - sx) / len];
	const w = 2.7;
	const arm: P[] = [[sx + nx * w, sy + ny * w], [hx + nx * w * 0.8, hy + ny * w * 0.8], [hx - nx * w * 0.8, hy - ny * w * 0.8], [sx - nx * w, sy - ny * w]];
	l.piece(arm, SHIRT, 1.1, () => l.cross(arm, 1.5));
	l.piece(ellipse(hx, hy, raised ? 3 : 2.8, raised ? 3.4 : 2.4, 14), SKIN, 1);
	if (raised) l.bare(INK, () => { for (const k of [-1.6, 0, 1.6]) l.ink([[hx + k, hy - 1.4], [hx + k * 1.2, hy - 4.2]], 0.7); });
};
const shirt = (l: Layers, pts: P[]) =>
	l.piece(pts, SHIRT, 1.3, () => {
		l.hatch(pts, 0, 2.6);
		l.hatch(pts, Math.PI / 2, 2.6);
		l.solid([pts[1]!, [pts[2]![0], pts[2]![1]], [pts[2]![0] - 4, pts[2]![1]], [pts[1]![0] - 2.4, pts[1]![1] + 1]]);
	});
const beard = (l: Layers, hx: number, hy: number) => {
	const rim: P[] = [...arc(hx, hy + 2, 7.8, 7.6, 15, 165, 14)];
	l.bare(BEARD, () => l.solid([[hx + 7.5, hy + 3.6], ...rim, [hx - 7.5, hy + 3.6], [hx - 4.4, hy + 4.8], [hx, hy + 3.8], [hx + 4.4, hy + 4.8]]));
};
const head = (l: Layers, hx: number, hy: number) =>
	l.piece(ellipse(hx, hy, 8, 9, 30), SKIN, 1.3, () => {
		for (const side of [-1, 1]) l.ink(arc(hx + side * 7.6, hy + 0.6, 1.2, 1.8, side < 0 ? 100 : -80, side < 0 ? 260 : 80, 5), 0.7);
		l.hatch([...arc(hx, hy, 8, 9, -60, 60, 8), ...arc(hx + 2, hy, 6, 8, 60, -60, 8)], -0.85, 1.3);
	});
const beanie = (l: Layers, cx: number, cy: number, tilt: number) => {
	const cap = (pts: P[]) => turn(pts, cx, cy, tilt);
	l.piece(cap([...arc(cx, cy, 8.8, 8.4, 180, 360, 16), [cx + 8.8, cy]]), YELLOW, 1.3, () => l.hatch(cap([[cx + 3, cy - 7], [cx + 8.8, cy - 2], [cx + 8.8, cy], [cx + 4, cy]]), -0.85, 1.2));
	l.piece(cap(roundRect(cx - 9.4, cy - 1.4, cx + 9.4, cy + 2.2, 1.2)), YELLOW, 1.1, () => { for (let x = cx - 8; x < cx + 9; x += 2.2) l.ink(cap([[x, cy - 0.8], [x, cy + 1.6]]), 0.35); });
	l.piece(cap(ellipse(cx, cy - 9, 2.4, 2.2, 12)), YELLOW, 1);
};

function man(l: Layers, f: number) {
	const x = (v: number) => f * 48 + v;
	const legs: P[] = [[x(5), 54], [x(12), 46.6], [x(24), 49.4], [x(36), 46.6], [x(43), 54], [x(36), 58.6], [x(24), 57], [x(12), 58.6]];
	l.piece(legs, DENIM, 1.3, () => {
		l.cross(legs, 1.1);
		l.ink([[x(18), 51], [x(24), 56]], 0.5);
	});
	l.piece(turn(ellipse(x(18.6), 55, 4.6, 2.6, 14), x(18.6), 55, -10), PAPER, 0, () => l.solid(turn(ellipse(x(18.6), 55, 4.6, 2.6, 14), x(18.6), 55, -10)));
	l.piece(turn(ellipse(x(29.4), 55, 4.6, 2.6, 14), x(29.4), 55, 10), PAPER, 0, () => l.solid(turn(ellipse(x(29.4), 55, 4.6, 2.6, 14), x(29.4), 55, 10)));
	shirt(l, [[x(15), 27], [x(33), 27], [x(36.4), 50], [x(11.6), 50]]);
	if (f < 2) {
		sleeve(l, [x(15), 29], [x(10.4), 47.6], false);
		sleeve(l, [x(33), 29], [x(37.6), 47.6], false);
	} else {
		sleeve(l, [x(15), 29], [x(6), 10], true);
		sleeve(l, [x(33), 29], [x(42), 10], true);
	}
	const hx = x(f === 1 ? 26.4 : 24);
	const hy = f === 1 ? 18.6 : f === 2 ? 14.6 : 16;
	l.piece(box(x(21), 22, x(27), 28.6), SKIN, 1);
	head(l, hx, hy);
	beard(l, hx, hy);
	const ey = f === 1 ? hy - 0.4 : hy - 1.4;
	const ex = f === 1 ? 0.8 : 0;
	if (f === 2) for (const side of [-1, 1]) l.piece(ellipse(hx + side * 3.2, ey, 1.9, 2.1, 12), PAPER, 0.7);
	l.bare(INK, () => {
		for (const side of [-1, 1]) {
			if (f === 2) l.dot(hx + side * 3.2, ey + 0.4, 0.8);
			else l.dot(hx + side * 3.2 + ex, ey + (f === 1 ? 1 : 0), 0.95);
			l.ink([[hx + side * 1.8, ey - (f === 2 ? 3.4 : 2.4)], [hx + side * 4.6, ey - (f === 2 ? 3.8 : 2.8)]], 0.8);
		}
		l.ink([[hx + 0.2 + ex, hy], [hx - 1, hy + 2.4], [hx + 1 + ex, hy + 2.6]], 0.7);
	});
	if (f === 0) l.piece([...arc(hx, hy + 4.4, 3, 1.8, 20, 160, 8)], PAPER, 0.9);
	if (f === 1) l.piece(ellipse(hx + 1, hy + 5.8, 1.2, 1.3, 10), PAPER, 0.7, () => l.solid(ellipse(hx + 1, hy + 5.8, 1.2, 1.3, 10)));
	if (f === 2) l.piece(ellipse(hx, hy + 5.8, 2.2, 2.7, 12), PAPER, 0.8, () => l.solid(ellipse(hx, hy + 6.2, 1.6, 2, 12)));
	beanie(l, hx, hy - 5.6, 0);
}

function hurt(l: Layers, f: number) {
	const x = (v: number) => f * 48 + v;
	const squash = f === 4 ? 4 : 0;
	for (const side of [-1, 1]) {
		const leg: P[] = [[x(24 + side * 2), 47], [x(24 + side * 7), 46], [x(24 + side * 17), 54.6], [x(24 + side * 13), 58.4]];
		l.piece(leg, DENIM, 1.2, () => l.cross(leg, 1.1));
		const boot = turn(ellipse(x(24 + side * 16.4), 55.4, 2.8, 3.6, 14), x(24 + side * 16.4), 55.4, side * 20);
		l.piece(boot, PAPER, 0, () => l.solid(boot));
	}
	shirt(l, [[x(15.4), 29 + squash], [x(32.6), 29 + squash], [x(35.6), 50], [x(12.4), 50]]);
	const sy = 31 + squash;
	if (f === 3) {
		sleeve(l, [x(15.4), sy], [x(6.4), 52], false);
		sleeve(l, [x(32.6), sy], [x(41.6), 52], false);
	} else {
		sleeve(l, [x(15.4), sy], [x(4), 30], false);
		sleeve(l, [x(32.6), sy], [x(44), 30], false);
	}
	const hx = x(f === 3 ? 25.4 : 24);
	const hy = 24;
	l.piece(box(x(21), hy + 6, x(27), 30 + squash), SKIN, 1);
	head(l, hx, hy);
	beard(l, hx, hy);
	const ey = hy - 1.4;
	l.bare(INK, () => {
		for (const side of [-1, 1]) {
			const ex = hx + side * 3.2;
			if (f === 3) l.ink(arc(ex, ey, 1.7, 1.7, 0, 320, 10).concat(arc(ex, ey, 0.7, 0.7, 320, 600, 6)), 0.6);
			else l.ink([[ex - side * 1.6, ey - 1.4], [ex + side * 1.2, ey], [ex - side * 1.6, ey + 1.4]], 0.8);
		}
		l.ink([[hx + 0.2, hy], [hx - 1, hy + 2.4], [hx + 1, hy + 2.6]], 0.7);
	});
	const mouth: P[] = f === 3 ? [[hx - 3.4, hy + 5.4], [hx - 1.6, hy + 4.4], [hx, hy + 5.6], [hx + 1.8, hy + 4.4], [hx + 3.4, hy + 5.4], [hx + 3.4, hy + 6.4], [hx - 3.4, hy + 6.4]] : ellipse(hx, hy + 5.8, 2.6, 2.4, 12);
	l.piece(mouth, PAPER, 0.8, () => l.solid(mouth));
	if (f === 3) {
		beanie(l, hx + 4.4, hy - 6.4, 26);
		l.piece(ellipse(hx - 4.6, hy - 8.2, 3, 2.6, 14), PAPER, 1, () => l.ink(arc(hx - 4.6, hy - 8.4, 1.5, 1, 200, 340, 5), 0.5));
		const star = (sx: number, sy: number, r: number): P[] => Array.from({ length: 10 }, (_, i) => {
			const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
			const d = i % 2 ? r * 0.45 : r;
			return [sx + Math.cos(a) * d, sy + Math.sin(a) * d] as P;
		});
		l.bare(PAPER, () => l.ink(arc(hx, 7, 15, 3, 200, 340, 14), 0.6));
		for (const [sx, sy, r] of [[hx - 13, 6.6, 3.4], [hx + 1, 4.2, 2.8], [hx + 13, 7.2, 3.2]] as const) l.piece(star(sx, sy, r), YELLOW, 0.9);
	} else {
		beanie(l, hx, hy - 10.6, 0);
		l.bare(PAPER, () => {
			for (const side of [-1, 1]) {
				l.ink([[x(24 + side * 12), 57], [x(24 + side * 20), 54]], 0.7);
				l.ink([[x(24 + side * 13), 59.4], [x(24 + side * 21.4), 59.4]], 0.7);
			}
		});
	}
}

write(
	`${NAME}-man`,
	art(92601, '0 0 240 60', (l) => {
		for (let f = 0; f < 3; f++) man(l, f);
		for (const f of [3, 4]) hurt(l, f);
	}),
);

write(
	`${NAME}-can`,
	art(92701, '0 0 30 26', (l) => {
		l.piece([[11, 15.4], [11, 20], [4.6, 9.4], [3, 10.6]], PINK, 1.1, () => l.hatch([[11, 18], [11, 20], [4.6, 9.4], [6, 10]], -0.85, 1));
		l.piece(turn(ellipse(3.2, 8.4, 2.8, 1.9, 14), 3.2, 8.4, -40), PINK, 1.1, () => {
			for (const [a, b] of [[2.2, 7.6], [3.4, 8.2], [4, 9.4]] as const) l.dot(a, b, 0.35);
		});
		l.piece([...arc(21, 12.4, 7, 7.4, 180, 360, 14), ...arc(21, 12.4, 4.4, 4.8, 360, 180, 14)], PINK, 1.1);
		l.piece(roundRect(10, 9.4, 27, 25, 3), PINK, 1.5, () => {
			l.ink([[12, 13], [25, 13]], 0.5);
			l.cross([[21.6, 10], [26.6, 10], [26.6, 24.6], [21.6, 24.6]], 1.1);
			l.solid([[24.6, 11], [26.4, 11], [26.4, 24], [24.6, 24]]);
		});
	}),
);

write(
	`${NAME}-water`,
	art(92801, '0 0 10 36', (l) => {
		for (const [x, y, r] of [[3, 3, 1], [6.4, 6, 0.9], [2, 10, 1.1], [5, 13, 1], [7.6, 17, 0.9], [3.4, 20, 1.1], [6, 24, 1], [2.2, 28, 0.9], [5.4, 32, 1]] as const)
			l.piece(ellipse(x, y, r * 0.9, r * 1.5, 10), PAPER, 0.55);
	}),
);
