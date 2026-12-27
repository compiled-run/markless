// The basket badge, for the Shared page: three houseplants in three pots, the shop basket in the navbar and the shop's leaf.
import { YELLOW, dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, finish, onAccent } from './computed-chain-kit.ts';

const CREAM = '#fbf6ea';
const TERRA = '#e39a74';
const LEAF = '#7fb86a';
const WICKER = '#d9a86c';
const POTS = [TERRA, CREAM, GREEN];

const solid = (s: Sheet, poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(poly, true)}"/>`);
const turn = (poly: P[], [ox, oy]: P, deg: number): P[] => {
	const a = (deg * Math.PI) / 180;
	return poly.map(([x, y]) => [ox + (x - ox) * Math.cos(a) - (y - oy) * Math.sin(a), oy + (x - ox) * Math.sin(a) + (y - oy) * Math.cos(a)]);
};

// A pot, 100 x 100 frame: rim from y 62 to 70, body tapering to the foot at y 96.
function pot(s: Sheet, colour: string, marks: string[]) {
	const rim = roundRect(27, 62, 73, 70, 2);
	const body: P[] = [[30, 70], [70, 70], [65, 96], [35, 96]];
	solid(s, body, colour);
	solid(s, rim, colour);
	marks.push(onAccent(s, () => {
		loop(s, body, 1.4);
		loop(s, rim, 1.3);
		shade(s, [[58, 71], [69, 71], [64.5, 95], [56, 95]], -0.9, 2.4);
	}));
}

// A leaf grown from its stalk end along `deg` (0 points up), `long` from base to tip, with `notches` slits cut in from each side.
function blade(base: P, long: number, wide: number, deg: number, notches: number[]): P[] {
	const side = (dir: number): P[] => {
		const out: P[] = [];
		for (let i = 1; i < 20; i++) {
			const t = i / 20;
			const x = dir * wide * Math.sin(Math.PI * t ** 0.8) * 0.5;
			out.push([x, -long * t]);
			for (const k of notches)
				if (Math.abs(t - k) < 0.025) out.push([x * 0.3, -long * (t + 0.05)], [x, -long * (t + 0.03)]);
		}
		return out;
	};
	const raw: P[] = [[0, -long * 0.08], ...side(1), [0, -long], ...side(-1).reverse()];
	return turn(raw.map(([x, y]) => [base[0] + x, base[1] + y]), base, deg);
}

function monstera(s: Sheet, marks: string[]) {
	const leaves: [P, number, number][] = [[[36, 48], 34, -60], [[64, 46], 34, 60], [[50, 42], 38, 0]];
	for (const [[x, y]] of leaves) draw(s, [[50, 64], [(50 + x) / 2, 56], [x, y]], 1.1);
	for (const [base, long, deg] of leaves) {
		const leaf = blade(base, long, long * 0.95, deg, [0.3, 0.5, 0.7]);
		solid(s, leaf, LEAF);
		marks.push(onAccent(s, () => {
			loop(s, leaf, 1.2);
			draw(s, turn([[base[0], base[1] - 2], [base[0], base[1] - long * 0.92]], base, deg), 0.8);
			for (const k of [0.38, 0.6]) loop(s, turn(ellipse(base[0] + 5, base[1] - long * k, 1.4, 2.4, 10), base, deg), 0.7);
		}));
	}
}

// Snake plant: upright swords with a yellow edge and bands across.
function snakePlant(s: Sheet, marks: string[]) {
	const blades: [number, number, number][] = [[38, 26, -8], [46, 10, -3], [54, 16, 4], [62, 30, 10], [50, 34, 0]];
	for (const [x, top, lean] of blades) {
		const edge: P[] = [[x - 6, 64], [x + 6, 64], [x + 3 + lean * 0.4, top + 8], [x + lean * 0.5, top], [x - 3 + lean * 0.4, top + 8]];
		const inner: P[] = [[x - 4, 64], [x + 4, 64], [x + 1.6 + lean * 0.4, top + 10], [x + lean * 0.5, top + 4], [x - 1.6 + lean * 0.4, top + 10]];
		solid(s, edge, YELLOW);
		solid(s, inner, LEAF);
		marks.push(onAccent(s, () => {
			loop(s, edge, 1.2);
			for (let y = top + 14; y < 62; y += 6) {
				const t = (64 - y) / (64 - top);
				const half = 4 - t * 2.5;
				const mid = x + lean * 0.4 * t;
				draw(s, [[mid - half, y], [mid, y - 1.5], [mid + half, y]], 0.6);
			}
		}));
	}
}

