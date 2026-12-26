// The Components "your state reaches the component" take 4: a school corridor (three classroom doors, the floor), a round wall clock's face and its two hands, and the office's master clock unit with its setting knob.
import { YELLOW, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, box, finish, onAccent } from './computed-chain-kit.ts';

const WOOD = '#e2b47c';
const GREY = '#c9c4ba';
const tint = (s: Sheet, poly: P[], colour: string) =>
	void (s.wash += `<path fill="${colour}" opacity=".85" d="${pathOf(poly, true)}"/>`);

// The corridor, 240 x 230: three doors under where the clocks hang, then the office strip below.
function corridor(): string {
	const s = sheet(9801);
	const paper: P[][] = [];
	draw(s, [[0, 170], [240, 170.4]], 1.4);
	draw(s, [[0, 164], [240, 164.2]], 0.7);
	for (const x of [40, 120, 200]) {
		const door = box(x - 24, 76, x + 24, 164);
		const pane = box(x - 6, 86, x + 6, 118);
		paper.push(door);
		tint(s, door, WOOD);
		tint(s, pane, BLUE);
		paper.push(pane);
	}
	let marks = onAccent(s, () => {
		for (const x of [40, 120, 200]) {
			loop(s, box(x - 24, 76, x + 24, 164), 1.2);
			loop(s, box(x - 6, 86, x + 6, 118), 0.9);
			draw(s, [[x - 3, 90], [x - 5, 96]], 0.5);
			loop(s, roundRect(x + 13, 120, x + 20, 123, 1.2), 0.8);
			for (const y of [132, 150]) draw(s, [[x - 18, y], [x - 4, y + 0.3]], 0.4);
			shade(s, box(x + 18, 76, x + 24, 164), -0.9, 1.8);
		}
	});
	// A strip of pinned drawings between the doors.
	for (const [x, y] of [[80, 98], [160, 104]] as P[]) {
		const sheetOf = box(x - 7, y - 9, x + 7, y + 9);
		paper.push(sheetOf);
		loop(s, sheetOf, 0.7);
		dot(s, x, y - 7, 0.9);
		draw(s, [[x - 4, y + 4], [x - 1, y - 2], [x + 2, y + 2], [x + 5, y - 3]], 0.5);
	}
	// The office strip: the master clock unit's panel.
	const unit = roundRect(108, 182, 234, 226, 5);
	paper.push(unit);
	loop(s, unit, 1.3);
	loop(s, roundRect(116, 192, 172, 214, 3), 1);
	marks += onAccent(s, () => tint(s, roundRect(117, 193, 171, 213, 2.5), '#cfe0b4'));
	for (const [x, y] of [[112, 186], [230, 186], [112, 222], [230, 222]] as P[]) dot(s, x, y, 0.8);
	return finish(s, '0 0 240 230', paper, marks);
}

// A classroom clock's face, 48 x 48: rim, white dial, the hour marks.
function face(): string {
	const s = sheet(9851);
	const rim = ellipse(24, 24, 22, 22, 48);
	const dial = ellipse(24, 24, 19, 19, 40);
	tint(s, rim, '#2d2a24');
	tint(s, dial, '#fbf6ea');
	const marks = onAccent(s, () => {
		loop(s, rim, 1.2);
		loop(s, dial, 0.6);
		for (let h = 0; h < 12; h++) {
			const a = (h * 30 * Math.PI) / 180;
			const [ox, oy] = [Math.sin(a), -Math.cos(a)];
			const inner = h % 3 === 0 ? 13.2 : 15.2;
			draw(s, [[24 + ox * inner, 24 + oy * inner], [24 + ox * 17.6, 24 + oy * 17.6]], h % 3 === 0 ? 1.1 : 0.6);
		}
		dot(s, 24, 24, 1.6);
	});
	return finish(s, '0 0 48 48', [], marks);
}

// A hand pointing at 12 from the dial's centre, 48 x 48, so it turns about the middle.
function hand(length: number, width: number): string {
	const s = sheet(9861 + length);
	const blade: P[] = [[24 - width, 27], [24 - width * 0.6, 24 - length * 0.8], [24, 24 - length], [24 + width * 0.6, 24 - length * 0.8], [24 + width, 27]];
	const marks = onAccent(s, () => {
		s.ink += pathOf(blade, true);
		dot(s, 24, 24, width + 0.6);
	});
	return finish(s, '0 0 48 48', [], marks);
}

// The setting knob, 40 x 40: a ridged round knob with a white line to point by.
function knob(): string {
	const s = sheet(9871);
	const ring = ellipse(20, 20, 18, 18, 36);
	const top = ellipse(20, 20, 13, 13, 30);
	tint(s, ring, GREY);
	tint(s, top, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, ring, 1.1);
		for (let i = 0; i < 24; i++) {
			const a = (i * 15 * Math.PI) / 180;
			draw(s, [[20 + Math.cos(a) * 14.6, 20 + Math.sin(a) * 14.6], [20 + Math.cos(a) * 17.4, 20 + Math.sin(a) * 17.4]], 0.5);
		}
		loop(s, top, 0.9);
		draw(s, [[20, 9], [20, 18]], 2.2);
		shade(s, [[26, 10], [33, 20], [26, 30], [30, 20]], -0.9, 1.6);
	});
	return finish(s, '0 0 40 40', [], marks);
}

write('components-live3-corridor', corridor());
write('components-live3-corridor-face', face());
write('components-live3-corridor-hour', hand(11, 1.8));
write('components-live3-corridor-minute', hand(16, 1.2));
write('components-live3-corridor-knob', knob());
