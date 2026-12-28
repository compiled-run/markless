// The beach for the Async "show something while you wait" sample: a beach at sunset with an island on the horizon, a bottle with a note rolled inside, the same bottle tiny out at sea, and the island's reply unrolled on the sand.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { seeded } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, box, finish, onAccent, wave } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The beach is 240 x 320: the horizon at y 128, the water's edge near y 206, the island at x 170 to 222 and a palm leaning in from the left.
const HORIZON = 128;
const SHORE = 206;
const GLASS = '#b9dcc4';
const CORK = '#d9a066';
const PAPER = '#f6ecd2';
const BARK = '#d9b98a';

function beach(): string {
	const s = sheet(5101);
	const paper: P[][] = [];
	let marks = '';

	// The sun half gone behind the sea, streaks of pink cloud, gulls and the sun's light on the water.
	const sun = arc(76, HORIZON, 26, 26, 180, 360, 24);
	dab(s, sun, YELLOW);
	marks += onAccent(s, () => draw(s, sun, 1.5));
	for (const [x0, y, x1] of [[96, 34, 176], [150, 50, 226], [24, 76, 92], [122, 94, 184]] as const) {
		const streak = roundRect(x0, y - 3, x1, y + 3, 3);
		dab(s, streak, PINK);
		marks += onAccent(s, () => draw(s, [[x0 + 3, y + 3], [x1 - 5, y + 3.3]], 0.8));
	}
	for (const [x0, y, x1] of [[58, 136, 96], [64, 144, 90], [70, 152, 84], [74, 160, 80]] as const) draw(s, [[x0, y], [x1, y + 0.3]], 1);
	for (const [x, y, w] of [[132, 18, 6], [150, 26, 4.5], [204, 72, 5], [40, 40, 4]] as const) {
		draw(s, [[x - w, y + w * 0.5], [x - w * 0.4, y - w * 0.1], [x, y + w * 0.4], [x + w * 0.4, y - w * 0.1], [x + w, y + w * 0.5]], 1);
	}

	// The island: a hump of sand and one palm.
	const hump: P[] = [...arc(196, HORIZON + 4, 26, 11, 180, 360, 18)];
	dab(s, hump, GREEN);
	marks += onAccent(s, () => draw(s, hump, 1.3));
	draw(s, [[196, HORIZON - 7], [198, HORIZON - 17], [202, HORIZON - 26]], 1.4);
	for (const [dx, dy] of [[-11, -2], [-8, 5], [10, 3], [11, -3], [1, -9]] as P[]) draw(s, [[202, HORIZON - 26], [202 + dx * 0.5, HORIZON - 28 + dy * 0.4], [202 + dx, HORIZON - 26 + dy]], 1.1);

	// The sea: the horizon, waves getting bigger as they come in, and the foam at the water's edge.
	draw(s, [[0, HORIZON], [240, HORIZON + 0.4]], 1.6);
	shade(s, [[0, HORIZON + 1], [240, HORIZON + 1], [240, HORIZON + 7], [0, HORIZON + 7]], -0.15, 2.4);
	const waves: [number, number, number][] = [[10, 142, 4], [120, 140, 4], [204, 140, 4], [150, 150, 5], [100, 160, 5], [196, 162, 6], [18, 166, 6], [130, 174, 7], [58, 182, 7], [180, 186, 7], [12, 194, 7], [110, 196, 8]];
	for (const [x, y, w] of waves) draw(s, wave(x, x + w * 3.4, y, w * 0.2, w * 1.6), 0.6 + w * 0.06);
	const foam = wave(0, 240, SHORE, 2.6, 38);
	draw(s, foam, 1.6);
	draw(s, wave(0, 240, SHORE + 9, 1.6, 52), 0.8);
	const sand: P[] = [...foam, [240, 320], [0, 320]];
	paper.push(sand);

	// The sand: grains, a shell and a starfish.
	const grain = seeded(5150);
	for (let i = 0; i < 150; i++) dot(s, 2 + grain() * 236, SHORE + 14 + grain() * 102, 0.5);
	const star: P[] = Array.from({ length: 10 }, (_, i) => {
		const r = i % 2 ? 4 : 10;
		const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
		return [208 + Math.cos(a) * r, 236 + Math.sin(a) * r] as P;
	});
	dab(s, star, PINK);
	marks += onAccent(s, () => loop(s, star, 1.2));
	const shell = arc(46, 304, 10, 9, 180, 360, 14).concat([[36, 304], [56, 304]]);
	loop(s, shell, 1.2);
	for (const dx of [-5, 0, 5]) draw(s, [[46, 303], [46 + dx * 1.3, 296]], 0.7);

	// A palm leaning in from the left, its trunk in rings and its fronds over the sea.
	const trunk: P[] = [[-4, 320], [4, 270], [16, 220], [32, 178], [40, 168], [46, 172], [30, 222], [18, 272], [14, 320]];
	dab(s, trunk, BARK);
	marks += onAccent(s, () => {
		loop(s, trunk, 1.7);
		for (let i = 1; i < 12; i++) {
			const k = i / 12;
			const [ax, ay] = [-4 + (40 - -4) * k, 320 - (320 - 168) * k];
			draw(s, [[ax, ay], [ax + 13 - k * 6, ay + 2.5]], 0.8);
		}
	});
	const crown: P = [43, 166];
	const fronds: [number, number, number][] = [[-30, -6, -1], [-16, -26, -1], [10, -30, 1], [34, -16, 1], [40, 8, 1], [16, 22, 1]];
	for (const [dx, dy, side] of fronds) {
		const tip: P = [crown[0] + dx, crown[1] + dy];
		const mid: P = [crown[0] + dx * 0.5 - dy * 0.15 * side, crown[1] + dy * 0.5 - 6];
		const leaf: P[] = [crown, mid, tip, [mid[0] + 3, mid[1] + 7]];
		dab(s, leaf, GREEN);
		marks += onAccent(s, () => {
			draw(s, [crown, mid, tip], 1.4);
			for (let i = 1; i < 6; i++) {
				const k = i / 6;
				const [px, py] = [crown[0] + (tip[0] - crown[0]) * k, crown[1] + (tip[1] - crown[1]) * k - Math.sin(k * Math.PI) * 6];
				draw(s, [[px, py], [px + 4 * side - dy * 0.06, py + 6]], 0.8);
			}
		});
	}
	for (const [x, y] of [[40, 172], [47, 174]] as P[]) loop(s, ellipse(x, y, 3.4, 3.4, 10), 1);
	return finish(s, '0 0 240 320', paper, marks);
}

