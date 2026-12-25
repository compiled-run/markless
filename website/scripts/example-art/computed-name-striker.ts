// The fairground strength tester for the Computed "give a long expression a name" trial: the tower and its scale, the bell, the puck and the best-so-far flag.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

// The tower is 160 x 260. The puck runs up the rail at x 60; a score v sits at y = 220 - 1.78v, so 100 is just under the bell.
const RAIL = 60;
const at = (v: number) => 220 - 1.78 * v;
const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

function tower(): string {
	const s = sheet(9301);
	// Ground, the base and the lever with its pad.
	shade(s, [[4, 246], [156, 246], [158, 254], [2, 254]], -0.9, 2.2);
	draw(s, [[0, 246], [160, 246]], 1.6);
	const base = roundRect(34, 226, 138, 246, 2);
	loop(s, base, 1.8);
	shade(s, box(122, 228, 137, 245), -0.9, 1.8);
	for (const x of [50, 70, 90, 110]) draw(s, [[x, 229], [x, 243]], 0.6);
	const lever: P[] = [[8, 232], [34, 232], [34, 238], [8, 238]];
	loop(s, lever, 1.3);
	const pad = roundRect(4, 224, 22, 232, 2);
	dab(s, pad, PINK);
	const padInk = onAccent(s, () => loop(s, pad, 1.4));

	// The column behind the rail: a long mark at every 25 and a short one at every 5.
	const column = roundRect(48, 2, 72, 226, 2);
	loop(s, column, 1.8);
	shade(s, box(66, 4, 71, 225), -0.9, 1.8);
	for (let v = 0; v <= 100; v += 5) {
		const y = at(v);
		const long = v % 25 === 0;
		draw(s, [[RAIL + 4, y], [RAIL + (long ? 11 : 7), y]], long ? 1.2 : 0.7);
		draw(s, [[RAIL - 4, y], [RAIL - (long ? 11 : 7), y]], long ? 1.2 : 0.7);
	}

	// A plaque on an arm at every 25, for the rating painted on it.
	const plaques = [25, 50, 75, 100].map((v) => roundRect(84, at(v) - 8, 136, at(v) + 8, 2.5));
	for (const [i, plaque] of plaques.entries()) {
		const y = at((i + 1) * 25);
		draw(s, [[72, y], [84, y]], 1.4);
		loop(s, plaque, 1.5);
		shade(s, box(130, y - 7, 135, y + 7), -0.9, 1.5);
	}

	// The rail the puck rides, two wires close together.
	draw(s, [[RAIL - 1.2, 28], [RAIL - 1.2, 226]], 1.1);
	draw(s, [[RAIL + 1.2, 28], [RAIL + 1.2, 226]], 0.8);

	// A mallet standing on its head beside the base.
	const head = roundRect(140, 228, 158, 246, 2.5);
	loop(s, head, 1.6);
	shade(s, box(152, 229, 157, 245), -0.9, 1.6);
	draw(s, [[148.6, 228], [148, 168]], 2);
	draw(s, [[151, 228], [150.6, 168]], 1.2);
	loop(s, roundRect(146.5, 164, 152.5, 170, 1.5), 1);
	return finish(s, '0 0 160 260', [base, column, head, lever, ...plaques], padInk);
}

// The bell, front-on: a dome on a lip, with a clapper peeking under it.
function bell(): string {
	const s = sheet(9331);
	const dome: P[] = [...arc(20, 16, 12, 12, 180, 360, 14), [33, 22], [37, 26], [3, 26], [7, 22]];
	dab(s, dome, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, dome, 1.6);
		draw(s, [[5, 23.5], [35, 23.5]], 0.8);
		draw(s, arc(15, 14, 4, 6, 200, 260, 6), 1);
		shade(s, [[26, 8], [31, 13], [32, 22], [26, 22]], -0.9, 1.6);
		dot(s, 20, 3.4, 1.6);
	});
	loop(s, ellipse(20, 28.5, 2.6, 2.4, 12), 1.2);
	return finish(s, '0 0 40 32', [], marks);
}

// The puck, a block with a hole the rail runs through.
function puck(): string {
	const s = sheet(9361);
	const block = roundRect(1.5, 1.5, 18.5, 10.5, 2);
	loop(s, block, 1.5);
	shade(s, box(12, 2.5, 17.5, 9.5), -0.9, 1.4);
	draw(s, [[3.5, 4], [9, 4]], 0.6);
	return finish(s, '0 0 20 12', [block]);
}

// The pink flag that marks the best so far, pointing at the rail.
function flag(): string {
	const s = sheet(9381);
	const cloth: P[] = [[2, 1.5], [16, 6], [2, 10.5]];
	dab(s, cloth, PINK);
	const marks = onAccent(s, () => {
		loop(s, cloth, 1.2);
		draw(s, [[4, 4], [9, 6]], 0.5);
	});
	draw(s, [[1.5, 0.5], [1.5, 11.5]], 1.4);
	return finish(s, '0 0 18 12', [], marks);
}

write('computed-name-striker', tower());
write('computed-name-striker-bell', bell());
write('computed-name-striker-puck', puck());
write('computed-name-striker-flag', flag());
