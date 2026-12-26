// The loading screen for the Async "show something while you wait" sample: a castle corridor with a red door and a blue door, a knight walking, the hourglass of the loading screen, and the two rooms behind the doors: a dragon asleep on its gold, and a toilet.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// Every scene is 240 x 240 with the floor at y 206. In the corridor the red door stands at x 8 to 60 and the blue door at x 180 to 232; in a room the door the knight came through stands at the side he came in by.
const FLOOR = 206;

// Rows of stone blocks between two heights, skipping the spans in `gaps`.
// A gap [a, b, top] leaves out the stones between x a and b from height top down (the whole wall when top is left out).
function stones(s: Sheet, gaps: [number, number, number?][], o = 0) {
	const free = (x: number, y: number) => gaps.every(([a, b, top = 0]) => x < a || x > b || y < top);
	draw(s, [[o, 10], [o + 240, 10.4]], 1.2);
	for (let y = 10, row = 0; y < FLOOR; y += 18, row++) {
		for (let x = 0; x < 240; x += 6) if (free(x, y) && free(x + 6, y)) draw(s, [[o + x, y], [o + x + 6, y + 0.1]], 0.5);
		for (let x = row % 2 ? 18 : 0; x < 240; x += 36) if (free(x, y + 17)) draw(s, [[o + x, y], [o + x + 0.3, Math.min(y + 18, FLOOR)]], 0.5);
	}
}

function floor(s: Sheet, o = 0) {
	draw(s, [[o, FLOOR], [o + 240, FLOOR + 0.4]], 1.8);
	for (const x of [20, 70, 124, 176, 226]) draw(s, [[o + x, FLOOR], [o + x - 8, 240]], 0.7);
	draw(s, [[o, 222], [o + 240, 222.4]], 0.6);
	shade(s, box(o, 226, o + 240, 240), -0.9, 3);
}

function door(s: Sheet, x0: number, x1: number, colour: string, open = false): string {
	const mid = (x0 + x1) / 2;
	const half = (x1 - x0) / 2;
	const shape: P[] = [[x0, FLOOR], ...arc(mid, 116 + half, half, half, 180, 360, 14), [x1, FLOOR]];
	if (open) {
		loop(s, shape, 2);
		shade(s, shape, -0.9, 2);
		return '';
	}
	dab(s, shape, colour);
	return onAccent(s, () => {
		loop(s, shape, 2);
		for (let x = x0 + 13; x < x1 - 4; x += 13) draw(s, [[x, 124 + (Math.abs(x - mid) < half - 8 ? 0 : 10)], [x + 0.2, FLOOR]], 0.8);
		for (const y of [148, 186]) draw(s, [[x0 + 2, y], [x1 - 2, y]], 1.4);
		loop(s, ellipse(x1 - 12, 168, 4.5, 4.5, 12), 1.2);
	});
}

function torch(s: Sheet, x: number): string {
	draw(s, [[x - 5, 96], [x, 118], [x + 5, 96]], 1.4);
	draw(s, [[x - 7, 96], [x + 7, 96]], 1.6);
	const flame: P[] = [[x - 6, 95], [x - 7, 84], [x - 2, 78], [x, 68], [x + 3, 77], [x + 7, 84], [x + 6, 95]];
	dab(s, flame, YELLOW);
	return onAccent(s, () => {
		loop(s, flame, 1.2);
		draw(s, [[x - 1, 92], [x, 82], [x + 2, 92]], 0.8);
	});
}

function hall(): string {
	const s = sheet(5101);
	let marks = '';
	stones(s, [[6, 62, 110], [178, 234, 110], [88, 104], [136, 152]]);
	floor(s);
	marks += door(s, 8, 60, RED);
	marks += door(s, 180, 232, BLUE);
	for (const x of [96, 144]) marks += torch(s, x);
	return finish(s, '0 0 240 240', [], marks);
}

