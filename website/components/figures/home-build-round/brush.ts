import { arc, curve, ellipse, pen, type P } from '../middleware-handoff/pen.ts';

export { arc, box, curve, ellipse, type P } from '../middleware-handoff/pen.ts';

export const black = 'on-accent';
export const milk = 'cream';

export function star(x: number, y: number, r: number, tips = 4, depth = 0.3): P[] {
	return Array.from({ length: tips * 2 }, (_, i) => {
		const t = (i * Math.PI) / tips;
		const d = i % 2 ? r * depth : r;
		return [x + Math.sin(t) * d, y - Math.cos(t) * d];
	});
}

export function brush(seed: number) {
	const p = pen(seed);
	function shape(path: P[], tone = milk, width = 3, edge = black) {
		p.fill(path, tone);
		p.edge(path, width, edge);
	}
	function oval(x: number, y: number, rx: number, ry: number, tone = milk, width = 3) {
		shape(ellipse(x, y, rx, ry), tone, width);
	}
	function line(knots: P[], width = 2, tone = black) {
		p.line(curve(knots, 5), width, tone);
	}
	function dot(x: number, y: number, rx: number, ry = rx, tone = black) {
		p.fill(ellipse(x, y, rx, ry, 20), tone);
	}
	function eye(x: number, y: number, r: number) {
		dot(x, y, r, r * 1.18);
		dot(x - r * 0.23, y - r * 0.47, r * 0.34, r * 0.34, milk);
	}
	function smile(x: number, y: number, r: number) {
		p.line(arc(x, y, r, r * 0.6, 0.07, 3.09), 3.2, black);
	}
	function shine(x: number, y: number, r: number) {
		shape(star(x, y, r), 'yellow', 1.8);
	}
	function arrow(knots: P[]) {
		const [x, y] = knots[knots.length - 1];
		const [a, b] = knots[knots.length - 2];
		const t = Math.atan2(y - b, x - a);
		line(knots, 3.4, 'ink');
		for (const angle of [t - 0.55, t + 0.55]) {
			line(
				[
					[x, y],
					[x - Math.cos(angle) * 17, y - Math.sin(angle) * 17],
				],
				3,
				'ink',
			);
		}
	}
	return { ...p, shape, oval, line, dot, eye, smile, shine, arrow };
}
export type Brush = ReturnType<typeof brush>;

export function part(name: string, seed: number, draw: (p: Brush) => void) {
	const p = brush(seed);
	draw(p);
	return { name, layers: p.layers };
}
