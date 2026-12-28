// Fast travel for the second Conditionals "@else if" round: a map, you on it, the three reasons it refuses (a wolf on the road, an anvil in your pack, fog over the village), and the route walked.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { RED, finish, onAccent, wave } from './computed-chain-kit.ts';
import { quest } from './conditionals-elseif2-kit.ts';

// 240 x 196: the sheet from y 4 to 170; you at (52, 128), the village at (192, 62).
const VIEW = '0 0 240 196';
const YOU: P = [52, 128];
const TOWN: P = [192, 62];
const GREY = '#c9c4ba';
const IRON = '#9aa3ad';
const ROUTE: P[] = [YOU, [80, 120], [104, 98], [128, 96], [150, 80], [172, 70], TOWN];

function torn(seed: number): P[] {
	const top = Array.from({ length: 25 }, (_, i) => [6 + i * 9.5, 6 + Math.sin(i * 2.3 + seed) * 1.6] as P);
	const right = Array.from({ length: 17 }, (_, i) => [234 + Math.sin(i * 1.7 + seed) * 1.4, 6 + i * 10] as P);
	const bottom = Array.from({ length: 25 }, (_, i) => [234 - i * 9.5, 166 + Math.sin(i * 2.9 + seed) * 1.8] as P);
	const left = Array.from({ length: 17 }, (_, i) => [6 + Math.sin(i * 2.1 + seed) * 1.4, 166 - i * 10] as P);
	return [...top, ...right, ...bottom, ...left];
}

function tree(s: Sheet, x: number, y: number) {
	draw(s, [[x - 6, y], [x, y - 14], [x + 6, y], [x - 6, y]], 1);
	draw(s, [[x, y], [x, y + 4]], 1);
}

function map(): string {
	const s = sheet(10101);
	const sheetEdge = torn(1);
	loop(s, sheetEdge, 1.5);
	for (const [x, y] of [[24, 30], [36, 22], [30, 42], [46, 34], [100, 150], [112, 144], [124, 152], [210, 130], [222, 140]] as P[]) tree(s, x, y);
	// Mountains along the top middle.
	for (const x0 of [80, 104, 128]) {
		draw(s, [[x0, 52], [x0 + 12, 30], [x0 + 24, 52]], 1.2);
		shade(s, [[x0 + 12, 31], [x0 + 24, 52], [x0 + 14, 52]], -0.9, 2.2);
	}
	// A river with a bridge where the road crosses.
	draw(s, [[132, 166], [128, 140], [118, 118], [120, 104], [138, 86], [160, 60], [176, 8]], 1.1);
	draw(s, [[140, 166], [136, 140], [126, 118], [128, 104], [146, 86], [168, 60], [184, 8]], 1.1);
	for (const y of [128, 148]) draw(s, wave(124 + (148 - y) * 0.1, 134, y, 0.8, 5), 0.6);
	loop(s, [[110, 92], [132, 92], [132, 101], [110, 101]], 1);
	// The road, dashed.
	for (let i = 0; i < ROUTE.length - 1; i++) {
		const [a, b] = [ROUTE[i]!, ROUTE[i + 1]!];
		for (let t = 0.15; t < 0.9; t += 0.35) draw(s, [[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], [a[0] + (b[0] - a[0]) * (t + 0.18), a[1] + (b[1] - a[1]) * (t + 0.18)]], 1);
	}
	// The village: three roofs and a well.
	for (const [x, y] of [[182, 64], [196, 58], [206, 68]] as P[]) {
		loop(s, [[x - 6, y + 8], [x - 6, y], [x + 6, y], [x + 6, y + 8]], 1);
		draw(s, [[x - 8, y], [x, y - 7], [x + 8, y]], 1.1);
		shade(s, [[x - 7, y], [x, y - 6], [x + 7, y]], 0.5, 1.8);
	}
	// A compass, bottom left.
	draw(s, [[30, 140], [30, 160]], 0.9);
	draw(s, [[20, 150], [40, 150]], 0.9);
	const needle: P[] = [[30, 138], [33, 150], [30, 147], [27, 150]];
	dab(s, needle, RED);
	const compass = onAccent(s, () => loop(s, needle, 0.9));
	loop(s, ellipse(30, 150, 9, 9, 16), 0.8);
	return finish(s, VIEW, [sheetEdge], compass);
}

// You: a map pin with a little traveller on it; at the village, a flag beside you.
function you(at: P, seed: number, arrived: boolean): string {
	const s = sheet(seed);
	const [x, y] = at;
	const pin: P[] = [[x, y + 4], ...arc(x, y - 10, 9, 9, 140, 400, 14)];
	dab(s, pin, YELLOW);
	const ink = onAccent(s, () => {
		loop(s, pin, 1.3);
		loop(s, ellipse(x, y - 13, 2.6, 2.6, 8), 0.9);
		draw(s, [[x - 4, y - 4], [x, y - 9], [x + 4, y - 4]], 1);
	});
	if (arrived) {
		draw(s, [[x + 14, y + 4], [x + 14, y - 22]], 1.3);
		const flag: P[] = [[x + 14, y - 22], [x + 28, y - 18], [x + 14, y - 13]];
		dab(s, flag, RED);
		return finish(s, VIEW, [], ink + onAccent(s, () => loop(s, flag, 1)));
	}
	return finish(s, VIEW, [], ink);
}

