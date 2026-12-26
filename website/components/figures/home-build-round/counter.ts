import { box, curve, ellipse, pen, type P } from '../middleware-handoff/pen.ts';

export { arc, box, curve, ellipse, type P } from '../middleware-handoff/pen.ts';

function nib(seed: number) {
	const penman = pen(seed);
	const { fill, edge, shade, paint } = penman;
	function line(points: P[], width = 1.5, tone = 'ink') {
		penman.line(curve(points, 6), width * 0.82, tone);
	}
	function form(points: P[], tone = 'figure-sheet', weight = 2.1, ink = 'ink') {
		fill(points, tone);
		edge(points, weight * 0.66, ink);
	}
	function oval(x: number, y: number, rx: number, ry: number, tone = 'figure-sheet', weight = 2) {
		form(ellipse(x, y, rx, ry), tone, weight);
	}
	function panel(x: number, y: number, w: number, h: number, r = 5, tone = 'figure-sheet') {
		form(box(x, y, x + w, y + h, r), tone);
	}
	function shadow(path: P[], density = 4) {
		paint(path, 'figure-shade');
		shade(path, density, -0.74, 'figure-hatch');
		shade(path, density * 1.26, 0.97, 'figure-hatch');
	}
	function tick(x: number, y: number) {
		paint(ellipse(x, y, 25, 18), 'yellow');
		line(
			[
				[x - 16, y],
				[x - 4, y + 10],
				[x + 6, y - 4],
				[x + 21, y - 17],
			],
			4,
			'on-accent',
		);
	}
	function screw(x: number, y: number, r = 5) {
		oval(x, y, r, r, 'paper', 1.5);
		line(
			[
				[x - r * 0.67, y + r * 0.55],
				[x + r * 0.67, y - r * 0.55],
			],
			1.5,
		);
	}
	function steam(x: number, y: number) {
		for (let i = -1; i <= 1; i++) {
			const a = x + i * 12;
			line(
				[
					[a, y],
					[a + 4, y - 11],
					[a - 6, y - 27],
					[a + 6, y - 44 + i * 8],
				],
				1.6,
				'smoke',
			);
		}
	}
	return { ...penman, line, form, oval, panel, shadow, tick, screw, steam };
}

export function detail(name: string, seed: number, draw: (p: ReturnType<typeof nib>) => void) {
	const p = nib(seed);
	draw(p);
	return { name, layers: p.layers };
}
