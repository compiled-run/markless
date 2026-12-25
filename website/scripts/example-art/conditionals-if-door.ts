// Pick a door, for the Conditionals "@if / @else" variants: three boss doors in a wall, the chamber where you fight whoever is behind yours, and the training yard you are sent to when they are too strong.
import { RED, box, finish, onAccent } from './computed-chain-kit.ts';
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { adventurer, brute, dragon, slime, spark } from './conditionals-if-kit.ts';

// Scenes are 240 x 170 with the floor at y 150; the hero lunges from the left, the boss stands right of centre.
const GROUND = 150;
const VIEW = '0 0 240 170';
const WOOD = '#e3c08d';
const STRAW = '#f2d98a';

function torch(s: Sheet, x: number, y: number): string {
	const flame: P[] = [[x - 4, y], [x - 8, y - 10], [x - 4, y - 17], [x, y - 13], [x + 2, y - 24], [x + 6, y - 12], [x + 8, y - 16], [x + 8, y - 6], [x + 4, y]];
	dab(s, flame, RED);
	const core: P[] = [[x - 1, y - 1], [x - 2, y - 8], [x + 1, y - 13], [x + 4, y - 7], [x + 3, y - 1]];
	dab(s, core, YELLOW);
	const marks = onAccent(s, () => {
		draw(s, flame.concat([flame[0]!]), 1.1);
		draw(s, core, 0.8);
	});
	loop(s, [[x - 6, y], [x + 6, y], [x + 4, y + 6], [x - 4, y + 6]], 1.2);
	draw(s, [[x - 1, y + 6], [x, y + 26]], 1.6);
	draw(s, [[x - 6, y + 20], [x + 6, y + 20], [x + 6, y + 26], [x - 6, y + 26]], 1.3);
	return marks;
}

// The boss chamber: stone courses, two torches, a flagstone floor, and the hero lunging in from the left.
function chamber(): string {
	const s = sheet(5101);
	draw(s, [[0, GROUND], [240, GROUND + 0.5]], 1.8);
	for (const x of [40, 100, 160, 220]) draw(s, [[x, GROUND + 1], [x - 8, 170]], 0.9);
	shade(s, box(0, GROUND + 1.5, 240, 170), 0.6, 4.4);
	const courses = [20, 44, 68, 92, 116];
	courses.forEach((y, row) => {
		draw(s, [[0, y], [240, y + 0.4]], 1);
		const lower = courses[row + 1] ?? GROUND;
		for (let x = row % 2 ? 14 : 30; x < 234; x += 34) draw(s, [[x, y], [x + 0.6, lower]], 0.9);
	});
	for (const [x, y] of [[64, 22], [132, 70], [200, 22], [30, 118], [166, 118]] as P[]) shade(s, box(x, y, x + 18, y + 20), -0.9, 2.4);
	let marks = torch(s, 14, 56) + torch(s, 228, 56);
	const heads: P[][] = [];
	marks += adventurer(s, { kind: 'hero', x: 46, foot: GROUND, dir: 1, pose: 'lunge', size: 1.3, paper: heads });
	return finish(s, VIEW, heads, marks);
}

// Each boss over the chamber, with the hit the hero lands on it.
function foe(draw: (s: Sheet, paper: P[][]) => string, hit: P): string {
	const s = sheet(5201);
	const paper: P[][] = [];
	const marks = draw(s, paper) + spark(s, hit[0], hit[1], 9);
	return finish(s, VIEW, paper, marks);
}

// The slime king: a big slime with a crown.
function king(s: Sheet): string {
	const marks = slime(s, 162, GROUND, 3);
	const crown: P[] = [[146, 102], [148, 86], [156, 96], [162, 82], [168, 96], [176, 86], [178, 102]];
	dab(s, crown, YELLOW);
	return marks + onAccent(s, () => {
		loop(s, crown, 1.4);
		for (const x of [154, 162, 170]) dot(s, x, 98, 1.4);
	});
}

