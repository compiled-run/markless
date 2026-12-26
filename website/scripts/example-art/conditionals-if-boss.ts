// Fight or run, for the Conditionals "@if / @else" variants: a field before the horned brute and its health meter, the party charging or fleeing, and the slime you grind on.
import { RED, box, finish, onAccent } from './computed-chain-kit.ts';
import { dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { adventurer, brute, dust, readouts, slime, spark, sweat } from './conditionals-if-kit.ts';

// The scene is 240 x 170, the ground at y 150; the meter runs x 34 to 232 at the top.
const GROUND = 150;
const VIEW = '0 0 240 170';
const METER = { x0: 34, x1: 232, y0: 8, y1: 20 };
const K = 1.25;

function field(): string {
	const s = sheet(4101);
	draw(s, [[0, GROUND], [240, GROUND + 0.5]], 1.8);
	shade(s, box(0, GROUND + 1.5, 240, 170), 0.6, 4);
	for (const x of [10, 64, 124, 228]) draw(s, [[x, GROUND - 1], [x + 2, GROUND - 7], [x + 4, GROUND - 1], [x + 7, GROUND - 6]], 0.8);
	// Far hills behind the party.
	draw(s, [[0, 100], [26, 88], [52, 96], [80, 84], [112, 94], [140, 88]], 1);

	// The meter's frame and the skull that names whose it is.
	const frame = box(METER.x0, METER.y0, METER.x1, METER.y1);
	loop(s, frame, 1.6);
	for (let x = METER.x0 + 33; x < METER.x1; x += 33) draw(s, [[x, METER.y1 - 3], [x, METER.y1]], 0.8);
	const skull = ellipse(22, 13, 8, 7.5, 16);
	loop(s, skull, 1.4);
	loop(s, [[18, 19], [26, 19], [25, 23], [19, 23]], 1.1);
	draw(s, [[20, 12], [20.5, 12.5]], 2.6);
	draw(s, [[24, 12], [24.5, 12.5]], 2.6);

	const paper: P[][] = [frame];
	const marks = brute(s, 184, GROUND, 0.95, paper);
	return finish(s, VIEW, paper, marks);
}

// The red left in the meter, full or with a bite out of it.
function meter(s: Sheet, left: number): string {
	const fill = box(METER.x0 + 2, METER.y0 + 2, METER.x0 + (METER.x1 - METER.x0) * left - 2, METER.y1 - 2);
	dab(s, fill, RED);
	return onAccent(s, () => shade(s, fill, -0.9, 2.4));
}

function fight(): string {
	const s = sheet(4201);
	let marks = meter(s, 0.62);
	// The bite just taken, cracked off the end.
	const bite: P[] = [[METER.x0 + 124, METER.y0 + 1], [METER.x0 + 140, METER.y0 + 1], [METER.x0 + 136, METER.y1 - 1], [METER.x0 + 120, METER.y1 - 1]];
	draw(s, bite.concat([bite[0]!]), 0.9);

	const heads: P[][] = [];
	marks += adventurer(s, { kind: 'mage', x: 22, foot: GROUND, dir: 1, pose: 'swing', size: K, paper: heads });
	marks += adventurer(s, { kind: 'archer', x: 60, foot: GROUND, dir: 1, pose: 'lunge', size: K, paper: heads });
	marks += adventurer(s, { kind: 'hero', x: 98, foot: GROUND, dir: 1, pose: 'lunge', size: K, paper: heads });
	// The mage's bolt and the archer's arrow in flight, and the hit landing.
	const bolt = ellipse(118, 72, 5, 4, 12);
	dab(s, bolt, '#ffd84d');
	marks += onAccent(s, () => loop(s, bolt, 1.1));
	for (const dy of [-3, 0, 3]) draw(s, [[86, 82 + dy], [110, 74 + dy * 0.6]], 0.6);
	draw(s, [[86, 108], [124, 104]], 1.2);
	draw(s, [[124, 104], [119, 101]], 1.1);
	draw(s, [[124, 104], [119, 107]], 1.1);
	draw(s, [[88, 105], [84, 102]], 0.9);
	draw(s, [[88, 110], [84, 112]], 0.9);
	marks += spark(s, 152, 96, 11);
	marks += spark(s, 140, 68, 7);
	return finish(s, VIEW, heads, marks);
}

function run(): string {
	const s = sheet(4301);
	let marks = meter(s, 1);
	const heads: P[][] = [];
	marks += adventurer(s, { kind: 'hero', x: 18, foot: GROUND, dir: -1, pose: 'run', size: K, paper: heads });
	marks += adventurer(s, { kind: 'archer', x: 58, foot: GROUND, dir: -1, pose: 'run', size: K, paper: heads });
	marks += adventurer(s, { kind: 'mage', x: 98, foot: GROUND, dir: -1, pose: 'run', size: K, paper: heads, streak: true });
	for (const x of [36, 76, 116]) dust(s, x + 6, GROUND, -1);
	for (const [x, y] of [[32, 92], [72, 92], [112, 88]] as P[]) sweat(s, x, y);
	// The brute roars after them.
	for (const [x, y, dx, dy] of [[140, 52, -10, -6], [136, 62, -12, 0], [140, 72, -10, 6]] as const) draw(s, [[x, y], [x + dx, y + dy]], 1.4);
	return finish(s, VIEW, heads, marks);
}

// The slime on the button, 40 x 34.
function grind(): string {
	const s = sheet(4401);
	const marks = slime(s, 20, 31, 1.1);
	draw(s, [[2, 32], [38, 32.4]], 1.1);
	return finish(s, '0 0 40 34', [], marks);
}

write('if-boss-field', field());
write('if-boss-fight', fight());
write('if-boss-run', run());
write('if-boss-slime', grind());
readouts(4501);
