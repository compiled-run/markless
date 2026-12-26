// The tiny island for the Shared "tiny island" round, 200 x 140: the sky, the sand, the sea in front, a palm, the sun, a splash, a puff of sand, and the islanders.
// Run from website/: node --experimental-strip-types scripts/example-art/shared-god-shore.ts
import { write, sheet, shade } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { wave } from './computed-chain-kit.ts';
import { BARK, BLUE, GREEN, NUT, SAND, YELLOW, arc, dot, draw, ellipse, fill, finish, loop, part } from './shared-god-kit.ts';
import { folkSheet } from './shared-god-folk.ts';

// The scene is 200 x 175. The sand's top is y = 111 + 24 * ((x - 100) / 58)^2, meeting the sea's surface (y = 135) at x = 42 and 158.
const T = 35;
const ground = (x: number) => T + 76 + 24 * ((x - 100) / 58) ** 2;

const cloud = (x: number, y: number, w: number): P[] => [
	...arc(x, y, w * 0.28, w * 0.2, 180, 360, 8),
	...arc(x + w * 0.4, y - 2, w * 0.32, w * 0.28, 190, 360, 8),
	...arc(x + w * 0.8, y, w * 0.26, w * 0.2, 200, 370, 8),
	[x + w * 0.8, y + 3],
	[x, y + 3],
];

{
	const s = sheet(72001);
	for (const [x, y, w] of [[92, 22, 24], [150, 46, 18], [26, 60, 16]] as const) loop(s, cloud(x, y, w), 0.8);
	for (const [x, y] of [[60, 40], [68, 36], [176, 24], [124, 70]] as P[]) draw(s, [[x - 3, y - 1], [x, y + 0.6], [x + 3, y - 1]], 0.6);
	write('isle-sky', finish(s, '0 0 200 175', []));
}

{
	const s = sheet(72101);
	const sun = ellipse(15, 15, 8, 8, 24);
	const marks = part(s, () => {
		fill(s, sun, YELLOW);
		loop(s, sun, 1);
	});
	for (let i = 0; i < 10; i++) {
		const angle = (i * Math.PI) / 5;
		draw(s, [[15 + Math.cos(angle) * 10.5, 15 + Math.sin(angle) * 10.5], [15 + Math.cos(angle) * 13.5, 15 + Math.sin(angle) * 13.5]], 0.7);
	}
	write('isle-sun', finish(s, '0 0 30 30', [], marks));
}

{
	const s = sheet(72201);
	const top: P[] = Array.from({ length: 31 }, (_, i) => {
		const x = 36 + i * 4.27;
		return [x, Math.min(175, ground(x))] as P;
	});
	const mound: P[] = [[34, 175], ...top, [166, 175]];
	const marks = part(s, () => {
		fill(s, mound, SAND);
		loop(s, mound, 1.1);
		for (const [x, y] of [[62, 92], [80, 84], [104, 86], [122, 92], [92, 94], [70, 96], [116, 97], [138, 96]] as P[]) dot(s, x, y + T, 0.5);
		loop(s, [...arc(76, 88 + T, 2.4, 1.8, 180, 360, 8), [76, 88 + T]], 0.5);
		shade(s, [[118, 90 + T], [146, 92 + T], [152, 100 + T], [122, 100 + T]], -0.9, 2.4);
	});
	write('isle-sand', finish(s, '0 0 200 175', [], marks));
}

// The sea in front of everything, 200 x 44; its surface sits 4 down from the top, at scene y 100.
{
	const s = sheet(72301);
	const surface = wave(0, 200, 4, 1.2, 22);
	const body: P[] = [...surface, [200, 44], [0, 44]];
	const marks = part(s, () => {
		fill(s, body, BLUE);
		draw(s, surface, 1.1);
		for (const [x, y] of [[12, 14], [52, 22], [96, 12], [134, 20], [176, 14], [30, 32], [76, 34], [118, 36], [160, 30], [188, 38]] as P[])
			draw(s, wave(x, x + 12, y, 0.9, 6), 0.5);
	});
	write('isle-sea', finish(s, '0 0 200 44', [], marks));
}

