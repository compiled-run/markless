// The falling arrows, their line, the wall chart and the flamingo's falls and final poses for the dance mat trial. Run from website/: node scripts/example-art/reading-tsui-mat-2.ts
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { IDLE, STAND, bird, sheet, sparkles, step, sway } from './reading-tsui-mat-kit.ts';
import type { Pose } from './reading-tsui-mat-kit.ts';
import { Drawing, curve, shift, turn } from './reading-tsui-value-2-kit.ts';
import type { P } from './reading-tsui-value-2-kit.ts';

const COLOURS = ['#f7a8bf', '#f7dc7a', '#a9d8ea', '#b5dfa5'];
const PALE = '#e9dfc8';
const TURNS = [-90, 0, 180, 90];
const YELLOW = '#f7dc7a';
const PAPER = '#fdf3d8';
const name = (part: string) => `reading-tsui-mat-2-${part}`;

const arrow = (k = 1): P[] => ([[0, -15], [15, 1], [6.5, 1], [6.5, 14], [-6.5, 14], [-6.5, 1], [-15, 1]] as P[]).map(([x, y]) => [20 + x * k, 20 + y * k]);
const star = (x: number, y: number, r: number, points = 5): P[] =>
	Array.from({ length: points * 2 }, (_, i) => {
		const [a, l] = [(i * Math.PI) / points - Math.PI / 2, i % 2 ? r * 0.45 : r];
		return [x + Math.cos(a) * l, y + Math.sin(a) * l] as P;
	});

// Left, up, down, right in 40 x 40 frames: falling, then grey and cracked for a missed one.
const notes = new Drawing(7100);
for (const [row, dull] of [false, true].entries())
	TURNS.forEach((deg, i) => {
		const at = shift(turn(arrow(), deg, [20, 20]), i * 40, row * 40);
		notes.piece(at, dull ? '#c9c2b4' : COLOURS[i]!, 2.6);
		if (dull) notes.line([[i * 40 + 17, row * 40 + 12], [i * 40 + 22, row * 40 + 19], [i * 40 + 18, row * 40 + 23], [i * 40 + 23, row * 40 + 29]], 1.6);
	});
notes.save(name('notes'), '0 0 160 80');

// The line: four empty arrows waiting to be filled, 28 apart in a 240 wide scene.
const line = new Drawing(7200);
TURNS.forEach((deg, i) => {
	const shape = turn(arrow(1.16), deg, [20, 20]).map(([x, y]): P => [x * 0.7 + i * 28, y * 0.7]);
	line.paper(shape);
	line.edge(shape, 1.4, 'page');
});
line.save(name('line'), '0 0 112 28');

const spark = new Drawing(7300);
spark.piece(star(30, 30, 27, 8), '#fff0a8', 1.8);
spark.save(name('spark'), '0 0 60 60');

// A lamp in three states, 34 x 34 frames: off, lit, broken.
const lampAt = (d: Drawing, x: number, y: number, k: number, state: 0 | 1 | 2) => {
	if (state === 1) for (let i = 0; i < 8; i++) d.line(turn([[x, y - 15.5 * k], [x, y - 12 * k]], i * 45, [x, y]), 1.8 * k, 'on');
	d.piece(ellipse(x, y, 10 * k, 10 * k, 26), ['#d9d3c6', '#ffd84f', '#b9b1a3'][state]!, 2.2 * k);
	if (state === 1) d.solid(star(x, y + 0.5, 5.5 * k));
	else if (state === 2) d.line([[x - 6 * k, y - 7 * k], [x + k, y - 2 * k], [x - 3 * k, y + 2 * k], [x + 5 * k, y + 8 * k]], 1.9 * k);
};
const lamps = new Drawing(7400);
([0, 1, 2] as const).forEach((state) => lampAt(lamps, 17 + state * 34, 17, 1, state));
lamps.save(name('lamps'), '0 0 102 34');

