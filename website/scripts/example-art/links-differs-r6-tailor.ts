// The tailor's fitting for Links "a click changes only what differs": the floor, the fitting box, the pincushion and the cloth book on its stool; the customer, arms out; his four faces; the suit cut from three cloths; three swatches; a pin; his yelp bubble.
// Run from website/: node --experimental-strip-types scripts/example-art/links-differs-r6-tailor.ts
import { arc, dab, dot, draw, loop, shade, sheet, write, PINK } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent } from './computed-chain-kit.ts';

const SKIN = '#d6a27c';
const HAIR = '#5a4636';
const SHIRT = '#fbf6ea';
const TIE = '#8fcfc0';
const SHOE = '#a8744f';
const WOOD = '#e2bf8c';
const TOMATO = '#e8806c';
const LEAF = '#8fc07a';
const COVER = '#c98a7a';
const PAPER = '#fbf6ea';
const DARK = '#2d2a24';

// A Catmull-Rom curve through a few hand-placed points.
function smooth(points: P[], closed = false, steps = 6): P[] {
	const n = points.length;
	const at = (i: number) => points[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))]!;
	const out: P[] = [];
	for (let i = 0; i < (closed ? n : n - 1); i++) {
		const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
		for (let k = 0; k < steps; k++) {
			const t = k / steps;
			const t2 = t * t;
			const t3 = t2 * t;
			const c = (a: number, b: number, d: number, e: number) =>
				0.5 * (2 * b + (-a + d) * t + (2 * a - 5 * b + 4 * d - e) * t2 + (-a + 3 * b - 3 * d + e) * t3);
			out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
		}
	}
	if (!closed) out.push(points[n - 1]!);
	return out;
}

const shift = (points: P[], dx: number, dy = 0): P[] => points.map(([x, y]) => [x + dx, y + dy] as P);
const ring = (s: Sheet, points: P[], w: number) => draw(s, [...points, points[0]!], w);
const fill = (points: P[], colour: string) => `<path fill="${colour}" d="${pathOf(points, true)}"/>`;

// The scene is 200 x 160. The customer stands centred on x 76, his soles on the box top at y 130.
const JACKET: P[] = [[59, 50.5], [70, 47], [82, 47], [93, 50.5], [94.5, 63], [95.5, 96], [76, 98.5], [56.5, 96], [57.5, 63]];
const SLEEVE_L: P[] = [[59, 50.5], [44, 53.5], [28, 57], [28, 66.5], [43, 65.5], [57.5, 63]];
const SLEEVE_R: P[] = SLEEVE_L.map(([x, y]) => [152 - x, y] as P);
const TROUSERS: P[] = [[62, 90], [90, 90], [89.5, 126], [78.5, 126], [76, 104], [73.5, 126], [62.5, 126]];
// The suit's outline as one polygon, for the hit area.
const SUIT: P[] = [
	[28, 57], [44, 53.5], [59, 50.5], [70, 47], [82, 47], [93, 50.5], [108, 53.5], [124, 57], [124, 66.5], [109, 65.5], [94.5, 63],
	[95.5, 96], [90, 97], [89.5, 126], [78.5, 126], [76, 104], [73.5, 126], [62.5, 126], [62, 97], [56.5, 96], [57.5, 63], [43, 65.5], [28, 66.5],
];

