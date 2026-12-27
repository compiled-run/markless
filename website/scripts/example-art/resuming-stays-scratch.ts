// The scratch card for Resuming "a value picked before the page was shown stays put": the shop counter, the card, its foil, the six pictures under it, the coin, the shopkeeper's hand and the prizes it pays.
// Run from website/: node --experimental-strip-types scripts/example-art/resuming-stays-scratch.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { wash } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const WOOD = '#e6c381';
const WOOD_DARK = '#4b3c29';
const CARD = '#fde28a';
const PANEL = '#fbf8ef';
const SILVER = '#c9ced6';
const GOLD = '#f0c766';
const RED = '#f2917f';
const GREEN = '#a8d58e';
const BLUE = '#a9cdea';
const LILAC = '#c9b6e4';
const SKIN = '#c98f62';
const NOTE = '#bfe0b0';
const DARK = '#2d2a24';

const turn = (pts: P[], cx: number, cy: number, deg: number): P[] => {
	const a = (deg * Math.PI) / 180;
	return pts.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)] as P);
};
const star = (cx: number, cy: number, r: number): P[] =>
	Array.from({ length: 10 }, (_, i) => {
		const a = -Math.PI / 2 + (i * Math.PI) / 5;
		const k = i % 2 ? r * 0.45 : r;
		return [cx + Math.cos(a) * k, cy + Math.sin(a) * k] as P;
	});
const fill = (s: Sheet, poly: P[], colour: string, grow = 0.4) => void (s.wash += `<path fill="${colour}" d="${wash(poly, s.seed++, grow, 0.8)}"/>`);

// A drawing whose ink is dark on its pastels in both themes.
const pastel = (seed: number, box: string, paint: (s: Sheet) => void) => {
	const s = sheet(seed);
	const marks = onAccent(s, () => paint(s));
	return finish(s, box, [], marks);
};

// The counter from above, 300 wide: planks across, grain, and a pile of fresh cards at the top left.
function counter(): string {
	const s = sheet(9601);
	const W = 300;
	const H = 760;
	s.wash += `<path class="wood" d="M0 0H${W}V${H}H0Z"/>`;
	for (let y = 78; y < H; y += 92) draw(s, [[-2, y], [W * 0.5, y + 0.6], [W + 2, y - 0.4]], 1.4);
	for (let y = 0; y < H; y += 92) {
		for (const [x0, x1, dy, k] of [[6, 120, 18, 1], [150, 296, 30, 2], [40, 210, 52, 3], [230, 300, 64, 4]] as const) {
			const pts: P[] = Array.from({ length: 9 }, (_, i) => [x0 + ((x1 - x0) * i) / 8, y + dy + Math.sin(i * 0.9 + k + y) * 1.6] as P);
			draw(s, pts, 0.6);
		}
		const kx = (y / 92) % 2 ? 22 : 280;
		loop(s, ellipse(kx, y + 40, 7, 2.6, 14), 0.7);
		loop(s, ellipse(kx, y + 40, 3, 1, 10), 0.6);
		for (const x of [40, 260]) dot(s, x, y + 6, 1.1);
	}
	// The pile of fresh cards, as big as the one being played, mostly off the top edge.
	const pile = onAccent(s, () => {
		for (const [dx, dy, deg] of [[-8, -4, -6], [0, 0, -2]] as const) {
			const [x0, y0] = [-74 + dx, -300 + dy];
			const r = (pts: P[]) => turn(pts, x0 + 130, 0, deg);
			const face = r(roundRect(x0, y0, x0 + 260, y0 + 344, 10, 6));
			const panel = r(roundRect(x0 + 22, y0 + 100, x0 + 238, y0 + 316, 4, 5));
			fill(s, face, CARD);
			fill(s, panel, SILVER, 0.2);
			shade(s, panel, -0.6, 6);
			loop(s, face, 1.6);
			loop(s, panel, 1);
			const [c, d] = r([[x0 + 80, y0 + 332], [x0 + 180, y0 + 332]]);
			draw(s, [c!, d!], 0.8);
		}
	});
	const woods = `<style>.wood{fill:${WOOD}}@media(prefers-color-scheme:dark){.wood{fill:${WOOD_DARK}}}</style>`;
	return svg(s, `0 0 ${W} ${H}`).replace('</style>', `</style>${woods}`).replace('</svg>', `${pile}</svg>`);
}

