// The Deploying "ready files" figure: a game store's front-page shelf, a player's library shelf, three players and a prerender sticker.
// The scene shares one 720 x 460 frame; games, players, pad and sticker are their own small drawings. Run from website/: node --experimental-strip-types scripts/example-art/deploying-ready-store.ts
import { arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, part } from './shared-kit.ts';
import { BARK, GHOST, LILAC, MINT, SAND, YELLOW, capsule, fill } from './shared-god-kit.ts';

const VIEW = '0 0 720 460';
const PINKISH = '#f4c9d6';
const PEACH = '#f4b98a';
const BRACKET = '#b08a5c';
const PALE_YELLOW = '#ffe9a6';
const FLOOR = 448;
const WALL = '#72b3a8';
const WAINSCOT = '#5d9c92';
const WOOD = '#d9b382';
const SHADOW = 'rgba(45,42,36,.28)';
// A game box is 60 x 86; its drawing has 4 units of room round it for the shadow.
const GW = 60;
const GH = 86;

export type Game = 'moth' | 'goat' | 'tide' | 'noodle' | 'cactus';

const wave = (x0: number, x1: number, y: number, h: number, len: number): P[] =>
	Array.from({ length: Math.ceil((x1 - x0) / 2) + 1 }, (_, i) => {
		const x = Math.min(x1, x0 + i * 2);
		return [x, y + Math.sin(((x - x0) / len) * Math.PI * 2) * h] as P;
	});

