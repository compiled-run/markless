// Design choices "the build knows what each value changes": a white sneaker on a bench, its shoebox and five spray cans.
// Run from website/: node --experimental-strip-types scripts/example-art/design-plan-sneaker.ts
import { arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { box, finish, frames, part } from './shared-kit.ts';
import { fill } from './shared-god-kit.ts';

const W = 200;
const H = 270;
const LEATHER = '#f6f2e8';
const METAL = '#d9dcdf';
const NOZZLE = '#5d6168';
const KRAFT = '#efb27e';
const STICKER = '#fbf8f0';
// The order the spot sheets and cans use; white is the toe cap's own leather.
const PAINTS = ['#f7a8c4', '#ffd84d', '#8fd0a8', '#7fb0d8', '#b89be0', LEATHER];

const quad = (a: P, b: P, c: P, steps = 14): P[] =>
	Array.from({ length: steps + 1 }, (_, i) => {
		const t = i / steps;
		const u = 1 - t;
		return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]] as P;
	});

// The shoe, toe left, standing on the bench at y 134.
const SOLE: P[] = [[186, 120], [30, 120], [20, 117.5], [13, 117], [9, 120.5], [8, 126], [10.5, 131.5], [17, 134], [177, 134], [183, 132.5], [186.5, 127.5]];
const UPPER: P[] = [
	[13, 120], [9.5, 112], [11, 103], [18, 95.5], [31, 90.5], [48, 87.5], [60, 85], [66, 82.5], [89, 71], [110, 60], [112, 51], [117, 44.5],
	[125, 43.5], [130.5, 47.5], [132, 55], [139, 61.5], [152, 64], [164, 61.5], [174, 56.5], [180.5, 54], [185, 60], [187, 78], [187, 102], [186, 120],
];
const TOE: P[] = [[13, 120], [9.5, 112], [11, 103], [18, 95.5], [31, 90.5], [42, 88.5], [48, 96], [50, 108], [48.5, 120]];
const STRIPE: P[] = [...quad([56, 119.4], [118, 117], [163, 64.5]), ...quad([182.5, 61.5], [143, 104], [88, 119.4])];
const THROAT = (t: number): P => [66 + 44 * t, 82.5 - 22.5 * t];
const HOLES = [0.1, 0.3, 0.5, 0.7, 0.9].map((t) => {
	const [x, y] = THROAT(t);
	return { hole: [x + 3, y + 7] as P, over: [x - 4.5, y - 4] as P };
});
const BOW: P = [114, 54];

type Spot = { readonly name: string; readonly bbox: readonly [number, number, number, number]; readonly draw: (s: Sheet, at: (p: P) => P, paint: string) => void };

const bounds = (pts: P[], pad = 2): [number, number, number, number] => {
	const xs = pts.map((p) => p[0]);
	const ys = pts.map((p) => p[1]);
	return [Math.floor(Math.min(...xs) - pad), Math.floor(Math.min(...ys) - pad), Math.ceil(Math.max(...xs) + pad), Math.ceil(Math.max(...ys) + pad)];
};

/** A band `r` each side of the segment a to b, for a lace. */
function band(a: P, b: P, r: number): P[] {
	const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
	const [nx, ny] = [((b[1] - a[1]) / len) * r, (-(b[0] - a[0]) / len) * r];
	return [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]];
}

const LACE_ENDS: P[][] = [
	[[BOW[0] + 1, BOW[1] + 1], [BOW[0] + 7, BOW[1] + 11], [BOW[0] + 10, BOW[1] + 21]],
	[[BOW[0] + 2, BOW[1] + 1], [BOW[0] + 13, BOW[1] + 8], [BOW[0] + 17, BOW[1] + 16]],
];
const LACE_PTS: P[] = [...HOLES.flatMap(({ hole, over }) => [hole, over]), [BOW[0] - 17, BOW[1] - 11], [BOW[0] + 15, BOW[1] - 11], ...LACE_ENDS.flat()];

