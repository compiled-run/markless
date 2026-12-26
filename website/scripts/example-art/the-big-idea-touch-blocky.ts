// A blocky dig-and-build world for The big idea's "runs none of your code" playground: one sheet of block tiles, and the sky above the ground with a sun, clouds, a tree and a miner.
import { dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { box, finish, onAccent } from './computed-chain-kit.ts';
import { pathOf, seeded } from '../../components/figures/ink/ink.ts';

// Every fill keeps its colour in both themes, so every mark is dark ink.
function art(seed: number, view: string, body: (s: Sheet) => void): string {
	const s = sheet(seed);
	const marks = onAccent(s, () => body(s));
	return finish(s, view, [], marks);
}

const T = 32;
export const TILES = ['grass', 'dirt', 'stone', 'coal', 'gold', 'diamond', 'planks', 'hole'] as const;
const DIRT = '#b98a5e';
const STONE = '#bdb9b0';

const square = (x: number, y: number, size: number): P[] => box(x, y, x + size, y + size);

// A flat fill that stays inside its shape, so no tile bleeds into its neighbour on the sheet.
const fill = (s: Sheet, poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(poly, true)}"/>`);

function specks(s: Sheet, x0: number, seed: number, count: number, y0 = 2, y1 = T - 2) {
	const rnd = seeded(seed);
	for (let i = 0; i < count; i++) {
		const [x, y] = [x0 + 3 + rnd() * (T - 6), y0 + rnd() * (y1 - y0)];
		draw(s, [[x, y], [x + 1.6 + rnd() * 1.4, y + (rnd() - 0.5)]], 0.9);
	}
}

function cracks(s: Sheet, x0: number, seed: number) {
	const rnd = seeded(seed);
	for (let i = 0; i < 3; i++) {
		const [x, y] = [x0 + 5 + rnd() * 20, 5 + rnd() * 20];
		draw(s, [[x, y], [x + 3 + rnd() * 3, y + 1 + rnd() * 2], [x + 5 + rnd() * 3, y + 4 + rnd() * 2]], 0.8);
	}
}

function ore(s: Sheet, x0: number, colour: string, seed: number) {
	const rnd = seeded(seed);
	for (const [cx, cy] of [[8, 9], [21, 7], [14, 19], [24, 22], [7, 24]] as P[]) {
		const size = 4.5 + rnd() * 2;
		const nugget = square(x0 + cx - size / 2, cy - size / 2, size);
		dab(s, nugget, colour);
		loop(s, nugget, 1);
	}
}

function tile(s: Sheet, kind: (typeof TILES)[number], i: number) {
	const x0 = i * T;
	const whole = square(x0 + 1.2, 1.2, T - 2.4);
	if (kind === 'grass') {
		fill(s, whole, DIRT);
		const turf: P[] = [[x0, 0], [x0 + T, 0], [x0 + T, 9], ...[28, 24, 20, 16, 12, 8, 4].flatMap((dx, k): P[] => [[x0 + dx + 2, k % 2 ? 12 : 8], [x0 + dx, k % 2 ? 8 : 12]]), [x0, 10]];
		fill(s, turf, '#8fc07a');
		draw(s, turf.slice(2), 1);
		specks(s, x0, 11 + i, 5, 15);
	}
	if (kind === 'dirt') {
		fill(s, whole, DIRT);
		specks(s, x0, 21, 8);
	}
	if (kind === 'stone' || kind === 'coal' || kind === 'gold' || kind === 'diamond') {
		fill(s, whole, STONE);
		cracks(s, x0, 31 + i);
	}
	if (kind === 'coal') ore(s, x0, '#3b3630', 41);
	if (kind === 'gold') ore(s, x0, '#ffd84d', 51);
	if (kind === 'diamond') ore(s, x0, '#7fd8e6', 61);
	if (kind === 'planks') {
		fill(s, whole, '#dcae72');
		for (const y of [8, 16, 24]) draw(s, [[x0 + 1, y], [x0 + T - 1, y + 0.3]], 1);
		for (const [x, y] of [[10, 4], [24, 12], [6, 20], [18, 28]] as P[]) draw(s, [[x0 + x, y - 4], [x0 + x, y + 3.6]], 0.8);
		for (const [x, y] of [[4, 4], [28, 20]] as P[]) dot(s, x0 + x, y, 0.8);
	}
	if (kind === 'hole') {
		fill(s, whole, '#6e5644');
		shade(s, whole, -0.8, 2.2);
	}
	loop(s, whole, 1.3);
}

function tiles(s: Sheet) {
	TILES.forEach((kind, i) => tile(s, kind, i));
}

// The sky, 256 x 96, the width of eight blocks and the height of three: the ground's top is its bottom edge.
function sky(s: Sheet) {
	dab(s, box(-4, -4, 260, 98), '#bfe1f5');
	const sun = square(142, 8, 20);
	dab(s, sun, '#ffd84d');
	loop(s, sun, 1.4);
	for (const [x, y, w] of [[66, 32, 40], [76, 24, 18], [110, 30, 24], [116, 23, 12]] as const) {
		const puff = box(x, y, x + w, y + 9);
		dab(s, puff, '#fbf8f1');
		loop(s, puff, 1);
	}
	// The tree: a trunk two blocks tall under a crown of leaf blocks.
	const trunk = box(196, 50, 212, 96);
	dab(s, trunk, '#9b7350');
	loop(s, trunk, 1.5);
	for (const y of [62, 78]) draw(s, [[200, y], [205, y + 5]], 0.8);
	for (const [x, y] of [[172, 26], [188, 26], [204, 26], [220, 26], [180, 10], [196, 10], [212, 10], [188, -6], [204, -6]] as P[]) {
		const leaf = square(x, y + 6, 16);
		dab(s, leaf, '#7fb36c');
		loop(s, leaf, 1.1);
		draw(s, [[x + 4, y + 12], [x + 7, y + 12]], 0.8);
	}
	// The miner: boxy, a helmet with a lamp, a pickaxe on the shoulder, feet on the grass.
	const legs = box(34, 78, 50, 96);
	const body = box(32, 58, 52, 79);
	const head = box(34, 40, 50, 58);
	dab(s, legs, '#6f87b8');
	dab(s, body, '#e07a6a');
	dab(s, head, '#f0c8a0');
	const helmet: P[] = [[32, 44], [33, 36], [42, 33], [51, 36], [52, 44]];
	dab(s, helmet, '#ffd84d');
	loop(s, legs, 1.4);
	draw(s, [[42, 80], [42, 96]], 1);
	loop(s, body, 1.5);
	loop(s, head, 1.5);
	loop(s, helmet, 1.4);
	dab(s, box(40, 36, 45, 41), '#fbf8f1');
	loop(s, box(40, 36, 45, 41), 0.9);
	for (const x of [38, 45]) dab(s, square(x, 47, 2.6), '#2d2a24');
	draw(s, [[39, 53], [45, 53]], 0.9);
	draw(s, [[52, 62], [58, 70]], 1.5);
	draw(s, [[48, 74], [64, 46]], 1.8);
	const pick: P[] = [[54, 46], [60, 40], [66, 40], [74, 46], [66, 44], [60, 44]];
	dab(s, pick, '#9aa0a6');
	loop(s, pick, 1.3);
	shade(s, box(26, 92, 60, 96), 0, 1.2);
}

write('blocky-tiles', art(8101, `0 0 ${T * TILES.length} ${T}`, tiles));
write('blocky-sky', art(8131, '0 0 256 96', sky));
