// Train, then face her, for the second Conditionals "@if / @else" round: the hero swinging at a straw dummy while she floats overhead, then the party right under her, and the sword on the button.
import { arc, dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { adventurer, spark } from './conditionals-if-kit.ts';
import { GROUND, HER, K, VIEW, done, writeShared } from './conditionals-if2-kit.ts';
import { onAccent } from './computed-chain-kit.ts';

const STRAW = '#f3d98a';

// Out of her reach: the hero hacks at a dummy, the other two keep score.
function yard(): string {
	const s = sheet(9101);
	const heads: P[][] = [];
	let marks = adventurer(s, { kind: 'archer', x: 16, foot: GROUND, dir: 1, pose: 'stand', size: K, paper: heads });
	marks += adventurer(s, { kind: 'mage', x: 42, foot: GROUND, dir: 1, pose: 'stand', size: K, paper: heads });
	marks += adventurer(s, { kind: 'hero', x: 80, foot: GROUND, dir: 1, pose: 'swing', size: K, paper: heads });
	// The dummy: a post, a crossbar, a straw sack with a painted face.
	const dx = 122;
	const top = GROUND - 58;
	draw(s, [[dx, GROUND], [dx, top]], 2.2);
	draw(s, [[dx - 14, top + 16], [dx + 14, top + 15]], 1.8);
	const sack: P[] = [[dx - 9, top + 18], [dx - 11, top + 34], [dx - 8, top + 42], [dx + 8, top + 42], [dx + 11, top + 34], [dx + 9, top + 18]];
	const head = ellipse(dx, top, 8, 9, 16);
	dab(s, sack, STRAW);
	dab(s, head, STRAW);
	marks += onAccent(s, () => {
		loop(s, sack, 1.4);
		loop(s, head, 1.4);
		shade(s, sack, -0.9, 2.6);
		draw(s, [[dx - 4, top - 3], [dx - 1, top]], 1);
		draw(s, [[dx - 1, top - 3], [dx - 4, top]], 1);
		draw(s, [[dx + 1, top - 3], [dx + 4, top]], 1);
		draw(s, [[dx + 4, top - 3], [dx + 1, top]], 1);
		draw(s, arc(dx, top + 5, 3, 1.4, 200, 340, 6), 0.9);
		for (const x of [dx - 10, dx + 10]) draw(s, [[x, top + 16], [x - 2, top + 21]], 0.8);
	});
	for (const [x, y] of [[dx - 15, top + 6], [dx - 17, top + 12]] as P[]) draw(s, [[x, y], [x - 5, y - 1]], 0.8);
	return done(s, VIEW, heads.concat([sack, head]), marks);
}

// Strong enough: the party right under her, the hero's blow landing on her hem from below.
function face(): string {
	const s = sheet(9201);
	const heads: P[][] = [];
	let marks = adventurer(s, { kind: 'mage', x: 40, foot: GROUND, dir: 1, pose: 'swing', size: K, paper: heads });
	marks += adventurer(s, { kind: 'archer', x: 82, foot: GROUND, dir: 1, pose: 'lunge', size: K, paper: heads });
	marks += adventurer(s, { kind: 'hero', x: 132, foot: GROUND, dir: 1, pose: 'swing', size: K, paper: heads });
	marks += spark(s, HER.x + 8, HER.y + 34, 10);
	for (const [x, y] of [[HER.x + 2, HER.y + 50], [HER.x + 8, HER.y + 52], [HER.x + 14, HER.y + 50]] as P[]) draw(s, [[x, y], [x - 1, y + 6]], 0.8);
	return done(s, VIEW, heads, marks);
}

// The sword on the swing button, 40 x 40, hilt at the bottom left.
function sword(): string {
	const s = sheet(9301);
	const blade: P[] = [[13, 25], [31, 7], [35, 5], [33, 9], [15, 27]];
	dab(s, blade, '#dfe6ee');
	const marks = onAccent(s, () => {
		loop(s, blade, 1.3);
		draw(s, [[15, 24], [32, 8]], 0.6);
	});
	draw(s, [[8, 20], [20, 32]], 2);
	draw(s, [[14, 26], [6, 34]], 2.4);
	loop(s, ellipse(5, 35, 2.2, 2.2, 8), 1.2);
	return done(s, '0 0 40 40', [], marks);
}

writeShared();
write('if2-train-yard', yard());
write('if2-train-face', face());
write('if2-train-sword', sword());