// The palm, drawn at the top of the scene and shifted down by T: rooted at (134, 84), crown at (146, 38).
{
	const s = sheet(72401);
	const left: P[] = Array.from({ length: 9 }, (_, i) => [132 + i * 1.5 + Math.sin(i / 2.6) * 2.4, 86 - i * 5.8] as P);
	const right: P[] = Array.from({ length: 9 }, (_, i) => [137.4 + i * 1.4 + Math.sin(i / 2.6) * 2.4, 86 - i * 5.8] as P);
	const trunk: P[] = [...left, ...right.reverse()];
	const marks = part(s, () => {
		fill(s, trunk, BARK);
		loop(s, trunk, 1);
		for (let i = 1; i < 8; i++) {
			const y = 86 - i * 5.8;
			const x = 132 + i * 1.45 + Math.sin(i / 2.6) * 2.4;
			draw(s, arc(x + 2.7, y + 1, 2.9, 1.2, 20, 160, 5), 0.5);
		}
		for (const [dx, dy, droop] of [[-26, 4, 9], [-17, -9, 5], [0, -13, 2], [17, -9, 5], [26, 6, 10], [-7, 10, 9], [11, 10, 9]] as const) {
			const tip: P = [146 + dx, 38 + dy + droop];
			const mid: P = [146 + dx / 2, 38 + dy / 2 - 3];
			const frond: P[] = [[146, 37], [mid[0], mid[1] - 2.6], tip, [mid[0], mid[1] + 2.6]];
			fill(s, frond, GREEN);
			loop(s, frond, 0.8);
			draw(s, [[146, 38], mid, tip], 0.4);
		}
		for (const [x, y] of [[143, 41], [148.4, 42], [145.6, 44.6]] as P[]) {
			const nut = ellipse(x, y, 2.5, 2.4, 12);
			fill(s, nut, NUT);
			loop(s, nut, 0.6);
		}
	});
	write('isle-palm', finish(s, `0 ${-T} 200 175`, [], marks));
}

// A splash, 30 x 24, its foot on the bottom middle: a crown of water and flying drops.
{
	const s = sheet(72501);
	const crown: P[] = [[3, 24], [6, 14], [8.6, 19], [11, 6], [13.6, 16], [15, 2], [16.6, 16], [19, 6], [21.4, 19], [24, 14], [27, 24]];
	const marks = part(s, () => {
		fill(s, crown, BLUE);
		loop(s, crown, 0.7);
		for (const [x, y, r] of [[4, 8, 1.4], [26, 7, 1.4], [9, 2.4, 1], [22, 2, 1]] as const) {
			const drop = ellipse(x, y, r, r * 1.2, 8);
			fill(s, drop, BLUE);
			loop(s, drop, 0.45);
		}
	});
	write('isle-splash', finish(s, '0 0 30 24', [], marks));
}

// A puff of sand, 28 x 12, where someone lands hard.
{
	const s = sheet(72601);
	const marks = part(s, () => {
		for (const [x, y, rx, ry] of [[7, 8, 5, 3.6], [14, 6, 6, 4.6], [21, 8, 5, 3.6]] as const) {
			const puff = ellipse(x, y, rx, ry, 12);
			fill(s, puff, SAND);
			loop(s, puff, 0.6);
		}
		for (const [x, y] of [[2, 4], [26, 3], [14, 0.8]] as P[]) dot(s, x, y, 0.5);
	});
	write('isle-puff', finish(s, '0 0 28 12', [], marks));
}

// Every take: stand, look up, dangle, kick, fly, dizzy, swim, wet, cheer, run, yawn, asleep, eat.
write('isle-folk', folkSheet(72701, ['stand', 'look', 'dangle', 'kick', 'fly', 'dizzy', 'swim', 'wet', 'cheer', 'run', 'yawn', 'asleep', 'eat']));

// Night over the sky, 200 x 175: deep blue down to the sea, stars and a moon.
{
	const s = sheet(73301);
	const sky: P[] = [[0, 0], [200, 0], [200, 175], [0, 175]];
	const marks = part(s, () => {
		fill(s, sky, '#33405e');
		for (const [x, y, r] of [[20, 14, 1.4], [44, 34, 1], [70, 12, 1.2], [96, 40, 0.9], [118, 18, 1.4], [138, 50, 1], [184, 46, 1.2], [30, 62, 0.9], [82, 70, 1], [176, 80, 0.9], [120, 86, 0.8], [58, 92, 0.9]] as const) {
			const star: P[] = Array.from({ length: 8 }, (_, i) => {
				const reach = i % 2 ? r * 0.45 : r * 1.6;
				const angle = (i * Math.PI) / 4;
				return [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach] as P;
			});
			fill(s, star, YELLOW);
		}
	});
	write('isle-night', finish(s, '0 0 200 175', [], marks));
}

