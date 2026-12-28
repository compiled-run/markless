// The growing dominoes for The big idea "the page arrives finished": five dominoes, each 1.37 times taller than the last, and the floor they stand on.
// Run from website/: node --experimental-strip-types scripts/example-art/idea2-arrive-dominoes.ts
import { dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

// Must match chain.tsui in pages/_idea2-arrive-1.mdx: height 23 * 1.37 ** n, width 0.34 of it.
const COUNT = 5;
const IVORY = '#fbf4e1';
const EDGES = ['#f2917f', '#ffd84d', '#a8d58e', '#9fd3e0', '#c9b6e4'];
// Pips on the upper and lower half of each face; the giant is a double six.
const FACES: [number, number][] = [[1, 2], [3, 1], [2, 4], [5, 3], [6, 6]];
const PIPS: Record<number, P[]> = {
	1: [[0.5, 0.5]],
	2: [[0.25, 0.25], [0.75, 0.75]],
	3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
	4: [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]],
	5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
	6: [[0.25, 0.2], [0.75, 0.2], [0.25, 0.5], [0.75, 0.5], [0.25, 0.8], [0.75, 0.8]],
};

// Drawn K times larger than the scene units it is shown at, so the pen's wobble stays small on the little ones.
const K = 4;

function domino(n: number): string {
	const s = sheet(8100 + n * 37);
	const h = 23 * 1.37 ** n * K;
	const w = 0.34 * h;
	const face = 0.76 * w;
	const r = 0.05 * h;
	const pen = Math.min(1.6 * K, 1.25 * K * (1 + n * 0.1));
	const front = roundRect(pen, pen, face, h - pen, r);
	const side: P[] = [[face, pen + r * 0.6], [w - pen, pen + r * 1.4], [w - pen, h - pen - r * 0.6], [face, h - pen]];
	const marks = onAccent(s, () => {
		dab(s, front, IVORY);
		dab(s, side, EDGES[n]!);
		loop(s, front, pen);
		loop(s, side, pen * 0.9);
		shade(s, side, -1.1, 0.9 * K);
		draw(s, [[face * 0.14, h / 2], [face * 0.88, h / 2]], pen * 0.7);
		const [top, bottom] = FACES[n]!;
		const half = (count: number, y0: number) => {
			for (const [px, py] of PIPS[count]!) dot(s, pen + (face - 2 * pen) * px, y0 + (h / 2 - 2 * pen) * py, Math.max(0.6 * K, 0.055 * face));
		};
		half(top, pen * 1.2);
		half(bottom, h / 2 + pen * 0.8);
	});
	return finish(s, `0 0 ${w.toFixed(1)} ${h.toFixed(1)}`, [], marks);
}

// The floor: 200 x 96 scene units, its line at y 92.
function floor(): string {
	const s = sheet(8001);
	draw(s, [[1, 92], [199, 92]], 1.6);
	shade(s, [[3, 93.2], [197, 93.2], [197, 95.6], [3, 95.6]], -0.9, 2.6);
	return finish(s, '0 0 200 96');
}

for (let n = 0; n < COUNT; n++) write(`idea2-domino-${n}`, domino(n));
write('idea2-floor', floor());