function floor(): string {
	const s = sheet(9101);
	const out: string[] = [];
	// The fitting box: a low wooden plinth, its top lit, planks on the front.
	const top: P[] = [[44, 129], [108, 129], [110, 133], [42, 133]];
	const front: P[] = box(42, 133, 110, 152);
	dab(s, front, WOOD);
	dab(s, top, '#f0d6ab');
	out.push(onAccent(s, () => {
		loop(s, front, 1.5);
		loop(s, top, 1.2);
		for (const y of [139.5, 146]) draw(s, [[43, y], [76, y + 0.4], [109, y]], 0.6);
		for (const x of [58, 94]) draw(s, [[x, 133.5], [x, 139]], 0.5);
		shade(s, [[42, 147], [110, 147], [110, 152], [42, 152]], -0.9, 1.8);
	}));
	// The tomato pincushion at the box's left corner, its pins pink-headed.
	const tomato = smooth([[45, 129], [43.5, 124.5], [46, 120], [51.5, 118.8], [57, 120], [59.5, 124.5], [58, 129]], true, 5);
	dab(s, tomato, TOMATO);
	const leaf: P[] = [[48, 119.5], [51.5, 116.5], [55, 119.5], [51.5, 120.5]];
	dab(s, leaf, LEAF);
	const pins: [number, number, number][] = [[47.5, 119.5, -0.9], [51, 118, -0.35], [55.5, 119, 0.4], [58, 122, 0.95]];
	out.push(onAccent(s, () => {
		for (const [x, y, a] of pins) draw(s, [[x, y + 1], [x + Math.sin(a) * 6, y + 1 - Math.cos(a) * 6]], 0.5);
		loop(s, tomato, 1.2);
		for (const x of [48.5, 51.5, 54.5]) draw(s, smooth([[x, 120.2], [x - 0.6 + (x - 51.5) * 0.12, 124.5], [x + (x - 51.5) * 0.25, 128.6]]), 0.5);
		loop(s, leaf, 0.8);
		shade(s, [[51.5, 126], [57.5, 124], [57.5, 128.4], [48, 128.6]], -0.9, 1.3);
	}));
	for (const [x, y, a] of pins) {
		const hx = x + Math.sin(a) * 6.6;
		const hy = y + 1 - Math.cos(a) * 6.6;
		out.push(fill(ellipse(hx, hy, 1.4, 1.4, 12), PINK));
		out.push(onAccent(s, () => ring(s, ellipse(hx, hy, 1.4, 1.4, 12), 0.5)));
	}
	// The stool under the cloth book.
	const seat: P[] = [[149, 104], [195, 104], [196, 108.5], [148, 108.5]];
	const legs: P[][] = [[[152, 108.5], [155.5, 108.5], [152, 152], [148.5, 152]], [[188.5, 108.5], [192, 108.5], [195.5, 152], [192, 152]], [[170.5, 108.5], [173.5, 108.5], [173.5, 147], [170.5, 147]]];
	for (const leg of legs) dab(s, leg, WOOD);
	dab(s, seat, WOOD);
	out.push(onAccent(s, () => {
		for (const leg of legs) loop(s, leg, 1.1);
		draw(s, [[151, 133], [193.5, 133]], 0.9);
		loop(s, seat, 1.3);
	}));
	// The cloth book stands open on the stool: a board cover, a ring at the top and the swatches' backing page.
	const cover: P[] = [[146, 34], [198, 34], [198.5, 104], [145.5, 104]];
	const page: P[] = [[148.5, 36], [195.5, 36], [195.5, 102], [148.5, 102]];
	dab(s, cover, COVER);
	out.push(fill(page, PAPER));
	out.push(onAccent(s, () => {
		loop(s, cover, 1.5);
		loop(s, page, 0.8);
		shade(s, [[195.5, 36], [198, 34], [198.5, 104], [195.5, 102]], -0.9, 1.4);
		for (const x of [162, 182]) loop(s, ellipse(x, 34.5, 2.4, 3.4, 12), 0.9);
	}));
	// The floor.
	draw(s, [[4, 152.2], [60, 151.6], [140, 152.4], [197, 151.8]], 1.3);
	shade(s, [[38, 152], [114, 152], [110, 155], [42, 155]], -0.9, 2);
	shade(s, [[146, 152], [198, 152], [194, 155], [148, 155]], -0.9, 2);
	return finish(s, '0 0 200 160', [], out.join(''));
}