// A starfish the wave leaves on the sand, 12 x 12.
{
	const s = sheet(73801);
	const star: P[] = Array.from({ length: 10 }, (_, i) => {
		const reach = i % 2 ? 2.4 : 5.6;
		const angle = (i * Math.PI) / 5 - Math.PI / 2;
		return [6 + Math.cos(angle) * reach, 6.4 + Math.sin(angle) * reach] as P;
	});
	const marks = part(s, () => {
		fill(s, star, '#f7a8c4');
		loop(s, star, 0.6);
		for (const [x, y] of [[6, 4.2], [4.4, 7], [7.6, 7]] as P[]) dot(s, x, y, 0.35);
	});
	write('isle-starfish', finish(s, '0 0 12 12', [], marks));
}

// The moon, 24 x 24: tap it and the sun comes back.
{
	const s = sheet(73701);
	const moon: P[] = [...arc(12, 12, 9, 9, -70, 250, 16), ...arc(17, 9, 7.5, 7.5, 230, -50, 14)];
	const marks = part(s, () => {
		fill(s, moon, '#f6eec4');
		loop(s, moon, 0.8);
	});
	write('isle-moon', finish(s, '0 0 24 24', [], marks));
}

// The campfire, two frames of 24 x 30 side by side, then the logs alone smoking.
{
	const s = sheet(73401);
	let marks = '';
	for (let frame = 0; frame < 3; frame++) {
		const x = frame * 24;
		marks += part(s, () => {
			for (const tilt of [-1, 1]) {
				const log: P[] = [[x + 12 - tilt * 9, 27 + tilt * 0.5], [x + 12 + tilt * 9, 25 - tilt * 0.5], [x + 12 + tilt * 9, 28.4 - tilt * 0.5], [x + 12 - tilt * 9, 30 + tilt * 0.5]];
				fill(s, log, BARK);
				loop(s, log, 0.6);
			}
			if (frame === 2) {
				for (const dx of [-2, 2]) draw(s, [[x + 12 + dx, 23], [x + 10 + dx, 17], [x + 13 + dx, 11], [x + 11 + dx, 5]], 0.6);
				return;
			}
			const lean = frame === 0 ? -1.5 : 1.5;
			const outer: P[] = [[x + 4, 26], [x + 5 + lean, 16], [x + 9, 19], [x + 11 + lean, 4], [x + 14, 15], [x + 17 + lean, 10], [x + 20, 26]];
			const inner: P[] = [[x + 8, 26], [x + 9.4 + lean, 19], [x + 12, 21], [x + 13 + lean, 12], [x + 16, 26]];
			fill(s, outer, '#f0a868');
			loop(s, outer, 0.7);
			fill(s, inner, YELLOW);
			loop(s, inner, 0.5);
		});
	}
	write('isle-fire', finish(s, '0 0 72 30', [], marks));
}

// A ghost made of smoke, 40 x 44, for the story told at the fire.
{
	const s = sheet(73501);
	const ghost: P[] = [...arc(20, 18, 13, 14, 180, 360, 16), [33, 34], [29, 30], [26, 38], [22, 32], [18, 40], [14, 33], [10, 38], [8, 30], [7, 34]];
	const marks = part(s, () => {
		fill(s, ghost, '#eeeae0');
		loop(s, ghost, 0.9);
		for (const side of [-1, 1]) {
			const eye = ellipse(20 + side * 5, 16, 2.4, 3.2, 10);
			fill(s, eye, '#2d2a24');
		}
		const mouth = ellipse(20, 25, 3, 3.8, 12);
		fill(s, mouth, '#2d2a24');
		draw(s, [[4, 22], [1, 17], [3, 13]], 0.7);
		draw(s, [[36, 22], [39, 17], [37, 13]], 0.7);
	});
	write('isle-ghost', finish(s, '0 0 40 44', [], marks));
}

// A rain cloud, 60 x 30, pale grey so it reads as weather in both themes.
{
	const s = sheet(72801);
	const body: P[] = [
		...arc(14, 20, 10, 8, 180, 270, 6),
		...arc(26, 12, 12, 10, 200, 340, 8),
		...arc(42, 14, 11, 9, 210, 360, 8),
		...arc(50, 21, 7, 6, 270, 450, 6),
		[44, 27],
		[12, 27],
		...arc(10, 23, 5, 4, 90, 180, 4),
	];
	const marks = part(s, () => {
		fill(s, body, '#dfe5ec');
		loop(s, body, 1);
		draw(s, arc(26, 18, 6, 3, 200, 330, 6), 0.5);
	});
	write('isle-cloud', finish(s, '0 0 60 30', [], marks));
}

