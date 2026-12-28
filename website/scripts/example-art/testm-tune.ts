// The strip music box for "A test presses the real component": the beam, the two spools, the box, the crank, the carriage and the strip's paper.
// Run from website/: node --experimental-strip-types scripts/example-art/testm-tune.ts
import { arc, box, dab, dot, draw, ellipse, finish, loop, part, roundRect, sheet } from './pages-run-kit.ts';
import type { P, Sheet } from './pages-run-kit.ts';
import { shade } from './kit.ts';
import { save } from './pages-round3-save.ts';

const BRASS = '#e3c27a';
const STEEL = '#c9c5bd';
const WOOD = '#d9b68a';
const PAPER = '#f6efdc';
const FELT = '#e07a6a';

/** A spool at (cx, cy): the paper wound on it, brass cheeks and the axle. */
function spool(s: Sheet, cx: number, cy: number) {
	const roll = ellipse(cx, cy, 17, 17, 40);
	dab(s, roll, PAPER);
	loop(s, roll, 1.5);
	for (const r of [14, 11, 8.5]) draw(s, arc(cx, cy, r, r, 200, 520, 24), 0.5);
	const cheek = ellipse(cx, cy, 6, 6, 20);
	dab(s, cheek, BRASS);
	loop(s, cheek, 1.2);
	dot(s, cx, cy, 1.3);
}

// The backdrop, 240 x 90: a wooden beam, the spools the strip winds off and on, the brass rail the carriage runs on, and the box with its comb.
{
	const s = sheet(52001);
	const marks = part(s, () => {
		const beam = box(-2, 1, 242, 11);
		dab(s, beam, WOOD);
		loop(s, beam, 1.6);
		for (const y of [4, 7.5]) draw(s, [[6, y], [70, y + 0.6], [150, y - 0.4], [234, y + 0.3]], 0.5);
		shade(s, box(0, 8, 240, 11), -0.9, 2);
		for (const x of [30, 210]) {
			const bracket = box(x - 2.5, 11, x + 2.5, 36);
			dab(s, bracket, BRASS);
			loop(s, bracket, 1.1);
		}
		for (const x of [14, 226]) {
			const post = box(x - 2, 11, x + 2, 75);
			dab(s, post, BRASS);
			loop(s, post, 1.1);
			dot(s, x, 15, 0.9);
		}
		const rail = roundRect(10, 72, 230, 77, 2.5);
		dab(s, rail, BRASS);
		loop(s, rail, 1.3);
		draw(s, [[14, 73.6], [226, 73.6]], 0.4);
		const back = roundRect(92, 9, 148, 64, 4);
		dab(s, back, BRASS);
		loop(s, back, 1.8);
		shade(s, box(93, 52, 147, 63), -0.9, 2.2);
		for (const [x, y] of [[97, 14], [143, 14], [97, 59], [143, 59]] as P[]) {
			loop(s, ellipse(x, y, 1.8, 1.8, 10), 0.7);
			draw(s, [[x - 1.2, y - 0.4], [x + 1.2, y + 0.4]], 0.5);
		}
		spool(s, 30, 35);
		spool(s, 210, 35);
		const bridge = roundRect(92, 9, 148, 19, 3);
		dab(s, bridge, BRASS);
		loop(s, bridge, 1.6);
		// The cylinder's pin wheel peeks over the bridge.
		const drum = roundRect(104, 4, 136, 11, 3);
		dab(s, drum, STEEL);
		loop(s, drum, 1.1);
		for (let x = 107; x < 135; x += 4) dot(s, x, 7.5, 0.7);
		const pointer: P[] = [[116, 19], [124, 19], [120, 24]];
		dab(s, pointer, FELT);
		loop(s, pointer, 0.9);
		// The steel comb under the strip, a tooth for each note.
		const comb = box(100, 50, 140, 56);
		dab(s, comb, STEEL);
		loop(s, comb, 1);
		for (let x = 102; x < 140; x += 3) draw(s, [[x, 50.5], [x, 55.5]], 0.5);
		const pin = box(118.5, 56, 121.5, 72);
		dab(s, pin, STEEL);
		loop(s, pin, 0.9);
	});
	save('testm-back', finish(s, '0 0 240 90', [], marks));
}