/** One boxed game standing with its top-left at (x, y): spine, title band and its own cover art. */
function game(s: Sheet, x: number, y: number, kind: Game): string {
	return part(s, () => {
		const bg = { moth: BLUE, goat: SAND, tide: MINT, noodle: LILAC, cactus: PEACH }[kind];
		const body = roundRect(x, y, x + GW, y + GH, 2.5);
		fill(s, body, bg);
		fill(s, box(x + 1, y + 1, x + 6, y + GH - 1), 'rgba(0,0,0,.12)');
		const band = box(x + 9, y + 5, x + GW - 4, y + 15);
		fill(s, band, GHOST);
		loop(s, band, 0.6);
		draw(s, wave(x + 13, x + GW - 12, y + 10, 0.8, 7), 0.9);
		const cx = x + 33;
		if (kind === 'moth') {
			fill(s, ellipse(cx, y + 54, 17, 17, 28), '#fff1b8');
			draw(s, arc(cx, y + 36, 5, 5, 180, 360, 8), 0.9);
			const lamp = roundRect(cx - 9, y + 40, cx + 9, y + 66, 3);
			fill(s, lamp, YELLOW);
			loop(s, lamp, 1);
			draw(s, [[cx - 9, y + 46], [cx + 9, y + 46]], 0.7);
			draw(s, [[cx - 9, y + 60], [cx + 9, y + 60]], 0.7);
			draw(s, [[cx, y + 46], [cx, y + 60]], 0.6);
			fill(s, box(cx - 11, y + 66, cx + 11, y + 70), BARK);
			loop(s, box(cx - 11, y + 66, cx + 11, y + 70), 0.7);
			const mx = cx + 14;
			const my = y + 28;
			for (const side of [-1, 1]) {
				const wing: P[] = [[mx, my], [mx + side * 11, my - 7], [mx + side * 13, my + 2], [mx + side * 3, my + 3]];
				fill(s, wing, GHOST);
				loop(s, wing, 0.6);
				draw(s, [[mx + side * 4, my - 1], [mx + side * 9, my - 2]], 0.4);
			}
			fill(s, ellipse(mx, my + 1, 1.6, 4.5, 10), '#8a6a4a');
			draw(s, [[mx - 1, my - 3], [mx - 4, my - 8]], 0.5);
			draw(s, [[mx + 1, my - 3], [mx + 4, my - 8]], 0.5);
			for (const [sx, sy] of [[x + 14, y + 24], [x + 20, y + 76], [x + 50, y + 74], [x + 13, y + 52]] as P[]) dot(s, sx, sy, 0.9);
		}
		if (kind === 'goat') {
			for (const [dx, dy, r] of [[-16, 74, 7], [-6, 77, 6], [14, 76, 7], [22, 72, 5]]) {
				fill(s, ellipse(cx + dx, y + dy, r, r * 0.7, 14), '#e2c48a');
				loop(s, arc(cx + dx, y + dy, r, r * 0.7, 180, 360, 8), 0.6);
			}
			for (const side of [-1, 1]) draw(s, [[cx + side * 6, y + 36], [cx + side * 13, y + 26], [cx + side * 20, y + 28], [cx + side * 18, y + 34]], 1.6);
			for (const side of [-1, 1]) {
				const ear: P[] = [[cx + side * 10, y + 42], [cx + side * 22, y + 40], [cx + side * 12, y + 48]];
				fill(s, ear, GHOST);
				loop(s, ear, 0.7);
			}
			const head: P[] = [[cx - 11, y + 38], [cx + 11, y + 38], [cx + 9, y + 60], [cx + 4, y + 68], [cx - 4, y + 68], [cx - 9, y + 60]];
			fill(s, head, GHOST);
			loop(s, head, 1);
			draw(s, [[cx - 12, y + 46], [cx + 12, y + 46]], 1.4);
			for (const side of [-1, 1]) {
				fill(s, ellipse(cx + side * 5.5, y + 46, 5, 4.4, 14), BLUE);
				loop(s, ellipse(cx + side * 5.5, y + 46, 5, 4.4, 14), 0.9);
				dot(s, cx + side * 5, y + 46.5, 1.1);
			}
			dot(s, cx - 2, y + 62, 0.9);
			dot(s, cx + 2, y + 62, 0.9);
			draw(s, [[cx - 3, y + 68], [cx, y + 77], [cx + 3, y + 68]], 0.9);
			shade(s, [[cx + 2, y + 50], [cx + 9, y + 50], [cx + 7, y + 64], [cx + 2, y + 66]], -0.9, 2);
		}
		if (kind === 'tide') {
			const rock: P[] = [[x + 14, y + 74], [x + 22, y + 64], [x + 44, y + 63], [x + 52, y + 74]];
			fill(s, rock, '#b9b2a6');
			loop(s, rock, 0.8);
			const tower: P[] = [[cx - 8, y + 64], [cx - 5, y + 32], [cx + 5, y + 32], [cx + 8, y + 64]];
			fill(s, tower, GHOST);
			for (const band of [[38, 44], [50, 56]]) fill(s, [[cx - 6.6, y + band[1]], [cx - 6, y + band[0]], [cx + 6, y + band[0]], [cx + 6.6, y + band[1]]], RED);
			loop(s, tower, 1);
			const room = box(cx - 5, y + 24, cx + 5, y + 32);
			fill(s, room, YELLOW);
			loop(s, room, 0.8);
			draw(s, [[cx - 7, y + 24], [cx, y + 18], [cx + 7, y + 24]], 1);
			draw(s, [[cx - 7, y + 32], [cx + 7, y + 32]], 1);
			for (const side of [-1, 1]) {
				draw(s, [[cx + side * 7, y + 26], [cx + side * 22, y + 22]], 0.5);
				draw(s, [[cx + side * 7, y + 30], [cx + side * 22, y + 32]], 0.5);
			}
			const sea = [...wave(x + 2, x + GW - 2, y + 74, 2, 12), [x + GW - 2, y + 84], [x + 2, y + 84]] as P[];
			fill(s, sea, BLUE);
			draw(s, wave(x + 2, x + GW - 2, y + 74, 2, 12), 1);
		}
		if (kind === 'noodle') {
			for (const [dx, dy] of [[-18, 30], [16, 74]]) {
				const cloud = [...arc(cx + dx, y + dy, 6, 4, 180, 360, 8), ...arc(cx + dx + 7, y + dy, 5, 5, 200, 360, 8), [cx + dx + 12, y + dy + 3], [cx + dx - 6, y + dy + 3]] as P[];
				fill(s, cloud, GHOST);
				loop(s, cloud, 0.6);
			}
			const spine: P[] = Array.from({ length: 22 }, (_, i) => [x + 10 + i * 2, y + 58 + Math.sin(i / 3) * 9] as P);
			for (let i = 0; i < spine.length - 1; i++) fill(s, capsule(spine[i]!, spine[i + 1]!, 4), YELLOW);
			draw(s, spine.map(([px, py]) => [px, py - 4] as P), 0.8);
			draw(s, spine.map(([px, py]) => [px, py + 4] as P), 0.8);
			const head: P = [x + 52, y + 44];
			fill(s, ellipse(head[0], head[1], 7, 6, 16), YELLOW);
			loop(s, ellipse(head[0], head[1], 7, 6, 16), 0.9);
			dot(s, head[0] + 2, head[1] - 1.5, 1);
			draw(s, [[head[0] - 3, head[1] + 2], [head[0] - 12, head[1] - 4]], 0.5);
			draw(s, [[head[0] - 2, head[1] + 3], [head[0] - 11, head[1] + 6]], 0.5);
			draw(s, [[head[0] - 2, head[1] - 5], [head[0] - 6, head[1] - 12]], 0.7);
			draw(s, [[head[0] + 2, head[1] - 5], [head[0] + 2, head[1] - 13]], 0.7);
		}
		if (kind === 'cactus') {
			for (let k = 0; k < 3; k++) draw(s, [[x + 8, y + 52 + k * 6], [x + 18 - k * 2, y + 52 + k * 6]], 0.6);
			const kart: P[] = [[cx - 18, y + 58], [cx + 20, y + 58], [cx + 22, y + 68], [cx - 20, y + 68]];
			const cactus = [...capsule([cx, y + 58], [cx, y + 30], 6)];
			fill(s, cactus, GREEN);
			loop(s, cactus, 0.9);
			for (const side of [-1, 1]) {
				const armPts = capsule([cx + side * 6, y + 46], [cx + side * 13, y + 46], 2.6).concat(capsule([cx + side * 13, y + 46], [cx + side * 13, y + 36], 2.6));
				fill(s, armPts, GREEN);
				draw(s, [[cx + side * 6, y + 43.4], [cx + side * 10.4, y + 43.4], [cx + side * 10.4, y + 36]], 0.7);
				draw(s, [[cx + side * 6, y + 48.6], [cx + side * 15.6, y + 48.6], [cx + side * 15.6, y + 36]], 0.7);
			}
			dot(s, cx - 2.5, y + 38, 0.9);
			dot(s, cx + 2.5, y + 38, 0.9);
			draw(s, arc(cx, y + 41, 2.4, 1.6, 20, 160, 6), 0.6);
			fill(s, kart, RED);
			loop(s, kart, 1);
			for (const wx of [cx - 13, cx + 14]) {
				fill(s, ellipse(wx, y + 71, 6, 6, 16), '#6b655c');
				loop(s, ellipse(wx, y + 71, 6, 6, 16), 0.9);
				dot(s, wx, y + 71, 1.4);
			}
		}
		loop(s, body, 1.3);
		draw(s, [[x + 6, y + 2], [x + 6, y + GH - 2]], 0.7);
	});
}

