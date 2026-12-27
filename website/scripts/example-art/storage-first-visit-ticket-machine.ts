// The ticket machine, for the Storage "first visit" sample: a station ticket machine on a tiled wall, its screen, its destination keys, the card reader and coin slot, and the tray a ticket prints into.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The scene is 240 x 300 with the floor at y 292. The machine's front runs x 24 to 216; the screen is x 36 to 204, y 44 to 108; the keys sit in x 36 to 204, y 116 to 206; the tray's mouth is at y 264.
const FLOOR = 292;
const CASE = '#9ec3e0';
const PANEL = '#24302a';
const KEY = '#e9e3d4';
const STEEL = '#b8b4ac';
const PEACH = '#f2b48a';

function part(s: Sheet, marks: () => void): string {
	const from = s.wash.length;
	const ink = onAccent(s, marks);
	const wash = s.wash.slice(from);
	s.wash = s.wash.slice(0, from);
	return wash + ink;
}

function station(): string {
	const s = sheet(9101);
	const paper: P[][] = [];
	let marks = '';

	// The tiled wall either side of the machine, in long brick-bond tiles, and the floor's seams.
	for (let y = 6; y < FLOOR; y += 10) {
		for (const [x0, x1] of [[0, 23], [217, 240]]) {
			draw(s, [[x0, y], [x1, y + 0.2]], 0.4);
			const offset = (y / 10) % 2 ? 0 : 10;
			for (let x = offset; x < 240; x += 20) if (x > x0 && x < x1) draw(s, [[x, y], [x, y + 10]], 0.35);
		}
	}
	draw(s, [[0, FLOOR], [240, FLOOR + 0.4]], 1.8);
	for (const x of [8, 60, 120, 180, 232]) draw(s, [[x, FLOOR + 1], [x - 3, 300]], 0.5);

	// The machine: its case with a rounded top, a shadow down its right side, and the plinth.
	const body: P[] = [...arc(36, 20, 12, 12, 180, 270, 6), ...arc(204, 20, 12, 12, 270, 360, 6), [216, FLOOR], [24, FLOOR]];
	dab(s, body, CASE);
	marks += onAccent(s, () => {
		loop(s, body, 1.8);
		shade(s, box(206, 22, 215, FLOOR - 1), -0.9, 2);
		draw(s, [[24, FLOOR - 8], [216, FLOOR - 7.6]], 1);
	});

	// The header band over the screen, with a little speaker grille for the help button.
	const band = roundRect(32, 14, 208, 38, 4);
	dab(s, band, '#5d7f9c');
	marks += onAccent(s, () => {
		loop(s, band, 1.3);
		for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) dot(s, 186 + c * 4, 21 + r * 4, 0.7);
	});

	// The screen in its bezel.
	const bezel = roundRect(32, 41, 208, 111, 4);
	dab(s, bezel, '#4a4f55');
	const glass = roundRect(36, 44, 204, 108, 2);
	dab(s, glass, PANEL);
	marks += onAccent(s, () => {
		loop(s, bezel, 1.4);
		draw(s, [[40, 48], [74, 48]], 0.5);
	});
	marks += `<path fill="none" stroke="#5d7a68" stroke-width=".6" d="M38 46h164v60h-164z"/>`;

	// The card reader on the left, the coin slot on the right.
	const reader = roundRect(36, 242, 100, 262, 3);
	dab(s, reader, STEEL);
	const coins = roundRect(140, 242, 204, 262, 3);
	dab(s, coins, STEEL);
	marks += onAccent(s, () => {
		loop(s, reader, 1.2);
		draw(s, [[44, 252], [92, 252.3]], 2);
		dot(s, 96, 246, 1.1);
		loop(s, coins, 1.2);
		loop(s, roundRect(146, 246, 150, 258, 1.5), 1);
		for (const [x, r] of [[164, 4.5], [177, 3.8], [189, 3.2], [199, 2.8]] as P[]) {
			const coin = ellipse(x, 252, r, r, 14);
			dab(s, coin, YELLOW);
			loop(s, coin, 0.8);
		}
	});

	// The tray the tickets and change drop into, its mouth at y 264.
	const tray = roundRect(78, 264, 162, 288, 4);
	dab(s, tray, '#4a4f55');
	marks += onAccent(s, () => {
		loop(s, tray, 1.4);
		draw(s, [[84, 266], [156, 266]], 1.4);
		shade(s, box(80, 268, 160, 286), -0.9, 2.4);
	});
	return finish(s, '0 0 240 300', paper, marks);
}

// A destination key, 80 x 26 per frame: 0 as it is, 1 lit as your usual.
function key(): string {
	const s = sheet(9301);
	let marks = '';
	for (const k of [0, 1]) {
		const x0 = k * 80;
		marks += part(s, () => {
			if (k) dab(s, roundRect(x0 + 3.5, 1.5, x0 + 76.5, 24.5, 7), YELLOW);
			const cap = roundRect(x0 + 6, 4, x0 + 74, 22, 4);
			dab(s, cap, k ? '#fff1b8' : KEY);
			loop(s, cap, 1.3);
			draw(s, [[x0 + 9, 20], [x0 + 71, 20.2]], 0.5);
			draw(s, [[x0 + 72, 7], [x0 + 72, 19]], 0.6);
		});
	}
	return finish(s, '0 0 160 26', [], marks);
}

// The wide key under the others, 168 x 22.
function wideKey(): string {
	const s = sheet(9401);
	let marks = '';
	marks += part(s, () => {
		const cap = roundRect(3, 2, 165, 20, 4);
		dab(s, cap, '#f3c4b8');
		loop(s, cap, 1.3);
		draw(s, [[8, 18], [160, 18.2]], 0.5);
	});
	return finish(s, '0 0 168 22', [], marks);
}

// The ticket, 60 x 30: card stock with a peach band along the bottom and the magnetic stripe showing through at the top.
function ticket(): string {
	const s = sheet(9501);
	let marks = '';
	marks += part(s, () => {
		const card = roundRect(2, 1, 58, 29, 2);
		dab(s, card, '#fbf6ea');
		const band = box(2, 23, 58, 29);
		dab(s, band, PEACH);
		loop(s, card, 1.1);
		draw(s, [[2, 23], [58, 23.2]], 0.6);
		for (const [x, y] of [[50, 4], [53, 4], [50, 7], [53, 7]] as P[]) dot(s, x, y, 0.5);
	});
	return finish(s, '0 0 60 30', [], marks);
}

write('sg-ticket-hall', station());
write('sg-ticket-key', key());
write('sg-ticket-wide', wideKey());
write('sg-ticket-card', ticket());
