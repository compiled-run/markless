// Drawings for the safe event.key sample: the cabinet and what is inside, its door, the numbered dial and the keypad button.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';

const PAPER = '<style>.p{fill:oklch(.914 .033 79)}.d{fill:#2d2a24;opacity:.82}.n{fill:#ffe98a}@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}.d{fill:#000;opacity:.5}}</style>';
const filled = (s: Sheet, box: string, shapes: P[][], dark: P[][] = [], extra = '') => {
	const fill = `<path class="p" fill-rule="evenodd" d="${shapes.map((pts) => pathOf(pts, true)).join('')}"/>`;
	const deep = dark.length ? `<path class="d" d="${dark.map((pts) => pathOf(pts, true)).join('')}"/>` : '';
	return svg(s, box).replace('<style>', PAPER + '<style>').replace('</style>', `</style>${fill}${deep}${extra}`);
};

// Hand-written digits in a 6 by 9 box, as pen strokes.
const DIGITS: P[][][] = [
	[ellipse(3, 4.5, 2.7, 4.4, 16)],
	[[[3.3, 0.3], [3.3, 9]], [[3.3, 0.4], [1.4, 2]]],
	[[[0.8, 2.2], [2.2, 0.3], [4.6, 0.6], [5.1, 2.7], [0.6, 8.8], [5.6, 8.7]]],
	[[[0.8, 0.8], [4.9, 0.4], [2.4, 3.9], [5.2, 5.6], [4.3, 8.5], [0.6, 8.3]]],
	[[[4, 0.3], [0.4, 6], [5.8, 6]], [[4.2, 2.6], [4.2, 9]]],
	[[[5.1, 0.4], [1.1, 0.4], [0.8, 4], [3.6, 3.5], [5.4, 5.6], [4.5, 8.5], [0.6, 8.5]]],
	[[[4.7, 0.4], [1.4, 3.6], [0.6, 7], [2.6, 9], [5, 7.6], [4.4, 5], [1, 5.8]]],
	[[[0.4, 0.5], [5.6, 0.4], [2.1, 9]]],
	[ellipse(3, 2.3, 2.2, 2.1, 12), ellipse(3, 6.6, 2.6, 2.4, 14)],
	[[[5, 3], [3, 4.6], [0.8, 3], [1.6, 0.4], [4.4, 0.4], [5.2, 3], [4.6, 9]]],
];

function digit(s: Sheet, n: number, x: number, y: number, size: number, turn = 0, w = 1) {
	const k = size / 9;
	const a = (turn * Math.PI) / 180;
	const at = ([u, v]: P): P => {
		const dx = (u - 3) * k;
		const dy = (v - 4.5) * k;
		return [x + dx * Math.cos(a) - dy * Math.sin(a), y + dx * Math.sin(a) + dy * Math.cos(a)];
	};
	for (const stroke of DIGITS[n]!) {
		if (stroke.length > 10) loop(s, stroke.map(at), w);
		else draw(s, stroke.map(at), w);
	}
}

// The cabinet, front on with its side receding right, the door opening empty, gold on the shelf.
function cabinet(): string {
	const s = sheet(3101);
	const front = roundRect(10, 12, 172, 196, 4);
	const side: P[] = [[172, 14], [190, 6], [190, 186], [172, 196]];
	const top: P[] = [[14, 12], [32, 4], [190, 5], [172, 13]];
	const cavity = roundRect(24, 26, 158, 180, 2);
	shade(s, [[8, 196], [190, 186], [196, 194], [12, 204]], -0.9, 2);
	shade(s, side, -0.9, 1.7);
	shade(s, side, 0.6, 2.4);
	loop(s, top, 1.5);
	loop(s, side, 1.8);
	loop(s, front, 2.4);
	loop(s, roundRect(20, 22, 162, 184, 3), 1.3);
	// Inside: the back wall in shadow, and a shelf.
	shade(s, cavity, -0.9, 2.6);
	shade(s, cavity, 0.7, 3.4);
	draw(s, [[24, 104], [158, 104]], 1.4);
	draw(s, [[24, 110], [158, 110]], 0.9);
	// The hinges on the left, and feet.
	for (const y of [44, 160]) loop(s, roundRect(4, y, 12, y + 18, 2), 1.3);
	for (const x of [18, 150]) {
		loop(s, roundRect(x, 196, x + 16, 203, 2), 1.4);
		shade(s, [[x + 1, 197], [x + 15, 197], [x + 15, 202], [x + 1, 202]], -0.9, 1.3);
	}
	const quiet = '<style>@media(prefers-color-scheme:dark){.h{opacity:.45}}</style>';
	return filled(s, '0 0 200 206', [front, side, top], [cavity]).replace('</svg>', `${hoard()}</svg>`).replace('</style>', `</style>${quiet}`);
}