// The knight, 60 x 80 frames: standing, then two steps of a walk. He faces right.
function knight(): string {
	const s = sheet(5201);
	const paper: P[][] = [];
	let marks = '';
	for (let f = 0; f < 3; f++) {
		const o = f * 60;
		const stride = [0, 7, -7][f] ?? 0;
		const bob = f ? -1.5 : 0;
		for (const [side, lean] of [[-1, stride], [1, -stride]] as const) {
			const x = o + 30 + side * 5;
			draw(s, [[x, 56 + bob], [x + lean * 0.6, 67 + bob], [x + lean, 76]], 3.4);
			draw(s, [[x + lean - 2, 77.5], [x + lean + 6, 77.5]], 2.6);
		}
		const torso = roundRect(o + 19, 32 + bob, o + 42, 58 + bob, 6);
		const helm = ellipse(o + 31, 19 + bob, 13, 14, 24);
		const plume: P[] = [[o + 24, 7 + bob], [o + 14, 1 + bob], [o + 5, 6 + bob], [o + 11, 12 + bob], [o + 22, 11 + bob]];
		const shield = ellipse(o + 25, 46 + bob, 8, 10, 18);
		paper.push(torso, helm);
		dab(s, plume, PINK);
		dab(s, shield, BLUE);
		marks += onAccent(s, () => {
			loop(s, plume, 1.1);
			loop(s, shield, 1.5);
			draw(s, [[o + 25, 38 + bob], [o + 25, 54 + bob]], 1.1);
			draw(s, [[o + 18, 45 + bob], [o + 32, 45 + bob]], 1.1);
		});
		loop(s, torso, 1.7);
		draw(s, [[o + 20, 52 + bob], [o + 41, 52 + bob]], 1);
		loop(s, helm, 1.8);
		draw(s, [[o + 33, 17 + bob], [o + 44, 17 + bob]], 1.8);
		draw(s, [[o + 34, 23 + bob], [o + 43, 23 + bob]], 0.8);
		shade(s, arc(o + 31, 19 + bob, 13, 14, 100, 250, 10), -0.9, 2);
		draw(s, [[o + 40, 42 + bob], [o + 48, 44 + bob]], 3);
		draw(s, [[o + 47, 38 + bob], [o + 50, 49 + bob]], 1.6);
		draw(s, [[o + 49, 43 + bob], [o + 58, 24 + bob]], 1.8);
	}
	return finish(s, '0 0 180 80', paper, marks);
}

// The hourglass on the loading screen, 60 x 80, in chalk on the dark screen.
function hourglass(): string {
	const s = sheet(5301);
	dab(s, [[19, 22], [41, 22], [32, 36], [28, 36]], YELLOW);
	dab(s, [[24, 56], [36, 56], [44, 65], [16, 65]], YELLOW);
	loop(s, [[16, 12], [44, 12], [32, 40], [44, 68], [16, 68], [28, 40]], 1.6);
	for (const y of [8, 72]) loop(s, roundRect(8, y - 4, 52, y + 4, 2), 1.6);
	for (const x of [11, 49]) draw(s, [[x, 12], [x, 68]], 1.4);
	draw(s, [[30, 40], [30, 58]], 0.8);
	return finish(s, '0 0 60 80', []).replace('.i{fill:#2d2a24}', '.i{fill:#ebe2cc}');
}

