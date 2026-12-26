// Sense her power, for the second Conditionals "@if / @else" round: the party sizing up a harmless-looking mage with a tiny meter, then frozen while her real meter fills the sky around her.
import { arc, draw, loop, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { adventurer, sweat } from './conditionals-if-kit.ts';
import { GROUND, HER, K, VIEW, bars, done, writeShared } from './conditionals-if2-kit.ts';
import { box } from './computed-chain-kit.ts';

// The meter she shows: one short bar over her head.
function calm(): string {
	const s = sheet(8101);
	const heads: P[][] = [];
	let marks = adventurer(s, { kind: 'archer', x: 22, foot: GROUND, dir: 1, pose: 'stand', size: K, paper: heads });
	marks += adventurer(s, { kind: 'mage', x: 58, foot: GROUND, dir: 1, pose: 'stand', size: K, paper: heads });
	marks += adventurer(s, { kind: 'hero', x: 98, foot: GROUND, dir: 1, pose: 'swing', size: K, paper: heads });
	const frame = box(HER.x - 19, 42, HER.x + 19, 50);
	loop(s, frame, 1.3);
	heads.push(frame);
	marks += bars(s, [box(HER.x - 17.5, 43.5, HER.x + 17.5, 48.5)]);
	return done(s, VIEW, heads, marks);
}

// Frozen on the ground: shaking knees, sweat, and a "!" over each head.
function real(): string {
	const s = sheet(8201);
	const heads: P[][] = [];
	let marks = adventurer(s, { kind: 'archer', x: 18, foot: GROUND, dir: 1, pose: 'stand', size: K, paper: heads });
	marks += adventurer(s, { kind: 'mage', x: 50, foot: GROUND, dir: 1, pose: 'stand', size: K, paper: heads });
	marks += adventurer(s, { kind: 'hero', x: 84, foot: GROUND, dir: 1, pose: 'stand', size: K, paper: heads });
	for (const [x, y] of [[24, GROUND - 64], [56, GROUND - 64], [92, GROUND - 66], [98, GROUND - 58]] as P[]) sweat(s, x, y);
	for (const x of [18, 50, 84]) {
		for (const side of [-1, 1]) draw(s, [[x + side * 9, GROUND - 4], [x + side * 11, GROUND - 7], [x + side * 9, GROUND - 10]], 0.7);
		// The mage's "!" sits beside her hat's tip.
		const [bx, top] = x === 50 ? [x + 11, GROUND - 92] : [x + 1, GROUND - 82];
		draw(s, [[bx, top], [bx + 0.5, top + 10]], 1.8);
		draw(s, [[bx + 0.6, top + 14], [bx + 0.8, top + 14.6]], 2.4);
	}
	return done(s, VIEW, heads, marks);
}

// The meter she hides: row after row of full bars filling the sky around her, running off both sides.
function sky(): string {
	const s = sheet(8301);
	const rows: P[][] = [];
	const fills: P[][] = [];
	for (let i = 0; i < 8; i++) {
		const y = 30 + i * 13;
		const [x0, x1] = i % 2 ? [-6, 232] : [8, 250];
		rows.push(box(x0, y, x1, y + 10));
		fills.push(box(x0 + 2, y + 2, x1 - 2, y + 8));
	}
	for (const row of rows) loop(s, row, 1.2);
	const marks = bars(s, fills);
	// Power coming off her in waves.
	for (const r of [44, 54]) draw(s, arc(HER.x, HER.y - 12, r, r * 1.15, 0, 360, 28), 0.8);
	return done(s, VIEW, rows, marks);
}

writeShared();
write('if2-sense-calm', calm());
write('if2-sense-real', real());
write('if2-sense-sky', sky());