function man(): string {
	const s = sheet(9201);
	const out: string[] = [];
	// The neck under the collar.
	const neck: P[] = [[71.5, 39], [80.5, 39], [81, 49], [71, 49]];
	out.push(fill(neck, SKIN));
	out.push(onAccent(s, () => {
		draw(s, [[71.5, 39], [71.2, 48]], 1);
		draw(s, [[80.5, 39], [80.8, 48]], 1);
	}));
	// The shirt and tie in the jacket's V, the collar points over the lapels' top.
	const vee: P[] = [[70, 47], [82, 47], [76, 67]];
	out.push(fill(vee, SHIRT));
	const tie: P[] = [[75, 50.5], [77, 50.5], [78, 63], [76, 66], [74, 63]];
	const knot: P[] = [[74.4, 47.8], [77.6, 47.8], [77, 50.8], [75, 50.8]];
	dab(s, tie, TIE);
	dab(s, knot, TIE);
	const collar: P[][] = [[[70.5, 45.5], [75.5, 47.5], [72.5, 51]], [[81.5, 45.5], [76.5, 47.5], [79.5, 51]]];
	for (const point of collar) out.push(fill(point, SHIRT));
	// Shirt cuffs at the end of each sleeve.
	const cuffs: P[][] = [box(25.5, 57.8, 28.4, 66), box(123.6, 57.8, 126.5, 66)];
	for (const cuff of cuffs) out.push(fill(cuff, SHIRT));
	// The hands, open, fingers out.
	const hand = (x: number, side: number): P[] =>
		smooth([[x, 58], [x - side * 3, 56.2], [x - side * 6.5, 57.5], [x - side * 8.5, 60], [x - side * 8.2, 62.6], [x - side * 5.5, 64.8], [x - side * 2, 65.6], [x, 64.5]], true, 4);
	const hands = [hand(25.5, 1), hand(126.5, -1)];
	for (const h of hands) out.push(fill(h, SKIN));
	// The shoes on the box top.
	const shoes = [smooth([[62.5, 126], [74, 126], [74.5, 130], [60, 130], [59.5, 128]], true, 4), smooth([[78, 126], [89.5, 126], [92.5, 128], [92, 130], [77.5, 130]], true, 4)];
	for (const shoe of shoes) dab(s, shoe, SHOE);
	out.push(onAccent(s, () => {
		loop(s, vee, 0.9);
		loop(s, tie, 0.8);
		loop(s, knot, 0.8);
		for (const point of collar) loop(s, point, 0.8);
		for (const cuff of cuffs) loop(s, cuff, 0.8);
		for (const h of hands) loop(s, h, 0.9);
		for (const side of [1, -1]) {
			const x = side === 1 ? 25.5 : 126.5;
			for (const y of [59.8, 61.8]) draw(s, [[x - side * 8.4, y], [x - side * 5.4, y + 0.3]], 0.5);
		}
		for (const shoe of shoes) loop(s, shoe, 0.9);
		shade(s, [[60, 128.6], [92, 128.6], [92, 130], [60, 130]], -0.9, 1.2);
		// The suit: jacket, sleeves, trousers, then the tailoring on top.
		draw(s, [[89.8, 97.4], [89.5, 126], [78.5, 126], [76, 104], [73.5, 126], [62.5, 126], [62.2, 97.4]], 1.1);
		loop(s, SLEEVE_L, 1.1);
		loop(s, SLEEVE_R, 1.1);
		loop(s, JACKET, 1.2);
		// Lapels.
		draw(s, [[70, 47], [67.5, 58.5], [72.5, 57], [76, 67]], 1);
		draw(s, [[82, 47], [84.5, 58.5], [79.5, 57], [76, 67]], 1);
		// The front edge and its buttons.
		draw(s, [[76, 67], [76.4, 98]], 0.8);
		dot(s, 76.2, 74, 1.1);
		dot(s, 76.3, 82, 1.1);
		// Pocket flaps and the breast pocket.
		draw(s, [[60, 82], [70, 82.4]], 0.8);
		draw(s, [[82, 82.4], [92, 82]], 0.8);
		draw(s, [[84, 63], [90.5, 62.6]], 0.7);
		// The sleeve heads and the creases at the elbows.
		draw(s, smooth([[59, 50.5], [57.6, 56], [57.5, 63]]), 0.7);
		draw(s, smooth([[93, 50.5], [94.4, 56], [94.5, 63]]), 0.7);
		draw(s, [[42, 55], [43.5, 58], [42.5, 61]], 0.5);
		draw(s, [[110, 55], [108.5, 58], [109.5, 61]], 0.5);
		// The trouser creases and turn-ups.
		draw(s, [[67.8, 99], [68, 124]], 0.6);
		draw(s, [[84.2, 99], [84, 124]], 0.6);
		draw(s, [[62.5, 123], [73.4, 123]], 0.6);
		draw(s, [[78.6, 123], [89.5, 123]], 0.6);
	}));
	return finish(s, '0 0 200 160', [], out.join(''));
}