// The open lid above the beam, 240 x 52: a wooden panel with an inlaid oval and a star, on two brass hinges.
{
	const s = sheet(52051);
	const marks = part(s, () => {
		const lid: P[] = [[62, 50], [178, 50], [170, 6], [70, 6]];
		dab(s, lid, WOOD);
		loop(s, lid, 1.8);
		const rim: P[] = [[70, 46], [170, 46], [164, 11], [76, 11]];
		loop(s, rim, 0.9);
		for (const y of [16, 24, 33, 41]) draw(s, [[80, y], [110, y + 0.5], [140, y - 0.4], [160, y + 0.3]], 0.4);
		const oval = ellipse(120, 28, 24, 12, 36);
		dab(s, oval, '#f2e3c4');
		loop(s, oval, 1.1);
		const star: P[] = Array.from({ length: 10 }, (_, k) => {
			const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
			const r = k % 2 ? 3.4 : 8;
			return [120 + Math.cos(a) * r, 28 + Math.sin(a) * r] as P;
		});
		dab(s, star, '#f2cf8c');
		loop(s, star, 0.9);
		shade(s, [[62, 50], [72, 50], [76, 11], [70, 6]], -0.9, 2);
		for (const x of [84, 156]) {
			const hinge = box(x - 6, 47, x + 6, 52);
			dab(s, hinge, BRASS);
			loop(s, hinge, 0.9);
			dot(s, x, 49.5, 0.7);
		}
	});
	save('testm-lid', finish(s, '0 0 240 52', [], marks));
}

// The crank, 60 x 60, turning on the left spool's axle at its centre: a brass arm and a wooden knob.
{
	const s = sheet(52201);
	const marks = part(s, () => {
		const arm = roundRect(26.5, 6, 33.5, 32, 3);
		dab(s, arm, BRASS);
		loop(s, arm, 1.3);
		const hub = ellipse(30, 30, 6.5, 6.5, 20);
		dab(s, hub, BRASS);
		loop(s, hub, 1.3);
		dot(s, 30, 30, 1.6);
		const knob = ellipse(30, 7, 7, 6, 22);
		dab(s, knob, WOOD);
		loop(s, knob, 1.4);
		draw(s, arc(30, 7, 4, 3.4, 200, 290, 6), 0.6);
	});
	save('testm-crank', finish(s, '0 0 60 60', [], marks));
}

// The carriage that rides the rail, 24 x 10.
{
	const s = sheet(52301);
	const marks = part(s, () => {
		const block = roundRect(4, 1, 20, 9, 2);
		dab(s, block, BRASS);
		loop(s, block, 1.1);
		dot(s, 7.5, 5, 0.7);
		dot(s, 16.5, 5, 0.7);
	});
	save('testm-carriage', finish(s, '0 0 24 10', [], marks));
}

// What hangs from it, 48 x 70 in two frames: the plunger with its felt pad, then the reading lens on a stem.
{
	const s = sheet(52351);
	const marks = part(s, () => {
		const rod = box(10.6, 0, 13.4, 63);
		dab(s, rod, STEEL);
		loop(s, rod, 0.9);
		const pad = roundRect(5, 62, 19, 69, 2);
		dab(s, pad, FELT);
		loop(s, pad, 1.1);
		for (let x = 7.5; x < 18; x += 2.5) draw(s, [[x, 63.5], [x + 0.6, 67.5]], 0.4);
		const stem = box(34.8, 0, 37.2, 57);
		dab(s, stem, STEEL);
		loop(s, stem, 0.8);
		const ring = ellipse(36, 63, 6.5, 6.5, 24);
		dab(s, ring, BRASS);
		loop(s, ring, 1.3);
		const glass = ellipse(36, 63, 4.4, 4.4, 20);
		dab(s, glass, '#d7ecf5');
		loop(s, glass, 0.7);
		draw(s, arc(36, 63, 2.8, 2.8, 200, 260, 4), 0.6);
	});
	save('testm-rod', finish(s, '0 0 48 70', [], marks));
}

// The strip's paper, 160 x 22 in two frames: a step with its round hole, then the check with its slot.
{
	const s = sheet(52401);
	const marks = part(s, () => {
		for (const [x, w] of [[0, 80], [80, 80]]) {
			const paper = box(x, 1, x + w, 21);
			dab(s, paper, PAPER);
			draw(s, [[x, 1.2], [x + w, 0.9]], 0.9);
			draw(s, [[x, 20.8], [x + w, 21.1]], 0.9);
			for (const y of [5, 17]) draw(s, [[x + 2, y], [x + w - 2, y]], 0.25);
			draw(s, [[x + w - 0.5, 3], [x + w - 0.5, 19]], 0.3);
		}
		const hole = ellipse(8, 11, 3.2, 3.2, 16);
		dab(s, hole, '#3a352c');
		loop(s, hole, 0.8);
		const slot = roundRect(85, 8, 93, 14, 2.5);
		dab(s, slot, '#3a352c');
		loop(s, slot, 0.8);
	});
	save('testm-paper', finish(s, '0 0 160 22', [], marks));
}