/** A wooden wall shelf from x0 to x1: its top at y, a front face 30 deep, a bracket under each end. */
function shelf(s: Sheet, x0: number, x1: number, y: number): string {
	return part(s, () => {
		for (const bx of [x0 + 26, x1 - 26]) {
			const bracket: P[] = [[bx - 4, y + 30], [bx + 4, y + 30], [bx + 4, y + 62], [bx - 4, y + 30]];
			fill(s, bracket, BRACKET);
			loop(s, bracket, 1);
		}
		const top: P[] = [[x0 + 4, y - 6], [x1 - 4, y - 6], [x1, y], [x0, y]];
		fill(s, top, '#dcbf92');
		loop(s, top, 0.9);
		const face = box(x0, y, x1, y + 30);
		fill(s, face, BARK);
		loop(s, face, 1.4);
		for (let k = 0; k < 3; k++) draw(s, wave(x0 + 10 + k * 37, x0 + 70 + k * 61, y + 6 + k * 5, 0.7, 30), 0.5);
		shade(s, box(x0 + 2, y + 23, x1 - 2, y + 29), -0.5, 2.6);
	});
}

/** A paper sign on two strings from a nail, cream with dark ink in both themes. */
function sign(s: Sheet, x0: number, x1: number, y0: number, y1: number): string {
	return part(s, () => {
		const nail: P = [(x0 + x1) / 2, y0 - 24];
		draw(s, [[x0 + 18, y0], nail, [x1 - 18, y0]], 0.8);
		dot(s, nail[0], nail[1], 2.2);
		fill(s, [[x0 + 6, y1], [x1 + 5, y1], [x1 + 5, y0 + 8], [x1, y0 + 8]].map(([px, py]) => [px, py + 4] as P), SHADOW);
		const body = roundRect(x0, y0, x1, y1, 4);
		fill(s, body, GHOST);
		loop(s, body, 1.4);
	});
}

