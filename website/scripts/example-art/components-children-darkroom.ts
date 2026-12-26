// The darkroom for the Components "put your own markup inside a component" take: a bench under a red safelight with the developer tray, its tongs and the stop bath and fixer beside it, prints drying on a line, the timer, and the two holiday snaps the darkroom can print.
import { CHALK_TEXT, Paint, arc, capsule, dot, draw, ellipse, letters, lettersWidth, loop, rect, shade, shift } from './components-children-paint.ts';
import type { P } from './components-children-paint.ts';
import { roundRect } from '../../components/figures/ink/desk.ts';
import { write } from './kit.ts';
import { RED } from './computed-chain-kit.ts';

const SAFELIGHT = '#e07a6a';
const GLOW = '#f2a49a';
const TAPE = '#f3e7c0';
const BAMBOO = '#e3c58a';
const PRINT = '#f6f1e6';
const DEVELOPER = '#eadcc0';

/** Masking tape with a word on it in marker, centred at x. */
function tape(p: Paint, word: string, cx: number, y: number, h: number) {
	const w = lettersWidth(word, h) + h * 1.4;
	p.part([[cx - w / 2, y], [cx + w / 2, y + 0.3], [cx + w / 2 - 0.4, y + h * 1.7], [cx - w / 2 + 0.3, y + h * 1.7 - 0.2]], TAPE, 0.6);
	letters(p, word, cx - lettersWidth(word, h) / 2, y + h * 0.35, h, h * 0.16);
}

/** Bamboo print tongs from the hinge to the rubber tips. */
function tongs(p: Paint, from: P, to: P, tip: string) {
	const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
	const len = Math.hypot(dx, dy);
	const [nx, ny] = [-dy / len, dx / len];
	for (const side of [-1, 1]) {
		const a: P = [from[0] + nx * side * 0.6, from[1] + ny * side * 0.6];
		const b: P = [to[0] + nx * side * 2.2, to[1] + ny * side * 2.2];
		const t: P = [b[0] + (dx / len) * 3.4, b[1] + (dy / len) * 3.4];
		p.part(capsule([a, b], 0.9), BAMBOO, 0.8);
		p.part(capsule([b, t], 1.1), tip, 0.8);
	}
	p.part(ellipse(from[0], from[1], 1.6, 1.6, 10), '#8a8378', 0.7);
}

