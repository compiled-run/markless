// The pub darts take for the Page data "state in the address" round: the dartboard cabinet on a pub wall (160 x 100), the board (250 x 250, centre 0, double ring at 100, edge 125) and one dart (40 x 40, tip at 8, 32).
// Run from website/: node --experimental-strip-types scripts/example-art/data-search2-darts.ts
import { PINK, arc, dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { seeded } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, box, finish } from './computed-chain-kit.ts';
import { part } from './shared-kit.ts';

const WOOD = '#c99a6a';
const DARK_WOOD = '#a87a4f';
const SLATE = '#3b3a44';
const CREAM = '#f3e6c4';
const RED = '#e9a08f';
const SILVER = '#c9c4b8';
const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

// Hand-written digits in a 4 x 6 box.
const DIGITS: Record<string, P[][]> = {
	'0': [ellipse(2, 3, 2, 3, 18)],
	'1': [[[0.8, 1.2], [2.2, 0], [2.2, 6]]],
	'2': [[[0, 1.4], [1.2, 0], [3, 0.1], [3.8, 1.5], [0, 6], [4, 5.9]]],
	'3': [[[0, 0.4], [3.6, 0], [1.8, 2.6], [3.9, 3.9], [3, 5.9], [0, 5.5]]],
	'4': [[[3, 6], [3, 0], [0, 4], [4, 4]]],
	'5': [[[3.9, 0], [0.6, 0], [0.2, 2.6], [3, 2.3], [4, 4.2], [2.8, 6], [0, 5.6]]],
	'6': [[[3.4, 0], [1, 1.5], [0, 4.4], [1.4, 6], [3.5, 5.3], [3.6, 3.5], [1.6, 3], [0.2, 4]]],
	'7': [[[0, 0.1], [4, 0], [1.4, 6]]],
	'8': [ellipse(2, 1.5, 1.6, 1.5, 14), ellipse(2, 4.4, 2, 1.6, 14)],
	'9': [[[3.8, 2], [2, 3.1], [0.3, 2], [1, 0.1], [3, 0.1], [3.8, 2], [3.2, 6]]],
};

const polar = (turn: number, r: number): P => {
	const a = (turn * Math.PI) / 10;
	return [Math.sin(a) * r, -Math.cos(a) * r];
};
const band = (from: number, to: number, r0: number, r1: number): P[] => {
	const outer = Array.from({ length: 7 }, (_, i) => polar(from + ((to - from) * i) / 6, r1));
	const inner = Array.from({ length: 7 }, (_, i) => polar(to - ((to - from) * i) / 6, r0));
	return [...outer, ...inner];
};
// A wash with no wobble at its edge, so neighbouring segments meet.
const fill = (s: Sheet, poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="M${poly.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z"/>`);

function board(): string {
	const s = sheet(46101);
	fill(s, ellipse(0, 0, 124, 124, 64), SLATE);
	for (let k = 0; k < 20; k++) {
		const [from, to] = [k - 0.5, k + 0.5];
		const dark = k % 2 === 0;
		fill(s, band(from, to, 14, 100), dark ? SLATE : CREAM);
		fill(s, band(from, to, 56, 65), dark ? RED : GREEN);
		fill(s, band(from, to, 90, 100), dark ? RED : GREEN);
	}
	fill(s, ellipse(0, 0, 14, 14, 28), GREEN);
	fill(s, ellipse(0, 0, 6, 6, 20), RED);
	// The wires, in silver so they show on the black segments too.
	const spokes = Array.from({ length: 20 }, (_, k) => [polar(k - 0.5, 14), polar(k - 0.5, 100)].map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L'));
	s.wash += `<g fill="none" stroke="${SILVER}" stroke-width=".8"><path d="M${spokes.join('M')}"/>${[6, 14, 56, 65, 90, 100].map((r) => `<circle r="${r}"/>`).join('')}</g>`;
	// The number ring, in chalky cream on the black edge.
	const rnd = seeded(46131);
	for (const [k, n] of ORDER.entries()) {
		const text = String(n);
		const [cx, cy] = polar(k, 112);
		const width = text.length * 5.4 - 1.4;
		for (const [j, ch] of [...text].entries())
			for (const pts of DIGITS[ch]!) {
				const placed = pts.map(([x, y]): P => [cx - width / 2 + j * 5.4 + x * 1.0 + (rnd() - 0.5) * 0.15, cy - 4 + y * 1.35]);
				s.wash += `<path fill="none" stroke="${CREAM}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="M${placed.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}${pts.length > 12 ? 'Z' : ''}"/>`;
			}
	}
	loop(s, ellipse(0, 0, 124, 124, 64), 1.8);
	return finish(s, '-125 -125 250 250', []);
}

