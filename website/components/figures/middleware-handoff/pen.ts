import { hatch, outline, shape, stroke, wash, type P } from '../conditionals2/pen.ts';
export { arc, box, curve, ellipse, type P } from '../conditionals2/pen.ts';

export function pen(seed: number) {
	const layers: { path: string; fill: string; stroke: string; id: number }[] = [];
	function add(path: string, fill: string, colour = 'none') {
		const last = layers.at(-1);
		if (last && last.fill === fill && last.stroke === colour) last.path += path;
		else layers.push({ path, fill, stroke: colour, id: layers.length });
	}
	function fill(points: P[], tone = 'ink') {
		add(shape(points), `var(--${tone})`);
	}
	function paint(points: P[], tone: string) {
		add(wash(points, seed++, 1.6, 2.4), `var(--${tone})`);
	}
	function edge(points: P[], w = 2.5, tone = 'ink') {
		add(
			outline(points, { seed: seed++, w, heavy: 0.65, wobble: 0.62, over: 1.1 }),
			`var(--${tone})`,
		);
	}
	function form(points: P[], tone = 'figure-sheet', w = 2.5) {
		fill(points, tone);
		edge(points, w);
	}
	function line(points: P[], w = 2.2, tone = 'ink') {
		add(stroke(points, { w, seed: seed++, over: 0.85, wobble: 0.48 }), `var(--${tone})`);
	}
	function shade(points: P[], gap = 4, angle = -0.9, tone = 'figure-hatch') {
		add(
			hatch(points, angle, gap, seed++, { trim: 0.27, cluster: 4, skip: 0.13, bow: 0.55 }),
			'none',
			`var(--${tone})`,
		);
	}
	return { layers, fill, paint, edge, form, line, shade };
}