// Four faces in 40 x 40 cells, the head centred on (20, 21): calm, nervous, wincing, yelping.
function heads(): string {
	const s = sheet(9301);
	const out: string[] = [];
	for (let n = 0; n < 4; n++) {
		const ox = n * 40;
		const cx = ox + 20;
		const cy = 21;
		const head = ellipse(cx, cy, 10, 12.2, 40);
		const ears = [ellipse(cx - 9.8, cy + 0.5, 1.8, 2.8, 12), ellipse(cx + 9.8, cy + 0.5, 1.8, 2.8, 12)];
		// Short hair, parted on his left; it stands up when he yelps.
		const crown: P[] = n === 3
			? [[cx - 10.3, cy - 2], [cx - 10.8, cy - 9], [cx - 8.5, cy - 14.5], [cx - 4, cy - 17], [cx + 2, cy - 17.4], [cx + 7.5, cy - 15.6], [cx + 10.8, cy - 10], [cx + 10.3, cy - 2]]
			: [[cx - 10.3, cy - 2], [cx - 10.6, cy - 8.5], [cx - 7.5, cy - 12.6], [cx - 1, cy - 14.2], [cx + 6, cy - 13.2], [cx + 10.4, cy - 8.5], [cx + 10.3, cy - 2]];
		const hairline: P[] = [[cx + 10.3, cy - 2], [cx + 9, cy - 6.4], [cx + 4, cy - 8.4], [cx - 2.5, cy - 8.8], [cx - 6.5, cy - 7.2], [cx - 9, cy - 5], [cx - 10.3, cy - 2]];
		const top = smooth(crown, false, 5);
		const hair: P[] = [...top, ...smooth(hairline, false, 4)];
		for (const ear of ears) out.push(fill(ear, SKIN));
		out.push(fill(head, SKIN));
		out.push(fill(hair, HAIR));
		const moustache: P[] = smooth([[cx - 5.2, cy + 5.2], [cx - 2.5, cy + 3.7], [cx, cy + 4.4], [cx + 2.5, cy + 3.7], [cx + 5.2, cy + 5.2], [cx + 2.5, cy + 5.3], [cx, cy + 4.9], [cx - 2.5, cy + 5.3]], true, 3);
		out.push(fill(moustache, HAIR));
		out.push(onAccent(s, () => {
			for (const ear of ears) draw(s, arc(ear[0]![0] - 1.8, cy + 0.5, 1.8, 2.8, ear[0]![0] > cx ? -80 : 100, ear[0]![0] > cx ? 80 : 260, 8), 0.6);
			loop(s, head, 0.9);
			draw(s, top, 0.8);
			draw(s, [[cx - 4, cy - 8.6], [cx - 2.5, cy - 13.4]], 0.45);
			draw(s, [[cx + 2, cy - 8.8], [cx + 4.5, cy - 12.8]], 0.4);
			draw(s, [[cx - 0.6, cy - 1], [cx - 1.6, cy + 2.2], [cx + 0.4, cy + 2.6]], 0.6);
			const eyeY = cy - 1.8;
			if (n === 0) {
				dot(s, cx - 4.2, eyeY, 1);
				dot(s, cx + 4.2, eyeY, 1);
				draw(s, arc(cx - 4.2, eyeY - 2.6, 2.2, 0.8, 200, 340, 5), 0.6);
				draw(s, arc(cx + 4.2, eyeY - 2.6, 2.2, 0.8, 200, 340, 5), 0.6);
				draw(s, arc(cx, cy + 6.6, 3.2, 1.6, 20, 160, 8), 0.8);
			} else if (n === 1) {
				dot(s, cx - 4.8, eyeY + 0.6, 1);
				dot(s, cx + 3.6, eyeY + 0.6, 1);
				draw(s, [[cx - 6.4, eyeY - 2.4], [cx - 2.2, eyeY - 3.4]], 0.6);
				draw(s, [[cx + 2.2, eyeY - 3.4], [cx + 6.4, eyeY - 2.4]], 0.6);
				draw(s, [[cx - 3, cy + 7.6], [cx - 1.5, cy + 7], [cx, cy + 7.6], [cx + 1.5, cy + 7], [cx + 3, cy + 7.6]], 0.7);
			} else if (n === 2) {
				draw(s, [[cx - 6, eyeY - 1.2], [cx - 3, eyeY], [cx - 6, eyeY + 1.2]], 0.8);
				draw(s, [[cx + 6, eyeY - 1.2], [cx + 3, eyeY], [cx + 6, eyeY + 1.2]], 0.8);
				draw(s, [[cx - 6.6, eyeY - 3.6], [cx - 2.2, eyeY - 2.6]], 0.7);
				draw(s, [[cx + 2.2, eyeY - 2.6], [cx + 6.6, eyeY - 3.6]], 0.7);
				const teeth = box(cx - 3.6, cy + 6, cx + 3.6, cy + 9);
				out.push(fill(teeth, SHIRT));
				loop(s, teeth, 0.7);
				draw(s, [[cx - 3.4, cy + 7.5], [cx + 3.4, cy + 7.5]], 0.4);
				for (const x of [-1.2, 1.2]) draw(s, [[cx + x, cy + 6.2], [cx + x, cy + 8.8]], 0.4);
			} else {
				draw(s, [[cx - 7, eyeY - 0.4], [cx - 4.5, eyeY + 0.6], [cx - 2.4, eyeY - 0.4]], 0.9);
				draw(s, [[cx + 2.4, eyeY - 0.4], [cx + 4.5, eyeY + 0.6], [cx + 7, eyeY - 0.4]], 0.9);
				draw(s, arc(cx - 4.6, eyeY - 4.6, 2.6, 1.4, 190, 350, 5), 0.7);
				draw(s, arc(cx + 4.6, eyeY - 4.6, 2.6, 1.4, 190, 350, 5), 0.7);
				const mouth = ellipse(cx, cy + 8.6, 3.2, 3.4, 16);
				out.push(`<path fill="${DARK}" d="${pathOf(mouth, true)}"/>`);
				out.push(fill(ellipse(cx, cy + 10.4, 1.8, 1.2, 10), '#e7707a'));
			}
		}));
		// Sweat: one drop when nervous or wincing, two flying when he yelps.
		const drops: [number, number][] = n === 1 || n === 2 ? [[cx + 11.5, cy - 7]] : n === 3 ? [[cx + 13, cy - 9], [cx - 13.5, cy - 7]] : [];
		for (const [x, y] of drops) {
			const drop: P[] = smooth([[x, y - 3], [x + 1.4, y], [x, y + 1.4], [x - 1.4, y]], true, 4);
			out.push(fill(drop, '#9fd0ea'));
			out.push(onAccent(s, () => ring(s, drop, 0.5)));
		}
		if (n === 3) out.push(onAccent(s, () => {
			for (const [x0, y0, x1, y1] of [[cx - 14, cy - 14, cx - 17, cy - 17], [cx + 14, cy - 14, cx + 17, cy - 17], [cx - 16, cy - 2, cx - 19.5, cy - 2.5], [cx + 16, cy - 2, cx + 19.5, cy - 2.5]]) draw(s, [[x0, y0], [x1, y1]], 0.7);
		}));
	}
	return finish(s, '0 0 160 40', [], out.join(''));
}

