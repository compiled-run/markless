// Shared bits for the Shared page's example drawings: pastel parts kept dark in both themes, people placed into a scene, and two-frame sprites.
import { guy, sheet } from './kit.ts';
import type { Guy, Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { finish, onAccent } from './computed-chain-kit.ts';

export { box, finish, onAccent, BLUE, GREEN, RED } from './computed-chain-kit.ts';

/** Runs `marks` and returns its pastel washes with the ink drawn on them, kept dark in both themes. */
export function part(s: Sheet, marks: () => void): string {
	const from = s.wash.length;
	const ink = onAccent(s, marks);
	const wash = s.wash.slice(from);
	s.wash = s.wash.slice(0, from);
	return wash + ink;
}

/** A person from `guy()`, scaled into the box at (x, y), `size` wide; on a pastel they keep dark ink in both themes, on the bare page they take the page's ink. */
export function person(g: Guy, x: number, y: number, size: number, onPastel = true): string {
	const drawn = guy(g);
	if (!onPastel) return drawn.replace('<svg xmlns="http://www.w3.org/2000/svg" ', `<svg x="${x}" y="${y}" width="${size}" height="${size}" `).replace(/<style>.*?<\/style>/, '');
	return drawn
		.replace('<svg xmlns="http://www.w3.org/2000/svg" ', `<svg x="${x}" y="${y}" width="${size}" height="${size}" `)
		.replace(/<style>.*?<\/style>/, '')
		.replaceAll('class="i"', 'class="oa"')
		.replaceAll('class="h"', 'class="oah"');
}

/** Frames drawn side by side into one sheet `w` wide each, for `background-size: N00% 100%`. */
export function frames(seed: number, w: number, h: number, count: number, draw: (s: Sheet, x: number, i: number) => string, paper: (x: number, i: number) => P[][] = () => []): string {
	const s = sheet(seed);
	let marks = '';
	const under: P[][] = [];
	for (let i = 0; i < count; i++) {
		marks += draw(s, i * w, i);
		under.push(...paper(i * w, i));
	}
	return finish(s, `0 0 ${w * count} ${h}`, under, marks);
}