// The training yard: a fence, the sun, a straw dummy on its post, and the hero swinging at it.
function yard(): string {
	const s = sheet(5301);
	draw(s, [[0, GROUND], [240, GROUND + 0.5]], 1.8);
	shade(s, box(0, GROUND + 1.5, 240, 170), 0.6, 4);
	for (const x of [16, 66, 112, 198, 230]) draw(s, [[x, GROUND - 1], [x + 2, GROUND - 7], [x + 4, GROUND - 1], [x + 7, GROUND - 6]], 0.8);
	// The fence behind.
	for (let x = 6; x < 240; x += 26) loop(s, [[x, GROUND], [x, 100], [x + 3, 96], [x + 6, 100], [x + 6, GROUND]], 1.1);
	for (const y of [112, 132]) draw(s, [[0, y], [240, y + 0.5]], 1.2);
	// The sun.
	const sun = ellipse(206, 34, 14, 14, 20);
	dab(s, sun, YELLOW);
	let marks = onAccent(s, () => loop(s, sun, 1.3));
	for (let i = 0; i < 8; i++) {
		const a = (i / 8) * Math.PI * 2;
		draw(s, [[206 + Math.cos(a) * 19, 34 + Math.sin(a) * 19], [206 + Math.cos(a) * 25, 34 + Math.sin(a) * 25]], 1);
	}
	// The dummy: a post, a straw body tied at the waist, a sack head, arms on a crossbar.
	const body: P[] = [[150, 128], [144, 96], [150, 76], [174, 76], [180, 96], [174, 128]];
	const head = ellipse(162, 62, 12, 13, 18);
	dab(s, body, STRAW);
	dab(s, head, STRAW);
	draw(s, [[162, 128], [162, GROUND]], 2.4);
	draw(s, [[154, GROUND], [170, GROUND]], 1.6);
	marks += onAccent(s, () => {
		loop(s, body, 1.5);
		loop(s, head, 1.4);
		draw(s, [[146, 104], [178, 104]], 1.2);
		draw(s, [[132, 82], [192, 82]], 2);
		for (const [x, y] of [[156, 58], [168, 58]] as P[]) {
			draw(s, [[x - 3, y - 3], [x + 3, y + 3]], 1.1);
			draw(s, [[x + 3, y - 3], [x - 3, y + 3]], 1.1);
		}
		draw(s, [[156, 68], [168, 68]], 1.1);
		for (const x of [152, 158, 166, 172]) draw(s, [[x, 108], [x + 1, 126]], 0.7);
		for (const x of [132, 192]) for (const dy of [-3, 0, 3]) draw(s, [[x, 82], [x + (x < 160 ? -6 : 6), 82 + dy]], 0.8);
	});
	const heads: P[][] = [];
	marks += adventurer(s, { kind: 'hero', x: 92, foot: GROUND, dir: 1, pose: 'swing', size: 1.3, paper: heads });
	// Straw knocked off by the swing.
	for (const [x, y, dx, dy] of [[134, 94, -6, -4], [130, 102, -7, 1], [138, 88, -4, -6]] as const) draw(s, [[x, y], [x + dx, y + dy]], 1);
	return finish(s, VIEW, [head, ...heads], marks);
}

// A door, 60 x 76: shut planks, or open on the dark with a hand-sized gap of floor.
function door(open: boolean): string {
	const s = sheet(open ? 5431 : 5401);
	const frame: P[] = [[10, 76], [10, 42], ...arc(30, 42, 20, 20, 180, 360, 14), [50, 76]];
	if (open) {
		const leaf: P[] = [[10, 76], [10, 38], [21, 33], [21, 76]];
		dab(s, leaf, WOOD);
		const marks = onAccent(s, () => {
			loop(s, leaf, 1.3);
			for (const y of [48, 66]) draw(s, [[11, y], [20, y - 2]], 1.1);
		});
		loop(s, frame, 1.4);
		return finish(s, '0 0 60 76', [], marks, [frame]);
	}
	dab(s, frame, WOOD);
	const marks = onAccent(s, () => {
		loop(s, frame, 1.4);
		for (const x of [20, 30, 40]) draw(s, [[x, 75], [x, 23 + Math.abs(x - 30) * 0.6]], 0.8);
		for (const y of [48, 66]) draw(s, [[11, y], [49, y]], 1.3);
		loop(s, ellipse(42, 58, 2.6, 2.6, 10), 1);
		shade(s, [[11, 74], [11, 50], [19, 50], [19, 74]], -0.9, 2.2);
	});
	return finish(s, '0 0 60 76', [], marks);
}

// The marks over each door, 60 x 76: a plaque with whose door it is.
function mark(kind: 'slime' | 'brute' | 'dragon'): string {
	const s = sheet(5501 + kind.length);
	const plaque = ellipse(30, 14, 15, 13, 20);
	loop(s, plaque, 1.4);
	let marks = '';
	if (kind === 'slime') marks = slime(s, 30, 21, 0.55);
	if (kind === 'brute') {
		draw(s, [[24, 11], [20, 5], [23, 5], [26, 10]], 1.2);
		draw(s, [[36, 11], [40, 5], [37, 5], [34, 10]], 1.2);
		loop(s, [[23, 22], [23, 11], [37, 11], [37, 22]], 1.2);
		dot(s, 27.5, 15, 1.2);
		dot(s, 32.5, 15, 1.2);
		draw(s, [[26, 19], [34, 19]], 1);
	}
	if (kind === 'dragon') {
		const head: P[] = [[22, 22], [22, 12], [30, 9], [38, 12], [38, 22], [30, 24]];
		dab(s, head, '#8fc07a');
		marks = onAccent(s, () => {
			loop(s, head, 1.2);
			draw(s, [[24, 11], [21, 5]], 1.1);
			draw(s, [[36, 11], [39, 5]], 1.1);
			dot(s, 27, 15, 1.2);
			dot(s, 33, 15, 1.2);
		});
	}
	return finish(s, '0 0 60 76', [plaque], marks);
}

write('if-door-chamber', chamber());
write('if-door-slime', foe(king, [138, 112]));
write('if-door-brute', foe((s, paper) => brute(s, 172, GROUND, 0.82, paper), [130, 96]));
write('if-door-dragon', foe((s) => dragon(s, 168, GROUND, 0.78), [128, 104]));
write('if-door-yard', yard());
write('if-door-shut', door(false));
write('if-door-open', door(true));
for (const kind of ['slime', 'brute', 'dragon'] as const) write(`if-door-${kind}-mark`, mark(kind));