type Cloth = 'tweed' | 'pinstripe' | 'leopard';
const CLOTHS: Cloth[] = ['tweed', 'pinstripe', 'leopard'];
const BASE: Record<Cloth, string> = { tweed: '#c9b48a', pinstripe: '#8f9cb8', leopard: '#f0c36a' };

// The pattern's marks over a region from (x0, y0) to (x1, y1); `across` turns stripes to run along a sleeve.
function weave(s: Sheet, cloth: Cloth, x0: number, y0: number, x1: number, y1: number, across = false): string {
	if (cloth === 'pinstripe') {
		let stripes = '';
		if (across) for (let y = y0 + 1.5; y < y1; y += 3.2) stripes += `<path stroke="${SHIRT}" stroke-width=".45" d="M${x0} ${y.toFixed(1)}H${x1}"/>`;
		else for (let x = x0 + 1.2; x < x1; x += 3.2) stripes += `<path stroke="${SHIRT}" stroke-width=".45" d="M${x.toFixed(1)} ${y0}V${y1}"/>`;
		return stripes;
	}
	const centres: P[][] = [];
	const marks = onAccent(s, () => {
		if (cloth === 'tweed') {
			for (let x = x0; x < x1; x += 2.4) {
				const lean = Math.round((x - x0) / 2.4) % 2 === 0 ? 1 : -1;
				for (let y = y0; y < y1; y += 2.2) draw(s, [[x, y], [x + lean * 1.4, y + 1.6]], 0.32);
			}
			for (let i = 0; i < ((x1 - x0) * (y1 - y0)) / 40; i++) {
				const x = x0 + ((i * 37.3) % (x1 - x0));
				const y = y0 + ((i * 23.9) % (y1 - y0));
				dot(s, x, y, 0.32);
			}
		} else {
			// Rosettes: a ring of three or four dark blots round a deeper centre, set in staggered rows.
			let row = 0;
			for (let y = y0 + 2; y < y1 + 3; y += 6, row++) {
				for (let x = x0 + (row % 2 ? 3.3 : 0); x < x1 + 3; x += 6.6) {
					const k = Math.abs(Math.round(x * 7 + y * 13)) % 7;
					const r = 1.6 + k * 0.08;
					centres.push(ellipse(x, y, r * 0.75, r * 0.62, 10));
					const blots = k % 2 ? 3 : 4;
					for (let i = 0; i < blots; i++) {
						const a = ((i / blots) * 360 + k * 23) * (Math.PI / 180);
						dot(s, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.85, 0.62);
					}
				}
			}
		}
	});
	return centres.map((c) => fill(c, '#d98d3e')).join('') + marks;
}

