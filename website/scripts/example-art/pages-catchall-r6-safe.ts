// Drawings for the catch-all safe: the wall with the safe's empty inside, the round door, its numbered dial and its spoked handle.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';

const PAPER =
	'<style>.p{fill:oklch(.914 .033 79)}.s{fill:#d4dbe3}.d{fill:#2d2a24;opacity:.82}' +
	'@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}.s{fill:oklch(.3 .015 250)}.d{fill:#000;opacity:.55}}</style>';
const fills = (cls: string, shapes: P[][]) => (shapes.length ? `<path class="${cls}" fill-rule="evenodd" d="${shapes.map((pts) => pathOf(pts, true)).join('')}"/>` : '');
const filled = (s: Sheet, box: string, paper: P[][], steel: P[][] = [], dark: P[][] = [], over = '') =>
	svg(s, box)
		.replace('<style>', PAPER + '<style>')
		.replace('</style>', `</style>${fills('p', paper)}${fills('s', steel)}${fills('d', dark)}`)
		.replace('</svg>', `${over}</svg>`);

// Hand-written digits in a 6 by 9 box, as pen strokes.
const DIGITS: P[][][] = [
	[ellipse(3, 4.5, 2.8, 4.4, 16)],
	[[[3.3, 0.3], [3.3, 9]], [[3.3, 0.4], [1.2, 2.2]]],
	[[[0.8, 2.2], [2.2, 0.3], [4.6, 0.6], [5.1, 2.7], [0.6, 8.8], [5.6, 8.7]]],
	[[[0.8, 0.8], [4.9, 0.4], [2.4, 3.9], [5.2, 5.6], [4.3, 8.5], [0.6, 8.3]]],
	[[[4, 0.3], [0.4, 6], [5.8, 6]], [[4.2, 2.6], [4.2, 9]]],
	[[[5.1, 0.4], [1.1, 0.4], [0.8, 4], [3.6, 3.5], [5.4, 5.6], [4.5, 8.5], [0.6, 8.5]]],
	[[[4.7, 0.4], [1.4, 3.6], [0.6, 7], [2.6, 9], [5, 7.6], [4.4, 5], [1, 5.8]]],
	[[[0.4, 0.5], [5.6, 0.4], [2.1, 9]]],
	[ellipse(3, 2.3, 2.2, 2.1, 12), ellipse(3, 6.6, 2.6, 2.4, 14)],
	[[[5, 3], [3, 4.6], [0.8, 3], [1.6, 0.4], [4.4, 0.4], [5.2, 3], [4.6, 9]]],
];