// A grey wolf sitting on the road, howling, snout to the sky; `face` is 1 to face right, -1 to face left.
function wolfAt(s: Sheet, x: number, y: number, k: number, face = 1): string {
	const at = (dx: number, dy: number): P => [x + dx * k * face, y + dy * k];
	const body: P[] = [at(-4, -14), at(2, -22), at(6, -30), at(4, -36), at(8, -33), at(12, -36), at(22, -44), at(25, -42), at(18, -32), at(14, -26), at(12, -16), at(10, 0), at(12, 16), at(4, 16), at(4, 6), at(-2, 10), at(-12, 16), at(-16, 8), at(-12, -4)];
	const tail: P[] = [at(-12, 12), at(-24, 16), at(-34, 12), at(-30, 8), at(-20, 8), at(-14, 4)];
	const chest: P[] = [at(12, -16), at(6, -10), at(10, -2)];
	for (const part of [tail, body]) dab(s, part, GREY);
	return onAccent(s, () => {
		loop(s, tail, 1.2);
		loop(s, body, 1.4);
		draw(s, chest, 1);
		draw(s, [at(8, -33), at(9, -39), at(11, -34)], 1.1);
		dot(s, ...at(11, -31), 1.2);
		dot(s, ...at(24, -43), 1.4);
		draw(s, [at(4, 0), at(4, 16)], 1);
		draw(s, [at(-26, 13), at(-30, 11)], 0.7);
		shade(s, [at(-12, -4), at(-4, -14), at(2, -10), at(-2, 10), at(-12, 14)], -0.9, 2.2);
		for (const r of [5, 9]) draw(s, arc(x + 27 * k * face, y - 47 * k, r * k, r * k, face > 0 ? -100 : -170, face > 0 ? -10 : -80, 5), 0.8);
	});
}

function wolf(): string {
	const s = sheet(10201);
	return finish(s, VIEW, [], wolfAt(s, 94, 106, 0.95, -1));
}

// An anvil, its top `w` wide, centred on (x, y).
function anvilAt(s: Sheet, x: number, y: number, w: number): string {
	const k = w / 24;
	const at = (dx: number, dy: number): P => [x + dx * k, y + dy * k];
	const iron: P[] = [at(-16, -6), at(12, -6), at(14, -2), at(6, 0), at(6, 4), at(10, 8), at(-8, 8), at(-4, 4), at(-4, 0), at(-12, -2)];
	dab(s, iron, IRON);
	return onAccent(s, () => {
		loop(s, iron, 1.2);
		shade(s, [at(-4, 0), at(6, 0), at(6, 4), at(-4, 4)], 0.2, 1.6);
	});
}

// The anvil on the ground beside you, roped to you, and sweat.
function load(): string {
	const s = sheet(10231);
	const [x, y] = YOU;
	const marks = anvilAt(s, 26, 122, 26);
	draw(s, [[10, 131.5], [42, 132]], 0.9);
	draw(s, [[39, 117], [42, 122], [46, 124]], 1.1);
	for (const [dx, dy] of [[14, -20], [17, -11]] as P[]) dab(s, ellipse(x + dx, y + dy, 1.6, 2.6, 8), '#9fc6e6');
	return finish(s, VIEW, [], marks);
}

// Fog over the village: puffs of paper that hide it.
function fog(): string {
	const s = sheet(10261);
	const puffs = [ellipse(178, 66, 16, 12, 18), ellipse(196, 56, 18, 14, 18), ellipse(212, 66, 14, 11, 16), ellipse(194, 74, 18, 9, 16)];
	for (const p of puffs) draw(s, p.concat([p[0]!]), 1.1);
	for (const y of [60, 68]) draw(s, wave(176, 214, y, 1, 8), 0.7);
	draw(s, [[192, 50], [194, 46], [198, 46], [198, 50], [195, 53], [195, 56]], 1.2);
	dot(s, 195, 59.5, 1.2);
	return finish(s, VIEW, puffs);
}

// The route walked: inked solid, with footprints.
function walked(): string {
	const s = sheet(10331);
	draw(s, ROUTE, 1.8);
	for (let i = 1; i < ROUTE.length - 1; i++) {
		const [x, y] = ROUTE[i]!;
		loop(s, ellipse(x - 3, y + 4, 1.4, 2.2, 8), 0.7);
		loop(s, ellipse(x + 3, y + 1, 1.4, 2.2, 8), 0.7);
	}
	return finish(s, VIEW, []);
}

function iconWolf(): string {
	const s = sheet(10401);
	return finish(s, '0 0 40 40', [], wolfAt(s, 21, 31, 0.56));
}

function iconAnvil(): string {
	const s = sheet(10431);
	return finish(s, '0 0 40 40', [], anvilAt(s, 20, 22, 30));
}

function iconFog(): string {
	const s = sheet(10461);
	const puffs = [ellipse(14, 22, 9, 7, 14), ellipse(24, 18, 11, 9, 16), ellipse(28, 26, 9, 6, 14)];
	for (const p of puffs) draw(s, p.concat([p[0]!]), 1.1);
	for (const y of [24, 30]) draw(s, wave(8, 34, y, 0.8, 7), 0.7);
	return finish(s, '0 0 40 40', puffs);
}

write('elseif2-travel-map', map());
write('elseif2-travel-you', you(YOU, 10151, false));
write('elseif2-travel-arrived', you([TOWN[0] - 10, TOWN[1] + 20], 10171, true));
write('elseif2-travel-wolf', wolf());
write('elseif2-travel-load', load());
write('elseif2-travel-fog', fog());
write('elseif2-travel-walked', walked());
write('elseif2-travel-wolf-icon', iconWolf());
write('elseif2-travel-anvil-icon', iconAnvil());
write('elseif2-travel-fog-icon', iconFog());
quest('elseif2-travel', 10491);
