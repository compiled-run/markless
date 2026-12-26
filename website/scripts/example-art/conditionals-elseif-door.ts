// The locked door for the Conditionals "@else if" variants: a dungeon hall, the door in four states, and the three things in your pack.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The scene is 240 x 170, the floor at y 150; the doorway is x 94 to 146 with a round top centred at (120, 72).
const FLOOR = 150;
const VIEW = '0 0 240 170';
const WOOD = '#e3c08d';
const L = 94;
const R = 146;
const TOP = 72;
const doorway = (): P[] => [[L, FLOOR], [L, TOP], ...arc(120, TOP, 26, 26, 180, 360, 14), [R, FLOOR]];

function hall(): string {
	const s = sheet(7101);
	draw(s, [[0, FLOOR], [240, FLOOR + 0.5]], 1.8);
	shade(s, box(0, FLOOR + 1.5, 240, 170), 0.6, 4);
	for (const x of [30, 70, 170, 210]) draw(s, [[x, FLOOR + 2], [x - 6, 170]], 0.8);

	// Stone courses, broken by the arch.
	const courses = [22, 46, 70, 94, 118];
	courses.forEach((y, row) => {
		for (const [x0, x1] of [[0, 78], [162, 240]] as const) {
			draw(s, [[x0, y], [x1, y + 0.4]], 1);
			const lower = courses[row + 1] ?? FLOOR;
			for (let x = x0 + (row % 2 ? 14 : 30); x < x1 - 6; x += 34) draw(s, [[x, y], [x + 0.6, lower]], 0.9);
		}
	});
	for (const [x, y] of [[22, 24], [196, 72], [44, 120], [214, 120], [180, 24]] as P[]) shade(s, box(x, y, x + 16, y + 20), -0.9, 2.4);

	// The arch of cut stones round the doorway.
	const outer: P[] = [[L - 12, FLOOR], [L - 12, TOP], ...arc(120, TOP, 38, 38, 180, 360, 18), [R + 12, FLOOR]];
	draw(s, outer, 1.6);
	draw(s, doorway(), 1.6);
	for (let a = 180; a <= 360; a += 30) {
		const r = (a * Math.PI) / 180;
		draw(s, [[120 + Math.cos(r) * 26, TOP + Math.sin(r) * 26], [120 + Math.cos(r) * 38, TOP + Math.sin(r) * 38]], 1.1);
	}
	for (const y of [96, 122]) for (const x of [L - 12, R]) draw(s, [[x, y], [x + 12, y]], 1.1);

	// A torch on the left wall.
	const flame: P[] = [[40, 64], [34, 54], [37, 46], [40, 50], [42, 38], [46, 50], [48, 46], [50, 56], [46, 64]];
	const core: P[] = [[40, 63], [39, 56], [42, 50], [45, 57], [44, 63]];
	dab(s, flame, RED);
	dab(s, core, YELLOW);
	const torchInk = onAccent(s, () => {
		draw(s, flame.concat([flame[0]!]), 1.1);
		draw(s, core, 0.8);
	});
	loop(s, [[38, 64], [48, 64], [46, 70], [40, 70]], 1.2);
	draw(s, [[41, 70], [42, 92]], 1.6);
	draw(s, [[45, 70], [44, 92]], 1.2);
	draw(s, [[36, 86], [50, 86], [50, 92], [36, 92]], 1.3);

	// A shackle on its chain, right wall, and a web in the corner.
	for (let i = 0; i < 5; i++) loop(s, ellipse(204, 52 + i * 7, 2.6, 4, 10), 1);
	loop(s, ellipse(204, 92, 8, 7, 16), 1.4);
	for (let i = 0; i < 6; i++) draw(s, [[240, 0], [240 - Math.cos((i * Math.PI) / 10) * 34, Math.sin((i * Math.PI) / 10) * 34]], 0.6);
	for (const r of [10, 20, 30]) draw(s, arc(240, 0, r, r, 90, 180, 6), 0.6);
	return finish(s, VIEW, [], torchInk);
}

