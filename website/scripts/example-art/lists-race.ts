// The snail race on the Lists page: the track with its lettuce finish, the four racing snails in three poses, their shells for the standings board, the board itself, a rosette and confetti.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

const BODY = '#e9dfcc';
const LEAF = '#b9dc9a';

// Each snail's shell: its colour and the pattern painted on it.
const SHELLS = [
	{ colour: PINK, mark: 'spiral' },
	{ colour: YELLOW, mark: 'stripes' },
	{ colour: BLUE, mark: 'dots' },
	{ colour: GREEN, mark: 'zigzag' },
] as const;
type Mark = (typeof SHELLS)[number]['mark'];

const inner = (svg: string) => svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));

/** Cells side by side and stacked: `cells[row][column]`, each `w` x `h`. */
function grid(cells: string[][], w: number, h: number): string {
	const rows = cells.length;
	const cols = cells[0]?.length ?? 0;
	const body = cells
		.flatMap((row, r) =>
			row.map((cell, c) => `<svg x="${c * w}" y="${r * h}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inner(cell)}</svg>`),
		)
		.join('');
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cols * w} ${rows * h}">${body}</svg>`;
}

/** A shell centred at (cx, cy), radius r, with its painted mark; returns the dark marks on the pastel. */
function shell(s: Sheet, cx: number, cy: number, r: number, colour: string, mark: Mark): { outline: P[]; marks: string } {
	const outline = ellipse(cx, cy, r, r * 0.94, 26);
	dab(s, outline, colour);
	const marks = onAccent(s, () => {
		loop(s, outline, 1.4);
		const turns = Array.from({ length: 30 }, (_, i): P => {
			const a = (i / 30) * Math.PI * 3.4 + 0.6;
			const k = r * (0.82 - (i / 30) * 0.7);
			return [cx + Math.cos(a) * k, cy + Math.sin(a) * k * 0.94];
		});
		draw(s, turns, 0.9);
		if (mark === 'stripes')
			for (const dx of [-0.55, 0.05, 0.6]) draw(s, [[cx + dx * r - 1, cy - r * 0.62], [cx + dx * r + 1, cy + r * 0.62]], 1.2);
		if (mark === 'dots')
			for (const [dx, dy] of [[-0.5, -0.45], [0.45, -0.5], [-0.55, 0.4], [0.5, 0.45], [0, -0.7]]) dot(s, cx + dx! * r, cy + dy! * r, r * 0.09);
		if (mark === 'zigzag')
			draw(s, Array.from({ length: 7 }, (_, i): P => [cx - r * 0.75 + i * r * 0.25, cy + (i % 2 ? -0.28 : 0.28) * r]), 1.1);
		if (mark === 'spiral') draw(s, arc(cx, cy, r * 0.25, r * 0.24, 0, 300, 10), 1);
	});
	return { outline, marks };
}

type Pose = 'creep' | 'cheered' | 'won';

/** One snail facing right, 40 x 28, foot on y 25. */
function snail(seed: number, colour: string, mark: Mark, pose: Pose): string {
	const s = sheet(seed);
	const stretch = pose === 'cheered' ? 3 : 0;
	const lift = pose === 'won' ? 2 : 0;
	const foot: P[] = [
		[2, 25], [4, 22.5], [12, 21.5], [22, 21.5], [28 + stretch, 20], [31 + stretch, 15 - lift], [34 + stretch, 12 - lift],
		[37 + stretch, 13 - lift], [38 + stretch, 17 - lift], [36 + stretch, 22], [33 + stretch, 25],
	].map(([x, y]): P => [Math.min(x!, 39.5), y!]);
	dab(s, foot, BODY);
	const body = onAccent(s, () => {
		loop(s, foot, 1.3);
		for (const x of [8, 14, 20]) draw(s, [[x, 24.2], [x + 1.5, 23.5]], 0.6);
	});
	const sh = shell(s, 15, 14, 10, colour, mark);
	// Eye stalks, the eyes and the mouth.
	const [hx, hy] = [Math.min(35 + stretch, 37), 13 - lift];
	const stalks: [P, P][] =
		pose === 'cheered'
			? [[[hx - 1, hy], [hx - 1, hy - 11]], [[hx + 1.5, hy], [hx + 3, hy - 10]]]
			: pose === 'won'
				? [[[hx - 1, hy], [hx - 5, hy - 8]], [[hx + 1.5, hy], [hx + 5, hy - 8]]]
				: [[[hx - 1, hy], [hx - 3, hy - 8]], [[hx + 1.5, hy], [hx + 2, hy - 8]]];
	for (const [from, to] of stalks) draw(s, [from, [(from[0] + to[0]) / 2 + 0.6, (from[1] + to[1]) / 2], to], 0.9);
	const eyes = onAccent(s, () => {
		if (pose === 'cheered') draw(s, arc(hx + 1, hy + 4.5, 1.4, 1.6, 0, 360, 10), 0.8);
		else if (pose === 'won') draw(s, arc(hx + 1, hy + 3.6, 2, 1.6, 20, 160, 8), 0.8);
		else draw(s, [[hx, hy + 4], [hx + 2, hy + 4.2]], 0.7);
	});
	for (const [, to] of stalks) {
		if (pose === 'won') draw(s, arc(to[0], to[1] + 0.8, 1.4, 1.2, 200, 340, 6), 0.9);
		else dot(s, to[0], to[1], 1.3);
	}
	if (pose === 'cheered')
		for (const y of [9, 15, 21]) draw(s, [[-1 + (y % 2), y], [4 - (y === 15 ? 2 : 0), y]], 0.9);
	if (pose === 'won')
		for (const [x, y] of [[4, 4], [28, 3]] as P[]) {
			draw(s, [[x - 2.5, y], [x + 2.5, y]], 0.8);
			draw(s, [[x, y - 2.5], [x, y + 2.5]], 0.8);
		}
	return finish(s, '0 0 40 28', [sh.outline], body + sh.marks + eyes);
}

