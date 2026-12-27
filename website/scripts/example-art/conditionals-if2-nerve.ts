// Their nerve against her meter, for the second Conditionals "@if / @else" round: the party standing tall or running, the courage pennant on the meter, and the grip you pull it by.
import { YELLOW, dab, draw, loop, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { adventurer, dust, sweat } from './conditionals-if-kit.ts';
import { GROUND, K, VIEW, done, writeShared } from './conditionals-if2-kit.ts';
import { BLUE, onAccent } from './computed-chain-kit.ts';

// Chins up, facing her.
function hold(): string {
	const s = sheet(10101);
	const heads: P[][] = [];
	let marks = adventurer(s, { kind: 'archer', x: 40, foot: GROUND, dir: 1, pose: 'stand', size: K, paper: heads });
	marks += adventurer(s, { kind: 'mage', x: 74, foot: GROUND, dir: 1, pose: 'stand', size: K, paper: heads });
	marks += adventurer(s, { kind: 'hero', x: 112, foot: GROUND, dir: 1, pose: 'walk', size: K, paper: heads });
	// The party's own banner, planted.
	draw(s, [[10, GROUND], [10, GROUND - 66]], 1.6);
	const flag: P[] = [[11, GROUND - 65], [28, GROUND - 61], [11, GROUND - 53]];
	dab(s, flag, BLUE);
	marks += onAccent(s, () => loop(s, flag, 1.2));
	return done(s, VIEW, heads, marks);
}

// Gone the other way: running off the left edge, the banner dropped.
function run(): string {
	const s = sheet(10201);
	const heads: P[][] = [];
	let marks = adventurer(s, { kind: 'hero', x: 16, foot: GROUND, dir: -1, pose: 'run', size: K, paper: heads });
	marks += adventurer(s, { kind: 'archer', x: 54, foot: GROUND, dir: -1, pose: 'run', size: K, paper: heads });
	marks += adventurer(s, { kind: 'mage', x: 92, foot: GROUND, dir: -1, pose: 'run', size: K, paper: heads, streak: true });
	for (const x of [34, 72, 110]) dust(s, x + 6, GROUND, -1);
	for (const [x, y] of [[30, GROUND - 58], [68, GROUND - 58], [106, GROUND - 62]] as P[]) sweat(s, x, y);
	draw(s, [[128, GROUND - 1], [150, GROUND - 5]], 1.6);
	const flag: P[] = [[150, GROUND - 5], [162, GROUND - 14], [152, GROUND - 2]];
	dab(s, flag, BLUE);
	marks += onAccent(s, () => loop(s, flag, 1.2));
	return done(s, VIEW, heads, marks);
}

// The pennant that marks how much meter the party can stand, 20 x 28, its pole at x 2.
function pennant(): string {
	const s = sheet(10301);
	draw(s, [[2, 27], [2, 2]], 1.5);
	const flag: P[] = [[3, 3], [18, 7], [3, 12]];
	dab(s, flag, BLUE);
	return done(s, '0 0 20 28', [], onAccent(s, () => loop(s, flag, 1.1)));
}

// The grip at the end of the meter, 32 x 28: a ridged knob with an arrow either side, so it reads as a thing to pull.
function grip(): string {
	const s = sheet(10401);
	const knob = ellipse(16, 14, 6.5, 12, 16);
	dab(s, knob, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, knob, 1.6);
		for (const y of [9, 14, 19]) draw(s, [[12.5, y], [19.5, y]], 0.9);
	});
	for (const side of [-1, 1]) draw(s, [[16 + side * 10, 9], [16 + side * 14.5, 14], [16 + side * 10, 19]], 1.4);
	return done(s, '0 0 32 28', [knob], marks);
}

writeShared();
write('if2-nerve-hold', hold());
write('if2-nerve-run', run());
write('if2-nerve-flag', pennant());
write('if2-nerve-grip', grip());
