// The fête stall for The payload "everything in state is in the page": a jar of sweets on a table, its lid, a cork board for guess cards, a card, a pinned card and a winner's rosette.
// Run from website/: node --experimental-strip-types scripts/example-art/payload2-secret-sweets.ts
import { arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, box, finish, GREEN, onAccent, RED } from './computed-chain-kit.ts';

const CORK = '#c9a27a';
const CLOTH = '#f7a8c4';
const CARD = '#f4f1ea';
const LID = '#e07a6a';
const SWEETS = ['#f7a8c4', '#ffd84d', '#8fc07a', '#7fb0d8', '#e07a6a', '#c9a6e0', '#f2b36b'];

// The scene is 240 x 300: the table top at y 256; the jar 22..138 across, 72..256 down; the board 150..232, 36..200.
export const JAR = { x0: 22, x1: 138, y0: 72, y1: 256 };

function scene(): string {
	const s = sheet(9401);
	const { x0, x1, y0, y1 } = JAR;
	const glass: P[] = [[x0 + 14, y0], [x1 - 14, y0], [x1 - 14, y0 + 10], [x1, y0 + 30], [x1, y1 - 6], [x1 - 6, y1], [x0 + 6, y1], [x0, y1 - 6], [x0, y0 + 30], [x0 + 14, y0 + 10]];
	const cloth: P[] = [[0, 256], [240, 256], [240, 300], [0, 300]];
	const marks = onAccent(s, () => {
		dab(s, cloth, CLOTH);
		loop(s, cloth, 1.6);
		for (let x = 0; x < 240; x += 20) draw(s, arc(x + 10, 262, 10, 6, 0, 180, 8), 0.9);
		// Sweets, packed from the bottom to the shoulder; each is round, or wrapped with two twists.
		let k = 0;
		for (let row = 0; row < 12; row++)
			for (let col = 0; col < 8; col++) {
				const x = x0 + 12 + col * 13.5 + (row % 2) * 6.5 + ((k * 7) % 5) - 2;
				const y = y1 - 11 - row * 13 + ((k * 11) % 5) - 2;
				k++;
				if (x > x1 - 10 || y < y0 + 34) continue;
				const colour = SWEETS[(k * 5) % SWEETS.length]!;
				const sweet = ellipse(x, y, 5.6, 5, 10);
				dab(s, sweet, colour);
				loop(s, sweet, 0.9);
				if (k % 3 === 0) {
					draw(s, [[x - 5.5, y], [x - 9, y - 3], [x - 9, y + 3], [x - 5.5, y]], 0.8);
					draw(s, [[x + 5.5, y], [x + 9, y - 3], [x + 9, y + 3], [x + 5.5, y]], 0.8);
				} else if (k % 3 === 1) draw(s, arc(x, y, 2.6, 2.2, 200, 340, 6), 0.6);
			}
		dab(s, box(150, 36, 232, 200), CORK);
		loop(s, box(150, 36, 232, 200), 1.8);
		loop(s, box(155, 41, 227, 195), 0.9);
		for (const [x, y] of [[160, 60], [214, 92], [171, 150], [222, 170], [190, 120], [205, 52]]) dot(s, x!, y!, 0.8);
	});
	// The glass: outline, a shine down the left, the rim.
	loop(s, glass, 1.8);
	draw(s, [[x0 + 8, y0 + 40], [x0 + 8, y1 - 30]], 1.1);
	draw(s, [[x0 + 13, y0 + 44], [x0 + 13, y0 + 80]], 0.7);
	loop(s, box(x0 + 12, y0 - 4, x1 - 12, y0 + 4), 1.2);
	// The board's legs, down behind the cloth.
	draw(s, [[160, 200], [156, 256]], 2);
	draw(s, [[222, 200], [226, 256]], 2);
	shade(s, [[x1 - 18, y0 + 34], [x1 - 4, y0 + 34], [x1 - 4, y1 - 10], [x1 - 18, y1 - 10]], -0.9, 3.2);
	return finish(s, '0 0 240 300', [glass, box(x0 + 12, y0 - 4, x1 - 12, y0 + 4)], marks);
}

// The lid: a red screw cap, 34..126 across, 50..70 down.
function lid(): string {
	const s = sheet(9431);
	const cap = roundRect(34, 50, 126, 70, 4);
	const marks = onAccent(s, () => {
		dab(s, cap, LID);
		loop(s, cap, 1.6);
		for (let x = 40; x < 124; x += 7) draw(s, [[x, 53], [x, 67]], 0.6);
	});
	return finish(s, '32 48 96 24', [cap], marks);
}

// A guess card, 0..72 by 0..38; pinned, it has a pin through its top.
function card(pinned: boolean): string {
	const s = sheet(pinned ? 9471 : 9461);
	const face = box(2, 4, 72, 38);
	const marks = onAccent(s, () => {
		dab(s, face, CARD);
		loop(s, face, 1.3);
		draw(s, [[8, 32], [66, 32]], 0.5);
		if (pinned) {
			const head = ellipse(37, 6, 3.6, 3.6, 10);
			dab(s, head, RED);
			loop(s, head, 1);
		}
	});
	return finish(s, '0 0 74 40', [face], marks);
}

// The pencil that lies by the blank card.
function pencil(): string {
	const s = sheet(9491);
	const body: P[] = [[4, 4], [56, 4], [56, 10], [4, 10]];
	const tip: P[] = [[56, 4], [66, 7], [56, 10]];
	const marks = onAccent(s, () => {
		dab(s, body, '#ffd84d');
		loop(s, body, 1.2);
		dab(s, tip, '#d9b48a');
		loop(s, tip, 1.1);
		dab(s, box(0, 4, 6, 10), '#f7a8c4');
		loop(s, box(0, 4, 6, 10), 1);
	});
	return finish(s, '-1 2 69 10', [body], marks);
}

// The winner's rosette: ribbon tails under a pleated round.
function rosette(): string {
	const s = sheet(9521);
	const tails: P[][] = [[[22, 30], [14, 58], [20, 54], [24, 60], [30, 32]], [[30, 32], [36, 60], [40, 54], [46, 58], [38, 30]]];
	const round = Array.from({ length: 24 }, (_, i): P => {
		const a = (i * Math.PI) / 12;
		const r = i % 2 === 0 ? 22 : 18.5;
		return [30 + Math.cos(a) * r, 24 + Math.sin(a) * r];
	});
	const marks = onAccent(s, () => {
		for (const tail of tails) {
			dab(s, tail, BLUE);
			loop(s, tail, 1.1);
		}
		dab(s, round, GREEN);
		loop(s, round, 1.2);
		const middle = ellipse(30, 24, 12, 12, 16);
		dab(s, middle, '#ffd84d');
		loop(s, middle, 1.1);
	});
	return finish(s, '6 0 48 62', [], marks);
}

write('payload2-sweets-scene', scene());
write('payload2-sweets-lid', lid());
write('payload2-sweets-card', card(false));
write('payload2-sweets-pinned', card(true));
write('payload2-sweets-pencil', pencil());
write('payload2-sweets-rosette', rosette());
