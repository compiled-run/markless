// The barber's chair for the Links "a click changes only what differs" round: the shop, the caped customer, his face, four haircuts, the cards on the wall, the brush, the mug and the lather.
// Run from website/: node --experimental-strip-types scripts/example-art/links-differs-r6-barber.ts
import { arc, dab, dot, draw, loop, shade, write, YELLOW } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf, wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { box, frames, part, RED, BLUE } from './shared-kit.ts';

// While set, every filled shape also leaves its outline here, for the yellow wash under the page's hair.
let marked: P[][] | null = null;
const fill = (s: Sheet, pts: P[], colour: string, w = 1.1) => {
	marked?.push(pts);
	dab(s, pts, colour);
	loop(s, pts, w);
};

const SKIN = '#ecc39c';
const CAPE = '#8cc7bd';
const LEATHER = '#d98f7f';
const CHROME = '#c9ccd3';
const BRASS = '#e3b85c';
const HAIR = '#a87a56';
const MOHAWK = '#8fc07a';
const CARD = '#f6f1e4';
const FOAM = '#ffffff';
const MUG = '#d6e8f6';
const PINK = '#f7a8c4';

// The scene is 200 x 172; the full-scene sprites draw in 200 x 150 and leave 22 units of wall above.
const tall = (drawing: string) => drawing.replace('viewBox="0 0 200 150"', 'viewBox="0 -22 200 172"');
// The 200 x 150 drawing space. The head's centre is (124, 62), 19 wide and 24 tall each way.
const HEAD = { x: 124, y: 62, rx: 19, ry: 24 };

// A loose quadratic stroke from a through the pull of c to b, with an open arrowhead at b.
const arrow = (s: Sheet, a: P, c: P, b: P) => {
	const bend = Array.from({ length: 13 }, (_, i): P => {
		const t = i / 12;
		const u = 1 - t;
		return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
	});
	draw(s, bend, 1.1);
	const back = Math.atan2(b[1] - c[1], b[0] - c[0]);
	for (const side of [-0.5, 0.5]) draw(s, [[b[0] - Math.cos(back + side) * 5, b[1] - Math.sin(back + side) * 5], b], 1.1);
};

// The shop: a floor line, the chair's leather back, arms and chrome pedestal, a side table and a barber's pole.
write(
	'links-barber-shop',
	tall(frames(31001, 200, 150, 1, (s) => {
		draw(s, [[2, 146], [198, 146]], 1.2);
		// The notes' arrows: from "this page" to his hair, from "both pages" to his cape.
		arrow(s, [146, -8], [157, 6], [138, 22]);
		arrow(s, [68, 134], [80, 135], [91, 124]);
		return part(s, () => {
			// The chair's back and headrest, behind the customer.
			fill(s, [[94, 104], [92, 50], [100, 40], [148, 40], [156, 50], [154, 104]], LEATHER, 1.3);
			fill(s, [[106, 40], [106, 26], [112, 20], [136, 20], [142, 26], [142, 40]], LEATHER, 1.2);
			for (const [x, y] of [[104, 60], [144, 60], [104, 84], [144, 84]] as const) dot(s, x, y, 1);
			shade(s, [[146, 46], [154, 52], [152, 102], [146, 102]], -0.9, 2.6);
			// The arms.
			fill(s, box(76, 104, 98, 112), LEATHER, 1.2);
			fill(s, box(150, 104, 172, 112), LEATHER, 1.2);
			fill(s, box(80, 112, 86, 124), CHROME, 1);
			fill(s, box(162, 112, 168, 124), CHROME, 1);
			// The seat's chrome column, footrest and round base.
			fill(s, box(116, 128, 132, 142), CHROME, 1.1);
			draw(s, [[119, 130], [119, 140]], 0.6);
			fill(s, ellipse(124, 144, 26, 3.4, 22), CHROME, 1.1);
			fill(s, box(98, 132, 150, 136), CHROME, 1);
			// The side table the mug stands on.
			fill(s, ellipse(182, 121, 16, 3, 20), BRASS, 1.1);
			fill(s, box(180.5, 124, 183.5, 143), BRASS, 0.9);
			fill(s, ellipse(182, 144.5, 9, 2, 14), BRASS, 1);
			// The barber's pole on the wall: a glass tube with a red, white and blue spiral, brass caps.
			fill(s, box(181, -16, 197, -11), BRASS, 1);
			fill(s, box(182, -11, 196, 52), '#fbf8f0', 1.1);
			for (let k = 0; k < 7; k++) {
				const y = -14 + k * 9;
				fill(s, [[182, y + 6], [196, y], [196, y + 4], [182, y + 10]], k % 2 ? BLUE : RED, 0.6);
			}
			fill(s, box(181, 52, 197, 57), BRASS, 1);
			dot(s, 189, -18.5, 1.6);
		});
	})),
);