// The card's face for a border-image: yellow, ink edge, rounded; slice 24.
function cardFace(): string {
	return pastel(9611, '0 0 120 120', (s) => {
		const face = roundRect(3, 3, 117, 117, 16, 6);
		fill(s, face, CARD, 0.2);
		loop(s, face, 1.7);
	});
}

// The pink band the name is printed on, with a star at each end.
function banner(): string {
	return pastel(9621, '0 0 236 34', (s) => {
		const band: P[] = [[8, 4], [228, 4], [222, 17], [228, 30], [8, 30], [14, 17]];
		dab(s, band, PINK);
		loop(s, band, 1.3);
		for (const x of [26, 210]) {
			dab(s, star(x, 17, 9), YELLOW);
			loop(s, star(x, 17, 9), 0.9);
		}
		for (const x of [44, 192]) dot(s, x, 17, 1.2);
	});
}

// The silver over the panel, 216 wide and tall enough for five rows.
function foil(): string {
	const s = sheet(9631);
	const box = roundRect(1, 1, 215, 359, 4, 5);
	s.wash += `<path fill="${SILVER}" d="${wash(box, s.seed++, 0.2, 0.4)}"/>`;
	shade(s, [[3, 3], [213, 3], [213, 357], [3, 357]], -0.6, 6);
	for (let y = 0; y < 5; y++)
		for (let x = 0; x < 3; x++) {
			const [cx, cy] = [x * 72 + 36, y * 72 + 36];
			loop(s, star(cx, cy, 9), 0.7);
			for (const [dx, dy] of [[-22, -20], [20, 18]] as const) {
				draw(s, [[cx + dx - 2.5, cy + dy], [cx + dx + 2.5, cy + dy]], 0.5);
				draw(s, [[cx + dx, cy + dy - 2.5], [cx + dx, cy + dy + 2.5]], 0.5);
			}
		}
	loop(s, box, 1);
	return svg(s, '0 0 216 360').replace(/<style>.*?<\/style>/, '').replace('class="h"', `fill="none" stroke="${DARK}" stroke-width=".7" opacity=".7"`).replace('class="i"', `fill="${DARK}"`);
}

// One picture per 72 x 72 box, centred on (36, 36).
const PICTURES: Record<string, (s: Sheet) => void> = {
	sock(s) {
		const body: P[] = [[26, 12], [44, 12], [44, 40], [50, 46], [56, 52], [54, 60], [44, 62], [30, 58], [26, 48]];
		dab(s, body, BLUE);
		for (const y of [22, 32]) {
			const band: P[] = [[26, y], [44, y], [44, y + 5], [26, y + 5]];
			dab(s, band, PINK);
			draw(s, [[26, y], [44, y]], 0.8);
			draw(s, [[26, y + 5], [44, y + 5]], 0.8);
		}
		dab(s, [[24, 8], [46, 8], [46, 14], [24, 14]], PANEL);
		loop(s, [[24, 8], [46, 8], [46, 14], [24, 14]], 1.1);
		loop(s, body, 1.4);
		draw(s, ([[26, 48], [32, 52], [36, 60]] as P[]), 0.8);
		draw(s, ([[48, 46], [46, 54], [52, 58]] as P[]), 0.8);
	},
	cherry(s) {
		for (const [cx, cy] of [[26, 48], [46, 50]] as const) {
			dab(s, ellipse(cx, cy, 9, 9, 22), RED);
			loop(s, ellipse(cx, cy, 9, 9, 22), 1.4);
			draw(s, arc(cx - 2, cy - 2, 4, 4, 200, 260, 4), 0.9);
		}
		draw(s, [[26, 39], [32, 26], [40, 14]], 1.2);
		draw(s, [[46, 41], [44, 26], [40, 14]], 1.2);
		const leaf: P[] = [[40, 14], [48, 8], [58, 12], [50, 18]];
		dab(s, leaf, GREEN);
		loop(s, leaf, 1.1);
		draw(s, [[42, 14], [54, 12]], 0.6);
	},
	bell(s) {
		const shape: P[] = [[24, 26], ...arc(36, 26, 12, 12, 180, 360, 10), [49, 36], [58, 50], [14, 50], [23, 36]];
		dab(s, shape, YELLOW);
		loop(s, shape, 1.4);
		dab(s, ellipse(36, 55, 5, 5, 14), GOLD);
		loop(s, ellipse(36, 55, 5, 5, 14), 1.2);
		loop(s, ellipse(36, 12, 3, 3, 10), 1.1);
		shade(s, [[44, 28], [48, 36], [54, 48], [46, 48]], -0.9, 2);
		draw(s, [[18, 46], [54, 46]], 0.8);
	},
	horseshoe(s) {
		const u: P[] = [...arc(36, 34, 22, 22, 0, -180, 18), [14, 58], [25, 58], ...arc(36, 34, 11, 11, -180, 0, 14), [47, 58], [58, 58]];
		dab(s, u, LILAC);
		loop(s, u, 1.4);
		for (const deg of [-160, -120, -60, -20]) {
			const r = (deg * Math.PI) / 180;
			dot(s, 36 + Math.cos(r) * 16.5, 34 + Math.sin(r) * 16.5, 1.3);
		}
		for (const x of [19.5, 52.5]) dot(s, x, 48, 1.3);
	},
	clover(s) {
		for (const deg of [0, 90, 180, 270]) {
			const leaf = turn([[36, 34], ...arc(30, 22, 7, 7, 120, 330, 10), ...arc(42, 22, 7, 7, 210, 420, 10)], 36, 34, deg + 45);
			dab(s, leaf, GREEN);
			loop(s, leaf, 1.2);
		}
		draw(s, [[36, 34], [40, 48], [46, 60]], 1.3);
		dot(s, 36, 34, 1.4);
	},
	seven(s) {
		const seven: P[] = [[16, 12], [58, 12], [58, 22], [38, 60], [24, 60], [42, 24], [16, 24]];
		dab(s, seven, RED);
		loop(s, seven, 1.6);
		shade(s, [[50, 24], [56, 18], [38, 56], [32, 56]], -0.9, 2);
		dab(s, star(56, 52, 5), YELLOW);
		loop(s, star(56, 52, 5), 0.8);
	},
};
const ORDER = ['sock', 'cherry', 'bell', 'horseshoe', 'clover', 'seven'];

