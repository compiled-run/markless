// The flower pot for the Conditionals "@switch" variants: a potting bench, what each seed grows, and the packets and the pebble you plant from.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 170, the bench top at y 150; the pot's soil is at (120, 112) and plants grow up from there.
const VIEW = '0 0 240 170';
const BENCH = 150;
const SOIL = 112;
const CLAY = '#e8a87c';
const ORANGE = '#f4b46c';
const SEEDS = '#b07a4a';
const STONE = '#cfc8bb';
const EARTH = '#8a6a52';

const petals = (cx: number, cy: number, inner: number, outer: number, n: number): P[] =>
	Array.from({ length: n * 2 }, (_, i): P => {
		const a = (i / (n * 2)) * Math.PI * 2;
		const r = i % 2 ? inner : outer;
		return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
	});

function bench(): string {
	const s = sheet(7501);
	// The bench top and its front edge.
	loop(s, [[0, BENCH], [240, BENCH], [240, 158], [0, 158]], 1.6);
	shade(s, box(0, 159, 240, 170), 0.6, 4);
	for (const x of [24, 216]) draw(s, [[x, 158], [x, 170]], 1.4);

	// The window behind: four panes, a hill and the sun.
	const sun = ellipse(212, 32, 8, 8, 18);
	dab(s, sun, YELLOW);
	let marks = onAccent(s, () => loop(s, sun, 1.2));
	loop(s, [[150, 14], [230, 14], [230, 96], [150, 96]], 1.6);
	draw(s, [[190, 14], [190, 96]], 1.2);
	draw(s, [[150, 55], [230, 55]], 1.2);
	draw(s, [[151, 84], [172, 74], [196, 80], [229, 70]], 1);
	loop(s, [[146, 96], [234, 96], [234, 101], [146, 101]], 1.2);

	// A shelf on the left with two small pots.
	draw(s, [[6, 60], [76, 60]], 1.6);
	for (const x of [14, 66]) draw(s, [[x, 60], [x - 4, 68]], 1.1);
	for (const [x, w] of [[22, 9], [50, 11]] as const) {
		const small: P[] = [[x - w, 46], [x + w, 46], [x + w - 3, 60], [x - w + 3, 60]];
		dab(s, small, CLAY);
		marks += onAccent(s, () => loop(s, small, 1.1));
		draw(s, [[x, 46], [x - 2, 36], [x - 8, 32]], 1);
		draw(s, [[x, 44], [x + 4, 34], [x + 9, 32]], 1);
	}

	// A watering can on the bench, right.
	const can: P[] = [[176, 122], [204, 122], [206, BENCH - 1], [174, BENCH - 1]];
	dab(s, can, BLUE);
	marks += onAccent(s, () => {
		loop(s, can, 1.4);
		shade(s, [[194, 124], [204, 124], [205, BENCH - 2], [194, BENCH - 2]], -0.9, 2.2);
	});
	draw(s, [[176, 132], [160, 118], [154, 116]], 1.4);
	draw(s, [[176, 138], [162, 122]], 1.2);
	draw(s, [...arc(190, 120, 12, 9, 180, 360, 10)], 1.4);

	// The big pot, soil at its mouth.
	const pot: P[] = [[96, 120], [144, 120], [138, BENCH - 1], [102, BENCH - 1]];
	const rim: P[] = [[90, SOIL - 2], [150, SOIL - 2], [150, 121], [90, 121]];
	const soil = ellipse(120, SOIL + 1, 27, 3.6, 20);
	dab(s, pot, CLAY);
	dab(s, rim, CLAY);
	dab(s, soil, EARTH);
	marks += onAccent(s, () => {
		loop(s, pot, 1.7);
		loop(s, rim, 1.7);
		loop(s, soil, 1);
		shade(s, [[128, 122], [142, 122], [137, BENCH - 2], [126, BENCH - 2]], -0.9, 2.4);
	});
	return finish(s, VIEW, [], marks);
}

// A sunflower taller than the window.
function sunflower(): string {
	const s = sheet(7601);
	const leaves: P[][] = [
		[[120, 92], [100, 84], [92, 92], [106, 98]],
		[[120, 76], [140, 66], [150, 74], [134, 82]],
	];
	const ring = petals(120, 34, 13, 27, 12);
	const disc = ellipse(120, 34, 12, 12, 22);
	for (const leaf of leaves) dab(s, leaf, GREEN);
	dab(s, ring, YELLOW);
	dab(s, disc, SEEDS);
	const marks = onAccent(s, () => {
		for (const leaf of leaves) loop(s, leaf, 1.2);
		loop(s, ring, 1.3);
		loop(s, disc, 1.3);
		for (const [x, y] of [[116, 30], [122, 28], [126, 34], [118, 38], [113, 35], [123, 40]] as P[]) dot(s, x, y, 1);
	});
	draw(s, [[119, SOIL - 2], [121, 80], [119, 46]], 1.8);
	draw(s, [[122, SOIL - 2], [124, 80], [122, 46]], 1.4);
	return finish(s, VIEW, [], marks);
}