const CAPE_EDGE: P[] = [[112, 92], [136, 92], [156, 100], [166, 116], [170, 138], [158, 136], [146, 140], [134, 136], [124, 140], [112, 136], [100, 140], [88, 136], [76, 138], [82, 116], [92, 100]];
// The customer: neck and a teal cape with a white neck strip, from the collar to two shoe tips on the footrest.
write(
	'links-barber-cape',
	tall(frames(31101, 200, 150, 1, (s) =>
		part(s, () => {
			fill(s, box(116, 80, 132, 94), SKIN, 1.2);
			shade(s, box(117, 82, 131, 90), -0.4, 2.2);
			fill(s, [[138, 140], [146, 136], [152, 140], [150, 144], [138, 144]], '#6e6a63', 1);
			fill(s, [[110, 140], [102, 136], [96, 140], [98, 144], [110, 144]], '#6e6a63', 1);
			fill(s, CAPE_EDGE, CAPE, 1.4);
			shade(s, [[146, 100], [160, 110], [166, 136], [150, 136]], -0.9, 3);
			for (const fx of [100, 112, 136, 148]) draw(s, [[fx, 104], [fx + (fx < 124 ? -3 : 3), 134]], 0.6);
			fill(s, [[112, 90], [136, 90], [138, 96], [110, 96]], '#fbf8f0', 1.1);
			draw(s, [[118, 96], [118, 92]], 0.6);
		}),
		() => [CAPE_EDGE, box(116, 80, 132, 94)],
	)),
);