// The six pictures on the white the foil hides, then again on pink for a winning box.
function pictures(): string {
	const s = sheet(9641);
	const cells = [PANEL, PINK].flatMap((paper, row) => ORDER.map((name, i) => {
		const sub = sheet(9650 + i * 7);
		const square = roundRect(4, 4, 68, 68, 5, 4);
		fill(sub, square, paper, 0.2);
		for (let k = 8; k < 64; k += 7) {
			draw(sub, [[k, 4], [k + 3.5, 4]], 0.6);
			draw(sub, [[k, 68], [k + 3.5, 68]], 0.6);
			draw(sub, [[4, k], [4, k + 3.5]], 0.6);
			draw(sub, [[68, k], [68, k + 3.5]], 0.6);
		}
		PICTURES[name]!(sub);
		return `<g transform="translate(${i * 72} ${row * 72})">${sub.wash}<path class="oah" d="${sub.hatch}"/><path class="oa" d="${sub.ink}"/></g>`;
	}));
	return finish(s, `0 0 ${72 * ORDER.length} 144`, [], cells.join(''));
}

// The coin from above: gold face, raised rim, a star.
function coinFace(s: Sheet) {
	dab(s, ellipse(20, 20, 15, 15, 30), GOLD);
	loop(s, ellipse(20, 20, 15, 15, 30), 1.5);
	loop(s, ellipse(20, 20, 11.5, 11.5, 26), 0.8);
	loop(s, star(20, 20.4, 7), 1);
	shade(s, arc(20, 20, 14, 14, 20, 160, 10).concat(arc(20, 20, 12, 12, 160, 20, 10)), -0.9, 1.8);
	for (let a = 0; a < 360; a += 15) {
		const r = (a * Math.PI) / 180;
		draw(s, [[20 + Math.cos(r) * 13, 20 + Math.sin(r) * 13], [20 + Math.cos(r) * 14.3, 20 + Math.sin(r) * 14.3]], 0.5);
	}
}
const coin = () => pastel(9661, '0 0 40 40', coinFace);
// The pointer over the foil: the same coin, sized for a cursor.
const cursor = () => coin().replace('<svg ', '<svg width="40" height="40" ');