// The three moves on the chart, each ending in a pose of its own, drawn twice so it moves.
const umbrella = (droop: number): Pose => ({ ...STAND.up, wings: [92 - droop, 58 + droop, 236 + droop, 52 + droop * 1.4], glad: true });
const sock = (kick: number): Pose => ({ ...STAND.left, body: [122, 184, -24], wings: [70, 96, 214, 96], near: [238 + kick / 3, 300, 0, 76 + kick], glad: true });
const bus = (wave: number): Pose => ({ ...STAND.right, body: [170, 184, -20], neck: [240, 146, 232, 112], head: [250, 92, 14], wings: [176 + wave, 66 + wave / 3, 62, 172], glad: true });
const FINALS: [Pose, Pose][] = [[umbrella(0), umbrella(12)], [sock(0), sock(22)], [bus(0), bus(-34)]];
const LAST = ['up', 'left', 'right'] as const;
const AIR: Pose[] = [
	{ dir: -1, body: [156, 160, 0], neck: [104, 134, 142, 108], head: [128, 88, 14], wings: [70, 74, 240, 72], far: [120, 280, 180, 34], near: [186, 286, 180, 34], glad: true },
	{ dir: -1, body: [150, 168, -16], neck: [90, 160, 104, 122], head: [84, 100, 6], wings: [58, 200, 246, 120], far: [92, 290, 180, 30], near: [220, 280, 180, 60], glad: true },
	{ dir: 1, body: [156, 166, -12], neck: [216, 142, 196, 108], head: [222, 92, 14], wings: [230, 200, 60, 110], far: [230, 286, 0, 50], near: [110, 290, 0, 26], glad: true },
];
const gather: Pose = { ...sway(IDLE, 0, 26, [0, 42]), wings: [214, 230, 226, 240], glad: true };
sheet(name('finals'), FINALS.map(([a, b], i) => [step(LAST[i]!)[3]!, gather, AIR[i]!, sparkles() + bird(a), sparkles() + bird(b)]));

// The fall: a stumble, then on its back with its feet in the air, getting up, standing.
const back = (kick: number): Pose => ({ dir: -1, body: [150, 318, 176], neck: [204, 330, 226, 346], head: [246, 334, 74], wings: [66, 344, 196, 392], far: [124, 316, 200, 118 + kick], near: [172, 320, 340, 124 - kick] });
const stars = (lean: number) =>
	[[222, 288], [254, 272], [284, 292]].map(([x, y], i) => `<path fill="${YELLOW}" stroke="#2d2a24" stroke-width="2" stroke-linejoin="round" d="M${star(x! + lean, y! + (i % 2 ? -lean : lean), 12).map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join('L')}Z"/>`).join('');
const stumble: Pose = { ...IDLE, body: [176, 206, 24], neck: [128, 166, 166, 134], head: [156, 106, 40], wings: [92, 120, 270, 160], far: [104, 296, 200, 52] };
const getUp: Pose = { ...IDLE, body: [162, 222, -6], neck: [102, 210, 122, 176], head: [100, 150, -12], wings: [96, 226, 244, 232] };
sheet(name('fall'), [[stumble, bird(back(0)) + stars(0), bird(back(16)) + stars(5), getUp, IDLE]]);

// The wall chart: a pinned sheet with a row of 34 for each move: arrows, lamp, the pose in black. The names are type.
const chart = new Drawing(7700);
chart.piece(curve([[3, 4], [30, 2.5], [60, 2.8], [90, 2.5], [117, 4], [118, 40], [117.4, 74], [118, 110], [117, 144], [90, 145.4], [60, 145], [30, 145.4], [3, 144], [2, 110], [2.6, 74], [2, 40]], true, 5), PAPER, 1.8);
for (const y of [38.5, 72.5, 106.5]) chart.line([[6, y], [114, y + 0.6]], 0.8);
const DANCES = [[0, 0, 1], [0, 3, 0], [3, 3, 3]];
DANCES.forEach((dance, row) => {
	dance.forEach((lane, i) => chart.piece(turn(arrow(), TURNS[lane]!, [20, 20]).map(([x, y]): P => [x * 0.36 + 4 + i * 13.5, y * 0.36 + 6.5 + row * 34]), PALE, 1.1));
	lampAt(chart, 54, 13.7 + row * 34, 0.55, 0);
});
for (const x of [12, 108]) chart.piece(ellipse(x, 4, 2.6, 2.6, 16), '#ee7f9f', 1.1);
const black = (p: Pose) => bird(p).replace(/fill="(?!none)[^"]*"/g, 'fill="#2d2a24"').replace(/stroke="[^"]*"/g, 'stroke="#2d2a24"').replace(/class="(?:tip|halo)"/g, '');
FINALS.forEach(([pose], row) => { chart.parts.push(`<svg x="88" y="${7 + row * 34}" width="28" height="30" viewBox="30 40 290 290">${black(pose)}</svg>`); });
chart.save(name('chart'), '-1 0 122 148');

// Paper confetti for a clean round.
const paper = new Drawing(7500);
for (let i = 0; i < 18; i++) {
	const [x, y] = [8 + ((i * 41) % 98), 6 + ((i * 53) % 96)];
	paper.piece(turn(roundRect(x - 4, y - 2.5, x + 4, y + 2.5, 1), i * 47, [x, y]), COLOURS[i % 4]!, 1.2);
}
paper.save(name('confetti'), '0 0 112 110');

// At rest: the first arrow hangs over the line, where it starts to fall.
const rest = new Drawing(7600);
rest.piece(turn(arrow(), -90, [20, 20]).map(([x, y]): P => [x * 0.7, y * 0.7 + 8]), COLOURS[0]!, 1.8);
rest.save(name('rest'), '0 0 112 146');