/** A sticker with a peel-curl corner; its text comes from the page. */
function stickerShape(s: Sheet, x0: number, y0: number, colour: string): string {
	return part(s, () => {
		const body: P[] = [[x0, y0 + 3], [x0 + 3, y0], [x0 + 136, y0], [x0 + 136, y0 + 20], [x0 + 128, y0 + 28], [x0 + 3, y0 + 28], [x0, y0 + 25]];
		fill(s, body, colour);
		loop(s, body, 1.2);
		const curl: P[] = [[x0 + 136, y0 + 20], [x0 + 129, y0 + 21], [x0 + 128, y0 + 28]];
		fill(s, curl, GHOST);
		loop(s, curl, 0.8);
	});
}

// The scene, painted edge to edge inside a rounded frame: a teal wall, a wooden floor, both shelves, the signs, the name card, the sticker sheet, the store's three games and its printed sticker.
const FRAME = roundRect(2, 2, 718, 458, 12);
{
	const s = sheet(151201);
	let painted = '';
	painted += part(s, () => {
		fill(s, box(-4, -4, 724, FLOOR), WALL);
		fill(s, box(-4, 352, 724, FLOOR), WAINSCOT);
		draw(s, [[0, 352], [720, 352]], 1.2);
		draw(s, [[0, 358], [720, 358]], 0.5);
		fill(s, box(-4, FLOOR, 724, 464), WOOD);
		draw(s, [[0, FLOOR], [720, FLOOR]], 1.5);
		shade(s, box(0, FLOOR + 2, 720, 460), -0.35, 4.2);
	});
	painted += sign(s, 70, 230, 30, 70);
	painted += sign(s, 500, 660, 30, 70);
	// Name card pinned above the library shelf, and the sticker sheet pinned to the wall with the die-cut gap the sticker leaves.
	painted += part(s, () => {
		const card = roundRect(500, 80, 660, 110, 2);
		fill(s, card, GHOST);
		loop(s, card, 1);
		dot(s, 580, 84, 1.8);
		fill(s, [[291, 178], [439, 178], [439, 138], [435, 138]].map(([px, py]) => [px, py + 3] as P), SHADOW);
		const backing = roundRect(285, 132, 435, 178, 3);
		fill(s, backing, GHOST);
		loop(s, backing, 1.2);
		dot(s, 290, 137, 1.6);
		dot(s, 430, 137, 1.6);
		for (let k = 0; k < 34; k++) {
			const t = k / 34;
			const along = (u: number): P => (u < 0.4 ? [292 + u * 340, 141] : u < 0.5 ? [428, 141 + (u - 0.4) * 280] : u < 0.9 ? [428 - (u - 0.5) * 340, 169] : [292, 169 - (u - 0.9) * 280]);
			draw(s, [along(t), along(t + 0.012)], 0.6);
		}
	});
	painted += shelf(s, 20, 280, 206);
	painted += shelf(s, 436, 712, 206);
	(['moth', 'goat', 'tide'] as Game[]).forEach((kind, i) => {
		painted += game(s, 40 + i * 80, 120, kind);
	});
	painted += stickerShape(s, 82, 207, PALE_YELLOW);
	// Where a sticker would go on the library shelf: a faint dashed outline.
	const along = (u: number): P => (u < 0.42 ? [512 + u * 323.8, 207] : u < 0.5 ? [648, 207 + (u - 0.42) * 350] : u < 0.92 ? [648 - (u - 0.5) * 323.8, 235] : [512, 235 - (u - 0.92) * 350]);
	painted += part(s, () => {
		for (let k = 0; k < 40; k++) draw(s, [along(k / 40), along(k / 40 + 0.01)], 0.7);
	});
	const edge = part(s, () => loop(s, FRAME, 1.8));
	const marks = `<clipPath id="store-frame"><path d="${pathOf(FRAME, true)}"/></clipPath><g clip-path="url(#store-frame)">${painted}</g>${edge}`;
	write('deploying-ready-store-scene', finish(s, VIEW, [], marks));
}

