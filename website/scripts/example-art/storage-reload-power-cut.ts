// The kitchen for the Storage "still there after a reload" power cut: a fuse box by the door, a microwave on the counter and a battery wall clock with its setting knob.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 240 with the floor at y 238. The wall clock's face is centred at (84, 68), radius 50; its knob at (188, 68), radius 20.
const FLOOR = 238;
const CLOCK: P = [84, 68];
const FACE = 50;
const GREEN_LIT = '#7be0a4';
const PANEL = '#24302a';

function kitchen(): string {
	const s = sheet(7301);
	const paper: P[][] = [];
	draw(s, [[0, FLOOR], [240, FLOOR + 0.4]], 1.8);

	// A small window, night outside.
	const glass = roundRect(198, 2, 236, 29, 2);
	paper.push(glass);
	dab(s, glass, BLUE);
	const glassInk = onAccent(s, () => {
		loop(s, glass, 1.4);
		draw(s, [[217, 2], [217, 29]], 1);
		draw(s, [[198, 15.5], [236, 15.5]], 1);
		draw(s, [...arc(228, 9, 4, 4, 60, 300, 10), ...arc(230.2, 8.2, 3.2, 3.7, 255, 115, 8)], 0.9);
		for (const [x, y] of [[204, 8], [209, 23], [226, 24]] as P[]) dot(s, x, y, 0.7);
	});
	draw(s, [[195, 32], [239, 32]], 1.6);

	// The wall clock: rim, hour marks, and the knob's stem on its right.
	const rim = ellipse(CLOCK[0], CLOCK[1], FACE + 4, FACE + 4, 60);
	paper.push(rim);
	loop(s, rim, 2.2);
	loop(s, ellipse(CLOCK[0], CLOCK[1], FACE, FACE, 56), 1.2);
	shade(s, arc(CLOCK[0], CLOCK[1], FACE + 4, FACE + 4, -40, 70, 14).concat(arc(CLOCK[0], CLOCK[1], FACE + 0.5, FACE + 0.5, 70, -40, 14)), -0.9, 1.6);
	for (let m = 0; m < 60; m++) {
		const a = (m * 6 * Math.PI) / 180;
		const [sx, sy] = [Math.sin(a), -Math.cos(a)];
		const inner = m % 15 === 0 ? 11 : m % 5 === 0 ? 7.5 : 3;
		draw(s, [[CLOCK[0] + sx * (FACE - inner), CLOCK[1] + sy * (FACE - inner)], [CLOCK[0] + sx * (FACE - 2.5), CLOCK[1] + sy * (FACE - 2.5)]], m % 15 === 0 ? 2.2 : m % 5 === 0 ? 1.4 : 0.6);
	}
	const stem: P[] = [[137, 64], [170, 64], [170, 72], [137, 72]];
	paper.push(stem);
	loop(s, stem, 1.2);
	shade(s, [[137, 69], [170, 69], [170, 72], [137, 72]], -0.9, 1.4);

	// The fuse box beside the microwave: its clear cover up, three trip switches and the main one.
	const fuse: P[] = [[196, 140], [236, 140], [236, 196], [196, 196]];
	paper.push(fuse);
	loop(s, fuse, 1.6);
	draw(s, [[196, 172], [236, 172]], 1.1);
	draw(s, [[198, 140], [200, 130], [232, 130], [234, 140]], 0.9);
	for (let i = 0; i < 4; i++) {
		const x = 200 + i * 8 + (i ? 3 : 0);
		const w = i ? 6 : 9;
		loop(s, roundRect(x, 146, x + w, 166, 1), 1);
		loop(s, roundRect(x + 1.5, 148, x + w - 1.5, 154, 0.8), 0.8);
		draw(s, [[x + 1, 161], [x + w - 1, 161]], 0.6);
	}
	shade(s, [[226, 174], [235, 174], [235, 195], [226, 195]], -0.9, 3);

	// The counter and its cupboards.
	const top: P[] = [[0, 200], [240, 200], [240, 207], [0, 207]];
	paper.push(top);
	loop(s, top, 1.6);
	for (const x of [4, 120, 236]) draw(s, [[x, 207], [x, FLOOR]], 1.3);
	draw(s, [[6, 211], [234, 211]], 0.7);
	for (const x of [112, 128]) draw(s, [[x, 218], [x, 230]], 1.8);
	shade(s, [[0, 207.5], [240, 207.5], [240, 211], [0, 211]], -0.9, 2.4);

	// The microwave: door window, handle, control panel with its display and keypad.
	const body = roundRect(18, 138, 186, 200, 5);
	paper.push(body);
	loop(s, body, 1.9);
	const window = roundRect(28, 147, 112, 192, 4);
	loop(s, window, 1.3);
	shade(s, window, -0.9, 2.4);
	draw(s, [[118, 148], [118, 191]], 2);
	draw(s, [[126, 140], [126, 198]], 1.1);
	const panel = roundRect(132, 145, 180, 166, 2);
	s.wash += `<path fill="${PANEL}" d="M${panel.map(([x, y]) => `${x} ${y}`).join('L')}Z"/>`;
	loop(s, panel, 1.2);
	for (let row = 0; row < 3; row++)
		for (let col = 0; col < 4; col++) loop(s, roundRect(133 + col * 12, 171 + row * 8, 142 + col * 12, 176 + row * 8, 1.2), 0.7);
	for (const x of [26, 178]) draw(s, [[x, 200], [x, 202]], 1.8);

	return finish(s, '0 0 240 240', paper, glassInk);
}