// The suit cut from each cloth, in 200 x 160 cells that sit exactly under the customer.
function suits(): string {
	const s = sheet(9401);
	const defs: string[] = [];
	const out: string[] = [];
	CLOTHS.forEach((cloth, n) => {
		const ox = n * 200;
		const body = [shift(JACKET, ox), shift(TROUSERS, ox)];
		const sleeves = [shift(SLEEVE_L, ox), shift(SLEEVE_R, ox)];
		defs.push(`<clipPath id="b${n}"><path d="${body.map((p) => pathOf(p, true)).join('')}"/></clipPath>`);
		defs.push(`<clipPath id="s${n}"><path d="${sleeves.map((p) => pathOf(p, true)).join('')}"/></clipPath>`);
		for (const part of [...body, ...sleeves]) out.push(fill(part, BASE[cloth]));
		out.push(`<g clip-path="url(#b${n})">${weave(s, cloth, ox + 56, 46, ox + 96, 127)}</g>`);
		out.push(`<g clip-path="url(#s${n})">${weave(s, cloth, ox + 27, 50, ox + 125, 67, true)}</g>`);
		if (cloth === 'tweed') {
			// A slightly darker shadow under each arm and down the trouser legs gives the cloth weight.
			out.push(`<g clip-path="url(#b${n})" opacity=".18">${fill(shift([[56, 60], [62, 60], [62, 98], [56, 98]], ox), DARK)}${fill(shift([[90, 60], [96, 60], [96, 98], [90, 98]], ox), DARK)}</g>`);
		}
	});
	return finish(s, '0 0 600 160', [], `<defs>${defs.join('')}</defs>${out.join('')}`);
}