// His face, three expressions side by side, 56 x 60, laid over the scene at (96, 34): calm, tickled while the brush is on him, pleased once he is well lathered.
const FACE = { x: 96, y: 34 };
const MOODS = ['calm', 'tickled', 'pleased'] as const;
write(
	'links-barber-face',
	frames(31201, 56, 60, MOODS.length, (s, x, i) => {
		const mood = MOODS[i]!;
		const cx = x + HEAD.x - FACE.x;
		const cy = HEAD.y - FACE.y;
		return part(s, () => {
			for (const side of [-1, 1]) {
				const ex = cx + side * (HEAD.rx + 1);
				fill(s, ellipse(ex, cy + 2, 4.5, 6.5, 14), SKIN, 1.1);
				draw(s, arc(ex, cy + 2, 2, 3.5, side < 0 ? 100 : -80, side < 0 ? 260 : 80, 6), 0.6);
			}
			fill(s, ellipse(cx, cy, HEAD.rx, HEAD.ry, 36), SKIN, 1.5);
			shade(s, arc(cx, cy, HEAD.rx, HEAD.ry, 10, 80, 10).concat([[cx + 8, cy + 14]]), -0.9, 2.8);
			const ey = cy - 3;
			for (const side of [-1, 1]) {
				const ex = cx + side * 8;
				if (mood === 'calm') {
					dot(s, ex, ey, 1.6);
					draw(s, [[ex - 4, ey - 6.2], [ex + 4, ey - 6.2]], 1.2);
				}
				if (mood === 'tickled') {
					draw(s, [[ex - side * 4, ey - 2], [ex + side * 2, ey], [ex - side * 4, ey + 2]], 1.3);
					draw(s, [[ex - 4, ey - 8], [ex + 4, ey - 9 + side]], 1.2);
					dab(s, ellipse(ex + side * 4, ey + 8, 3.5, 2.2, 10), '#f2a08f');
				}
				if (mood === 'pleased') {
					draw(s, arc(ex, ey - 1, 3.6, 2.2, 20, 160, 6), 1.3);
					draw(s, [[ex - 4, ey - 7], [ex + 4, ey - 8]], 1.2);
				}
			}
			draw(s, [[cx - 1, ey + 3], [cx - 3.5, ey + 10], [cx + 1.5, ey + 10.5]], 1.2);
			const my = cy + 13;
			if (mood === 'calm') draw(s, arc(cx, my - 3, 6, 3, 20, 160, 8), 1.3);
			if (mood === 'tickled') {
				fill(s, arc(cx, my - 2, 8, 6, 0, 180, 12), '#7a3d3a', 1.2);
				draw(s, [[cx - 7.5, my - 2], [cx + 7.5, my - 2]], 1.1);
			}
			if (mood === 'pleased') draw(s, arc(cx, my - 4, 8, 5, 15, 165, 10), 1.4);
		});
	}, (x) => [ellipse(x + HEAD.x - FACE.x, HEAD.y - FACE.y, HEAD.rx, HEAD.ry, 36)]),
);

