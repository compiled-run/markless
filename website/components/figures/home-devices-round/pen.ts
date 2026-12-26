import { compactPath } from '../ink/compact-path.ts';
import { ellipse, roundRect } from '../ink/desk.ts';
import { hatch, outline, pathOf, stroke, wash, type P } from '../ink/ink.ts';

export const dark = 'var(--on-accent)';
export const ink = 'var(--ink)';
export const sheet = 'var(--figure-sheet)';
export const kraft = 'var(--cup-kraft)';
export const sleeve = 'var(--cup-sleeve)';
export const lid = 'var(--paper)';
export const gold = 'var(--yellow)';
export const cream = 'var(--cream)';
export const honey = 'var(--marker)';

export function pen(seed: number) {
	const paths: string[] = [];
	function paint(d: string, fill: string) {
		paths.push('<path fill="' + fill + '" d="' + compactPath(d) + '"/>');
	}
	function line(points: P[], w = 1.8, fill = dark) {
		paint(stroke(points, { w, seed: seed++, wobble: 0.32, over: 0.7 }), fill);
	}
	function shape(points: P[], fill: string, w = 1.65, edge = dark) {
		if (fill) paint(pathOf(points, true), fill);
		if (w) paint(outline(points, { seed: seed++, w, heavy: 0.5, wobble: 0.32, over: 0.9 }), edge);
	}
	function box(x: number, y: number, width: number, height: number, r: number, fill: string, w = 1.6, edge = dark) {
		shape(roundRect(x, y, x + width, y + height, r), fill, w, edge);
	}
	function oval(x: number, y: number, rx: number, ry: number, fill: string, w = 1.6, edge = dark) {
		shape(ellipse(x, y, rx, ry, 28), fill, w, edge);
	}
	function dot(x: number, y: number, r: number, fill = dark) {
		shape(ellipse(x, y, r, r, 12), fill, 0);
	}
	function shade(points: P[], colour = dark, gap = 2.3, angle = -1.07) {
		const d = compactPath(hatch(points, angle, gap, seed++));
		paths.push('<path stroke="' + colour + '" opacity=".64" stroke-width=".54" fill="none" d="' + d + '"/>');
	}
	function cross(points: P[], colour = ink, gap = 2.2) {
		shade(points, colour, gap, -0.48);
		shade(points, colour, gap * 1.37, 1.26);
	}
	function cast(x: number, y: number, radius: number, depth: number) {
		const edge = ellipse(x + radius * 0.14, y, radius, depth);
		paint(pathOf(edge, true), 'var(--figure-shade)');
		shade(edge, 'var(--figure-hatch)', 2, -0.4);
		cross(ellipse(x, y - 1, radius * .72, depth * .68), 'var(--figure-hatch)', 1.5);
	}
	function mark(x: number, y: number, rx: number, ry: number) {
		paint(wash(ellipse(x, y, rx, ry), seed++, 0.3, 1.6), gold);
		shape(ellipse(x, y, rx * .95, ry * .98), '', .65, honey);
	}
	return { shape, box, line, shade, dot, oval, cross, cast, mark, finish: () => paths.join('') };
}

export const sprite = (layers: Record<string, string>) =>
	'<svg xmlns="http://www.w3.org/2000/svg"><defs>\n' +
	Object.entries(layers).map(([id, d]) => '<g id="' + id + '">' + d + '</g>').join('\n') +
	'\n</defs></svg>\n';