function digit(s: Sheet, n: number, x: number, y: number, size: number, turn: number, w: number) {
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

// The wall round the safe, 200 by 140: bricks, the steel collar, and the dark inside with what is kept there.
function wall(): string {
	const s = sheet(5101);
	const [cx, cy] = [100, 70];
	const collar = ellipse(cx, cy, 67, 67, 64);
	const mouth = ellipse(cx, cy, 62.5, 62.5, 60);
	// Bricks, only near the collar, fading out towards the edges.
	for (let row = 0; row < 8; row++) {
		const y = 4 + row * 17;
		for (let col = -1; col < 8; col++) {
			const x = col * 30 + (row % 2) * 15;
			const mid: P = [x + 13, y + 7];
			const d = Math.hypot(mid[0] - cx, mid[1] - cy);
			if (d < 72 || d > 104 || x < -6 || x + 26 > 206) continue;
			loop(s, roundRect(x, y, x + 26, y + 13, 2), 0.9);
			if ((row + col) % 3 === 0) shade(s, [[x + 2, y + 2], [x + 24, y + 2], [x + 24, y + 11], [x + 2, y + 11]], -0.9, 2.6);
		}
	}
	shade(s, [...arc(cx, cy, 67, 67, -40, 140, 24), ...arc(cx, cy, 63.5, 63.5, 140, -40, 24)], -0.9, 1.7);
	loop(s, collar, 2.2);
	loop(s, mouth, 1.6);
	for (let i = 0; i < 16; i++) {
		const a = ((i * 22.5 + 11) * Math.PI) / 180;
		dot(s, cx + Math.cos(a) * 65, cy + Math.sin(a) * 65, 1.1);
	}
	// The hinge block on the left edge, where the door swings from.
	for (const y of [40, 92]) {
		loop(s, roundRect(26, y, 38, y + 10, 2), 1.4);
		shade(s, [[27, y + 1], [37, y + 1], [37, y + 9], [27, y + 9]], -0.9, 1.4);
	}
	return filled(s, '0 0 200 140', [collar], [], [mouth], hoard());
}

// What is locked inside: a sandwich with a bite out of it, on a velvet cushion.
function hoard(): string {
	const s = sheet(5151);
	const under: P[][] = [];
	const cushion: P[] = [[70, 112], [76, 100], [100, 97], [124, 100], [130, 112], [124, 120], [100, 122], [76, 120]];
	under.push(cushion);
	dab(s, cushion, PINK);
	loop(s, cushion, 1.5);
	for (const [x, y] of [[72, 101], [128, 101], [72, 121], [128, 121]] as P[]) draw(s, [[x, y], [x + (x < 100 ? -3 : 3), y + (y < 110 ? -3 : 3)]], 1.2);
	draw(s, [[84, 109], [100, 111], [116, 109]], 0.8);
	// Two slices of bread with the filling between, a bite out of the top right.
	const bottom: P[] = [[80, 98], [82, 92], [118, 92], [120, 98], [116, 101], [84, 101]];
	const top: P[] = [[78, 84], [80, 76], [92, 71], [104, 72], [110, 76], [113, 74], [117, 78], [116, 82], [121, 84], [118, 88], [82, 88]];
	under.push(bottom, top);
	dab(s, bottom, YELLOW);
	dab(s, top, YELLOW);
	loop(s, bottom, 1.4);
	loop(s, top, 1.4);
	// Lettuce frill and a slice of tomato poking out.
	draw(s, [[78, 89], [82, 92], [86, 88], [90, 92], [94, 88], [98, 92], [102, 88], [106, 92], [110, 88], [114, 92], [118, 88], [122, 91]], 1.2);
	draw(s, [[86, 92], [92, 94], [98, 92]], 0.9);
	for (const [x, y] of [[90, 79], [99, 77], [96, 82], [106, 81]] as P[]) dot(s, x, y, 0.7);
	shade(s, [[82, 95], [118, 95], [116, 100], [84, 100]], -0.9, 1.6);
	// Drawn on pastel in both themes, so its ink stays dark.
	return `${fills('p', under)}${s.wash}<path fill="none" stroke="#2d2a24" stroke-width=".7" opacity=".75" d="${s.hatch}"/><path fill="#2d2a24" d="${s.ink}"/>`;
}

// The round door, 140 by 140 with its centre at 70: steel face, bolts round the edge, the pointer.
function door(): string {
	const s = sheet(5201);
	const face = ellipse(70, 70, 64, 64, 64);
	shade(s, [...arc(70, 70, 64, 64, -30, 120, 24), ...arc(70, 70, 58, 58, 120, -30, 24)], -0.9, 1.8);
	loop(s, face, 2.4);
	loop(s, ellipse(70, 70, 58, 58, 60), 1.2);
	for (let i = 0; i < 12; i++) {
		const a = ((i * 30 + 15) * Math.PI) / 180;
		dot(s, 70 + Math.cos(a) * 61, 70 + Math.sin(a) * 61, 1.4);
	}
	// The pointer over the dial's top.
	loop(s, [[50, 33], [58, 33], [54, 39]], 1.2);
	// The ring the dial turns in, and the boss the handle sits on.
	loop(s, ellipse(54, 72, 35, 35, 40), 1.1);
	loop(s, ellipse(108, 72, 9, 9, 18), 1.3);
	shade(s, ellipse(109, 73, 8, 8, 14), -0.9, 1.4);
	return filled(s, '0 0 140 140', [], [face]);
}

// The dial: ten numbers round a ridged knob, 0 at the top; it turns so the chosen number sits under the pointer.
function dial(): string {
	const s = sheet(5301);
	const rim = ellipse(50, 50, 47, 47, 44);
	shade(s, [...arc(50, 50, 47, 47, 10, 170, 16), ...arc(50, 50, 42, 42, 170, 10, 16)], -0.9, 1.5);
	loop(s, rim, 2);
	loop(s, ellipse(50, 50, 20, 20, 26), 1.6);
	for (let i = 0; i < 50; i++) {
		const a = ((i * 7.2 - 90) * Math.PI) / 180;
		const major = i % 5 === 0;
		const r0 = major ? 41 : 43.5;
		draw(s, [[50 + Math.cos(a) * r0, 50 + Math.sin(a) * r0], [50 + Math.cos(a) * 46, 50 + Math.sin(a) * 46]], major ? 1.2 : 0.6);
	}
	for (let n = 0; n < 10; n++) {
		const deg = n * 36 - 90;
		const a = (deg * Math.PI) / 180;
		digit(s, n, 50 + Math.cos(a) * 31, 50 + Math.sin(a) * 31, 12.5, deg + 90, 1.7);
	}
	// Ridges round the knob, for the fingers.
	for (let i = 0; i < 16; i++) {
		const a = (i * 22.5 * Math.PI) / 180;
		draw(s, [[50 + Math.cos(a) * 12, 50 + Math.sin(a) * 12], [50 + Math.cos(a) * 19, 50 + Math.sin(a) * 19]], 0.8);
	}
	loop(s, ellipse(50, 50, 5, 5, 14), 1.2);
	return filled(s, '0 0 100 100', [rim]);
}

// The brass plate the combination shows on; it stretches to fit what is dialled.
function plate(): string {
	const s = sheet(5251);
	const face = roundRect(1.5, 1.5, 68.5, 18.5, 3);
	dab(s, face, YELLOW);
	loop(s, face, 1.3);
	return svg(s, '0 0 70 20').replace('<svg ', '<svg preserveAspectRatio="none" ');
}

// The handle: four spokes with round grips, on a hub.
function handle(): string {
	const s = sheet(5401);
	const grips: P[][] = [];
	for (const deg of [45, 135, 225, 315]) {
		const a = (deg * Math.PI) / 180;
		const tip: P = [30 + Math.cos(a) * 22, 30 + Math.sin(a) * 22];
		draw(s, [[30 + Math.cos(a) * 6, 30 + Math.sin(a) * 6], [30 + Math.cos(a) * 19, 30 + Math.sin(a) * 19]], 3.2);
		const grip = ellipse(tip[0], tip[1], 4.6, 4.6, 14);
		grips.push(grip);
		loop(s, grip, 1.5);
		shade(s, ellipse(tip[0] + 1, tip[1] + 1, 3.2, 3.2, 10), -0.9, 1.3);
	}
	const hub = ellipse(30, 30, 7, 7, 16);
	loop(s, hub, 1.8);
	dot(s, 30, 30, 1.6);
	return filled(s, '0 0 60 60', [], [hub, ...grips]);
}

write('catchall-safe-wall', wall());
write('catchall-safe-door', door());
write('catchall-safe-dial', dial());
write('catchall-safe-plate', plate());
write('catchall-safe-handle', handle());
