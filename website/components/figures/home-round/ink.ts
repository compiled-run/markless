import { compactPath } from '../ink/compact-path.ts';
import { ellipse, roundRect, TAU } from '../ink/desk.ts';
import { hatch, line, outline, pathOf, wash, type P } from '../ink/ink.ts';

export { ellipse, roundRect, TAU, type P };

export const dark = 'var(--on-accent)';
export const ink = 'var(--ink)';
export const cream = '#fff0cf';
export const gold = '#ffda63';
export const mint = '#84ddc7';
export const pink = '#ff87af';
export const lilac = '#c9a7fc';
export const peach = '#ffae78';

export const arc = (x: number, y: number, rx: number, ry: number, from: number, to: number): P[] =>
	Array.from({ length: 24 }, (_, i) => {
		const a = ((from + ((to - from) * i) / 23) * TAU) / 360;
		return [x + rx * Math.cos(a), y + ry * Math.sin(a)];
	});

export function pen(seed: number) {
	let strokes = '';
	let layers = '';
	function path(d: string, fill: string, opacity = 1) {
		if (d) strokes += `<path fill="${fill}" opacity="${opacity}" d="${compactPath(d)}"/>\n`;
	}
	function edge(points: P[], width = 2.3, color = dark) {
		path(line(points, { seed: seed++, w: width, over: 0.9, wobble: 0.43 }), color);
	}
	function paint(points: P[], color: string, width = 2.5, border = dark) {
		path(pathOf(points, true), color);
		if (width)
			path(
				outline(points, { seed: seed++, w: width, heavy: 0.53, over: 0.8, wobble: 0.48 }),
				border,
			);
	}
	function dot(x: number, y: number, rx: number, ry: number, color: string, weight = 0) {
		paint(ellipse(x, y, rx, ry, 28), color, weight);
	}
	function tint(points: P[], color: string, opacity = 0.65) {
		path(wash(points, seed++, 0.65, 1.9), color, opacity);
	}
	function shade(points: P[], angle = -0.9, gap = 3.4, color = dark) {
		const d = hatch(points, angle, gap, seed++, { cluster: 4, skip: 0.19, trim: 0.45 });
		if (d)
			strokes += `<path fill="none" stroke="${color}" stroke-width="1" opacity=".72" d="${compactPath(d)}"/>\n`;
	}
	function shadow(x: number, y: number, rx: number, ry: number) {
		const shape = ellipse(x, y, rx, ry);
		tint(shape, 'var(--figure-shade)', 0.47);
		shade(shape, -0.68, 3.4, 'var(--figure-hatch)');
	}
	function eye(x: number, y: number, size: number, look = 0, down = 0) {
		dot(x, y, size, size * 1.07, cream, 2.2);
		dot(x + look, y + down, size * 0.56, size * 0.68, dark);
		dot(x + look - size * 0.2, y + down - size * 0.33, size * 0.16, size * 0.19, cream);
	}
	function star(x: number, y: number, size: number, color = gold) {
		paint(
			Array.from({ length: 8 }, (_, i) => {
				const r = i % 2 ? size * 0.34 : size;
				return [x + Math.cos((i * TAU) / 8) * r * 0.75, y + Math.sin((i * TAU) / 8) * r];
			}),
			color,
			1.65,
		);
	}
	function layer(name: string) {
		layers += `<g id="${name}">\n${strokes}</g>\n`;
		strokes = '';
	}
	function sprite() {
		if (strokes) throw new Error('Unassigned strokes');
		return `<svg xmlns="http://www.w3.org/2000/svg"><defs>\n${layers}</defs></svg>\n`;
	}
	return { edge, dot, paint, tint, shade, eye, shadow, star, layer, sprite };
}