// What is locked inside, on its own sheet so the cavity's hatching stays behind it.
function hoard(): string {
	const s = sheet(3151);
	const under: P[][] = [];
	const bars: P[] = [[40, 172], [76, 172], [112, 172], [58, 158], [94, 158], [76, 144]];
	for (const [x, y] of bars) {
		const bar: P[] = [[x - 16, y + 7], [x + 16, y + 7], [x + 12, y - 6], [x - 12, y - 6]];
		under.push(bar);
		dab(s, bar, YELLOW);
		loop(s, bar, 1.4);
		draw(s, [[x - 9, y - 2], [x + 9, y - 2]], 0.7);
		shade(s, [[x + 6, y - 6], [x + 12, y - 6], [x + 16, y + 7], [x + 8, y + 7]], -0.9, 1.4);
	}
	// A rubber duck that someone thought worth locking up.
	const duck = ellipse(118, 90, 13, 10, 18);
	const head = ellipse(124, 75, 7.5, 7, 14);
	under.push(duck, head);
	dab(s, duck, YELLOW);
	dab(s, head, YELLOW);
	loop(s, duck, 1.4);
	loop(s, head, 1.3);
	draw(s, [[131, 75], [138, 77], [131, 79]], 1.2);
	dot(s, 126, 73, 1);
	draw(s, [[108, 88], [116, 92], [124, 89]], 0.8);
	// Coins in front of the gold.
	for (const [x, y] of [[134, 168], [146, 170], [140, 174]] as P[]) {
		under.push(ellipse(x, y, 6, 2.6, 12));
		dab(s, ellipse(x, y, 6, 2.6, 12), YELLOW);
		loop(s, ellipse(x, y, 6, 2.6, 12), 1);
	}
	const fill = `<path class="p" d="${under.map((pts) => pathOf(pts, true)).join('')}"/>`;
	return fill + svg(s).replace(/^<svg[^>]*><style>.*?<\/style>|<\/svg>$/g, '');
}