// The room, 200 x 148: the wall to y 46 with the safelight, the drying line and the timer; the bench below it with the stop bath and the fixer on the right.
function room(): string {
	const p = new Paint(6101);
	const s = p.s;
	p.raw(CHALK_TEXT);

	// The red glow the safelight throws on the wall and the bench.
	p.raw(`<radialGradient id="glow" cx="23" cy="12" r="80" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${GLOW}" stop-opacity=".75"/><stop offset=".45" stop-color="${GLOW}" stop-opacity=".3"/><stop offset="1" stop-color="${GLOW}" stop-opacity="0"/></radialGradient><path fill="url(#glow)" d="M0 0H110V100H0Z"/>`);

	p.chalk(() => {
		draw(s, [[0, 46], [200, 46]], 1.4);
		draw(s, [[0, 48.5], [200, 48.8]], 0.6);
		draw(s, [[0, 147], [200, 147.2]], 1.4);
		draw(s, [[23, 0], [23, 4]], 1.2);
		draw(s, [[44, 4.5], [110, 8.5], [168, 6]], 0.8);
	});

	// The safelight: a housing with a red filter.
	p.part(roundRect(12, 3.5, 34, 20, 2), '#5b5650', 1.3);
	p.part(roundRect(14.5, 6, 31.5, 17.5, 1.5), SAFELIGHT, 1);
	p.ink(() => {
		for (const y of [9, 12, 15]) draw(s, [[16.5, y], [29.5, y]], 0.35);
	});

	// Prints drying on the line, each in its peg.
	const prints: [number, number][] = [[58, 6], [92, 8], [126, 8]];
	for (const [x, y] of prints) p.part(rect(x - 11, y + 2, x + 11, y + 19), PRINT, 1);
	p.part(rect(48.5, 10.5, 67.5, 24.5), '#bdbdbd', 0.5);
	p.part([[50, 24.5], [50, 20], [54, 18], [55, 15], [57, 17.5], [59, 15], [60, 18], [63, 21], [66, 24.5]], '#4a4a4a', 0.6);
	p.part(rect(82.5, 12.5, 101.5, 26.5), '#d8d8d8', 0.5);
	p.part([[82.5, 26.5], [82.5, 21], [88, 16], [92, 20], [96, 15], [101.5, 20], [101.5, 26.5]], '#7a7a7a', 0.6);
	p.part(ellipse(97, 15.6, 1.8, 1.8, 10), '#f2f2f2', 0.5);
	p.part(rect(116.5, 12.5, 135.5, 26.5), '#e2e2e2', 0.5);
	p.ink(() => {
		for (const x of [121, 131]) loop(s, ellipse(x, 23, 3, 3, 14), 0.6);
		draw(s, [[121, 23], [125, 18.5], [131, 23], [127, 23], [124, 18.5]], 0.6);
		draw(s, [[125, 18.5], [125.6, 17]], 0.6);
	});
	for (const [x, y] of prints) p.part(rect(x - 1.3, y - 1.8, x + 1.3, y + 4.2), BAMBOO, 0.7);

	// The timer, its hands painted to glow in the dark.
	const [tx, ty] = [184, 24];
	p.part(ellipse(tx, ty, 12.5, 12.5, 36), '#3d3a36', 1.3);
	p.part(ellipse(tx, ty, 10.2, 10.2, 30), PRINT, 0.9);
	p.ink(() => {
		for (let k = 0; k < 60; k++) {
			const a = (k / 60) * Math.PI * 2;
			const r0 = k % 5 ? 9 : 7.8;
			draw(s, [[tx + Math.cos(a) * r0, ty + Math.sin(a) * r0], [tx + Math.cos(a) * 9.8, ty + Math.sin(a) * 9.8]], k % 5 ? 0.25 : 0.5);
		}
	});
	p.part(capsule([[tx, ty], [tx, ty - 8]], 0.9), '#bfe39a', 0.6);
	p.part(capsule([[tx, ty], [tx + 5.2, ty + 2.4]], 1), '#bfe39a', 0.6);
	p.part(ellipse(tx, ty, 1.3, 1.3, 10), '#3d3a36', 0.5);
	p.ink(() => draw(s, [[tx, ty], [tx - 4.3, ty + 7.6]], 0.4));

	// The stop bath and the fixer, the order a print goes through after the developer.
	for (const [y, rim, word, tip] of [[50, '#e7b9a9', 'STOP', '#f2d38a'], [99, '#c8d6e0', 'FIX', '#7fb0d8']] as [number, string, string, string][]) {
		p.part(roundRect(164, y, 198.5, y + 46, 4.5), rim, 1.4);
		p.part(roundRect(168.5, y + 8, 194, y + 42, 3), DEVELOPER, 1);
		p.ink(() => {
			for (let x = 172; x < 193; x += 4.5) draw(s, [[x, y + 10], [x, y + 40]], 0.3);
		});
		tape(p, word, 181.2, y + 1.2, 3.4);
		tongs(p, [190, y + 9], [180, y + 34], tip);
	}
	return p.done('0 0 200 148');
}

// The developer tray, 130 x 80: a white tray with a pouring lip, DEV on tape, the ribbed floor round where the paper lies at (16, 12.5) to (100, 68.5), and its own tongs.
function tray(): string {
	const p = new Paint(6201);
	const s = p.s;
	p.part(roundRect(1, 1, 129, 79, 7), '#efe9dc', 1.6);
	p.ink(() => {
		draw(s, [[3.5, 9], [9, 3.5]], 0.7);
		draw(s, arc(65, 76, 56, 2, 15, 165, 12), 0.4);
	});
	p.part(roundRect(9, 9.5, 121, 71, 5), DEVELOPER, 1.3);
	p.ink(() => {
		for (let x = 13; x < 118; x += 5) draw(s, [[x, 12], [x, 68.5]], 0.3);
	});
	tape(p, 'DEV', 58, 1.4, 4.2);
	tongs(p, [125, 6], [111, 56], RED);
	return p.done('0 0 130 80');
}

// Light on the developer as it moves, 112 x 61.5, repeating sideways.
function ripples(): string {
	const p = new Paint(6301);
	const wave = (x0: number, y: number, len: number): string =>
		'M' +
		Array.from({ length: 13 }, (_, i) => `${(x0 + (i * len) / 12).toFixed(1)} ${(y + Math.sin((i / 12) * Math.PI * 2) * 0.9).toFixed(1)}`).join('L');
	const lines = [
		[6, 8, 26],
		[52, 15, 34],
		[18, 27, 30],
		[70, 36, 28],
		[30, 46, 36],
		[84, 54, 22],
	]
		.map(([x, y, l]) => wave(x ?? 0, y ?? 0, l ?? 0))
		.join('');
	p.raw(`<path fill="none" stroke="#fff" stroke-opacity=".75" stroke-width=".9" stroke-linecap="round" d="${lines}"/>`);
	return p.done('0 0 112 61.5');
}

