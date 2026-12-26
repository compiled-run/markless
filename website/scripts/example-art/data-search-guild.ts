// The guild's hero board for the Page data "search in the address" round: the hall wall behind the board (160 x 200), twelve hero cards in one sheet (40 x 52 each: four knights, mages, rogues and rangers in turn), and a friend's phone (70 x 130).
// Run from website/: node --experimental-strip-types scripts/example-art/data-search-guild.ts
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Guy, Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { seeded } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, frames, part, person } from './shared-kit.ts';

const WOOD = '#c99a6a';
const PARCHMENT = '#f3e6c4';
const LILAC = '#c9b6e4';
const RED = '#e9a08f';
const FLAME = '#ffb347';
const ROLE_COLOUR = [BLUE, LILAC, RED, GREEN];

// Each hero: the face from guy(), and what their class wears on top.
const FACES: Guy[] = [
	{ seed: 501, bust: true, hair: 'flat', mouth: 'flat', beard: 'full', top: 'crew' },
	{ seed: 502, bust: true, hair: 'long', eyes: 'wide', mouth: 'smirk', top: 'robe' },
	{ seed: 503, bust: true, hair: 'messy', mouth: 'smirk', top: 'hoodie' },
	{ seed: 504, bust: true, hair: 'long', ears: 'pointy', mouth: 'smile', top: 'tee' },
	{ seed: 505, bust: true, hair: 'curly', mouth: 'grin', top: 'crew' },
	{ seed: 506, bust: true, hair: 'bald', beard: 'long', eyes: 'lids', grey: true, top: 'robe' },
	{ seed: 507, bust: true, hair: 'quiff', eyes: 'lids', mouth: 'flat', top: 'hoodie' },
	{ seed: 508, bust: true, hair: 'sides', ears: 'pointy', mouth: 'smile', top: 'tee', glasses: true },
	{ seed: 509, bust: true, hair: 'long', mouth: 'flat', top: 'crew' },
	{ seed: 510, bust: true, hair: 'wisps', eyes: 'big', mouth: 'wobble', top: 'robe' },
	{ seed: 511, bust: true, hair: 'long', mouth: 'grin', top: 'hoodie' },
	{ seed: 512, bust: true, hair: 'messy', ears: 'pointy', mouth: 'smirk', top: 'tee', beard: 'full' },
];

// A point of guy()'s 120 x 120 face, as placed by person() into a bust box at (x, y), `size` wide.
const place = (x: number, y: number, size: number) => (px: number, py: number): P => [x + ((px - 18) * size) / 84, y + ((py - 8) * size) / 84];

// A knight's helm over the hair.
function helm(s: Sheet, x: number, y: number, size: number) {
	const at = place(x, y, size);
	const dome: P[] = [...arc(60, 44, 27, 30, 180, 360, 16).map(([px, py]) => at(px, py)), at(87, 58), at(80, 58), at(80, 40), at(40, 40), at(40, 58), at(33, 58)];
	dab(s, dome, '#cfd6de');
	loop(s, dome, 1.2);
	draw(s, [at(60, 14), at(60, 40)], 0.8);
	draw(s, [at(34, 34), at(86, 34)], 0.9);
	const plume: P[] = [at(60, 14), at(52, 10), at(56, 9), at(70, 9), at(66, 14)];
	dab(s, plume, RED);
	loop(s, plume, 0.8);
}

// A rogue's mask across the eyes.
function mask(s: Sheet, x: number, y: number, size: number) {
	const at = place(x, y, size);
	const band: P[] = [at(36, 40), at(84, 40), at(82, 52), at(38, 52)];
	dab(s, band, '#5b5566');
	loop(s, band, 0.9);
	for (const side of [-1, 1]) {
		const [ex, ey] = at(60 + side * 9, 46);
		loop(s, ellipse(ex, ey, 1.4, 1.1, 10), 0.6);
	}
	draw(s, [at(84, 44), at(94, 40), at(92, 50)], 0.8);
}

// A mage's tall hat.
function hat(s: Sheet, x: number, y: number, size: number) {
	const at = place(x, y, size);
	const cone: P[] = [at(36, 28), at(52, 4), at(62, -14), at(76, -20), at(68, -6), at(82, 28)];
	dab(s, cone, LILAC);
	loop(s, cone, 1.1);
	const brim: P[] = [at(24, 30), at(96, 30), at(92, 35), at(28, 35)];
	dab(s, brim, LILAC);
	loop(s, brim, 1);
	dot(s, ...at(58, 12), 0.8);
	dot(s, ...at(66, 0), 0.6);
}

