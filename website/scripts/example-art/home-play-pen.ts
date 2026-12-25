import { sheet, svg, write } from './kit.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { hatch, outline, pathOf, stroke, type P } from '../../components/figures/ink/ink.ts';
import { curve } from '../../components/figures/conditionals2/pen.ts';

export { ellipse, curve, roundRect, type P };
export const ink = '#302932';
export const cream = '#fff6de';

export function page(seed: number) {
	const s = sheet(seed);
	function path(d: string, color: string) {
		s.wash += `<path fill="${color}" d="${d}"/>`;
	}
	function line(points: P[], w = 1.5, color = ink) {
		path(stroke(points, { seed: s.seed++, w, wobble: 0.32, over: 0.28 }), color);
	}
	function shape(points: P[], color: string, w = 1.75, edge = ink) {
		path(pathOf(points, true), color);
		if (w) path(outline(points, { seed: s.seed++, w, heavy: 0.69, wobble: 0.37, over: 0.21 }), edge);
	}
	function oval(x: number, y: number, rx: number, ry: number, color: string, w = 1.45) {
		shape(ellipse(x, y, rx, ry, 36), color, w);
	}
	function box(x: number, y: number, right: number, bottom: number, r: number, color: string, w = 1.8) {
		shape(roundRect(x, y, right, bottom, r, 5), color, w);
	}
	function shade(points: P[], gap = 2.6, angle = -.8, color = ink) {
		const d = hatch(points, angle, gap, s.seed++, { cluster: 4, skip: .13 });
		s.wash += `<path d="${d}" fill="none" stroke="${color}" stroke-width=".68" opacity=".72"/>`;
	}
	function spark(x: number, y: number, r: number, color = '#ffe47d') {
		shape([[x,y-r],[x+r*.22,y-r*.23],[x+r*.68,y],[x+r*.21,y+r*.19],[x,y+r],[x-r*.19,y+r*.21],[x-r*.68,y],[x-r*.21,y-r*.23]], color, 1.08);
	}
	function save(name: string, width: number, height: number) {
		write('home-play-' + name, svg(s, `0 0 ${width} ${height}`));
	}
	return { s, line, shape, oval, box, shade, spark, save };
}
