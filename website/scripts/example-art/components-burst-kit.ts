// Shared pieces for the trial firework bursts: four 160 x 160 cells (gold, red, green, silver), deep strokes on cream in light, bright strokes on the night in dark.
import { write } from './kit.ts';
import { pathOf, seeded, stroke, wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, jitter } from '../../components/figures/ink/desk.ts';

const HUES = [
	{ deep: '#a06200', wash: '#f5c84a', bright: '#ffd45c' },
	{ deep: '#c4432d', wash: '#f0907c', bright: '#ff9e88' },
	{ deep: '#2f8a35', wash: '#9bd08f', bright: '#a9e39c' },
	{ deep: '#56657a', wash: '#c3ccd8', bright: '#eef1f6' },
];

const GLOWS = `<defs>${HUES.map((_, k) => `<radialGradient id="g${k}"><stop class="s${k}" offset="0"/><stop class="s${k}" offset=".45" stop-opacity=".6"/><stop class="s${k}" offset="1" stop-opacity="0"/></radialGradient>`).join('')}</defs>`;

const STYLE =
	'<style>' +
	HUES.map((h, k) => `.r${k}{fill:${h.deep};stroke:${h.deep};stroke-width:.45;stroke-linejoin:round}.s${k}{stop-color:${h.wash}}.w${k}{opacity:.75}`).join('') +
	'.c{fill:#fffaf0}' +
	'@media(prefers-color-scheme:dark){' +
	HUES.map((h, k) => `.r${k}{fill:${h.bright};stroke:none}.w${k}{opacity:.4}`).join('') +
	'.c{fill:#fffdf4}}</style>';

export interface Pen {
	/** A tapered ray along `pts`, nib `w`. */
	ray: (pts: P[], w: number) => void;
	spark: (x: number, y: number, r: number) => void;
	/** A loose wash round `c`, radius `r`. */
	glow: (c: P, r: number, rough?: number) => void;
	/** The white-hot centre, ringed in the hue. */
	core: (c: P, r: number) => void;
	rnd: () => number;
}

export function burstSheet(name: string, seed: number, cell: (pen: Pen, ox: number, k: number) => void) {
	let body = '';
	HUES.forEach((_, k) => {
		let rays = '';
		let washes = '';
		let cores = '';
		let rings = '';
		let n = seed + k * 1000;
		const rnd = seeded(seed + k);
		const pen: Pen = {
			ray: (pts, w) => void (rays += stroke(pts, { w, seed: n++, over: 0.6, wobble: 0.35 })),
			spark: (x, y, r) => void (rays += pathOf(jitter(ellipse(x, y, r, r * 1.1, 9), n++, r * 0.2), true)),
			glow: (c, r, rough = 4) => void (washes += `<path class="w${k}" fill="url(#g${k})" d="${wash(ellipse(c[0], c[1], r, r, 28), n++, 1.5, rough)}"/>`),
			core: (c, r) => {
				cores += `<path class="c" d="${pathOf(jitter(ellipse(c[0], c[1], r, r, 16), n++, r * 0.12), true)}"/>`;
				rings += stroke([...ellipse(c[0], c[1], r, r, 18), ellipse(c[0], c[1], r, r, 18)[0]!], { w: 0.9, seed: n++, over: 0.4, wobble: 0.2 });
			},
			rnd,
		};
		cell(pen, k * 160, k);
		body += `${washes}<path class="r${k}" d="${rays}"/>${cores}<path class="r${k}" d="${rings}"/>`;
	});
	write(name, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 160">${STYLE}${GLOWS}${body}</svg>`);
}

export const polar = (c: P, a: number, r: number): P => [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r];