function dart(): string {
	const s = sheet(46201);
	// Along the dart from its tip at (6, 34): u forward, v across.
	const at = (u: number, v: number): P => [6 + (u + v) * 0.707, 34 + (v - u) * 0.707];
	const side = (pts: [number, number][]): P[] => [...pts.map(([u, v]) => at(u, v)), ...pts.reverse().map(([u, v]) => at(u, -v))];
	const barrel = side([[6, 1], [8, 2.4], [16, 2.4], [17, 1]]);
	const flight: P[] = [at(26, 0), at(31, 7), at(42, 7), at(41, 0)];
	const flight2: P[] = [at(26, 0), at(31, -7), at(42, -7), at(41, 0)];
	const marks = part(s, () => {
		fill(s, flight, PINK);
		fill(s, flight2, PINK);
		fill(s, barrel, SILVER);
		loop(s, flight, 0.9);
		loop(s, flight2, 0.9);
		loop(s, barrel, 1);
		for (const u of [9, 11, 13, 15]) draw(s, [at(u, -2.2), at(u, 2.2)], 0.5);
	});
	draw(s, [at(17, 0), at(41, 0)], 1.2);
	draw(s, [at(0, 0), at(6, 0)], 0.9);
	return finish(s, '0 0 40 40', [], marks);
}

function cabinet(): string {
	const s = sheet(46301);
	const W = 160;
	// Wood panelling along the bottom of the wall.
	const panel = box(0, 92, W, 100);
	dab(s, panel, WOOD);
	draw(s, [[0, 92], [W, 92.3]], 1.2);
	for (const x of [20, 58, 100, 140]) draw(s, [[x, 92.5], [x + 0.3, 100]], 0.6);
	let marks = '';
	// The open cabinet: the back panel, and a door on each side holding a slate.
	for (const [x0, x1] of [[38, 122], [4, 37], [123, 156]] as const) {
		const door = roundRect(x0, 6, x1, 90, 2);
		marks += part(s, () => {
			dab(s, door, x0 === 38 ? DARK_WOOD : WOOD);
			loop(s, door, 1.5);
			if (x0 !== 38) {
				const slate = roundRect(x0 + 3.5, 11, x1 - 3.5, 85, 1.5);
				s.wash += `<path fill="${SLATE}" d="M${slate.map(([x, y]) => `${x} ${y}`).join('L')}Z"/>`;
				loop(s, slate, 1);
			}
		});
	}
	// Hinges, and the lamp's glow on the wall above.
	for (const [x, y] of [[37.5, 18], [37.5, 78], [122.5, 18], [122.5, 78]] as const) loop(s, roundRect(x - 1.2, y - 3, x + 1.2, y + 3, 0.6), 0.8);
	shade(s, box(40, 8, 120, 14), -0.4, 3);
	shade(s, [[40, 84], [120, 84], [120, 88], [40, 88]], -0.4, 3);
	draw(s, arc(80, 0, 40, 5, 10, 170, 12), 0.6);
	return finish(s, `0 0 ${W} 100`, [], marks);
}

write('data-search2-board', board());
write('data-search2-dart', dart());
write('data-search2-pub', cabinet());