// The dragon's room: the door on the right, gold heaped on the left and a dragon curled asleep on it.
function dragonRoom(s: Sheet, o: number): string {
	let marks = '';
	stones(s, [[0, 168, 112], [176, 236, 110]], o);
	floor(s, o);
	door(s, o + 180, o + 232, '', true);
	const gold: P[] = [[o + 2, FLOOR], [o + 10, 182], [o + 40, 170], [o + 90, 168], [o + 140, 178], [o + 160, FLOOR]];
	dab(s, gold, YELLOW);
	marks += onAccent(s, () => {
		loop(s, gold, 1.5);
		for (const [x, y] of [[18, 192], [34, 180], [52, 198], [76, 186], [100, 196], [124, 188], [146, 198], [66, 202], [114, 202]] as P[]) loop(s, ellipse(o + x, y, 5, 2.4, 12), 0.8);
	});

	// Curled up: the back, a folded wing, the tail round the front and the head resting on the gold.
	const back: P[] = [...arc(o + 76, 172, 56, 50, 180, 360, 24)];
	const wing: P[] = [[o + 50, 150], [o + 62, 118], [o + 84, 108], [o + 108, 118], [o + 104, 132], [o + 92, 126], [o + 86, 140], [o + 74, 134], [o + 68, 150]];
	const tail: P[] = [[o + 22, 170], [o + 30, 180], [o + 60, 186], [o + 96, 184], [o + 96, 176], [o + 60, 177], [o + 34, 170]];
	const head: P[] = [[o + 124, 150], [o + 146, 148], [o + 168, 158], [o + 170, 170], [o + 150, 174], [o + 128, 172]];
	for (const part of [back, wing, tail, head]) dab(s, part, GREEN);
	marks += onAccent(s, () => {
		loop(s, back, 1.9);
		for (let a = 200; a < 340; a += 16) {
			const r = (a * Math.PI) / 180;
			const [x, y] = [o + 76 + Math.cos(r) * 56, 172 + Math.sin(r) * 50];
			draw(s, [[x - 4, y + 1], [x + Math.cos(r) * 8, y + Math.sin(r) * 8 - 2], [x + 4, y + 1]], 1.2);
		}
		loop(s, wing, 1.5);
		for (const x of [72, 86]) draw(s, [[o + x, 116], [o + x - 2, 132]], 0.8);
		loop(s, tail, 1.5);
		draw(s, [[o + 22, 170], [o + 12, 164], [o + 18, 176], [o + 22, 170]], 1.3);
		loop(s, head, 1.8);
		draw(s, arc(o + 142, 157, 6, 3, 20, 160, 6), 1.3);
		dot(s, o + 164, 162, 1.1);
		draw(s, [[o + 130, 151], [o + 122, 138], [o + 136, 149]], 1.3);
		for (let y = 156; y < 172; y += 5) draw(s, [[o + 116, y], [o + 126, y + 1]], 0.6);
		shade(s, arc(o + 76, 172, 48, 40, 300, 350, 8).concat([[o + 120, 172]]), -0.9, 2);
	});

	// The snores, rising out of the room.
	for (const [x, y, k] of [[o + 166, 128, 1], [o + 156, 104, 1.3], [o + 170, 76, 1.7]] as const) draw(s, [[x, y], [x + 7 * k, y], [x, y + 7 * k], [x + 7 * k, y + 7 * k]], 1.3);
	return marks;
}

// The toilet's room: the door on the left, a toilet, a candle on a shelf and a roll on a nail.
function toiletRoom(s: Sheet, o: number): string {
	let marks = '';
	// The toilet stands on the floor at x 128 to 184, its seat at the knight's hip (y 186), its lid at y 150.
	const cx = o + 156;
	stones(s, [[4, 64], [124, 188, 146], [204, 238, 76]], o);
	floor(s, o);
	door(s, o + 8, o + 60, '', true);
	const tank = roundRect(cx - 20, 154, cx + 20, 178, 3);
	const lid = roundRect(cx - 23, 150, cx + 23, 155, 2);
	const seat = ellipse(cx, 186, 27, 4.5, 24);
	const bowl: P[] = [...arc(cx, 187, 26, 12, 0, 180, 16)];
	const foot: P[] = [[cx - 9, 196], [cx + 9, 196], [cx + 12, FLOOR], [cx - 12, FLOOR]];
	const pipe = box(cx - 4, 178, cx + 4, 183);
	paper(s, [tank, lid, bowl, foot, seat, pipe]);
	for (const part of [foot, bowl, pipe, tank, lid, seat]) loop(s, part, 1.6);
	loop(s, ellipse(cx, 186, 19, 2.6, 20), 0.9);
	draw(s, [[cx - 20, 160], [cx - 27, 161]], 1.8);
	shade(s, [[cx + 10, 192], [cx + 26, 187], [cx + 14, 198], [cx + 12, FLOOR], [cx + 6, FLOOR]], -0.9, 1.6);
	shade(s, box(cx + 11, 157, cx + 18, 176), -0.9, 1.6);

	draw(s, [[o + 206, 98], [o + 236, 98]], 1.6);
	const flame: P[] = [[o + 218, 80], [o + 221, 70], [o + 224, 80], [o + 221, 84]];
	dab(s, flame, YELLOW);
	marks += onAccent(s, () => loop(s, flame, 1));
	loop(s, box(o + 217, 84, o + 225, 98), 1.2);

	dot(s, o + 106, 150, 1.4);
	draw(s, [[o + 106, 150], [o + 106, 154]], 1);
	const roll = ellipse(o + 106, 161, 7, 6.5, 16);
	dab(s, roll, PINK);
	marks += onAccent(s, () => {
		loop(s, roll, 1.3);
		loop(s, ellipse(o + 106, 161, 2.4, 2.4, 10), 0.9);
	});
	draw(s, [[o + 110, 166], [o + 111, 176], [o + 108, 182]], 0.9);
	return marks;
}