// The four haircuts, 72 x 72 each, laid over the scene at (88, 10). In a frame, the head's centre is (36, 52).
type Cut = (s: Sheet, at: (p: P) => P, k: number) => void;
const HX = 36;
const HY = 52;
const ring = (from: number, to: number, grow = 2.5, steps = 16) => arc(HX, HY, HEAD.rx + grow, HEAD.ry + grow, from, to, steps);
const CUTS: Record<string, Cut> = {
	quiff: (s, at, k) => {
		const cap: P[] = [...ring(196, 344), [HX + 20, HY - 10], [HX + 6, HY - 17], [HX - 8, HY - 16], [HX - 20, HY - 10]];
		fill(s, cap.map(at), HAIR, 1.3 * k);
		const wave: P[] = [[HX - 15, HY - 18], [HX - 19, HY - 30], [HX - 8, HY - 40], [HX + 8, HY - 40], [HX + 18, HY - 32], [HX + 13, HY - 26], [HX + 4, HY - 30], [HX - 4, HY - 24]];
		fill(s, wave.map(at), HAIR, 1.3 * k);
		for (const t of [0.25, 0.5, 0.75]) draw(s, [[HX - 14 + t * 26, HY - 21 - t * 4], [HX - 12 + t * 26, HY - 36 + t * 2]].map(at) as P[], 0.7 * k);
		shade(s, [[HX + 4, HY - 18], [HX + 20, HY - 12], [HX + 16, HY - 26]].map(at), 0.5, 2.2 * k);
	},
	mohawk: (s, at, k) => {
		for (const side of [-1, 1])
			for (let r = 0; r < 3; r++)
				for (let c = 0; c < 4; c++) dot(s, ...at([HX + side * (8 + c * 3), HY - 16 + r * 4 + c * 1.5]), 0.45 * k);
		const crest: P[] = [[HX - 6, HY - 22]];
		for (let i = 0; i < 7; i++) {
			const t = i / 6;
			crest.push([HX - 7 + t * 14, HY - 40 - Math.sin(t * Math.PI) * 7]);
			if (i < 6) crest.push([HX - 5 + t * 14, HY - 30 - Math.sin(t * Math.PI) * 4]);
		}
		crest.push([HX + 6, HY - 22]);
		fill(s, crest.map(at), MOHAWK, 1.3 * k);
		shade(s, [[HX + 1, HY - 24], [HX + 6, HY - 24], [HX + 6, HY - 40]].map(at), 0.4, 2.2 * k);
	},
	mullet: (s, at, k) => {
		for (const side of [-1, 1]) {
			const ex = HX + side * (HEAD.rx + 1);
			const fall: P[] = [[ex + side * 3, HY - 10], [ex + side * 9, HY - 8], [ex + side * 10, HY + 4], [ex + side * 13, HY + 19], [ex + side * 8, HY + 16], [ex + side * 4, HY + 20], [ex + side * 3, HY + 10], [ex + side * 6, HY + 8], [ex + side * 6, HY - 4]];
			fill(s, fall.map(at), HAIR, 1.2 * k);
			draw(s, [[ex + side * 8, HY + 6], [ex + side * 10, HY + 16]].map(at) as P[], 0.6 * k);
		}
		const top: P[] = [[HX - 20, HY - 10]];
		for (let i = 0; i <= 16; i++) {
			const a = Math.PI * (1 + i / 16);
			const r = i % 2 ? 1.02 : 1.17;
			top.push([HX + Math.cos(a) * (HEAD.rx + 2) * r, HY - 4 + Math.sin(a) * (HEAD.ry + 1) * r]);
		}
		top.push([HX + 20, HY - 10], [HX + 8, HY - 15], [HX - 8, HY - 15]);
		fill(s, top.map(at), HAIR, 1.3 * k);
		shade(s, [[HX + 6, HY - 14], [HX + 20, HY - 10], [HX + 16, HY - 24]].map(at), 1.2, 2.2 * k);
	},
	bowl: (s, at, k) => {
		const dome = arc(HX, HY - 2, HEAD.rx + 4, HEAD.ry + 2, 180, 360, 18);
		const cut: P[] = [[HX + HEAD.rx + 4, HY + 2], [HX + HEAD.rx - 2, HY - 10], [HX - HEAD.rx + 2, HY - 10], [HX - HEAD.rx - 4, HY + 2]];
		fill(s, [...dome, ...cut].map(at), HAIR, 1.4 * k);
		for (let i = -3; i <= 3; i++) draw(s, [[HX + i * 4.5, HY - 10], [HX + i * 4, HY - 16]].map(at) as P[], 0.6 * k);
		shade(s, [[HX + 6, HY - 12], [HX + 22, HY], [HX + 18, HY - 24]].map(at), 1.2, 2.2 * k);
	},
};
const NAMES = ['quiff', 'mohawk', 'mullet', 'bowl'];
write(
	'links-barber-hair',
	frames(31301, 72, 72, NAMES.length, (s, x, i) =>
		part(s, () => {
			const from = s.wash.length;
			marked = [];
			CUTS[NAMES[i]!]!(s, ([px, py]) => [x + px, py], 1);
			const under = marked.map((pts, k) => `<path fill="${YELLOW}" opacity=".85" d="${wash(pts, 31350 + i * 10 + k, 3.5, 3)}"/>`).join('');
			marked = null;
			s.wash = s.wash.slice(0, from) + under + s.wash.slice(from);
		}),
	),
);

// The yellow wash behind the card of the page you are on, 42 x 49: a card's size and a little spill.
write(
	'links-barber-mark',
	frames(31451, 42, 49, 1, (s) =>
		part(s, () => {
			s.wash += `<path fill="${YELLOW}" opacity=".85" d="${wash([[4, 5], [37, 3.5], [38.5, 44], [5, 46]], s.seed++, 3, 4)}"/>`;
			s.wash += `<path fill="${YELLOW}" opacity=".85" d="${wash([[30, 8], [39, 7], [39.5, 45], [20, 46.5]], s.seed++, 1.5, 3)}"/>`;
		}),
	),
);