// The glass bottle, 40 x 80, standing: a cork, a note rolled inside with a pink ribbon.
function bottleAt(s: Sheet, glass: P[], at: (p: P) => P, heavy: number): string {
	const g = glass.map(at);
	const cork = roundRect(15, 2, 25, 12, 2).map(at);
	const roll = roundRect(13, 38, 27, 70, 3).map(at);
	const ribbon = box(13, 52, 27, 56).map(at);
	dab(s, g, GLASS);
	dab(s, cork, CORK);
	dab(s, roll, PAPER);
	dab(s, ribbon, PINK);
	return onAccent(s, () => {
		loop(s, roll, 0.9 * heavy);
		loop(s, ribbon, 0.7 * heavy);
		draw(s, arc(20, 38, 7, 2, 0, 180, 8).map(at), 0.7 * heavy);
		loop(s, g, 1.6 * heavy);
		loop(s, cork, 1.1 * heavy);
		draw(s, [[9, 40], [8.5, 62]].map(at), 1.1 * heavy);
		draw(s, [[16, 16], [16, 26]].map(at), 0.8 * heavy);
		shade(s, [[28, 36], [34, 44], [34, 72], [28, 76]].map(at), -0.9, 2 * heavy);
	});
}

const GLASS_SHAPE: P[] = [[15, 10], [25, 10], [25, 26], [33, 34], [35, 42], [35, 72], [31, 77], [9, 77], [5, 72], [5, 42], [7, 34], [15, 26]];

function bottle(): string {
	const s = sheet(5201);
	const marks = bottleAt(s, GLASS_SHAPE, (p) => p, 1);
	return finish(s, '0 0 40 80', [], marks);
}

// The bottle far out, 40 x 30: lying in the water, half under a wave.
function far(): string {
	const s = sheet(5301);
	const turn = 1.15;
	const at = ([x, y]: P): P => {
		const [dx, dy] = [(x - 20) * 0.42, (y - 40) * 0.42];
		return [20 + dx * Math.cos(turn) - dy * Math.sin(turn), 15 + dx * Math.sin(turn) + dy * Math.cos(turn)];
	};
	const marks = bottleAt(s, GLASS_SHAPE, at, 0.55);
	const water: P[] = [...wave(0, 40, 19, 1.4, 12), [40, 30], [0, 30]];
	const sea = `<path class="p" d="M${water.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z"/>`;
	const front = sheet(5302);
	draw(front, wave(2, 38, 19, 1.4, 12), 0.9);
	draw(front, wave(10, 28, 24, 0.8, 9), 0.6);
	return finish(s, '0 0 40 30', [], marks).replace('</svg>', `${sea}<path class="i" d="${front.ink}"/></svg>`);
}

// The reply, 120 x 56: a sheet unrolled on the sand, curled at both ends, a pebble on one corner.
function note(): string {
	const s = sheet(5401);
	const sheetShape: P[] = [[10, 6], [110, 4], [111, 50], [9, 52]];
	dab(s, sheetShape, PAPER);
	const curls = [roundRect(3, 3, 13, 55, 5), roundRect(107, 1, 117, 53, 5)];
	for (const curl of curls) dab(s, curl, PAPER);
	const pebble = ellipse(100, 48, 7, 4.6, 16);
	dab(s, pebble, '#c9c2b4');
	const marks = onAccent(s, () => {
		loop(s, sheetShape, 0.8);
		for (const curl of curls) loop(s, curl, 0.9);
		for (const [x, top] of [[8, 5], [112, 3]] as const) draw(s, [[x, top + 3], [x + 0.3, top + 46]], 0.5);
		loop(s, pebble, 0.8);
		shade(s, ellipse(101, 49.6, 5, 2.4, 12), -0.9, 1.2);
	});
	return finish(s, '0 0 120 56', [], marks);
}

write('as-beach-scene', beach());
write('as-beach-bottle', bottle());
write('as-beach-far', far());
write('as-beach-note', note());