const SEGMENTS: Record<string, string> = {
	'0': 'abcdef',
	'1': 'bc',
	'2': 'abdeg',
	'3': 'abcdg',
	'4': 'bcfg',
	'5': 'acdfg',
	'6': 'acdefg',
	'7': 'abc',
	'8': 'abcdefg',
	'9': 'abcdfg',
	' ': '',
};

// One segment digit 4 wide and 9 tall at (x, y), slanted a little like the real ones.
function digit(x: number, y: number, char: string): P[][] {
	const w = 4;
	const h = 4.5;
	const t = 0.55;
	const lean = (py: number) => (2 * h - (py - y)) * 0.08;
	const across = (py: number): P[] => [[x + t, py], [x + t * 2, py - t], [x + w - t * 2, py - t], [x + w - t, py], [x + w - t * 2, py + t], [x + t * 2, py + t]];
	const down = (px: number, from: number): P[] => [[px, from + t], [px + t, from + t * 2], [px + t, from + h - t * 2], [px, from + h - t], [px - t, from + h - t * 2], [px - t, from + t * 2]];
	const all: Record<string, P[]> = {
		a: across(y),
		g: across(y + h),
		d: across(y + 2 * h),
		f: down(x, y),
		b: down(x + w, y),
		e: down(x, y + h),
		c: down(x + w, y + h),
	};
	return [...(SEGMENTS[char] ?? '')].map((k) => (all[k] ?? []).map(([px, py]) => [px + lean(py), py] as P));
}

// The display's thirteen frames side by side, 32 x 14 each: frame 0 is 00:00, frame h is h:00.
function digits(): string {
	let lit = '';
	for (let frame = 0; frame <= 12; frame++) {
		const text = frame === 0 ? '0000' : `${String(frame).padStart(2, ' ')}00`;
		const ox = frame * 32;
		const shapes = [...text].flatMap((char, i) => digit(ox + 5 + i * 6 + (i > 1 ? 3 : 0), 2.5, char));
		shapes.push(ellipse(ox + 16.6, 5.4, 0.6, 0.6, 8), ellipse(ox + 16.2, 9.6, 0.6, 0.6, 8));
		lit += shapes.map((pts) => `M${pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z`).join('');
	}
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 416 14"><path fill="${GREEN_LIT}" d="${lit}"/></svg>`;
}

// A hand in a 70 x 70 box turning about its centre, pointing to 12.
function hand(kind: 'hour' | 'minute'): string {
	const s = sheet(kind === 'hour' ? 7401 : 7431);
	const c = 35;
	const reach = kind === 'hour' ? 18 : 27;
	const half = kind === 'hour' ? 2.2 : 1.4;
	const blade: P[] = [[c - half, c + 5], [c - half * 0.9, c - reach + 4], [c, c - reach], [c + half * 0.9, c - reach + 4], [c + half, c + 5]];
	loop(s, blade, 1.3);
	shade(s, blade, -0.9, 1.2);
	if (kind === 'minute') loop(s, ellipse(c, c, 2.4, 2.4, 12), 1.2);
	return finish(s, '0 0 70 70', [blade]);
}

// The setting knob, 30 x 30: a ridged wheel with one mark so a turn shows.
function knob(): string {
	const s = sheet(7461);
	const wheel = ellipse(15, 15, 12.5, 12.5, 36);
	loop(s, wheel, 1.7);
	for (let i = 0; i < 16; i++) {
		const a = (i * 22.5 * Math.PI) / 180;
		draw(s, [[15 + Math.cos(a) * 9.5, 15 + Math.sin(a) * 9.5], [15 + Math.cos(a) * 12, 15 + Math.sin(a) * 12]], 0.8);
	}
	loop(s, ellipse(15, 15, 6.5, 6.5, 20), 1);
	const mark = ellipse(15, 6, 1.8, 1.8, 10);
	dab(s, mark, YELLOW);
	const markInk = onAccent(s, () => loop(s, mark, 0.8));
	return finish(s, '0 0 30 30', [wheel], markInk);
}

// The arrow over the knob that says which way is forward, 64 x 36 round a centre at (32, 33).
function arrow(): string {
	const s = sheet(7491);
	const bend = arc(32, 33, 29, 29, -168, -8, 18);
	draw(s, bend, 2);
	const [tx, ty] = bend[bend.length - 1] ?? [0, 0];
	draw(s, [[tx - 9, ty - 6], [tx, ty], [tx + 2.5, ty - 10.5]], 2.2);
	return finish(s, '0 0 64 36', []);
}

write('sg-power-cut-kitchen', kitchen());
write('sg-power-cut-digits', digits());
write('sg-power-cut-hour', hand('hour'));
write('sg-power-cut-minute', hand('minute'));
write('sg-power-cut-knob', knob());
write('sg-power-cut-arrow', arrow());