// Pothos: golden heart leaves on vines that trail over the rim and down the pot.
function heart(s: Sheet, base: P, size: number, deg: number, marks: string[]) {
	const leaf = blade(base, size, size * 0.9, deg, []);
	solid(s, leaf, LEAF);
	dab(s, turn(ellipse(base[0] + size * 0.15, base[1] - size * 0.55, size * 0.16, size * 0.22, 10), base, deg), YELLOW);
	marks.push(onAccent(s, () => {
		loop(s, leaf, 1);
		draw(s, turn([[base[0], base[1] - 1], [base[0], base[1] - size * 0.85]], base, deg), 0.6);
	}));
}

function pothos(s: Sheet, marks: string[]) {
	const vines: P[][] = [
		[[34, 64], [24, 70], [19, 82], [20, 98]],
		[[66, 64], [77, 70], [82, 84], [80, 98]],
	];
	for (const vine of vines) draw(s, vine, 1.1);
	const top: [number, number, number][] = [[50, 60, 0], [37, 62, -48], [63, 62, 48]];
	for (const [x, y, deg] of top) heart(s, [x, y], 22, deg, marks);
	const hanging: [number, number, number][] = [[23, 72, -140], [19, 86, -110], [78, 74, 140], [82, 88, 110]];
	for (const [x, y, deg] of hanging) heart(s, [x, y], 12, deg, marks);
}

const PLANTS = [monstera, snakePlant, pothos];

// Rows are plants, columns are pots: a sheet picked by --plant and --pot.
function plants(): string {
	const s = sheet(8101);
	const marks: string[] = [];
	PLANTS.forEach((grow, row) =>
		POTS.forEach((colour, col) => {
			const inner = sheet(8101 + row * 10 + col);
			const own: string[] = [];
			pot(inner, colour, own);
			grow(inner, own);
			const g = `<g transform="translate(${col * 100} ${row * 100})">${inner.wash}<path class="h" d="${inner.hatch}"/><path class="i" d="${inner.ink}"/>${own.join('')}</g>`;
			marks.push(g);
		}),
	);
	return finish(s, '0 0 300 300', [], marks.join(''));
}

// The shop basket, in two layers so pots sit inside it: the handle and back rim, then the front.
function basketBack(): string {
	const s = sheet(8201);
	const rim: P[] = [[6, 22], [54, 22], [52, 26], [8, 26]];
	solid(s, rim, WICKER);
	for (const side of [-1, 1]) draw(s, [[30 + side * 18, 23], [30 + side * 14, 8], [30 + side * 4, 4]], 1.4);
	draw(s, [[26, 4], [34, 4]], 1.4);
	const marks = onAccent(s, () => loop(s, rim, 1.2));
	return finish(s, '0 0 60 48', [], marks);
}

function basketFront(): string {
	const s = sheet(8301);
	const body: P[] = [[4, 26], [56, 26], [50, 46], [10, 46]];
	solid(s, body, WICKER);
	const marks = onAccent(s, () => {
		loop(s, body, 1.5);
		for (const x of [14, 22, 30, 38, 46]) draw(s, [[x + (x - 30) * 0.08, 29], [x, 43]], 0.8);
		draw(s, [[7, 34], [53, 34]], 0.7);
		shade(s, [[40, 27], [55, 27], [50, 45], [42, 45]], -0.9, 2.6);
	});
	return finish(s, '0 0 60 48', [], marks);
}

function leaf(): string {
	const s = sheet(8401);
	const blade: P[] = [[6, 26], [10, 12], [22, 4], [26, 6], [22, 18], [10, 26]];
	dab(s, blade, LEAF);
	const marks = onAccent(s, () => {
		loop(s, blade, 1.3);
		draw(s, [[4, 29], [12, 20], [24, 6]], 0.9);
		for (const [x, y] of [[12, 18], [16, 13], [20, 9]] as P[]) draw(s, [[x, y], [x - 4, y - 2]], 0.6);
	});
	return finish(s, '0 0 30 30', [], marks);
}

write('sh-shop-plants', plants());
write('sh-shop-basket-back', basketBack());
write('sh-shop-basket-front', basketFront());
write('sh-shop-leaf', leaf());
