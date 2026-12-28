// Ring marbles for Resuming "a value picked before the page was shown stays put": the chalk ring with its bag, a sprite of five glass marbles, the shooter and the aim arrow.
// Run from website/: node --experimental-strip-types scripts/example-art/resuming2-stays-marbles.ts
import { arc, dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const COLOURS: Record<string, [glass: string, vane: string]> = {
	blue: ['#cfe4f5', '#5f9fdc'],
	red: ['#fad3ca', '#ec7a64'],
	green: ['#d6eecb', '#6dbb4f'],
	yellow: ['#fdf0b8', '#f2bf1f'],
	purple: ['#e3d8f3', '#9f82d6'],
};
const BAG = '#e6c381';

// A cat's-eye marble of radius r at cx, cy: tinted glass, fat twisted vanes through the middle, a shaded side.
function marble(s: Sheet, cx: number, cy: number, r: number, body: string, vanes: string[]) {
	return onAccent(s, () => {
		dab(s, ellipse(cx, cy, r, r, 28), body);
		vanes.forEach((colour, i) => {
			const turn = (i * Math.PI) / vanes.length + 0.6;
			const along = (t: number, side: number): P => {
				const a = turn + side * 0.42 * Math.sin(t * Math.PI) + (t - 0.5) * 0.6;
				const d = (t - 0.5) * 1.75 * r;
				return [cx + Math.cos(a) * d, cy + Math.sin(a) * d];
			};
			const lobe: P[] = [];
			for (let t = 0; t <= 1.001; t += 0.1) lobe.push(along(t, 1));
			for (let t = 1; t >= -0.001; t -= 0.1) lobe.push(along(t, -1));
			dab(s, lobe, colour);
			dab(s, lobe, colour);
			draw(s, lobe.slice(0, 11), r / 12);
		});
		loop(s, ellipse(cx, cy, r, r, 30), r / 6);
		shade(s, arc(cx, cy, r * 0.9, r * 0.9, 0, 130, 10).concat([[cx + r * 0.15, cy + r * 0.25]]), -0.9, r / 5);
	});
}

const pair = (name: string): [string, string[]] => [COLOURS[name]![0], [COLOURS[name]![1]]];

// The glass marbles, one 40 x 40 cell each, in the order of COLOURS.
function glass(): string {
	const s = sheet(9411);
	let marks = '';
	Object.values(COLOURS).forEach(([body, vane], i) => {
		marks += marble(s, 20 + i * 40, 20, 17, body, [vane]);
	});
	return finish(s, `0 0 ${40 * Object.keys(COLOURS).length} 40`, [], marks);
}

// The shooter: bigger, clear glass with three coloured vanes.
function shooter(): string {
	const s = sheet(9433);
	const marks = marble(s, 30, 30, 26, '#eef3f3', [COLOURS.red![1], COLOURS.blue![1], COLOURS.yellow![1]]);
	return finish(s, '0 0 60 60', [], marks);
}

// The ring on the ground, seen from above, in a 160 x 280 scene drawn 3 times larger: the chalk circle, the line you shoot from, the open bag.
function ring(): string {
	const s = sheet(9450);
	const k = 3;
	const at = (x: number, y: number): P => [x * k, y * k];
	loop(s, ellipse(80 * k, 80 * k, 64 * k, 64 * k, 72), 5);
	loop(s, ellipse(80.6 * k, 79.6 * k, 63 * k, 63.6 * k, 72), 1.8);
	draw(s, [at(58, 168), at(80, 167.2), at(102, 168.2)], 5);
	draw(s, [at(59, 169.8), at(101, 169.6)], 1.6);
	const bag = onAccent(s, () => {
		const sack: P[] = [at(18, 247), at(9, 252), at(5, 261), at(8, 270), at(20, 274), at(34, 273), at(40, 265), at(37, 254), at(28, 247)];
		const frill: P[] = [at(18, 247), at(11, 239), at(15, 234), at(21, 238), at(24, 233), at(29, 237), at(35, 233), at(33, 240), at(28, 247)];
		dab(s, sack, BAG);
		dab(s, frill, BAG);
		loop(s, sack, 3);
		loop(s, frill, 2.2);
		draw(s, [at(16, 246.5), at(23, 248.5), at(30, 246.5)], 3);
		draw(s, [at(23, 248), at(29, 255), at(27, 262)], 1.6);
		draw(s, [at(23, 248), at(33, 252), at(36, 259)], 1.6);
		draw(s, [at(21, 237), at(22, 244)], 1);
		draw(s, [at(29, 238), at(27, 245)], 1);
		shade(s, [at(24, 258), at(39, 257), at(37, 270), at(24, 272)], -0.9, 4.5);
		draw(s, [at(10, 262), at(12, 268)], 1);
	});
	const spilled = [marble(s, 50 * k, 268 * k, 6 * k, ...pair('green')), marble(s, 63 * k, 272 * k, 6 * k, ...pair('purple'))].join('');
	return finish(s, `0 0 ${160 * k} ${280 * k}`, [], bag + spilled);
}

// The aim: a chalk arrow pointing right, drawn in dashes, 120 x 24.
function aim(): string {
	const s = sheet(9470);
	for (let x = 4; x < 92; x += 14) draw(s, [[x, 12.4], [x + 8, 11.8]], 2.6);
	draw(s, [[94, 3], [116, 12], [94, 21]], 3);
	return finish(s, '0 0 120 24');
}

write('resuming2-marbles-ring', ring());
write('resuming2-marbles-glass', glass());
write('resuming2-marbles-shooter', shooter());
write('resuming2-marbles-aim', aim());
