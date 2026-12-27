// The database page's app: a bare board, and a pizza in six slices that lie on it. 60 x 60 each, all on the same middle.
// Run from website/: node --experimental-strip-types scripts/example-art/guide-pizza.ts
import { ellipse, finish, sheet } from './pages-run-kit.ts';
import type { P, Sheet } from './pages-run-kit.ts';
import { curve, shade, solid } from './guide-pen.ts';
import { save } from './pages-round3-save.ts';

const M = 30;
const at = (angle: number, far: number): P => [M + Math.cos((angle * Math.PI) / 180) * far, M + Math.sin((angle * Math.PI) / 180) * far];
const done = (name: string, s: Sheet, marks: string) => save(name, finish(s, '0 0 60 60', [], marks).replaceAll('stroke-width:.7', 'stroke-width:.4'));

{
	const s = sheet(47101);
	shade(s, [[14, 53.6], [48, 52], [50, 54.6], [17, 56.4]]);
	done('guide-pizza-board', s, solid(s, ellipse(M, M, 27, 26.4, 40), '#dcb27a', 0.95, () => {
		for (const y of [13, 20, 27.4, 35, 43]) curve(s, [[M - 16, y], [M - 4, y + 0.7], [M + 6, y - 0.4], [M + 15, y + 0.3]], 0.35);
	}));
}
for (let slice = 0; slice < 6; slice += 1) {
	const s = sheet(47201 + slice * 40);
	const [from, to] = [slice * 60 - 90 + 1.4, slice * 60 - 30 - 1.4];
	const middle = (from + to) / 2;
	const shift = ([x, y]: P): P => [x + Math.cos((middle * Math.PI) / 180) * 0.7, y + Math.sin((middle * Math.PI) / 180) * 0.7];
	const wedge = (near: number, far: number): P[] => Array.from({ length: 11 }, (_, i) => at(from + ((to - from) * i) / 10, far + (i % 2 ? 0.25 : -0.2))).concat([at(middle, near)]).map(shift);
	const marks =
		solid(s, wedge(0.4, 23.4), '#d9934a', 0.9) +
		solid(s, wedge(0.8, 19.8), '#ffd45e', 0.55) +
		([[12.4, -11, 3], [15.6, 15, 2.8], [slice % 2 ? 7.6 : 8.4, 7, 2.1]] as const)
			.map(([far, turn, size]) => {
				const [x, y] = shift(at(middle + turn, far));
				return solid(s, ellipse(x, y, size, size * 0.94, 13), '#e0533f', 0.55);
			})
			.join('') +
		(slice % 2 ? '' : (() => {
			const [x, y] = shift(at(middle - 2, 16.8));
			return solid(s, [[x - 1.9, y + 0.8], [x - 0.4, y - 1.2], [x + 2, y - 0.8], [x + 0.7, y + 1.2]], '#6fb56f', 0.45);
		})());
	done(`guide-pizza-slice-${slice + 1}`, s, marks);
}
