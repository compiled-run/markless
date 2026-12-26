// The hook-a-duck take on the compiler pieces page: a fair stall with a prize shelf and a water trough, a rubber duck, the trough's front, the hook you fish with and the rosette on a won prize.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import type { P } from '../../components/figures/ink/ink.ts';

const WOOD = '#d9a066';
const ORANGE = '#f0a45a';
const BROWN = '#c89a6a';

// The stall is 210 x 220: the awning to y 34, the shelf's top at y 104 with the prizes on it at x 30, 80, 130, 180, the trough from y 140 to 196.
function stall(): string {
	const s = sheet(9801);
	const shapes: P[][] = [];
	const marks: string[] = [];
	const paint = (shape: P[], colour: string, ink: () => void) => {
		dab(s, shape, colour);
		shapes.push(shape);
		marks.push(onAccent(s, ink));
	};

	// The posts and back board.
	for (const x of [4, 200]) paint(box(x, 30, x + 6, 210), WOOD, () => loop(s, box(x, 30, x + 6, 210), 1.4));
	draw(s, [[10, 40], [200, 40]], 0.9);

	// The striped awning with a scalloped edge.
	for (let i = 0; i < 7; i++) {
		const x = i * 30;
		const flap: P[] = [[x, 4], [x + 30, 4], [x + 30, 26], ...arc(x + 15, 26, 15, 8, 0, 180, 10).slice(1)];
		paint(flap, i % 2 === 0 ? PINK : '#fbf6ea', () => loop(s, flap, 1.4));
	}

	// The shelf and its prizes.
	const shelf = box(12, 104, 198, 112);
	paint(shelf, WOOD, () => {
		loop(s, shelf, 1.4);
		shade(s, box(12, 109, 198, 112), -0.4, 1.6);
	});
	// A goldfish in a bag of water.
	const bag: P[] = [[18, 104], [16, 84], [22, 70], [26, 66], [34, 66], [38, 70], [44, 84], [42, 104]];
	paint(bag, BLUE, () => {
		loop(s, bag, 1.3);
		draw(s, [[24, 66], [30, 60], [36, 66]], 1);
		draw(s, [[19, 78], [41, 78]], 0.6);
	});
	const fish: P[] = [[24, 90], [30, 86], [35, 90], [30, 94]];
	const tail: P[] = [[35, 90], [40, 86], [40, 94]];
	paint(fish, ORANGE, () => {
		loop(s, fish, 1);
		dot(s, 27.5, 89.5, 0.8);
	});
	paint(tail, ORANGE, () => loop(s, tail, 1));
	// A teddy bear sitting.
	const ears = [ellipse(72, 66, 4, 4, 12), ellipse(88, 66, 4, 4, 12)];
	const head = ellipse(80, 74, 9, 8, 20);
	const body = ellipse(80, 93, 11, 11, 22);
	for (const shape of [...ears, body, head]) paint(shape, BROWN, () => loop(s, shape, 1.3));
	marks.push(
		onAccent(s, () => {
			dot(s, 77, 72, 0.9);
			dot(s, 83, 72, 0.9);
			dot(s, 80, 77, 1.2);
			loop(s, ellipse(80, 95, 5, 5.5, 14), 0.8);
		}),
	);
	// A yo-yo on its string.
	const yoyo = ellipse(130, 92, 11, 11, 24);
	paint(yoyo, RED, () => {
		loop(s, yoyo, 1.4);
		loop(s, ellipse(130, 92, 4, 4, 12), 1);
		draw(s, [[130, 88], [132, 70], [128, 62]], 0.8);
		loop(s, ellipse(128, 60, 2.5, 2.5, 10), 0.8);
	});
	// A beach ball.
	const ball = ellipse(180, 92, 12, 12, 26);
	paint(ball, YELLOW, () => {
		loop(s, ball, 1.4);
		draw(s, arc(180, 92, 5, 12, 270, 450, 12), 1);
		draw(s, arc(180, 92, 5, 12, 90, 270, 12), 1);
	});

	// The trough's back rim and water, the ducks float on it.
	const water: P[] = [[10, 150], [200, 150], [200, 168], [10, 168]];
	paint(water, BLUE, () => {
		for (const y of [155, 161]) for (let x = 18; x < 196; x += 26) draw(s, arc(x + 6, y + 2, 6, 2, 200, 340, 6), 0.7);
	});
	draw(s, [[8, 148], [202, 148]], 1.6);

	// Grass under the stall.
	draw(s, [[0, 210], [210, 210.5]], 1.8);
	shade(s, box(0, 212, 210, 220), 0.6, 4);
	for (const x of [20, 100, 170]) for (const [dx, dy] of [[-2, -6], [0, -8], [2.5, -5]]) draw(s, [[x, 210], [x + dx, 210 + dy]], 0.9);
	return finish(s, '0 0 210 220', shapes, marks.join(''));
}