// A ranger's leaf on a cord, and a bow over the shoulder.
function ranger(s: Sheet, x: number, y: number, size: number) {
	const at = place(x, y, size);
	const hood: P[] = [at(28, 70), at(26, 40), at(36, 18), at(60, 10), at(84, 18), at(94, 40), at(92, 70), at(84, 66), at(84, 40), at(60, 26), at(36, 40), at(36, 66)];
	dab(s, hood, GREEN);
	loop(s, hood, 1);
	const leaf: P[] = [at(60, 84), at(66, 88), at(60, 92), at(54, 88)];
	dab(s, leaf, YELLOW);
	loop(s, leaf, 0.7);
}

const cards = frames(
	33101,
	40,
	52,
	12,
	(s, x, i) => {
		let out = '';
		const role = i % 4;
		out += part(s, () => {
			const card = roundRect(x + 2, 3, x + 38, 50, 2.5);
			dab(s, card, PARCHMENT);
			loop(s, card, 1.1);
			const band = box(x + 2.6, 40, x + 37.4, 49.4);
			dab(s, band, ROLE_COLOUR[role]!);
			draw(s, [[x + 2.6, 40], [x + 37.4, 40.2]], 0.8);
		});
		const [fx, fy, size] = [x + 4, 9, 32];
		if (role === 3) out += part(s, () => ranger(s, fx, fy, size));
		out += person(FACES[i]!, fx, fy, size);
		out += part(s, () => {
			if (role === 0) helm(s, fx, fy, size);
			if (role === 1) hat(s, fx, fy, size);
			if (role === 2) mask(s, fx, fy, size);
			dab(s, ellipse(x + 20, 4.5, 2.2, 2.2, 10), RED);
			loop(s, ellipse(x + 20, 4.5, 2.2, 2.2, 10), 0.8);
		});
		return out;
	},
);

const hall = sheet(33201);
let marks = '';
const W = 160;
const H = 200;
// Planks behind the board.
draw(hall, [[0, 7], [W, 7.4]], 0.6);
for (const x of [30, 76, 130]) draw(hall, [[x, 0], [x + 0.3, 7]], 0.5);
for (const x of [12, 54, 104, 150]) draw(hall, [[x, 7.4], [x + 0.3, 14]], 0.5);
for (const side of [box(0, 0, 4, H), box(W - 4, 0, W, H), box(0, 0, W, 14)]) shade(hall, side, -0.6, 3);
// The cork board.
marks += part(hall, () => {
	const board = roundRect(4, 14, W - 4, H - 4, 3);
	for (const strip of [box(4, 14, W - 4, 18), box(4, H - 8, W - 4, H - 4), box(4, 14, 8, H - 4), box(W - 8, 14, W - 4, H - 4)]) dab(hall, strip, WOOD);
	loop(hall, board, 1.6);
});
loop(hall, roundRect(8, 18, W - 8, H - 8, 2), 0.9);
const speck = seeded(33401);
for (let k = 0; k < 120; k++) dot(hall, 12 + speck() * (W - 24), 22 + speck() * (H - 34), 0.35);
// The banner over the board, and two lanterns.
marks += part(hall, () => {
	const banner: P[] = [[42, 2], [118, 2], [114, 9], [118, 16], [42, 16], [46, 9]];
	dab(hall, banner, YELLOW);
	loop(hall, banner, 1.1);
	for (const [lx] of [[14], [146]] as const) {
		draw(hall, [[lx, 0], [lx, 3]], 0.8);
		const lamp = roundRect(lx - 4, 3, lx + 4, 12, 1.5);
		dab(hall, lamp, FLAME);
		loop(hall, lamp, 1);
		draw(hall, [[lx - 4, 7.5], [lx + 4, 7.5]], 0.5);
	}
});

const phone = sheet(33301);
const handset = roundRect(3, 3, 67, 127, 9);
dab(phone, handset, '#3b3a44');
loop(phone, handset, 1.8);
loop(phone, roundRect(6, 12, 64, 120, 4), 1);
loop(phone, roundRect(28, 6, 42, 8.5, 1.2), 0.8);
loop(phone, roundRect(29, 122, 41, 124.5, 1.2), 0.8);

write('data-search-hall', finish(hall, `0 0 ${W} ${H}`, [], marks));
write('data-search-heroes', cards);
write('data-search-phone', finish(phone, '0 0 70 130', []));