// Paper under a shape, drawn before any ink so it covers only the room behind it.
function paper(s: Sheet, shapes: P[][]) {
	s.wash += `<path class="p" d="${shapes.map((pts) => pathOf(pts, true)).join('')}"/>`;
}

function rooms(): string {
	const s = sheet(5401);
	const marks = dragonRoom(s, 0) + toiletRoom(s, 240);
	return finish(s, '0 0 480 240', [box(0, 0, 480, 240)], marks);
}

// The gamepad under the scene, 240 x 76: a pill-shaped body with two sockets for the arrow keys and a pair of round buttons between them.
function pad(): string {
	const s = sheet(5501);
	const body = roundRect(10, 6, 230, 72, 32);
	loop(s, body, 1.9);
	for (const cx of [62, 178]) loop(s, roundRect(cx - 34, 12, cx + 34, 66, 10), 1);
	for (const [cx, cy] of [[112, 32], [128, 46]] as P[]) loop(s, ellipse(cx, cy, 5, 5, 14), 1.2);
	shade(s, [...arc(120, 39, 108, 30, 20, 160, 14)], -0.9, 3);
	return finish(s, '0 0 240 76', [body]);
}

// The two arrow keys, 60 x 52 frames: left and right across, raised then pressed down.
function keys(): string {
	const s = sheet(5601);
	let marks = '';
	for (let k = 0; k < 2; k++)
		for (let down = 0; down < 2; down++) {
			const [ox, oy] = [k * 60, down * 52];
			const top = down ? 8 : 2;
			const cap = roundRect(ox + 4, oy + top, ox + 56, oy + top + 40, 9);
			const ledge = roundRect(ox + 4, oy + 8, ox + 56, oy + 48, 9);
			dab(s, down ? cap : ledge, YELLOW);
			marks += onAccent(s, () => {
				if (!down) {
					loop(s, ledge, 1.6);
					shade(s, box(ox + 6, oy + 41, ox + 54, oy + 47), -0.9, 1.6);
				}
				dab(s, cap, YELLOW);
				loop(s, cap, 1.8);
				const [cx, cy] = [ox + 30, oy + top + 20];
				const dir = k ? 1 : -1;
				draw(s, [[cx - dir * 12, cy], [cx + dir * 12, cy]], 2.6);
				draw(s, [[cx + dir * 2, cy - 10], [cx + dir * 12, cy], [cx + dir * 2, cy + 10]], 2.6);
			});
		}
	return finish(s, '0 0 120 104', [], marks);
}

write('as-corridor-hall', hall());
write('as-corridor-knight', knight());
write('as-corridor-hourglass', hourglass());
write('as-corridor-rooms', rooms());
write('as-corridor-pad', pad());
write('as-corridor-keys', keys());