// Each game alone, for the library's slots: 68 x 94 with the box at (4, 4).
for (const [i, kind] of (['moth', 'goat', 'tide', 'noodle', 'cactus'] as Game[]).entries()) {
	const s = sheet(151210 + i);
	const marks = game(s, 4, 4, kind);
	write(`deploying-ready-store-game-${kind}`, finish(s, '0 0 68 94', [], marks));
}

// Nobody's library: a cobweb in the shelf's corner, a spider on its thread and dust on the shelf.
{
	const s = sheet(151220);
	const marks = part(s, () => {
	const corner: P = [446, 206];
	for (const deg of [-90, -70, -48, -25, -5]) {
		const a = (deg * Math.PI) / 180;
		draw(s, [corner, [corner[0] + Math.cos(a) * 64, corner[1] + Math.sin(a) * 64]], 0.6);
	}
	for (const r of [16, 30, 46, 60]) draw(s, arc(corner[0], corner[1], r, r, -92, -2, 10).map(([px, py], i) => [px + (i % 2) * 1.2, py + (i % 2) * 1.2] as P), 0.5);
	draw(s, [[640, 120], [640, 162]], 0.5);
	loop(s, ellipse(640, 166, 3.4, 4, 10), 0.9);
	for (const side of [-1, 1]) for (const dy of [-2, 1, 4]) draw(s, [[640 + side * 3, 165 + dy], [640 + side * 7, 163 + dy * 1.6]], 0.6);
	for (const [dx, r] of [[520, 4], [596, 3], [664, 5]] as P[]) {
		loop(s, ellipse(dx, 202 - r * 0.4, r * 1.6, r * 0.8, 10), 0.6);
		draw(s, [[dx - r, 202 - r], [dx - r - 3, 202 - r - 3]], 0.4);
	}
	});
	write('deploying-ready-store-cobweb', finish(s, VIEW, [], marks));
}

// The pink sticker that moves: 144 x 36 with the sticker at (4, 4).
{
	const s = sheet(151230);
	const marks = stickerShape(s, 4, 4, PINKISH);
	write('deploying-ready-store-sticker', finish(s, '0 0 144 36', [], marks));
}

// The game pad each player holds: 44 x 28.
{
	const s = sheet(151240);
	const marks = part(s, () => {
		const pad: P[] = [...arc(10, 14, 8, 9, 90, 270, 10), [16, 6], [28, 6], ...arc(34, 14, 8, 9, -90, 90, 10), [28, 22], [16, 22]];
		fill(s, pad, GHOST);
		loop(s, pad, 1.2);
		draw(s, [[7, 14], [13, 14]], 1.4);
		draw(s, [[10, 11], [10, 17]], 1.4);
		fill(s, ellipse(32, 11.5, 2, 2, 8), RED);
		fill(s, ellipse(36, 15, 2, 2, 8), BLUE);
		loop(s, ellipse(32, 11.5, 2, 2, 8), 0.5);
		loop(s, ellipse(36, 15, 2, 2, 8), 0.5);
		dot(s, 20, 15, 0.9);
		dot(s, 24, 15, 0.9);
	});
	write('deploying-ready-store-pad', finish(s, '0 0 44 28', [], marks));
}