/** The shells alone, 20 x 20 each, for the standings. */
function shellIcon(seed: number, colour: string, mark: Mark): string {
	const s = sheet(seed);
	const sh = shell(s, 10, 10, 8.4, colour, mark);
	return finish(s, '0 0 20 20', [sh.outline], sh.marks);
}

// The track is 240 x 160: four lanes from y 16, each 34 deep, a start line at x 46 and the finish at x 208.
const LANES = [16, 50, 84, 118, 152];
const START = 46;
const LINE = 208;

function track(): string {
	const s = sheet(7301);
	const paper: P[][] = [];
	// Grass along the top edge and the bottom one.
	draw(s, [[0, LANES[0]!], [240, LANES[0]! - 0.5]], 1.4);
	draw(s, [[0, LANES[4]!], [240, LANES[4]! + 0.5]], 1.4);
	shade(s, box(0, LANES[4]! + 1.5, 240, 160), 0.6, 4);
	for (const x of [6, 52, 96, 140, 186, 232])
		for (const [dx, dy] of [[-2, -5], [0, -7], [2.5, -4.5]]) draw(s, [[x, LANES[0]!], [x + dx!, LANES[0]! + dy!]], 0.8);
	// Two daisies in the grass.
	const petals: P[][] = [];
	for (const [x, y] of [[74, 8], [160, 6]] as P[]) {
		draw(s, [[x, y + 2], [x - 0.5, LANES[0]! - 0.5]], 0.8);
		for (let i = 0; i < 6; i++) {
			const a = (i / 6) * Math.PI * 2;
			petals.push(ellipse(x + Math.cos(a) * 3, y + Math.sin(a) * 3, 1.8, 1.8, 8));
		}
		dab(s, ellipse(x, y, 1.8, 1.8, 8), YELLOW);
	}
	for (const p of petals) loop(s, p, 0.7);
	paper.push(...petals);
	// Chalk lanes, dashed between them.
	for (const y of LANES.slice(1, 4))
		for (let x = START + 4; x < LINE - 4; x += 10) draw(s, [[x, y], [x + 5, y + 0.2]], 0.7);
	draw(s, [[START, LANES[0]! + 1], [START + 0.5, LANES[4]! - 1]], 1.2);
	// The finish: a chequered strip.
	draw(s, [[LINE, LANES[0]!], [LINE, LANES[4]!]], 1);
	draw(s, [[LINE + 6, LANES[0]!], [LINE + 6, LANES[4]!]], 1);
	for (let i = 0; i < 23; i++) {
		const y = LANES[0]! + i * 6;
		const x = LINE + (i % 2) * 3;
		const sq = box(x, y, x + 3, Math.min(y + 6, LANES[4]!));
		shade(s, sq, -0.9, 1);
	}
	// A lettuce past the line, the prize: ruffled leaves round a pale heart.
	const ruffle = (cx: number, cy: number, r: number, from: number, to: number): P[] =>
		Array.from({ length: 41 }, (_, i): P => {
			const a = ((from + ((to - from) * i) / 40) * Math.PI) / 180;
			const k = r + Math.sin(a * 14) * 1.6;
			return [cx + Math.cos(a) * k, cy + Math.sin(a) * k * 0.9];
		});
	const head = ruffle(242, 84, 34, 90, 270);
	const heart = ruffle(244, 84, 17, 100, 260);
	dab(s, head, LEAF);
	dab(s, heart, '#dff0c6');
	const lettuce = onAccent(s, () => {
		loop(s, head, 1.3);
		draw(s, ruffle(243, 84, 25, 105, 255), 0.9);
		loop(s, heart, 1);
		for (const a of [130, 165, 200, 235]) {
			const r = (a * Math.PI) / 180;
			draw(s, [[242 + Math.cos(r) * 16, 84 + Math.sin(r) * 15], [242 + Math.cos(r) * 30, 84 + Math.sin(r) * 27]], 0.6);
		}
	});
	return finish(s, '0 0 240 160', paper, lettuce);
}