// The two holiday snaps, 150 x 100 each, drawn in greys: Amaka and Bruno on the seafront with a lighthouse behind. In frame 12 Bruno has blinked; in frame 13 a gull takes his chips.
type Snap = { blink: boolean; gull: boolean };

function snap(p: Paint, o: number, shot: Snap) {
	const s = p.s;
	const at = (pts: P[]) => shift(pts, o, 0);
	p.flat(at(rect(0, 0, 150, 46)), '#e6e6e6');
	p.flat(at(rect(0, 46, 150, 100)), '#9c9c9c');
	p.ink(() => {
		for (const [x, y] of [[8, 52], [60, 50], [118, 55], [30, 58]] as P[]) draw(s, at(arc(x, y, 6, 1.2, 200, 340, 6)), 0.4);
		draw(s, at([[0, 46], [150, 46]]), 0.6);
	});
	p.fill(at(ellipse(30, 14, 12, 4, 16)), '#f6f6f6');
	p.fill(at(ellipse(40, 12, 9, 3.4, 14)), '#f6f6f6');
	// The lighthouse on its rock.
	p.part(at([[124, 46], [126, 40], [134, 38], [140, 42], [142, 46]]), '#5a5a5a', 0.7);
	p.part(at([[129, 40], [130, 18], [134, 18], [135, 40]]), '#f2f2f2', 0.7);
	for (const y of [22, 30]) p.flat(at([[129.8, y], [134.2, y], [134.4, y + 4], [129.6, y + 4]]), '#3a3a3a');
	p.part(at(rect(129.4, 13.5, 134.6, 18)), '#4a4a4a', 0.6);
	p.part(at([[129, 13.5], [132, 10.5], [135, 13.5]]), '#3a3a3a', 0.6);
	// The promenade railing behind them.
	p.ink(() => {
		draw(s, at([[0, 64], [150, 64]]), 1.1);
		draw(s, at([[0, 69], [150, 69]]), 0.7);
		for (let x = 6; x < 150; x += 16) draw(s, at([[x, 64], [x, 76]]), 0.9);
	});

	// Amaka: braids up in a high bun, sunglasses pushed up, hoops.
	p.part(at([[22, 100], [26, 80], [36, 74], [62, 74], [72, 80], [76, 100]]), '#dadada', 1.1);
	p.part(at(rect(44, 62, 54, 76)), '#5a4232', 0.9);
	p.part(at(ellipse(49, 30, 8.5, 6.5, 20)), '#262626', 1);
	p.ink(() => {
		for (let k = 0; k < 4; k++) draw(s, at(arc(49, 30, 7 - k * 1.6, 5 - k * 1.1, 160 + k * 40, 380 + k * 40, 10)), 0.5);
	});
	p.part(at(ellipse(49, 50, 13, 15.5, 32)), '#5a4232', 1.2);
	p.part(at([...arc(49, 47, 13.6, 15.5, 186, 354, 16), [62, 44], [49, 38.5], [36, 44]]), '#262626', 1.1);
	p.ink(() => {
		for (let k = -5; k <= 5; k++) draw(s, at([[49 + k * 2.3, 38.5 + Math.abs(k) * 0.3], [49 + k * 2.6, 33.5 + Math.abs(k) * 0.5]]), 0.4);
		for (const side of [-1, 1]) {
			loop(s, at(ellipse(49 + side * 13.6, 59, 2.4, 3.2, 14)), 0.7);
			dot(s, o + 49 + side * 5, 49, 1.3);
			draw(s, at(arc(49 + side * 5, 45.4, 2.6, 1, 200, 340, 6)), 0.6);
		}
		draw(s, at([[49, 50.5], [47.6, 55], [50, 55.5]]), 0.6);
		draw(s, at(arc(49, 58, 6, 4, 10, 170, 10)), 0.9);
		draw(s, at([[43.2, 59], [54.8, 59]]), 0.5);
	});
	for (const side of [-1, 1]) p.part(at(ellipse(49 + side * 5.4, 39, 4.2, 2.8, 14)), '#1e1e1e', 0.8);
	p.ink(() => draw(s, at([[47.4, 38.6], [50.6, 38.6]]), 0.7));

	// Bruno: dark curls, a moustache, a striped top, his chips in a paper cone.
	p.part(at([[76, 100], [80, 82], [92, 76], [116, 76], [128, 82], [132, 100]]), '#c8c8c8', 1.1);
	p.ink(() => {
		for (const y of [84, 89, 94, 99]) draw(s, at([[79, y], [129, y]]), 1.1);
	});
	p.part(at(rect(99, 64, 109, 78)), '#a08570', 0.9);
	for (const side of [-1, 1]) p.part(at(ellipse(104 + side * 13.4, 52, 2.2, 3.2, 12)), '#a08570', 0.8);
	p.part(at(ellipse(104, 51, 13, 15, 32)), '#a08570', 1.2);
	const curls: P[][] = [];
	for (let i = 0; i < 11; i++) {
		const a = Math.PI + (i / 10) * Math.PI;
		curls.push(ellipse(104 + Math.cos(a) * 13.4, 46 + Math.sin(a) * 12.6, 4, 3.6, 12));
	}
	p.part(at([...arc(104, 47, 13.6, 13, 180, 360, 16), [117, 44], [104, 41], [91, 44]]), '#2e2e2e', 1);
	for (const c of curls) p.part(at(c), '#2e2e2e', 0.7);
	p.ink(() => {
		for (const side of [-1, 1]) {
			const x = 104 + side * 5;
			if (shot.blink) draw(s, at(arc(x, 48.6, 2.6, 1.4, 20, 160, 6)), 0.8);
			else {
				loop(s, at(ellipse(x, 49, 1.9, 2.4, 10)), 0.6);
				dot(s, o + x, 49.4, 1.1);
			}
			draw(s, at(arc(x, 44.6, 2.6, 1, 200, 340, 6)), 0.6);
		}
		draw(s, at([[104, 50.5], [102.6, 55], [105, 55.5]]), 0.6);
	});
	p.part(at([[97, 58.6], [101, 57], [104, 58], [107, 57], [111, 58.6], [107, 60], [101, 60]]), '#2e2e2e', 0.6);
	p.ink(() => {
		if (shot.gull) loop(s, at(ellipse(104, 63, 2.6, 2.8, 12)), 0.9);
		else draw(s, at(arc(104, 61, 5, 2.4, 10, 170, 8)), 0.9);
	});

	// The chips, held up in his hand.
	p.part(at([[124, 100], [128, 86], [134, 86], [134, 100]]), '#a08570', 1);
	for (const [x, lean] of [[124, -2], [128, 1.5], [131.5, -1], [135, 2]] as P[]) p.part(at(capsule([[x, 75], [x + lean, 66]], 1.5)), '#c4c4c4', 0.7);
	p.part(at([[118, 72], [142, 72], [132, 93]]), '#efefef', 1);
	p.ink(() => draw(s, at([[121, 76], [139, 76]]), 0.5));
	p.part(at(ellipse(130, 89, 4.4, 3.6, 12)), '#a08570', 0.9);

	if (shot.gull) {
		// The gull, wings up, off with a chip.
		const g = (pts: P[]) => at(shift(pts, 8, 21));
		p.part(g([[112, 30], [104, 14], [96, 6], [110, 16], [118, 29]]), '#cfcfcf', 1);
		p.part(g([[106, 32], [112, 28], [122, 28], [128, 31], [122, 35], [112, 35]]), '#f4f4f4', 1.1);
		p.part(g([[116, 30], [126, 13], [136, 6], [125, 22], [122, 30]]), '#cfcfcf', 1);
		p.part(g([[127, 30], [133, 31.5], [127, 33]]), '#9a9a9a', 0.7);
		p.part(g(capsule([[132.5, 33], [134, 39]], 1.4)), '#c4c4c4', 0.7);
		p.ink(() => {
			dot(s, o + 132.6, 51.4, 0.7);
			shade(s, g([[96, 6], [104, 14], [106, 13], [99, 6]]), -0.9, 0.9);
			shade(s, g([[136, 6], [129, 13], [131, 13], [135, 8]]), -0.9, 0.9);
		});
	}
}

function snaps(): string {
	const p = new Paint(6401);
	snap(p, 0, { blink: true, gull: false });
	snap(p, 150, { blink: false, gull: true });
	return p.done('0 0 300 100');
}

write('cp-darkroom-room', room());
write('cp-darkroom-tray', tray());
write('cp-darkroom-ripples', ripples());
write('cp-darkroom-snaps', snaps());
