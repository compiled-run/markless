// Fight or run from the command menu, for the second Conditionals "@if / @else" round: the party on the ground under her, her spell coming down on them, and the empty field after they run.
import { YELLOW, arc, dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { adventurer, dust, spark } from './conditionals-if-kit.ts';
import { GROUND, K, VIEW, done, gemOf, writeShared } from './conditionals-if2-kit.ts';
import { BLUE, onAccent } from './computed-chain-kit.ts';

const PARTY = [24, 62, 100];

// Weapons up at her, from the ground.
function fight(): string {
	const s = sheet(7101);
	const heads: P[][] = [];
	let marks = adventurer(s, { kind: 'mage', x: PARTY[0]!, foot: GROUND, dir: 1, pose: 'swing', size: K, paper: heads });
	marks += adventurer(s, { kind: 'archer', x: PARTY[1]!, foot: GROUND, dir: 1, pose: 'lunge', size: K, paper: heads });
	marks += adventurer(s, { kind: 'hero', x: PARTY[2]!, foot: GROUND, dir: 1, pose: 'swing', size: K, paper: heads });
	return done(s, VIEW, heads, marks);
}

// Her spell: a beam from the gem down into the middle of the party, a flash where it lands, and smoke off each of them.
function zap(): string {
	const s = sheet(7201);
	const [gx, gy] = gemOf('cast');
	const [tx, ty] = [66, GROUND - 22];
	const len = Math.hypot(tx - gx, ty - gy);
	const [ux, uy] = [(tx - gx) / len, (ty - gy) / len];
	const side = (t: number, w: number, wob: number): P => [gx + ux * t - uy * (w + wob), gy + uy * t + ux * (w + wob)];
	const steps = 14;
	const edge = (sign: number) =>
		Array.from({ length: steps + 1 }, (_, i) => {
			const t = (i / steps) * len;
			return side(t, sign * (1.8 + (i / steps) * 4.6), Math.sin(i * 1.7) * 1);
		});
	const beam = [...edge(1), ...edge(-1).reverse()];
	const core = Array.from({ length: steps + 1 }, (_, i) => side((i / steps) * len, 0, Math.sin(i * 2.3) * 1.4));
	dab(s, beam, BLUE);
	let marks = onAccent(s, () => {
		loop(s, beam, 1.2);
		draw(s, core, 0.7);
	});
	marks += spark(s, tx, ty, 14);
	// Jolts off each of them, and a puff of smoke over every head.
	for (const x of PARTY) {
		for (const dx of [-13, 13]) draw(s, [[x + dx, GROUND - 40], [x + dx * 1.25, GROUND - 34], [x + dx, GROUND - 28], [x + dx * 1.25, GROUND - 22]], 0.8);
		const puff = [...arc(x - 3, GROUND - 66, 4, 3.5, 90, 300, 8), ...arc(x + 2, GROUND - 70, 4.5, 4, 180, 360, 8), ...arc(x + 6, GROUND - 65, 3.5, 3.5, 240, 450, 8)];
		loop(s, puff, 0.8);
		shade(s, puff, 0.9, 1.8);
	}
	dab(s, ellipse(tx, GROUND - 1, 22, 2.6, 16), YELLOW);
	return done(s, VIEW, [], marks);
}

// Nobody left: dust kicked up where the party ran off the page.
function gone(): string {
	const s = sheet(7301);
	for (const x of [12, 30, 48, 70, 96]) dust(s, x, GROUND, -1);
	for (const y of [GROUND - 28, GROUND - 18, GROUND - 8]) draw(s, [[2, y], [22, y]], 0.8);
	return done(s, VIEW, []);
}

writeShared();
write('if2-menu-fight', fight());
write('if2-menu-zap', zap());
write('if2-menu-gone', gone());