// The door shut in its frame: planks, two iron bands, a ring and a keyhole.
function shut(): string {
	const s = sheet(7131);
	const door = doorway();
	dab(s, door, WOOD);
	const marks = onAccent(s, () => {
		loop(s, door, 1.5);
		for (const x of [107, 120, 133]) draw(s, [[x, FLOOR - 1], [x, TOP - 23 + Math.abs(x - 120) * 0.2]], 0.9);
		for (const y of [84, 128]) {
			draw(s, [[L + 1, y], [R - 1, y]], 1.3);
			draw(s, [[L + 1, y + 4], [R - 1, y + 4]], 1.3);
			for (const x of [L + 5, R - 5]) dot(s, x, y + 2, 1.1);
		}
		loop(s, ellipse(133, 108, 4.5, 4.5, 14), 1.2);
		loop(s, [[123, 100], [127, 100], [127, 116], [123, 116]], 1);
		dot(s, 125, 104, 1.8);
		draw(s, [[125, 105], [125, 110]], 1.4);
		shade(s, [[L + 2, FLOOR - 2], [L + 2, 90], [104, 90], [104, FLOOR - 2]], -0.9, 2.6);
	});
	return finish(s, VIEW, [], marks);
}

// The doorway open on a dark stair down, with the door swung back to `width` against the left jamb; the lock edge's marks are returned by `lock`.
function open(seed: number, width: number, lock: (s: Sheet, x: number) => string): string {
	const s = sheet(seed);
	const right = L + width;
	const panel: P[] = [[L, FLOOR], [L, TOP - 8], [right, TOP - 14], [right, FLOOR + 6]];
	for (let i = 0; i < 4; i++) {
		const y = 118 + i * 9;
		draw(s, [[right + 4 + i * 3, y], [R - 4 - i * 3, y]], 0.9);
	}
	dab(s, panel, WOOD);
	const marks = onAccent(s, () => {
		loop(s, panel, 1.5);
		for (const y of [86, 130]) draw(s, [[L + 1, y - 2], [right - 1, y - 4]], 1.2);
		shade(s, [[L + 2, FLOOR - 2], [L + 2, 92], [L + width * 0.4, 92], [L + width * 0.4, FLOOR]], -0.9, 2.4);
	});
	return finish(s, VIEW, [], marks + lock(s, right), [doorway()]);
}

// A big gold key in the lock, sticking out from the door's edge.
function key(s: Sheet, x: number): string {
	const bow = ellipse(x + 20, 104, 7, 7, 16);
	const shaft: P[] = [[x - 2, 102], [x + 13, 102], [x + 13, 106], [x - 2, 106]];
	dab(s, bow, YELLOW);
	dab(s, shaft, YELLOW);
	return onAccent(s, () => {
		loop(s, bow, 1.3);
		loop(s, ellipse(x + 20, 104, 2.6, 2.6, 10), 1);
		loop(s, shaft, 1.1);
	});
}

// Two picks in the lock on the door's face, their blue grips out past its edge.
function picks(s: Sheet, x: number): string {
	const grips: P[][] = [[[x + 4, 92], [x + 18, 86], [x + 21, 92], [x + 7, 98]], [[x + 4, 110], [x + 18, 112], [x + 17, 118], [x + 3, 116]]];
	for (const grip of grips) dab(s, grip, BLUE);
	return onAccent(s, () => {
		loop(s, [[x - 12, 98], [x - 8, 98], [x - 8, 112], [x - 12, 112]], 1);
		draw(s, [[x - 10, 104], [x - 2, 100], [x + 6, 95]], 1.3);
		draw(s, [[x - 10, 106], [x - 2, 110], [x + 5, 113]], 1.3);
		for (const grip of grips) loop(s, grip, 1.1);
	});
}

