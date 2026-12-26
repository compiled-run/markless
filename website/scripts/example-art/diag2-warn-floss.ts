// The cotton candy machine for Diagnostics "a warning names a real bug": a cart with a steel bowl, a flavour sign hung over it, a cloud of floss in three colours and a click dial on the front.
// Run from website/: node --experimental-strip-types scripts/example-art/diag2-warn-floss.ts
import { arc, dab, draw, loop, shade, sheet, write, YELLOW } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent } from './computed-chain-kit.ts';

const CART = '#9fd3c7';
const BOARD = '#fbf6ea';
const STEEL = '#c3c9d6';
const STEEL_IN = '#a9b1c0';
const PAPER = '#f4f1ea';
const KNOB = '#f4f1ea';
export const FLAVOURS = { Strawberry: '#f7a8c4', Blueberry: '#9cc3ea', Lemon: YELLOW } as const;

// The scene is 240 x 150 with the ground at y 142. The bowl's rim is centred on (120, 84).
const GROUND = 142;
const BOWL: P = [120, 84];
// Boxes in scene units; the CSS places each element on the same box.
export const FLOSS_BOX = [70, 30, 100, 62] as const;
export const BOWL_BOX = [52, 74, 136, 28] as const;
export const KNOB_BOX = [104, 107, 32, 32] as const;
const KNOB_C: P = [120, 123];

function scene(): string {
	const s = sheet(9101);
	const base = roundRect(58, 98, 182, GROUND - 2, 5, 4);
	const board = roundRect(54, 13, 186, 35, 4, 4);
	const back = [...arc(BOWL[0], BOWL[1], 62, 10, 180, 360, 24)];
	const marks = onAccent(s, () => {
		for (const x of [46, 194]) {
			const pole = box(x - 2, 6, x + 2, 100);
			dab(s, pole, STEEL);
			loop(s, pole, 1.2);
		}
		dab(s, board, BOARD);
		loop(s, board, 1.6);
		dab(s, base, CART);
		loop(s, base, 1.7);
		for (let x = 72; x < 182; x += 14) draw(s, [[x, 101], [x, GROUND - 5]], 0.8);
		const panel = roundRect(96, 101, 144, 139, 4, 3);
		dab(s, panel, BOARD);
		loop(s, panel, 1.3);
		Object.values(FLAVOURS).forEach((colour, i) => {
			const a = ((-50 + i * 50 - 90) * Math.PI) / 180;
			const [x, y] = [KNOB_C[0] + Math.cos(a) * 19, KNOB_C[1] + Math.sin(a) * 17];
			const spot = ellipse(x, y, 3, 3, 12);
			dab(s, spot, colour);
			loop(s, spot, 1);
		});
		for (const x of [66, 174]) {
			const foot = box(x - 4, GROUND - 2, x + 4, GROUND + 1);
			dab(s, foot, '#6b6560');
		}
		dab(s, [...back, ...arc(BOWL[0], BOWL[1] + 4, 56, 7, 360, 180, 20)], STEEL_IN);
		draw(s, back, 1.4);
		shade(s, box(148, 100, 180, GROUND - 4), -0.9, 3);
	});
	draw(s, [[0, GROUND], [240, GROUND]], 1.3);
	draw(s, [[44, 7], [196, 7]], 2);
	for (const x of [72, 168]) draw(s, [[x, 8], [x, 13]], 1.2);
	return finish(s, '0 0 240 150', [], marks);
}

// The bowl's front half, drawn over the floss so the floss sits in it.
function bowl(): string {
	const s = sheet(9131);
	const [cx, cy] = BOWL;
	const front: P[] = [...arc(cx, cy, 62, 10, 0, 180, 24), ...arc(cx, cy + 14, 54, 6, 180, 0, 20)];
	const marks = onAccent(s, () => {
		dab(s, front, STEEL);
		loop(s, [...arc(cx, cy, 62, 10, 0, 180, 24), ...arc(cx, cy + 14, 54, 6, 180, 0, 20)], 1.6);
		draw(s, arc(cx, cy + 2, 61, 10, 10, 170, 22), 0.9);
		shade(s, [...arc(cx, cy + 3, 60, 9, 10, 80, 10), ...arc(cx, cy + 13, 52, 5, 80, 10, 8)], -0.9, 1.8);
		for (const x of [cx - 36, cx + 30]) draw(s, [[x, cy + 12], [x + 6, cy + 13]], 0.8);
	});
	return finish(s, BOWL_BOX.join(' '), [], marks);
}

// One frame of floss: a big cloud of sugar wound on a paper cone standing in the bowl.
function cloud(s: Sheet, ox: number, colour: string) {
	const [cx, cy] = [ox + 50, 31];
	const puffs: [number, number, number][] = [
		[cx - 28, cy + 6, 13], [cx - 16, cy - 10, 15], [cx + 2, cy - 16, 16], [cx + 20, cy - 8, 14],
		[cx + 30, cy + 7, 12], [cx + 12, cy + 10, 15], [cx - 10, cy + 10, 15], [cx + 1, cy - 1, 15],
	];
	const cone: P[] = [[cx - 5, cy + 20], [cx + 5, cy + 20], [cx + 2, cy + 34], [cx - 2, cy + 34]];
	dab(s, cone, PAPER);
	loop(s, cone, 1.1);
	for (const [x, y, r] of puffs) dab(s, ellipse(x, y, r, r * 0.9, 20), colour);
	const inside = ([px, py]: P, skip: number) =>
		puffs.some(([x, y, r], i) => i !== skip && ((px - x) / r) ** 2 + ((py - y) / (r * 0.9)) ** 2 < 0.92);
	puffs.forEach(([x, y, r], i) => {
		let run: P[] = [];
		for (const point of arc(x, y, r, r * 0.9, 0, 360, 48)) {
			if (inside(point, i)) {
				if (run.length > 1) draw(s, run, 1.2);
				run = [];
			} else run.push(point);
		}
		if (run.length > 1) draw(s, run, 1.2);
	});
	for (const [x, y, r] of [puffs[0]!, puffs[4]!]) draw(s, arc(x - r * 0.2, y - r * 0.1, r * 0.6, r * 0.5, 160, 215, 5), 0.6);
	shade(s, [...arc(cx + 18, cy + 4, 20, 14, -40, 90, 10), ...arc(cx + 10, cy + 6, 10, 8, 90, -40, 8)], -0.9, 2.2);
}

function floss(): string {
	const s = sheet(9161);
	const marks = onAccent(s, () => Object.values(FLAVOURS).forEach((colour, i) => cloud(s, i * 100, colour)));
	return finish(s, '0 0 300 62', [], marks);
}

// The dial's knob: a round grip with a pointer line, upright; the CSS turns it to each flavour's spot.
function knob(): string {
	const s = sheet(9191);
	const [cx, cy] = KNOB_C;
	const grip = ellipse(cx, cy, 11, 11, 28);
	const marks = onAccent(s, () => {
		dab(s, grip, KNOB);
		loop(s, grip, 1.7);
		loop(s, ellipse(cx, cy, 7, 7, 20), 0.9);
		draw(s, [[cx, cy - 2], [cx, cy - 10]], 2.4);
		shade(s, [...arc(cx, cy, 11, 11, -30, 120, 10), ...arc(cx, cy, 7, 7, 120, -30, 8)], -0.9, 1.6);
	});
	return finish(s, KNOB_BOX.join(' '), [grip], marks);
}

write('diag2-floss-scene', scene());
write('diag2-floss-bowl', bowl());
write('diag2-floss-floss', floss());
write('diag2-floss-knob', knob());
