import { curve, ellipse, page, type P } from './home-play-pen.ts';
import { arc, draw, shade, svg, write } from './kit.ts';

export { arc, curve, ellipse, type P };
export const espresso = '#352624', milk = '#fff4d9', butter = '#ffce58', coral = '#ee8c64', rust = '#ad5137', oat = '#edc395', blue = '#96c7c4', jade = '#477570';

export function pen(seed: number) {
	const p = page(seed);
	const { s, shape, oval, line } = p;
	function blob(pts: P[], color: string, w = 1.8) {
		shape(curve([...pts, pts[0]!], 5), color, w);
	}
	function brush(pts: P[], width = 1.4, color = espresso) {
		line(curve(pts, 6), width, color);
	}
	function shine(x: number, y: number, size: number) {
		p.spark(x, y, size, butter);
		line([[x + size, y - size * .7], [x + size * 1.5, y - size * 1.2]], 1.2, rust);
	}
	function eye(x: number, y: number, r: number) {
		oval(x, y, r, r * 1.12, espresso, 0);
		oval(x - .26 * r, y - .38 * r, .33 * r, .37 * r, milk, 0);
	}
	function ground(x: number, y: number, r: number, h: number) {
		shade(s, ellipse(x, y, r, h), -.62, 2.25);
		draw(s, [[x - r - 4, y - h / 2], [x, y - h / 2 + 1], [x + r + 4, y - h / 2]], 1.4);
	}
	function save(name: string, w = 320, h = 252) {
		write('home-six-' + name, svg(s, `0 0 ${w} ${h}`));
	}
	return { ...p, blob, brush, eye, shine, ground, save };
}
