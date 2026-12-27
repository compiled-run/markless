// Three pans of pancakes for the Components "each use keeps its own state" take: a café kitchen wall from the ceiling down to the hob, a pan, the pancakes by batter and how brown they are, and an order ticket.
import { arc, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent } from './computed-chain-kit.ts';

const CREAM = '#fbf6ea';
const STEEL = '#aab3b8';
const WOOD = '#c9a06a';
const FLAME = '#7fb0d8';
const BERRY = '#4d5c9c';

const fill = (s: Sheet, poly: P[], colour: string) => `<path fill="${colour}" d="${wash(poly, s.seed++, 0.3, 0.4)}"/>`;

// The kitchen, 240 x 250: the ceiling, the ticket rail at y 42, a tiled wall, the hob at y 200 with three burners at x 35, 115 and 195, the cooker front below.
function kitchen(): string {
	const s = sheet(8801);
	const marks: string[] = [];
	draw(s, [[0, 14], [240, 14.5]], 2);
	shade(s, box(0, 0, 240, 13), 0.5, 3);
	// The rail, on two brackets.
	draw(s, [[6, 42], [234, 42]], 1.8);
	draw(s, [[6, 46], [234, 46]], 1);
	for (const x of [10, 230]) draw(s, [[x, 42], [x, 34], [x + (x < 100 ? -4 : 4), 34]], 1.2);
	// The tiles, three across a burner's width, stopping above the hob.
	for (let y = 100; y < 196; y += 22) draw(s, [[2, y], [238, y + 0.5]], 0.5);
	for (let y = 100, row = 0; y < 188; y += 22, row++) for (let x = (row % 2) * 20 + 20; x < 240; x += 40) draw(s, [[x, y + 2], [x, y + 20]], 0.45);
	// The hob: the top edge, the grates and the gas lit under each pan.
	const top = 200;
	draw(s, [[0, top], [240, top + 0.5]], 1.8);
	draw(s, [[0, top + 6], [240, top + 6]], 1);
	for (const x of [35, 115, 195]) {
		draw(s, [[x - 26, top - 2], [x + 26, top - 2]], 1.6);
		for (const dx of [-22, 0, 22]) draw(s, [[x + dx, top - 2], [x + dx, top - 7]], 1.2);
		for (const dx of [-12, -4, 4, 12]) {
			const lick: P[] = [[x + dx - 3, top - 3], [x + dx, top - 11], [x + dx + 3, top - 3]];
			marks.push(fill(s, lick, FLAME) + onAccent(s, () => draw(s, lick, 0.7)));
		}
	}
	// The cooker front and its knobs.
	for (const x of [40, 80, 120, 160, 200]) {
		const knob = ellipse(x, 224, 9, 9, 18);
		marks.push(fill(s, knob, CREAM) + onAccent(s, () => {
			loop(s, knob, 1.3);
			draw(s, [[x, 217], [x + 2, 223]], 1.3);
		}));
	}
	draw(s, [[0, 246], [240, 246]], 1);
	return finish(s, '0 0 240 250', [], marks.join(''));
}

// A frying pan seen from the side, 100 x 40: the body centred on x 36, its base on y 38, the handle off to the right.
function pan(): string {
	const s = sheet(8851);
	const body: P[] = [[8, 22], [64, 22], [58, 37], [14, 37]];
	const rim = ellipse(36, 22, 28, 3.5, 24);
	const handle: P[] = [[62, 23], [76, 19], [77, 23], [64, 27]];
	const grip = roundRect(74, 14.5, 98, 21, 3).map(([x, y]) => [x, y + (x - 74) * -0.12] as P);
	const marks =
		fill(s, body, STEEL) +
		fill(s, rim, '#6f7477') +
		fill(s, handle, STEEL) +
		fill(s, grip, WOOD) +
		onAccent(s, () => {
			loop(s, body, 1.6);
			loop(s, rim, 1.2);
			loop(s, handle, 1.2);
			loop(s, grip, 1.3);
			draw(s, [[90, 15], [90, 19]], 0.8);
			shade(s, [[40, 25], [62, 24], [57, 35], [44, 35]], -0.9, 2.4);
		});
	return finish(s, '0 0 100 40', [], marks);
}

const BROWN = ['#f6e3b4', '#efc77e', '#d9984f', '#a8683a'];
const BATTERS = ['blueberry', 'banana', 'plain'] as const;

// The pancakes, 4 columns by how brown (raw to well done) and 3 rows by batter; each cell 48 x 24 with the cake on y 14.
function pancakes(): string {
	const s = sheet(8901);
	const marks: string[] = [];
	BATTERS.forEach((batter, row) => {
		BROWN.forEach((colour, col) => {
			const ox = col * 48;
			const oy = row * 24;
			const bottom = arc(ox + 24, oy + 16, 20, 5, 0, 180, 14);
			marks.push(fill(s, [...arc(ox + 24, oy + 12, 20, 6, 180, 360, 14), ...bottom], colour));
			marks.push(onAccent(s, () => {
				loop(s, [...arc(ox + 24, oy + 12, 20, 6, 180, 360, 14), ...bottom], 1.2);
				draw(s, arc(ox + 24, oy + 12, 20, 6, 0, 180, 14), 0.7);
				if (col === 3) shade(s, ellipse(ox + 24, oy + 11, 14, 3.5, 16), 0.3, 2);
				if (col === 0) draw(s, [[ox + 14, oy + 9], [ox + 18, oy + 8]], 0.6);
			}));
			if (batter === 'blueberry')
				for (const [x, y] of [[14, 10], [22, 13], [30, 9], [35, 13]] as P[]) {
					const berry = ellipse(ox + x, oy + y, 2.4, 1.6, 10);
					marks.push(fill(s, berry, BERRY) + onAccent(s, () => loop(s, berry, 0.6)));
				}
			if (batter === 'banana')
				for (const [x, y] of [[15, 11], [26, 9], [33, 12.5]] as P[]) {
					const slice = ellipse(ox + x, oy + y, 3.6, 1.8, 12);
					marks.push(fill(s, slice, '#fff3b8') + onAccent(s, () => {
						loop(s, slice, 0.7);
						draw(s, [[ox + x - 0.6, oy + y], [ox + x + 0.6, oy + y]], 0.5);
					}));
				}
		});
	});
	return finish(s, '0 0 192 72', [], marks.join(''));
}

// An order ticket clipped to the rail, 70 x 52, torn along the bottom.
function ticket(): string {
	const s = sheet(8951);
	const paper: P[] = [[4, 5], [66, 5], [66, 45], ...Array.from({ length: 10 }, (_, i): P => [60 - i * 6.2, i % 2 ? 45 : 49]), [4, 45]];
	const clip = roundRect(29, 0, 41, 9, 2);
	const marks =
		fill(s, paper, CREAM) +
		fill(s, clip, STEEL) +
		onAccent(s, () => {
			loop(s, paper, 1.1);
			loop(s, clip, 1);
			draw(s, [[10, 26], [60, 26]], 0.5);
		});
	return finish(s, '0 0 70 52', [], marks);
}

write('cp-kitchen', kitchen());
write('cp-pan', pan());
write('cp-pancakes', pancakes());
write('cp-ticket', ticket());