const SPOTS: Spot[] = [
	{
		name: 'sole',
		bbox: bounds(SOLE),
		draw: (s, at, paint) => {
			fill(s, SOLE.map(at), paint);
			loop(s, SOLE.map(at), 1.6);
			// The sidewall's groove and the tread notches under it.
			draw(s, [[12, 125.5], [185, 125.5]].map(at), 0.9);
			for (let x = 18; x < 182; x += 8.5) draw(s, [[x, 127], [x + 1.6, 132]].map(at), 0.7);
			shade(s, [[11, 126], [186, 126], [182, 133], [16, 133]].map(at), -0.5, 2.4);
		},
	},
	{
		name: 'toe',
		bbox: bounds(TOE),
		draw: (s, at, paint) => {
			fill(s, TOE.map(at), paint);
			loop(s, TOE.map(at), 1.4);
			// Stitching just inside the cap's back edge.
			const seam: P[] = [[40.5, 91], [44.5, 97], [46.4, 108], [45.2, 118]];
			for (let i = 0; i < seam.length - 1; i++) draw(s, [seam[i]!, seam[i + 1]!].map(at), 0.6);
			shade(s, [[11, 114], [14, 101], [24, 94], [19, 116]].map(at), -1.1, 2.2);
		},
	},
	{
		name: 'stripe',
		bbox: bounds(STRIPE),
		draw: (s, at, paint) => {
			fill(s, STRIPE.map(at), paint);
			loop(s, STRIPE.map(at), 1.5);
			const mid = quad([72, 119], [130, 110.5], [172.5, 63]).map(at);
			for (let i = 1; i < mid.length - 2; i += 2) draw(s, [mid[i]!, mid[i + 1]!], 0.55);
		},
	},
	{
		name: 'laces',
		bbox: bounds(LACE_PTS, 3),
		draw: (s, at, paint) => {
			for (const { hole, over } of HOLES) {
				const lace = band(hole, over, 2.1).map(at);
				fill(s, lace, paint);
				loop(s, lace, 0.9);
			}
			// The bow on top: two loops, then two ends hanging toward the heel.
			const [bx, by] = at(BOW);
			for (const [rx, ry, dx, dy] of [[8, 4.6, -8.5, -5], [7.5, 4.4, 7.5, -6]] as const) {
				const loopShape = ellipse(bx + dx, by + dy, rx, ry, 22);
				fill(s, loopShape, paint);
				loop(s, loopShape, 0.9);
				loop(s, ellipse(bx + dx * 1.05, by + dy, rx - 3.8, ry - 2.4, 14), 0.7);
			}
			for (const end of LACE_ENDS.map((pts) => pts.map(at))) {
				for (let i = 0; i < end.length - 1; i++) {
					const piece = band(end[i]!, end[i + 1]!, 1.6);
					fill(s, piece, paint);
					loop(s, piece, 0.8);
				}
				const last = end[end.length - 1]!;
				const tip = band(last, [last[0] + 1, last[1] + 3.5], 1.2);
				fill(s, tip, '#6d6a62');
				loop(s, tip, 0.6);
			}
			const knot = ellipse(bx, by, 3.4, 2.9, 14);
			fill(s, knot, paint);
			loop(s, knot, 1);
		},
	},
];

const css: string[] = [];
const pct = (n: number, of: number) => `${Math.round((n / of) * 10000) / 100}%`;

// One sheet per spot: six frames side by side, one per paint, white last.
SPOTS.forEach((spot, k) => {
	const [x0, y0, x1, y1] = spot.bbox;
	const w = x1 - x0;
	const h = y1 - y0;
	write(
		`design-plan-sneaker-${spot.name}`,
		frames(140100 + k * 10, w, h, PAINTS.length, (s, x, i) => part(s, () => spot.draw(s, ([px, py]) => [px - x0 + x, py - y0], PAINTS[i]!))),
	);
	css.push(`.${spot.name} { inset: ${pct(y0, H)} auto auto ${pct(x0, W)}; inline-size: ${pct(w, W)}; block-size: ${pct(h, H)}; }`);
});