// The standings board, 240 x 100: a frame of planks, paper inside, ruled for four rows of 20 from y 10.
function board(): string {
	const s = sheet(7401);
	const outer = roundRect(4, 2, 236, 98, 4);
	const inside = roundRect(12, 9, 228, 91, 2);
	const frame: P[] = [...outer, outer[0]!, ...inside.toReversed(), inside.at(-1)!];
	dab(s, frame, '#e8c99a');
	const wood = onAccent(s, () => {
		loop(s, outer, 1.6);
		loop(s, inside, 1.2);
		for (const [a, b] of [[[20, 5.5], [90, 5.8]], [[140, 95], [210, 94.6]], [[7.5, 30], [7.8, 70]], [[232.5, 20], [232.2, 52]]] as [P, P][])
			draw(s, [a, b], 0.5);
		for (const [x, y] of [[8, 6], [232, 6], [8, 94], [232, 94]] as P[]) dot(s, x, y, 0.9);
	});
	for (const y of [30, 50, 70]) draw(s, [[18, y], [222, y + 0.3]], 0.5);
	return finish(s, '0 0 240 100', [inside], wood);
}

/** A rosette, 20 x 28, for the winner's row. */
function rosette(): string {
	const s = sheet(7501);
	const tails: P[][] = [[[6, 12], [3, 27], [7, 24], [9, 27], [10, 14]], [[10, 14], [12, 27], [14, 24], [17, 27], [14, 12]]];
	for (const t of tails) dab(s, t, BLUE);
	const ring = Array.from({ length: 24 }, (_, i): P => {
		const a = (i / 24) * Math.PI * 2;
		const r = i % 2 ? 8.4 : 9.6;
		return [10 + Math.cos(a) * r, 10 + Math.sin(a) * r];
	});
	dab(s, ring, YELLOW);
	const marks = onAccent(s, () => {
		for (const t of tails) loop(s, t, 1);
		loop(s, ring, 1.1);
		loop(s, ellipse(10, 10, 5, 5, 16), 1);
		draw(s, [[9, 8], [10.5, 7], [10.5, 13]], 1.1);
	});
	return finish(s, '0 0 20 28', [], marks);
}

/** Confetti over a 240 x 240 tile, in the scene's pastels. */
function confetti(): string {
	const s = sheet(7601);
	const colours = [PINK, YELLOW, BLUE, GREEN, RED];
	let n = 0;
	const bits: P[][] = [];
	for (let y = 8; y < 240; y += 26)
		for (let x = 10 + ((y / 26) % 2) * 13; x < 240; x += 31) {
			const a = ((n * 47) % 180) * (Math.PI / 180);
			const [c, d] = [Math.cos(a) * 3.2, Math.sin(a) * 3.2];
			const [e, f] = [-Math.sin(a) * 1.4, Math.cos(a) * 1.4];
			const bit: P[] = [[x - c - e, y - d - f], [x + c - e, y + d - f], [x + c + e, y + d + f], [x - c + e, y - d + f]];
			dab(s, bit, colours[n % colours.length]!);
			bits.push(bit);
			n += 1;
		}
	const marks = onAccent(s, () => {
		for (const bit of bits) loop(s, bit, 0.7);
	});
	return finish(s, '0 0 240 240', [], marks);
}

const poses: Pose[] = ['creep', 'cheered', 'won'];
write('ls-race-track', track());
write('ls-race-board', board());
write('ls-race-snails', grid(SHELLS.map(({ colour, mark }, i) => poses.map((pose, j) => snail(7101 + i * 10 + j, colour, mark, pose))), 40, 28));
write('ls-race-shells', grid([SHELLS.map(({ colour, mark }, i) => shellIcon(7201 + i, colour, mark))], 20, 20));
write('ls-race-rosette', rosette());
write('ls-race-confetti', confetti());