// A swatch of each cloth, 44 x 20, with pinked edges and a paper label strip along the bottom.
function swatches(): string {
	const s = sheet(9501);
	const out: string[] = [];
	const clips: string[] = [];
	CLOTHS.forEach((cloth, n) => {
		const ox = n * 44;
		const edge: P[] = [];
		for (let x = ox + 1; x <= ox + 43; x += 2) edge.push([x, x % 4 < 2 ? 1 : 2.2]);
		for (let y = 2; y <= 13.5; y += 2) edge.push([ox + 43 - (y % 4 < 2 ? 0 : 1.1), y]);
		for (let x = ox + 43; x >= ox + 1; x -= 2) edge.push([x, x % 4 < 2 ? 13.8 : 12.6]);
		for (let y = 13; y >= 2; y -= 2) edge.push([ox + 1 + (y % 4 < 2 ? 0 : 1.1), y]);
		clips.push(`<clipPath id="w${n}"><path d="${pathOf(edge, true)}"/></clipPath>`);
		out.push(fill(edge, BASE[cloth]));
		out.push(`<g clip-path="url(#w${n})">${weave(s, cloth, ox, 0, ox + 44, 15)}</g>`);
		const label = box(ox + 2.5, 13.2, ox + 41.5, 19.4);
		out.push(fill(label, PAPER));
		out.push(onAccent(s, () => {
			loop(s, edge, 0.7);
			loop(s, label, 0.7);
		}));
	});
	return finish(s, '0 0 132 20', [], `<defs>${clips.join('')}</defs>${out.join('')}`);
}

// One pin, 10 x 10: its point at the bottom left (1, 9), its pink head at the top right.
function pin(): string {
	const s = sheet(9601);
	const head = ellipse(7.2, 2.8, 2.5, 2.5, 14);
	const marks = onAccent(s, () => {
		draw(s, [[0.8, 9.2], [6.2, 3.8]], 0.85);
		ring(s, head, 0.6);
	});
	return finish(s, '0 0 10 10', [], fill(head, PINK) + marks + '<path fill="#fff" opacity=".8" d="M6.6 1.9a.9.7 0 0 1 1.2-.5a.5.5 0 0 1-1.2.5Z"/>');
}

// The yelp bubble, 50 x 26, its tail at the bottom left pointing down to his head.
function bubble(): string {
	const s = sheet(9701);
	const shape: P[] = [...smooth([[10, 20], [4, 16], [4, 8], [10, 3], [25, 2], [41, 3], [47, 8], [47, 16], [41, 20.5], [25, 21]], false, 5), [15, 20.8], [5, 25], [10, 20]];
	const marks = onAccent(s, () => loop(s, shape, 1));
	return finish(s, '0 0 50 26', [], fill(shape, PAPER) + marks);
}

write('links-tailor-floor', floor());
write('links-tailor-man', man());
write('links-tailor-heads', heads());
write('links-tailor-suits', suits());
write('links-tailor-swatches', swatches());
write('links-tailor-pin', pin());
// The same pin as the pointer over the suit, sized for a cursor, its point the hotspot (3, 29).
write('links-tailor-pin-cursor', pin().replace('<svg ', '<svg width="32" height="32" '));
write('links-tailor-yelp', bubble());

// The hit area for the CSS clip-path, in percent of the 200 x 160 scene.
console.log(SUIT.map(([x, y]) => `${+(x / 2).toFixed(2)}% ${+((y / 160) * 100).toFixed(2)}%`).join(', '));
