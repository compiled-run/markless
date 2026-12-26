// The strength tester's swing controls for the Computed trial: the tower without its spare mallet, a big mallet, the pad and four floors, each with its own wind-up.
import { PINK, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const RAIL = 60;
const at = (v: number) => 220 - 1.78 * v;
const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// The same tower as computed-name-striker.ts, minus the lever and the mallet: the reader's mallet and pad stand in front of it.
function tower(): string {
	const s = sheet(9301);
	shade(s, [[4, 246], [156, 246], [158, 254], [2, 254]], -0.9, 2.2);
	draw(s, [[0, 246], [160, 246]], 1.6);
	const base = roundRect(34, 226, 138, 246, 2);
	loop(s, base, 1.8);
	shade(s, box(122, 228, 137, 245), -0.9, 1.8);
	for (const x of [50, 70, 90, 110]) draw(s, [[x, 229], [x, 243]], 0.6);

	const column = roundRect(48, 2, 72, 226, 2);
	loop(s, column, 1.8);
	shade(s, box(66, 4, 71, 225), -0.9, 1.8);
	for (let v = 0; v <= 100; v += 5) {
		const y = at(v);
		const long = v % 25 === 0;
		draw(s, [[RAIL + 4, y], [RAIL + (long ? 11 : 7), y]], long ? 1.2 : 0.7);
		draw(s, [[RAIL - 4, y], [RAIL - (long ? 11 : 7), y]], long ? 1.2 : 0.7);
	}
	const plaques = [25, 50, 75, 100].map((v) => roundRect(84, at(v) - 8, 136, at(v) + 8, 2.5));
	for (const [i, plaque] of plaques.entries()) {
		const y = at((i + 1) * 25);
		draw(s, [[72, y], [84, y]], 1.4);
		loop(s, plaque, 1.5);
		shade(s, box(130, y - 7, 135, y + 7), -0.9, 1.5);
	}
	draw(s, [[RAIL - 1.2, 28], [RAIL - 1.2, 226]], 1.1);
	draw(s, [[RAIL + 1.2, 28], [RAIL + 1.2, 226]], 0.8);
	return finish(s, '0 0 160 260', [base, column, ...plaques]);
}

// The floors are 160 x 70, the tower's units, so the pen weights match. The ground is at y 64.
const W = 160;
const H = 70;
const GROUND = 64;

// The ground and the pink pad on its plate; the mallet's head rests on the pad at x 62 to 98.
function floor(s: Sheet): { shapes: P[][]; marks: string } {
	shade(s, [[2, GROUND], [158, GROUND], [159, H - 1], [1, H - 1]], -0.9, 2.2);
	draw(s, [[0, GROUND], [W, GROUND]], 1.6);
	const plate = roundRect(52, 58, 108, GROUND, 1.5);
	loop(s, plate, 1.5);
	shade(s, box(98, 59, 107, 63), -0.9, 1.6);
	const cushion = roundRect(58, 51, 102, 58, 3.5);
	dab(s, cushion, PINK);
	const marks = onAccent(s, () => {
		loop(s, cushion, 1.4);
		draw(s, [[63, 53.5], [74, 53.5]], 0.6);
		shade(s, box(94, 52, 101, 57), -0.9, 1.6);
	});
	return { shapes: [plate], marks };
}

// A tube on a foot: the power gauge for holding the mallet down.
function holdFloor(): string {
	const s = sheet(9411);
	const { shapes, marks } = floor(s);
	const tube = roundRect(126, 4, 146, 56, 9);
	const foot = roundRect(120, 56, 152, GROUND, 1.5);
	loop(s, foot, 1.5);
	shade(s, box(144, 57, 151, 63), -0.9, 1.6);
	loop(s, tube, 1.6);
	for (let v = 0; v <= 100; v += 25) {
		const y = 52 - 0.44 * v;
		draw(s, [[120, y], [126, y]], v % 50 === 0 ? 1.2 : 0.8);
	}
	draw(s, [[141.5, 10], [141.5, 28]], 0.7);
	return finish(s, `0 0 ${W} ${H}`, [...shapes, tube, foot], marks);
}

// What fills the tube as the mallet winds up, hatched like the drawing's shade.
function holdFill(): string {
	const s = sheet(9431);
	const inside: P[] = box(1, 1, 15, 45);
	shade(s, inside, -0.9, 1.4);
	shade(s, inside, 0.9, 2.2);
	draw(s, [[2, 1.5], [14, 1.5]], 1.2);
	return finish(s, '0 0 16 46');
}

// A dial on a post whose needle sweeps back and forth; the last stretch before 100 is pink.
function needleFloor(): string {
	const s = sheet(9451);
	const { shapes, marks } = floor(s);
	const [cx, cy, r] = [130, 40, 26];
	const post = box(127, cy, 133, GROUND);
	loop(s, post, 1.3);
	shade(s, box(130.5, cy + 1, 132.5, GROUND - 1), -0.9, 1.4);
	const face: P[] = [...arc(cx, cy, r, r, 180, 360, 24), [cx + r, cy + 4], [cx - r, cy + 4]];
	const hero: P[] = [...arc(cx, cy, r - 1.5, r - 1.5, 342, 360, 4), ...arc(cx, cy, r - 9, r - 9, 360, 342, 4)];
	dab(s, hero, PINK);
	const heroInk = onAccent(s, () => draw(s, arc(cx, cy, r - 9, r - 9, 342, 360, 4), 0.6));
	loop(s, face, 1.6);
	for (let v = 0; v <= 100; v += 10) {
		const a = ((180 + v * 1.8) * Math.PI) / 180;
		const inner = v % 50 === 0 ? r - 9 : r - 6;
		draw(s, [[cx + Math.cos(a) * inner, cy + Math.sin(a) * inner], [cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2)]], v % 50 === 0 ? 1.2 : 0.7);
	}
	return finish(s, `0 0 ${W} ${H}`, [...shapes, face, post], marks + heroInk);
}