// The door, sized to the opening, with a pointer above where the dial sits and a spoked handle below.
function door(): string {
	const s = sheet(3201);
	const plate = roundRect(2, 2, 140, 160, 3);
	shade(s, [[126, 6], [138, 6], [138, 156], [126, 156]], -0.9, 1.8);
	shade(s, [[6, 148], [138, 148], [138, 157], [6, 157]], 0.55, 1.7);
	loop(s, plate, 2.2);
	loop(s, roundRect(10, 10, 132, 152, 2), 1.1);
	for (const [x, y] of [[16, 16], [126, 16], [16, 146], [126, 146], [71, 16], [71, 146]] as P[]) dot(s, x, y, 1.6);
	// Pointer over the dial's top.
	loop(s, [[66, 22], [76, 22], [71, 30]], 1.2);
	// A shallow ring the dial turns in.
	loop(s, ellipse(71, 64, 33, 33, 30), 1.2);
	// The handle: three spokes round a boss.
	const [hx, hy] = [71, 134];
	loop(s, ellipse(hx, hy, 6, 6, 14), 1.5);
	for (const a of [-90, 30, 150]) {
		const r = (a * Math.PI) / 180;
		const tip: P = [hx + Math.cos(r) * 20, hy + Math.sin(r) * 20];
		draw(s, [[hx + Math.cos(r) * 6, hy + Math.sin(r) * 6], tip], 2.2);
		loop(s, ellipse(tip[0], tip[1], 3.6, 3.6, 10), 1.4);
	}
	shade(s, ellipse(hx + 1.5, hy + 1.5, 5, 5, 10), -0.9, 1.2);
	// The maker's plate where the dialled numbers show.
	loop(s, roundRect(48, 101, 94, 111, 2), 1);
	// The combination, on a sticky note on the door itself; the note is yellow in both themes, so its ink stays dark.
	const note: P[] = [[98, 110], [132, 105], [135, 138], [101, 143]];
	shade(s, [[101, 143], [135, 138], [136, 141], [102, 146]], -0.9, 1.2);
	const n = sheet(3251);
	loop(n, note, 1);
	digit(n, 1, 106.5, 125, 12, -7, 1.3);
	digit(n, 9, 116.5, 123.8, 12, -7, 1.3);
	digit(n, 4, 126.5, 122.6, 12, -7, 1.3);
	const sticky = `<path class="n" d="${pathOf(note, true)}"/><path fill="#2d2a24" d="${n.ink}"/>`;
	return filled(s, '0 0 142 162', [plate]).replace('</svg>', `${sticky}</svg>`);
}

// The dial: ten numbers round a ridged knob; it turns so the chosen number sits under the pointer.
function dial(): string {
	const s = sheet(3301);
	const rim = ellipse(50, 50, 46, 46, 40);
	shade(s, [...arc(50, 50, 46, 46, 20, 160, 14), ...arc(50, 50, 40, 40, 160, 20, 14)], -0.9, 1.5);
	loop(s, rim, 2);
	loop(s, ellipse(50, 50, 22, 22, 26), 1.6);
	for (let i = 0; i < 40; i++) {
		const a = ((i * 9 - 90) * Math.PI) / 180;
		const r0 = i % 4 === 0 ? 38 : 41;
		draw(s, [[50 + Math.cos(a) * r0, 50 + Math.sin(a) * r0], [50 + Math.cos(a) * 44, 50 + Math.sin(a) * 44]], i % 4 === 0 ? 1.1 : 0.6);
	}
	for (let n = 0; n < 10; n++) {
		const deg = n * 36 - 90;
		const a = (deg * Math.PI) / 180;
		digit(s, n, 50 + Math.cos(a) * 30.5, 50 + Math.sin(a) * 30.5, 12, deg + 90, 1.6);
	}
	for (let i = 0; i < 12; i++) {
		const a = (i * 30 * Math.PI) / 180;
		draw(s, [[50 + Math.cos(a) * 12, 50 + Math.sin(a) * 12], [50 + Math.cos(a) * 21, 50 + Math.sin(a) * 21]], 0.7);
	}
	loop(s, ellipse(50, 50, 6, 6, 14), 1.2);
	return filled(s, '0 0 100 100', [rim]);
}

// A square push button for the keypad.
function button(pressed: boolean): string {
	const s = sheet(3401);
	const face = roundRect(5, 4, 39, 34, 6);
	if (pressed) dab(s, roundRect(7, 6, 37, 32, 7), PINK);
	shade(s, [[4, 34], [40, 34], [39, 41], [5, 41]], -0.9, 1.5);
	loop(s, roundRect(3, 3, 41, 41, 7), 1.7);
	loop(s, face, 1);
	return filled(s, '0 0 44 44', [roundRect(3, 3, 41, 41, 7)]);
}

write('events-key-safe', cabinet());
write('events-key-safe-door', door());
write('events-key-dial', dial());
write('events-key-button', button(false));
write('events-key-button-on', button(true));