// The scene: the bench, the shoebox behind the toe, the shoe's white leather and its seams.
{
	const s = sheet(140001);
	// The bench's front edge at the bottom, in the page's own ink.
	draw(s, [[0, 259], [200, 259.4]], 1.5);
	draw(s, [[0, 266], [200, 265.6]], 1.1);
	shade(s, box(0, 259.8, 200, 265.6), -0.3, 3.2);
	// Soft shadows where things stand.
	shade(s, arc(98, 134.5, 92, 4.5, 180, 360, 22), -0.2, 2);
	shade(s, arc(100, 259, 94, 3.5, 180, 360, 22), -0.2, 2.2);

	const shoebox = part(s, () => {
		const body = box(8, 20, 90, 112);
		fill(s, body, KRAFT);
		loop(s, body, 1.5);
		const lid = box(5, 8, 93, 24);
		fill(s, lid, KRAFT);
		loop(s, lid, 1.5);
		shade(s, box(7, 21.5, 91, 24), -0.2, 1.6);
		shade(s, box(80, 25, 89, 110), -1.2, 2.6);
		const label = roundRect(16, 31, 80, 77, 2.5);
		fill(s, label, STICKER);
		loop(s, label, 1.1);
		// A barcode along the bottom of the label, and two printed lines beside it.
		for (let i = 0; i < 22; i++) {
			if (i % 3 === 1) continue;
			const x = 22 + i * 1.6;
			draw(s, [[x, 64], [x, 71]], i % 4 === 0 ? 0.9 : 0.5);
		}
		draw(s, [[62, 65.5], [74, 65.5]], 0.6);
		draw(s, [[62, 69.5], [71, 69.5]], 0.6);
		dot(s, 11.5, 13.5, 0.8);
	});

	const shoe = part(s, () => {
		fill(s, UPPER, LEATHER);
		loop(s, UPPER, 1.8);
		// The tongue's edge and its padding.
		draw(s, [[111.5, 52], [113, 60], [109.5, 64.5]], 0.9);
		draw(s, [[119, 46], [125, 45.5], [129, 49]], 0.7);
		// The eyestay panel and the eyelets the laces go through.
		draw(s, [[61, 85.5], [69, 93], [115, 69], [116, 58]], 1.1);
		for (const { hole } of HOLES) loop(s, ellipse(hole[0], hole[1], 1.7, 1.7, 10), 0.7);
		// The heel counter, the collar's padding and a row of stitching along the side.
		draw(s, [[167, 120], [163, 98], [169, 76], [180, 56]], 1.1);
		draw(s, [[134, 58], [141, 65], [152, 68], [165, 65.5], [177, 59.5]], 0.8);
		for (let x = 54; x < 182; x += 4.6) draw(s, [[x, 116.8], [x + 2.3, 116.8]], 0.5);
		shade(s, [[171, 117], [185.5, 117], [186, 64], [181, 58]], -1.2, 2.4);
		shade(s, [[113, 57], [118, 47], [128, 47.5], [127.5, 57]], -0.9, 2);
	});

	write('design-plan-sneaker-scene', finish(s, `0 0 ${W} ${H}`, [], shoebox + shoe));
}

// The spray cans, one frame per paint: nozzle, cap, metal body with the paint's label band.
const CAN: [number, number] = [32, 100];
write(
	'design-plan-sneaker-can',
	frames(140200, CAN[0], CAN[1], 5, (s, x, i) =>
		part(s, () => {
			const paint = PAINTS[i]!;
			const cx = x + 16;
			const nozzle = roundRect(cx - 4, 1.5, cx + 4, 9, 1.5);
			fill(s, nozzle, '#f1efe9');
			loop(s, nozzle, 0.8);
			dot(s, cx - 2.5, 5.2, 0.8);
			const collar = roundRect(cx - 7, 8.5, cx + 7, 12.5, 1);
			fill(s, collar, NOZZLE);
			loop(s, collar, 0.8);
			const shoulder: P[] = [...arc(cx, 24, 14.5, 12.5, 180, 360, 14), [cx + 14.5, 25], [cx - 14.5, 25]];
			fill(s, shoulder, paint);
			loop(s, shoulder, 1.2);
			const body: P[] = [[cx - 14.5, 25], [cx + 14.5, 25], [cx + 14.8, 97], [cx - 14.8, 97]];
			fill(s, body, METAL);
			loop(s, body, 1.3);
			draw(s, [[cx - 14.6, 93], [cx + 14.6, 93]], 0.7);
			const label: P[] = [[cx - 14.5, 38], [cx + 14.6, 38], [cx + 14.7, 80], [cx - 14.6, 80]];
			fill(s, label, paint);
			loop(s, label, 1);
			// A splat of the paint printed on the label.
			const splat: P[] = Array.from({ length: 16 }, (_, k) => {
				const a = (k / 16) * Math.PI * 2;
				const r = k % 2 ? 4.8 : 7.4;
				return [cx + Math.cos(a) * r, 59 + Math.sin(a) * r] as P;
			});
			fill(s, splat, '#fbf8f0');
			loop(s, splat, 0.7);
			shade(s, [[cx + 7.5, 26], [cx + 14.3, 26], [cx + 14.6, 96.5], [cx + 8, 96.5]], -1.3, 1.9);
		}),
	),
);

// A puff of paint rising from a nozzle at the middle of the bottom edge, one frame per paint.
const MIST: [number, number] = [100, 96];
write(
	'design-plan-sneaker-mist',
	frames(140300, MIST[0], MIST[1], 5, (s, x, i) => {
		const paint = PAINTS[i]!;
		let out = '';
		let seed = 11;
		const rand = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
		for (let k = 0; k < 150; k++) {
			const t = Math.sqrt(rand());
			const spread = 3 + t * 34;
			const cx = x + 50 + (rand() - 0.5) * spread * 2;
			const cy = 94 - t * 88 + (rand() - 0.5) * 6;
			const r = 0.8 + rand() * (1.2 + t * 3.4);
			out += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${paint}" opacity="${(1 - t * 0.35).toFixed(2)}"/>`;
		}
		return out;
	}),
);

console.log(css.join('\n'));
console.log(`can ${pct(CAN[0], W)} x ${pct(CAN[1], H)}; mist ${MIST[0]}x${MIST[1]}`);
