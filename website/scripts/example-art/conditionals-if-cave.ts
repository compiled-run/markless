// The dark cave, for the Conditionals "@if / @else" variants: a cave mouth, the dark with two eyes in it, and the same cave lit by the torch you hold up, a dragon on its hoard.
import { box, finish, onAccent } from './computed-chain-kit.ts';
import { YELLOW, dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { adventurer, dragon, hoard, sweat } from './conditionals-if-kit.ts';

// The scene is 240 x 170, ground at y 150. The cave mouth spans x 72 to 236; the hero stands outside it on the left.
const GROUND = 150;
const VIEW = '0 0 240 170';
const MOUTH: P[] = [[72, GROUND], [74, 96], [86, 56], [108, 30], [140, 18], [176, 18], [208, 30], [228, 56], [236, 96], [238, GROUND]];
const DRAGON = { x: 156, foot: GROUND - 12, k: 0.92 };

// The hill the cave is cut into, a few stones, and the path to it.
function hill(): string {
	const s = sheet(6101);
	draw(s, [[0, GROUND], [240, GROUND + 0.5]], 1.8);
	shade(s, box(0, GROUND + 1.5, 240, 170), 0.6, 4);
	draw(s, [[0, 70], [30, 40], [60, 20], [96, 6], [140, 2]], 1.5);
	draw(s, MOUTH, 2);
	// The rock round the mouth, hatched dark, with cracks.
	const rock: P[] = [[0, GROUND], [0, 70], [30, 40], [60, 20], [96, 6], [140, 2], [240, 0], [240, GROUND], ...MOUTH.slice().reverse()];
	shade(s, rock, -0.9, 3.6);
	for (const [x, y, dx, dy] of [[30, 90, 8, 10], [50, 60, 10, 4], [60, 120, -6, 12], [120, 8, 12, 4]] as const) draw(s, [[x, y], [x + dx, y + dy], [x + dx + 4, y + dy + 6]], 1);
	for (const [x, y, r] of [[20, 146, 6], [36, 147, 4], [62, 146, 5]] as const) loop(s, ellipse(x, y, r * 1.3, r * 0.8, 12), 1.2);
	return finish(s, VIEW, []);
}

// The dark: the mouth filled, two eyes where the dragon's are, the hero with the torch down.
function dark(): string {
	const s = sheet(6201);
	const heads: P[][] = [];
	let marks = adventurer(s, { kind: 'hero', x: 36, foot: GROUND, dir: 1, pose: 'stand', size: 1.3, paper: heads, torch: 'out' });
	const eyes = [-1, 1].map((side) => [DRAGON.x + side * 8 * DRAGON.k, DRAGON.foot - 101 * DRAGON.k] as P);
	for (const [x, y] of eyes) {
		const eye: P[] = [[x - 8, y + 1], [x - 3, y - 4], [x + 5, y - 3], [x + 8, y + 1], [x + 1, y + 4]];
		dab(s, eye, YELLOW);
		marks += onAccent(s, () => {
			loop(s, eye, 1);
			draw(s, [[x, y - 3.5], [x, y + 3.5]], 2);
		});
	}
	// A question over the hero.
	draw(s, [[32, 70], [36, 65], [41, 67], [40, 73], [37, 76], [37, 81]], 1.4);
	draw(s, [[37, 86], [37.4, 86.6]], 2.6);
	return finish(s, VIEW, heads, marks, [MOUTH]);
}

// Lit: the dragon on its hoard, and the hero with the torch held high.
function lit(): string {
	const s = sheet(6301);
	let marks = hoard(s, DRAGON.x, GROUND, 150, 22);
	const paper: P[][] = [];
	marks += dragon(s, DRAGON.x, DRAGON.foot, DRAGON.k);
	marks += hoard(s, DRAGON.x - 34, GROUND, 60, 12) + hoard(s, DRAGON.x + 44, GROUND, 56, 10);
	marks += adventurer(s, { kind: 'hero', x: 36, foot: GROUND, dir: 1, pose: 'swing', size: 1.3, paper, torch: 'lit' });
	sweat(s, 30, 84);
	// The torchlight, a few short rays.
	for (const [dx, dy] of [[-12, -4], [-8, -14], [4, -18], [14, -8]] as P[]) draw(s, [[60 + dx, 64 + dy], [60 + dx * 1.5, 64 + dy * 1.5]], 0.9);
	return finish(s, VIEW, paper, marks);
}

write('if-cave-hill', hill());
write('if-cave-dark', dark());
write('if-cave-lit', lit());