// Kicked in: the door flat on the floor with a boot print, a hinge hanging off, dust, and the empty potion.
function kicked(): string {
	const s = sheet(7171);
	const slab: P[] = [[L - 8, FLOOR + 1], [R + 8, FLOOR + 1], [R + 18, 165], [L - 18, 165]];
	dab(s, slab, WOOD);
	const marks = onAccent(s, () => {
		loop(s, slab, 1.5);
		for (const x of [107, 120, 133]) draw(s, [[x, FLOOR + 2], [x + (x - 120) * 0.25, 164]], 0.8);
		const sole = ellipse(116, 157, 5, 3.6, 12);
		loop(s, sole, 1.1);
		loop(s, ellipse(126, 157.5, 3, 2.6, 10), 1.1);
		shade(s, sole, 0.2, 1.4);
	});
	// A broken hinge on the jamb, splinters and dust.
	draw(s, [[L, 84], [L + 7, 88], [L + 5, 94]], 1.3);
	draw(s, [[L, 128], [L + 6, 131]], 1.3);
	for (const [x, y, dx, dy] of [[R + 10, 150, 8, -6], [R + 20, 158, 9, -2], [L - 12, 152, -8, -5], [L - 22, 160, -7, -1]] as const) draw(s, [[x, y], [x + dx, y + dy]], 0.9);
	for (const [x, y, r] of [[78, 142, 5], [70, 136, 3.5], [166, 140, 5], [174, 134, 3]] as const) draw(s, arc(x, y, r, r, 160, 400, 10), 0.8);
	const flask = arc(192, 155, 11, 9, 0, 360, 18);
	const neck: P[] = [[202, 151], [214, 148], [215, 154], [203, 158]];
	dab(s, ellipse(191, 159, 8, 4, 12), PINK);
	loop(s, flask, 1.2);
	loop(s, neck, 1);
	for (const [x, y] of [[176, 163], [168, 161]] as P[]) dab(s, ellipse(x, y, 3, 1.6, 8), PINK);
	return finish(s, VIEW, [flask, neck], marks, [doorway()]);
}

// The three things in the pack, 40 x 40 each, for the buttons.
function itemKey(): string {
	const s = sheet(7201);
	const bow = ellipse(28, 14, 8, 8, 16);
	const shaft: P[] = [[4, 26], [24, 18], [26, 22], [6, 30]];
	const bit: P[] = [[6, 29], [10, 27.5], [13, 34], [9, 36]];
	for (const part of [bow, shaft, bit]) dab(s, part, YELLOW);
	return finish(s, '0 0 40 40', [], onAccent(s, () => {
		loop(s, bow, 1.4);
		loop(s, ellipse(28, 14, 3, 3, 10), 1);
		loop(s, shaft, 1.2);
		loop(s, bit, 1.1);
	}));
}

function itemPicks(): string {
	const s = sheet(7231);
	draw(s, [[14, 24], [24, 12], [32, 4], [34, 7]], 1.6);
	draw(s, [[16, 28], [28, 22], [34, 24], [36, 29]], 1.6);
	const grips: P[][] = [[[2, 30], [10, 20], [17, 25], [9, 35]], [[6, 34], [17, 26], [21, 32], [11, 39]]];
	for (const grip of grips) dab(s, grip, BLUE);
	return finish(s, '0 0 40 40', [], onAccent(s, () => grips.forEach((grip) => loop(s, grip, 1.3))));
}

function itemPotion(): string {
	const s = sheet(7261);
	const flask: P[] = [[16, 4], [24, 4], [24, 14], ...arc(20, 26, 12, 11, -60, 240, 18), [16, 14]];
	const liquid: P[] = [[9, 24], [31, 24], ...arc(20, 26, 11, 10, 10, 170, 12)];
	dab(s, liquid, PINK);
	const marks = onAccent(s, () => {
		draw(s, [[9, 24], [14, 22], [20, 25], [26, 22], [31, 24]], 0.9);
		draw(s, [[16, 30], [18, 32]], 0.8);
	});
	loop(s, flask, 1.4);
	loop(s, roundRect(15, 0, 25, 5, 1.5), 1.2);
	return finish(s, '0 0 40 40', [flask], marks);
}

write('elseif-door-hall', hall());
write('elseif-door-shut', shut());
write('elseif-door-unlocked', open(7141, 22, key));
write('elseif-door-picked', open(7151, 46, picks));
write('elseif-door-kicked', kicked());
write('elseif-door-key', itemKey());
write('elseif-door-lockpick', itemPicks());
write('elseif-door-potion', itemPotion());