// The haircut cards, 30 x 36: a card pinned to the wall, a small head wearing the cut, room under it for the name.
write(
	'links-barber-cards',
	frames(31401, 30, 36, NAMES.length, (s, x, i) =>
		part(s, () => {
			fill(s, box(x + 1.5, 2, x + 28.5, 34.5), CARD, 1.1);
			const k = 0.42;
			const at = ([px, py]: P): P => [x + 15 + (px - HX) * k, 17 + (py - HY) * k];
			fill(s, ellipse(x + 15, 17, HEAD.rx * k, HEAD.ry * k, 18), SKIN, 0.8);
			fill(s, [[x + 9, 27.5], [x + 21, 27.5], [x + 23, 25], [x + 7, 25]], CAPE, 0.7);
			dot(s, x + 12.5, 16.5, 0.6);
			dot(s, x + 17.5, 16.5, 0.6);
			draw(s, arc(x + 15, 20, 2.4, 1.2, 20, 160, 6), 0.5);
			CUTS[NAMES[i]!]!(s, at, k * 1.6);
			fill(s, ellipse(x + 15, 3.5, 1.8, 1.8, 10), RED, 0.7);
		}),
	),
);

// The shaving brush, 16 x 36: a pink handle, a brass ferrule, a bristle knot tipped with lather. Its tip is (8, 35).
write(
	'links-barber-brush',
	frames(31501, 16, 36, 1, (s) =>
		part(s, () => {
			fill(s, [[4.5, 18], [3.5, 6], [5, 1.5], [11, 1.5], [12.5, 6], [11.5, 18]], PINK, 1.2);
			shade(s, [[9.5, 4], [11.5, 6], [10.5, 17], [9, 17]], -0.9, 1.8);
			fill(s, box(3.5, 18, 12.5, 22), BRASS, 1);
			fill(s, [[3.5, 22], [12.5, 22], [15, 29], [8, 33], [1, 29]], '#efe3c8', 1.1);
			for (const bx of [5, 8, 11]) draw(s, [[bx, 23], [bx + (bx - 8) * 0.5, 29]], 0.5);
			fill(s, [[1, 29], [4, 31.5], [8, 35], [12, 31.5], [15, 29], [11, 30.5], [8, 31], [5, 30.5]], FOAM, 0.9);
		}),
	),
);

// The shaving mug, 24 x 22, with a cap of lather; the brush stands in it.
write(
	'links-barber-mug',
	frames(31601, 24, 22, 1, (s) =>
		part(s, () => {
			fill(s, [[20, 9], [23.5, 10], [23.5, 16], [20, 17]], MUG, 1);
			fill(s, [[2, 6], [21, 6], [20, 21], [3, 21]], MUG, 1.2);
			draw(s, [[3, 16], [20, 16]], 0.6);
			shade(s, [[15, 7], [20, 7], [19.5, 20], [15, 20]], -0.9, 2);
			for (const [fx, r] of [[5, 2.6], [9, 3], [13.5, 2.6], [18, 2.4]] as const) fill(s, arc(fx, 6.5, r, r * 0.9, 180, 360, 8), FOAM, 0.7);
		}),
	),
);

// Lather, three dabs of bubbles, 12 x 12 each.
write(
	'links-barber-foam',
	frames(31701, 12, 12, 3, (s, x, i) =>
		part(s, () => {
			const blobs: [number, number, number][][] = [
				[[6, 6.5, 4.6], [3.6, 4.2, 2.4], [8.6, 4, 2.2]],
				[[5.5, 6, 4.4], [8.6, 8, 2.8], [3.2, 8.4, 2]],
				[[6.5, 5.6, 4.8], [3, 7, 2.2], [9.2, 8.6, 1.8]],
			];
			for (const [bx, by, r] of blobs[i]!) s.wash += `<path fill="${FOAM}" d="${pathOf(ellipse(x + bx, by, r, r * 0.92, 16), true)}"/>`;
			for (const [bx, by, r] of blobs[i]!) draw(s, arc(x + bx, by, r, r * 0.92, 20, 150, 8), 0.45);
		}),
	),
);