type Pose = 'stand' | 'cheer' | 'shock';
interface Look {
	seed: number;
	skin: string;
	top: string;
	legs: string;
	hair: 'pony' | 'cap' | 'curls';
}

const LOOKS: Record<string, Look> = {
	ana: { seed: 151300, skin: '#8d5a3a', top: BLUE, legs: '#9aa0ad', hair: 'pony' },
	bo: { seed: 151330, skin: '#f3cfae', top: GREEN, legs: '#d9c4a0', hair: 'cap' },
	kit: { seed: 151360, skin: '#c98d5a', top: LILAC, legs: '#a7b8a0', hair: 'curls' },
};

// A player is 90 x 158 with their feet on y 152 and centre x 45; the pad sits at their hands.
const CX = 45;
const HEAD: P = [CX, 52];
export const HANDS: Record<Exclude<Pose, 'shock'>, P> = { stand: [CX, 104], cheer: [CX, 14] };

function player(look: Look, pose: Pose): string {
	const s = sheet(look.seed + ['stand', 'cheer', 'shock'].indexOf(pose) * 7);
	const marks = part(s, () => {
		const blob = (poly: P[], colour: string, w = 1.1) => {
			fill(s, poly, colour);
			loop(s, poly, w);
		};
		for (const side of [-1, 1]) {
			blob(capsule([CX + side * 9, 118], [CX + side * 10, 146], 6.5), look.legs);
			blob(ellipse(CX + side * 12, 149, 10, 5, 16), GHOST);
		}
		const shoulders: [P, P] = [[CX - 19, 80], [CX + 19, 80]];
		const hands: [P, P] =
			pose === 'stand' ? [[CX - 10, 104], [CX + 10, 104]] : pose === 'cheer' ? [[CX - 13, 16], [CX + 13, 16]] : [[CX - 38, 34], [CX + 38, 34]];
		const elbows: [P, P] =
			pose === 'stand' ? [[CX - 26, 98], [CX + 26, 98]] : pose === 'cheer' ? [[CX - 26, 48], [CX + 26, 48]] : [[CX - 34, 62], [CX + 34, 62]];
		const torso = roundRect(CX - 21, 74, CX + 21, 124, 10);
		if (pose !== 'stand') for (const i of [0, 1]) {
			blob(capsule(shoulders[i]!, elbows[i]!, 5.5), look.top);
			blob(capsule(elbows[i]!, hands[i]!, 5), look.top);
		}
		blob(torso, look.top, 1.3);
		if (look.hair === 'curls') for (let k = 0; k < 4; k++) dot(s, CX, 84 + k * 10, 1.2);
		if (look.hair === 'pony') {
			draw(s, [[CX - 6, 82], [CX - 7, 96]], 0.7);
			draw(s, [[CX + 6, 82], [CX + 7, 96]], 0.7);
		}
		shade(s, [[CX + 6, 78], [CX + 20, 82], [CX + 20, 120], [CX + 8, 122]], -0.9, 2.8);
		if (pose === 'stand') for (const i of [0, 1]) {
			blob(capsule(shoulders[i]!, elbows[i]!, 5.5), look.top);
			blob(capsule(elbows[i]!, hands[i]!, 5), look.top);
		}
		for (const hand of hands) blob(ellipse(hand[0], hand[1], 4.6, 4.6, 12), look.skin, 0.9);
		fill(s, box(CX - 5, 66, CX + 5, 76), look.skin);
		for (const side of [-1, 1]) draw(s, [[CX + side * 5, 71.6], [CX + side * 5, 75]], 0.8);
		if (look.hair === 'pony') {
			blob([[CX - 14, 40], [CX - 30, 60], [CX - 28, 76], [CX - 20, 66], [CX - 16, 48]], '#7a5236', 1);
			blob(arc(CX, 82, 13, 6, 0, 180, 10).concat(arc(CX, 82, 9, 3, 180, 0, 10)), YELLOW, 0.9);
		}
		blob(ellipse(HEAD[0], HEAD[1], 19, 20, 32), look.skin, 1.4);
		const [hx, hy] = HEAD;
		if (look.hair === 'pony') {
			const cap = [...arc(hx, hy, 20.5, 21, 180, 360, 16), [hx + 18, hy - 6], [hx + 4, hy - 13], [hx - 12, hy - 8], [hx - 19, hy - 2]] as P[];
			blob(cap, '#7a5236', 1.1);
			shade(s, cap, 0.6, 2);
		}
		if (look.hair === 'cap') {
			draw(s, [[hx - 18, hy - 4], [hx - 15, hy - 10], [hx - 10, hy - 7]], 0.9);
			const crown = [...arc(hx, hy - 2, 20, 20, 180, 360, 16), [hx + 20, hy - 6], [hx - 20, hy - 6]] as P[];
			blob(crown, RED, 1.2);
			blob([[hx - 20, hy - 8], [hx - 34, hy - 6], [hx - 33, hy - 1], [hx - 19, hy - 3]], RED, 1);
			for (const side of [-1, 1]) loop(s, ellipse(hx + side * 7.5, hy + 1, 6, 5.4, 16), 1);
			draw(s, [[hx - 1.5, hy + 1], [hx + 1.5, hy + 1]], 0.9);
		}
		if (look.hair === 'curls') {
			for (let k = 0; k < 10; k++) {
				const a = ((190 + k * 17) * Math.PI) / 180;
				blob(ellipse(hx + Math.cos(a) * 19, hy - 3 + Math.sin(a) * 19, 6, 5.4, 12), GHOST, 0.8);
			}
			const beard = [...arc(hx, hy + 6, 18, 15, 10, 170, 14)] as P[];
			blob(beard, GHOST, 1);
		}
		const eyeY = hy + 1;
		for (const side of [-1, 1]) {
			const ex = hx + side * 7.5;
			if (pose === 'shock') {
				loop(s, ellipse(ex, eyeY - 1, 3.6, 4.4, 14), 0.9);
				dot(s, ex, eyeY - 0.5, 1.2);
				draw(s, [[ex - side * 1, eyeY - 9], [ex + side * 4, eyeY - 11]], 1);
			} else if (pose === 'cheer') draw(s, arc(ex, eyeY + 1, 3, 2.6, 200, 340, 6), 1.1);
			else dot(s, ex, eyeY, 1.7);
		}
		const mouthY = look.hair === 'curls' ? hy + 11 : hy + 10;
		if (pose === 'shock') blob(ellipse(hx, mouthY + 2, 3.4, 4.6, 12), '#7a3b33', 0.9);
		else if (pose === 'cheer') blob(arc(hx, mouthY - 1, 6, 6, 0, 180, 10), '#7a3b33', 1);
		else draw(s, arc(hx, mouthY - 3, 5, 3.4, 20, 160, 8), 1.1);
		if (pose === 'shock') {
			const drop: P[] = [[hx + 24, hy - 16], [hx + 27, hy - 9], [hx + 24, hy - 6], [hx + 21, hy - 9]];
			blob(drop, BLUE, 0.7);
			for (const side of [-1, 1]) {
				draw(s, [[hands[side < 0 ? 0 : 1][0] + side * 5, hands[0][1] - 8], [hands[side < 0 ? 0 : 1][0] + side * 9, hands[0][1] - 13]], 0.8);
				draw(s, [[hands[side < 0 ? 0 : 1][0] + side * 7, hands[0][1] - 2], [hands[side < 0 ? 0 : 1][0] + side * 12, hands[0][1] - 4]], 0.8);
			}
		}
	});
	return finish(s, '0 0 90 158', [], marks);
}

for (const [who, look] of Object.entries(LOOKS)) for (const pose of ['stand', 'cheer', 'shock'] as Pose[]) write(`deploying-ready-store-${who}-${pose}`, player(look, pose));
