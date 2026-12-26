// Flat ink parts the build-check trials share: an editor or terminal window, code scribbles, a red cross, a tick, a squiggle, washes and strikes.
import { ellipse, jitter, roundRect } from '../ink/desk.ts';
import { hatch, line, outline, type P, pathOf, pool, r1, resample, seeded, stroke, wash } from '../ink/ink.ts';
import { pencil } from '../ink/plane.ts';

export type { P };

/** Character advance of the monospace code face, as a share of its size. */
export const MONO = 0.6;
export const BAR = 28;

export const rect = (x0: number, y0: number, x1: number, y1: number, r: number, seed: number, amount = 0.8, step = 5) => jitter(resample(roundRect(x0, y0, x1, y1, r), step, true), seed, amount);

/** A wobbly pen stroke left to right from the origin, stroked so it can be drawn on. */
export function strike(x0: number, x1: number, y: number, seed: number) {
	const rnd = seeded(seed);
	const pts: P[] = Array.from({ length: 7 }, (_, i) => [x0 + ((x1 - x0) * i) / 6, y - i * 0.25 + (rnd() - 0.5) * 1.2]);
	return { d: pathOf(pts.map(([x, py]) => [r1(x), r1(py)] as P)), length: Math.ceil(Math.hypot(x1 - x0, 2) + 4) };
}

/** A loose wash over a box, its darker pool and a soft edge. */
export function washOver(x0: number, y0: number, x1: number, y1: number, seed: number) {
	const zone = rect(x0, y0, x1, y1, 7, seed, 2.4, 4);
	return { wash: wash(zone, seed + 1, 1.2, 3), pool: wash(pool(zone, [x1, y1], 0.55), seed + 2, 0.6, 2), edge: outline(zone, { w: 0.5, seed: seed + 3, over: 1 }) };
}

export function shadowUnder(x0: number, y0: number, x1: number, y1: number, r: number, seed: number, drop = 9) {
	const shadow = rect(x0 + drop, y0 + drop + 2, x1 + drop, y1 + drop, r, seed, 1.1, 8);
	return { shadow: pathOf(shadow, true), shadowHatch: hatch(shadow, -0.45, 2.6, seed + 1, { cluster: 4, skip: 0.3, trim: 0.5 }) };
}

/** An editor or terminal window: paper, a hatched shadow, a toned bar with three dots, and for an editor a blank file tab. */
export function windowSheet(x: number, y: number, w: number, h: number, kind: 'editor' | 'terminal', seed: number) {
	const body = rect(x, y, x + w, y + h, 5, seed, 1, 6);
	const bar: P[] = [[x + 2, y + 2], [x + w - 2, y + 2], [x + w - 2, y + BAR], [x + 2, y + BAR]];
	const dots = [14, 26, 38].map((dx, i) => outline(jitter(ellipse(x + dx, y + BAR / 2, 3.8, 3.8, 14), seed + 30 + i, 0.3), { w: 0.9, seed: seed + 40 + i }));
	const tab = kind === 'editor' ? rect(x + 56, y + 7, x + 150, y + BAR + 1, 3, seed + 5, 0.5, 4) : [];
	return {
		...shadowUnder(x, y, x + w, y + h, 5, seed + 10),
		body: pathOf(body, true),
		tab: tab.length ? pathOf(tab, true) : '',
		bar: hatch(bar, 0.1, kind === 'terminal' ? 2.2 : 3, seed + 12, { cluster: 6, skip: 0.25 }),
		ink:
			outline(body, { w: 2, heavy: 1.6, centre: [x + w / 2, y + h / 2], seed: seed + 13 }) +
			line([[x + 3, y + BAR], [x + w - 3, y + BAR + 0.6]], { w: 1, seed: seed + 14 }) +
			dots.join('') +
			(tab.length ? outline(tab, { w: 0.9, seed: seed + 15 }) : ''),
		pencil: pencil([[x - 14, y - 3], [x + w + 18, y - 1]], seed + 20) + pencil([[x + w + 4, y - 14], [x + w + 2, y + h + 16]], seed + 21),
	};
}

/** A line of illegible pen writing standing for code: each word a small wavy run, `unit` wide per character. */
export function scribble(x: number, y: number, words: readonly number[], seed: number, unit: number): string {
	const rnd = seeded(seed);
	let cx = x;
	let d = '';
	words.forEach((n, i) => {
		const len = n * unit - unit * 0.35;
		const letters = Math.max(1, Math.round(n * 1.1));
		const per = len / letters;
		const tall = Array.from({ length: letters }, () => (rnd() < 0.28 ? 1.9 : 1) * (0.85 + rnd() * 0.3));
		const pts: P[] = [];
		const steps = letters * 10;
		for (let k = 0; k <= steps; k++) {
			const th = (k / 10) * Math.PI * 2;
			const li = Math.min(letters - 1, Math.floor(k / 10));
			const h = (unit * 0.42) * tall[li]!;
			pts.push([cx + (k / 10) * per - Math.sin(th) * per * 0.42, y - h * 0.5 * (1 - Math.cos(th)) + (rnd() - 0.5) * 0.4]);
		}
		d += line(pts, { w: 0.8, seed: seed + i * 7 + 1, over: 0.3 });
		cx += n * unit + unit;
	});
	return d;
}

/** A red pen cross `size` across, its top left corner at the origin. */
export function cross(size: number, seed: number): string {
	const a: P[] = [[0, -size], [size * 0.5, -size * 0.52], [size, 0]];
	const b: P[] = [[size * 0.95, -size * 1.02], [size * 0.48, -size * 0.45], [size * 0.04, size * 0.02]];
	const w = Math.max(1.2, size / 7);
	return stroke(a, { w, seed, over: 1.2 }) + stroke(b, { w, seed: seed + 1, over: 1.2 });
}

/** A pen tick `size` across, sitting on the baseline at the origin. */
export function tick(size: number, seed: number): string {
	return stroke([[0, -size * 0.45], [size * 0.18, -size * 0.25], [size * 0.36, -size * 0.02], [size * 0.62, -size * 0.55], [size, -size * 1.05]], { w: Math.max(1.2, size / 7.5), seed, over: 1 });
}

/** A wavy underline from x0 to x1, stroked so it can be drawn on and rubbed out. */
export function squiggle(x0: number, x1: number, y: number) {
	const pts: P[] = [];
	for (let x = x0; x <= x1; x += 1.5) pts.push([r1(x), r1(y + Math.sin(((x - x0) / 6) * Math.PI) * 2)]);
	return { d: pathOf(pts), length: Math.ceil((x1 - x0) * 1.35) };
}