// The shopkeeper's arm from the top edge, hand flat, pushing the prize down the counter.
function hand(): string {
	return pastel(9671, '0 0 90 150', (s) => {
		const sleeve: P[] = [[22, -4], [68, -4], [66, 70], [24, 70]];
		dab(s, sleeve, BLUE);
		const cuff: P[] = [[22, 62], [68, 62], [68, 78], [22, 78]];
		dab(s, cuff, PANEL);
		const palm: P[] = [
			[26, 76], [64, 76], [68, 96],
			...arc(66, 104, 5, 6, 0, 180, 5).map(([x, y]) => [x, y + 8] as P),
			[58, 108], ...arc(52, 124, 5, 5, 0, 180, 5), [47, 110], ...arc(42, 128, 5, 5, 0, 180, 5), [37, 110],
			...arc(32, 124, 5, 5, 0, 180, 5), [27, 108], ...arc(22, 116, 5, 5, 0, 180, 5), [17, 112], [14, 96], [24, 90],
		];
		dab(s, palm, SKIN);
		loop(s, palm, 1.4);
		loop(s, sleeve, 1.4);
		loop(s, cuff, 1.2);
		for (const x of [36, 48]) draw(s, [[x, 6], [x + 0.6, 58]], 0.8);
		for (const x of [37, 47, 57]) draw(s, [[x, 104], [x, 112]], 0.7);
		shade(s, [[56, 80], [64, 80], [66, 96], [58, 98]], -0.9, 2);
	});
}

// What the hand pays out, one per 80 x 80 cell: a sock, two coins, a note, three notes, a bundle, a bag.
function prizes(): string {
	return pastel(9681, '0 0 480 80', (s) => {
		// 0: the sock, bigger, lying down.
		const sock: P[] = [[12, 24], [46, 24], [52, 30], [66, 34], [70, 46], [62, 54], [40, 54], [16, 50], [10, 40]];
		dab(s, sock, BLUE);
		for (const x of [24, 34]) {
			dab(s, [[x, 25], [x + 6, 25], [x + 6, 52], [x, 52]], PINK);
			draw(s, [[x, 25], [x, 52]], 0.8);
			draw(s, [[x + 6, 25], [x + 6, 52]], 0.8);
		}
		loop(s, sock, 1.5);
		loop(s, [[8, 22], [16, 22], [16, 52], [8, 50]], 1.1);
		// 1: two coins.
		for (const [cx, cy] of [[110, 44], [128, 36]] as const) {
			dab(s, ellipse(cx, cy, 14, 14, 26), GOLD);
			loop(s, ellipse(cx, cy, 14, 14, 26), 1.4);
			loop(s, ellipse(cx, cy, 10, 10, 22), 0.7);
		}
		// 2 to 4: notes, more each time.
		const note = (x: number, y: number, deg: number) => {
			const n = turn(roundRect(x, y, x + 56, y + 30, 2, 3), x + 28, y + 15, deg);
			dab(s, n, NOTE);
			loop(s, n, 1.2);
			const mid = turn(ellipse(x + 28, y + 15, 8, 9, 16), x + 28, y + 15, deg);
			loop(s, mid, 0.8);
			const edge = turn(roundRect(x + 4, y + 4, x + 52, y + 26, 2, 3), x + 28, y + 15, deg);
			loop(s, edge, 0.5);
		};
		note(172, 24, -8);
		for (const [dx, deg] of [[-6, -18], [0, -4], [6, 10]] as const) note(252 + dx, 24, deg);
		for (let k = 4; k >= 0; k--) note(332, 22 + k * 4, 0);
		const band: P[] = [[354, 20], [366, 20], [366, 58], [354, 58]];
		dab(s, band, PINK);
		loop(s, band, 1);
		// 5: a money bag, tied.
		const bag: P[] = [[426, 30], [454, 30], [470, 48], [466, 68], [414, 68], [410, 48]];
		dab(s, bag, SILVER);
		loop(s, bag, 1.5);
		const top: P[] = [[424, 30], [430, 14], [440, 22], [450, 14], [456, 30]];
		dab(s, top, SILVER);
		loop(s, top, 1.3);
		draw(s, [[422, 31], [458, 31]], 1.6);
		dab(s, star(440, 50, 9), YELLOW);
		loop(s, star(440, 50, 9), 1);
		shade(s, [[456, 36], [466, 48], [462, 64], [452, 64]], -0.9, 2);
	});
}

write('resuming-counter', counter());
write('resuming-card', cardFace());
write('resuming-banner', banner());
write('resuming-foil', foil());
write('resuming-pictures', pictures());
write('resuming-coin', coin());
write('resuming-cursor', cursor());
write('resuming-hand', hand());
write('resuming-prizes', prizes());