// Rain, 40 x 40, tiles down under the cloud.
{
	const s = sheet(72901);
	const marks = part(s, () => {
		for (const [x, y] of [[4, 2], [16, 8], [28, 1], [36, 14], [10, 20], [24, 24], [34, 32], [6, 33], [18, 36]] as P[]) {
			const drop: P[] = [[x, y], [x - 1.4, y + 5], [x - 0.6, y + 5.4], [x + 0.8, y + 0.4]];
			fill(s, drop, BLUE);
			loop(s, drop, 0.35);
		}
	});
	write('isle-rain', finish(s, '0 0 40 40', [], marks));
}

// A little crab, 24 x 14: a round shell, two raised claws, eyes on stalks.
{
	const s = sheet(73001);
	const crab = '#f08c6a';
	const marks = part(s, () => {
		for (const side of [-1, 1]) {
			for (const k of [0, 1, 2]) draw(s, [[12 + side * (4 + k * 1.6), 10 + k * 0.4], [12 + side * (7 + k * 1.8), 13.4]], 0.6);
			draw(s, [[12 + side * 5, 8], [12 + side * 8, 5.6]], 0.7);
			const claw: P[] = [[12 + side * 8, 6.4], [12 + side * 10.4, 2.2], [12 + side * 11.2, 4.6], [12 + side * 9.8, 4.2], [12 + side * 10.2, 6.8]];
			fill(s, claw, crab);
			loop(s, claw, 0.5);
			draw(s, [[12 + side * 1.6, 7], [12 + side * 2.2, 3.4]], 0.5);
			dot(s, 12 + side * 2.2, 3, 0.7);
		}
		const shell: P[] = [...arc(12, 9.6, 6.2, 4.4, 180, 360, 12), [18, 10.6], [6, 10.6]];
		fill(s, shell, crab);
		loop(s, shell, 0.7);
	});
	write('isle-crab', finish(s, '0 0 24 14', [], marks));
}

// A wave that rolls up the shore, 60 x 18: it rises out of the sea, curls toward the island and thins to foam; one for each shore.
for (const [name, flip] of [['isle-wave', 1], ['isle-wave-back', -1]] as const) {
	const s = sheet(73101);
	const at = (points: P[]) => points.map(([x, y]) => [flip > 0 ? x : 60 - x, y] as P);
	const back: P[] = Array.from({ length: 12 }, (_, i) => {
		const x = (i * 35) / 11;
		return [x, 18 - 12.5 * (x / 35) ** 2 + Math.sin(x / 3) * 0.4] as P;
	});
	const curl: P[] = [...arc(42, 12, 9, 7, 200, 330, 8), [51, 14], [47, 13]];
	const marks = part(s, () => {
		fill(s, at([...back, ...curl, [54, 17.4], [60, 18]]), BLUE);
		draw(s, at([...back.slice(4), ...curl]), 0.8);
		for (const [x, y] of [[52, 9], [56, 12], [58, 15]] as P[]) dot(s, flip > 0 ? x : 60 - x, y, 0.55);
	});
	write(name, finish(s, '0 0 60 18', [], marks));
}

// A coconut, 8 x 8.
{
	const s = sheet(73201);
	const nut = ellipse(4, 4.2, 3.2, 3, 14);
	const marks = part(s, () => {
		fill(s, nut, NUT);
		loop(s, nut, 0.6);
		for (const [x, y] of [[3, 3], [4.6, 2.8], [3.8, 4.4]] as P[]) dot(s, x, y, 0.35);
	});
	write('isle-nut', finish(s, '0 0 8 8', [], marks));
}

// Wet sand where a wave ran up both shores, 200 x 175.
{
	const s = sheet(73601);
	const marks = part(s, () => {
		for (const side of [-1, 1]) {
			const edge = (x: number) => ground(x) + 0.6;
			const from = side < 0 ? 40 : 122;
			const to = side < 0 ? 78 : 160;
			const top: P[] = Array.from({ length: 9 }, (_, i) => {
				const x = from + ((to - from) * i) / 8;
				return [x, Math.min(136, edge(x))] as P;
			});
			const lower: P[] = top.map(([x, y]) => [x, Math.min(136, y + 7)] as P).reverse();
			fill(s, [...top, ...lower], '#c9ad74');
			for (const [x] of [[from + 6, 0], [from + 13, 0], [from + 19, 0]] as P[]) dot(s, x, Math.min(135, ground(x) + 2), 0.45);
		}
	});
	write('isle-wetsand', finish(s, '0 0 200 175', [], marks));
}