// The trough's front, 210 x 220, drawn over the ducks so they sit in the water.
function trough(): string {
	const s = sheet(9851);
	const front: P[] = [[6, 166], [204, 166], [200, 200], [10, 200]];
	const legs = [box(18, 200, 26, 210), box(184, 200, 192, 210)];
	dab(s, front, WOOD);
	for (const leg of legs) dab(s, leg, WOOD);
	const marks = onAccent(s, () => {
		loop(s, front, 1.6);
		for (const leg of legs) loop(s, leg, 1.3);
		for (const y of [177, 188]) draw(s, [[9, y], [201, y]], 0.7);
		shade(s, [[8, 190], [202, 190], [200, 200], [10, 200]], -0.9, 2.2);
	});
	return finish(s, '0 0 210 220', [front, ...legs], marks);
}

// One rubber duck, 40 x 36, floating with its waterline at y 30.
function duck(): string {
	const s = sheet(9871);
	const body: P[] = [[4, 22], [8, 16], [16, 16], [22, 18], [30, 16], [36, 12], [38, 20], [34, 28], [26, 32], [12, 32], [6, 28]];
	const head = ellipse(14, 10, 7.5, 7, 18);
	const beak: P[] = [[5, 9], [0, 11], [5, 13]];
	dab(s, body, YELLOW);
	dab(s, head, YELLOW);
	dab(s, beak, ORANGE);
	const marks = onAccent(s, () => {
		loop(s, body, 1.4);
		loop(s, head, 1.4);
		loop(s, beak, 1);
		dot(s, 12, 8, 1.1);
		draw(s, arc(22, 23, 7, 4, 20, 160, 8), 0.9);
		loop(s, ellipse(14, 2.5, 2, 1.6, 8), 0.8);
	});
	return finish(s, '0 0 40 36', [body, head], marks);
}

// The hook on its line, 32 x 32, the point at (10, 26); used as the pointer over the ducks.
function hook(): string {
	const s = sheet(9881);
	draw(s, [[20, 0], [20, 18]], 1.6);
	draw(s, [[20, 18], ...arc(14, 22, 6, 6, 0, 170, 10), [8, 18]], 1.8);
	loop(s, ellipse(20, 2, 1.6, 1.6, 8), 1);
	return finish(s, '0 0 32 32', []).replace('<svg ', '<svg width="32" height="32" ');
}

// A prize rosette, 30 x 40, pinned on the won prize.
function rosette(): string {
	const s = sheet(9891);
	const tails: P[][] = [
		[[11, 18], [6, 38], [10, 35], [13, 39], [15, 20]],
		[[15, 20], [17, 39], [20, 35], [24, 38], [19, 18]],
	];
	const petals = ellipse(15, 14, 12, 12, 26).map(([x, y], i): P => (i % 2 ? [15 + (x - 15) * 0.8, 14 + (y - 14) * 0.8] : [x, y]));
	const middle = ellipse(15, 14, 6, 6, 16);
	for (const tail of tails) dab(s, tail, RED);
	dab(s, petals, GREEN);
	dab(s, middle, YELLOW);
	const marks = onAccent(s, () => {
		for (const tail of tails) loop(s, tail, 1.1);
		loop(s, petals, 1.2);
		loop(s, middle, 1.1);
	});
	return finish(s, '0 0 30 40', [...tails, petals, middle], marks);
}

write('compm-stall', stall());
write('compm-trough', trough());
write('compm-duck', duck());
write('compm-hook', hook());
write('compm-rosette', rosette());