// The needle, upright: it turns about the hub at the bottom.
function needle(): string {
	const s = sheet(9471);
	draw(s, [[5, 25], [5, 3]], 1.6);
	draw(s, [[5, 3], [3.6, 7], [6.4, 7], [5, 3]], 1);
	dot(s, 5, 25, 2.6);
	return finish(s, '0 0 10 30');
}

// A dashed curl from the mallet's head back over the handle: pull it back this way.
function dragFloor(): string {
	const s = sheet(9491);
	const { shapes, marks } = floor(s);
	const curl = arc(10, 40, 46, 46, -22, -56, 24);
	for (let i = 0; i < curl.length - 2; i += 4) draw(s, curl.slice(i, i + 3), 1.3);
	const end = (-56 * Math.PI) / 180;
	const [tx, ty] = curl.at(-1)!;
	const back = Math.atan2(Math.cos(end), -Math.sin(end));
	const barb = (turn: number): P => [tx + Math.cos(back + turn) * 6, ty + Math.sin(back + turn) * 6];
	draw(s, [barb(0.5), [tx, ty], barb(-0.5)], 1.3);
	return finish(s, `0 0 ${W} ${H}`, shapes, marks);
}

// Just the ground and the pad: the range input sits on the right.
function plainFloor(): string {
	const s = sheet(9511);
	const { shapes, marks } = floor(s);
	return finish(s, `0 0 ${W} ${H}`, shapes, marks);
}

// The reader's mallet lying on the pad, in floor units 2..102 x 26..54; it turns about the end of the handle at (10, 40).
function mallet(): string {
	const s = sheet(9531);
	const head = roundRect(62, 29, 98, 51, 3);
	loop(s, head, 1.8);
	shade(s, box(63, 44, 97, 50), -0.9, 1.6);
	draw(s, [[67, 32], [67, 48]], 0.7);
	draw(s, [[93, 32], [93, 48]], 0.7);
	const handle: P[] = [[8, 38.2], [62, 38.4], [62, 41.8], [8, 42]];
	loop(s, handle, 1.5);
	const grip = roundRect(5, 36.8, 26, 43.4, 1.6);
	loop(s, grip, 1.3);
	for (const x of [9, 13, 17, 21]) draw(s, [[x, 37.4], [x - 1.5, 42.8]], 0.6);
	return finish(s, '2 26 100 28', [head, handle, grip]);
}

// A bigger pink flag than the original, with room on the cloth for the best score.
function flag(): string {
	const s = sheet(9551);
	const cloth: P[] = [[3.5, 1.5], [43, 13], [3.5, 24.5]];
	dab(s, cloth, PINK);
	const marks = onAccent(s, () => loop(s, cloth, 1.4));
	draw(s, [[2, 0.5], [2, 25.5]], 1.6);
	return finish(s, '0 0 44 26', [], marks);
}

write('computed-striker-tower', tower());
write('computed-striker-flag', flag());
write('computed-striker-mallet', mallet());
write('computed-striker-hold', holdFloor());
write('computed-striker-fill', holdFill());
write('computed-striker-dial', needleFloor());
write('computed-striker-needle', needle());
write('computed-striker-drag', dragFloor());
write('computed-striker-floor', plainFloor());