// A cactus with two arms and a pink flower.
function cactus(): string {
	const s = sheet(7701);
	const trunk: P[] = [[110, SOIL - 1], [110, 50], ...arc(120, 50, 10, 10, 180, 360, 10), [130, SOIL - 1]];
	const left: P[] = [[110, 92], [98, 92], ...arc(94, 70, 6, 6, 90, 180, 4), [88, 70], ...arc(94, 70, 6, 8, 180, 360, 6), [100, 70], [100, 84], [110, 84]];
	const right: P[] = [[130, 82], [142, 82], [146, 78], [146, 58], ...arc(140, 58, 6, 8, 0, -180, 6), [134, 58], [134, 74], [130, 74]];
	const flower = petals(120, 40, 3.6, 8, 6);
	for (const part of [left, right, trunk]) dab(s, part, GREEN);
	dab(s, flower, PINK);
	const marks = onAccent(s, () => {
		for (const part of [left, right, trunk]) loop(s, part, 1.6);
		for (const x of [115, 125]) draw(s, [[x, 54], [x, SOIL - 3]], 0.8);
		for (const [x, y] of [[110, 64], [130, 70], [110, 100], [130, 96], [94, 78], [146, 66]] as P[]) {
			draw(s, [[x - 3, y], [x + 3, y]], 0.8);
			draw(s, [[x, y - 3], [x, y + 3]], 0.8);
		}
		loop(s, flower, 1.1);
		dot(s, 120, 40, 1.4);
	});
	return finish(s, VIEW, [], marks);
}

// A pumpkin far too big for the pot, which has cracked.
function pumpkin(): string {
	const s = sheet(7801);
	const body = ellipse(120, 82, 50, 32, 36);
	const leaf: P[] = [[128, 50], [146, 38], [160, 44], [150, 56]];
	dab(s, body, ORANGE);
	dab(s, leaf, GREEN);
	const marks = onAccent(s, () => {
		loop(s, body, 1.8);
		for (const rx of [16, 34]) {
			draw(s, arc(120, 82, rx, 30, -80, 80, 10), 1.1);
			draw(s, arc(120, 82, rx, 30, 100, 260, 10), 1.1);
		}
		shade(s, arc(120, 82, 46, 28, 20, 110, 10).concat([[130, 82]]), -0.9, 2.6);
		loop(s, leaf, 1.2);
	});
	loop(s, [[116, 52], [124, 52], [126, 38], [118, 36]], 1.4);
	draw(s, [[126, 46], [136, 40], [134, 32], [128, 34]], 1.1);
	for (const [x, dir] of [[100, 1], [140, -1]] as P[]) draw(s, [[x, 112], [x + dir * 3, 118], [x - dir * 1, 124], [x + dir * 4, 134]], 1.3);
	return finish(s, VIEW, [body], marks);
}

/** A seed packet, 40 x 48, with the plant it grows drawn on its front; `art` returns marks on its pastel. */
function packet(seed: number, art: (s: Sheet) => string): string {
	const s = sheet(seed);
	const paper = roundRect(5, 4, 35, 46, 2);
	loop(s, paper, 1.5);
	draw(s, [[5, 11], [35, 11]], 0.9);
	for (let x = 8; x < 34; x += 4) draw(s, [[x, 4], [x + 2, 8]], 0.6);
	return finish(s, '0 0 40 48', [paper], art(s));
}

function sunflowerPacket(s: Sheet): string {
	const ring = petals(20, 26, 4.4, 9, 9);
	dab(s, ring, YELLOW);
	dab(s, ellipse(20, 26, 4, 4, 12), SEEDS);
	draw(s, [[20, 35], [20, 44]], 1.2);
	return onAccent(s, () => {
		loop(s, ring, 1);
		loop(s, ellipse(20, 26, 4, 4, 12), 1);
	});
}

function cactusPacket(s: Sheet): string {
	const shape: P[] = [[16, 44], [16, 22], ...arc(20, 22, 4, 4, 180, 360, 6), [24, 30], [29, 30], [29, 22], [31, 22], [31, 33], [24, 33], [24, 44]];
	dab(s, shape, GREEN);
	return onAccent(s, () => loop(s, shape, 1.1));
}

function pumpkinPacket(s: Sheet): string {
	const body = ellipse(20, 32, 12, 9, 18);
	dab(s, body, ORANGE);
	return onAccent(s, () => {
		loop(s, body, 1.1);
		draw(s, arc(20, 32, 5, 8, -80, 80, 6), 0.8);
		draw(s, arc(20, 32, 5, 8, 100, 260, 6), 0.8);
		draw(s, [[20, 23], [21, 18]], 1.2);
	});
}

function stoneIcon(): string {
	const s = sheet(7991);
	const stone: P[] = [[8, 34], [12, 24], [24, 20], [34, 26], [34, 36], [22, 40], [10, 39]];
	dab(s, stone, STONE);
	return finish(s, '0 0 40 48', [], onAccent(s, () => {
		loop(s, stone, 1.4);
		shade(s, [[22, 22], [33, 27], [33, 35], [22, 38]], -0.9, 1.8);
	}));
}

write('sw-pot-bench', bench());
write('sw-pot-sunflower', sunflower());
write('sw-pot-cactus', cactus());
write('sw-pot-pumpkin', pumpkin());
write('sw-pot-sunflower-seeds', packet(7951, sunflowerPacket));
write('sw-pot-cactus-seeds', packet(7961, cactusPacket));
write('sw-pot-pumpkin-seeds', packet(7971, pumpkinPacket));
write('sw-pot-stone', stoneIcon());
