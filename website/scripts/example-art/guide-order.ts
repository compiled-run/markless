// The app at its link: a plain pizza, a layer for each topping, and the box it leaves in. 60 x 60 each, all on the same middle.
// Run from website/: node --experimental-strip-types scripts/example-art/guide-order.ts
import { ellipse, finish, roundRect, sheet } from './pages-run-kit.ts';
import type { P, Sheet } from './pages-run-kit.ts';
import { curve, ink, shade, solid } from './guide-pen.ts';
import { save } from './pages-round3-save.ts';

const M = 30;
const done = (name: string, s: Sheet, marks: string) => save(`guide-order-${name}`, finish(s, '0 0 60 60', [], marks).replaceAll('stroke-width:.7', 'stroke-width:.4'));
const at = (turn: number, far: number): P => [M + Math.cos((turn * Math.PI) / 180) * far, M + Math.sin((turn * Math.PI) / 180) * far];
const spun = (points: P[], [x, y]: P, turn: number): P[] => {
	const [c, d] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
	return points.map(([px, py]) => [x + px * c - py * d, y + px * d + py * c]);
};

{
	const s = sheet(53001);
	shade(s, [[14, 54.6], [46, 54.6], [54, 44], [56, 46], [48, 57], [18, 57]]);
	const crust = Array.from({ length: 48 }, (_, i) => at(i * 7.5, 25.4 + Math.sin(i * 1.9) * 0.45));
	const sauce = Array.from({ length: 44 }, (_, i) => at(i * 8.2, 21.6 + Math.sin(i * 2.3) * 0.4));
	const cheese = Array.from({ length: 40 }, (_, i) => at(i * 9, 19.8 + Math.sin(i * 1.3) * 0.9));
	done('pizza', s, solid(s, crust, '#d9934a', 1) + solid(s, sauce, '#e0533f', 0.4) + solid(s, cheese, '#ffd45e', 0.45, () => {
		for (const [turn, far] of [[20, 9], [130, 13], [250, 6], [310, 14]] as const) {
			const [x, y] = at(turn, far);
			curve(s, [[x - 1.8, y], [x, y - 0.8], [x + 1.8, y + 0.2]], 0.35);
		}
	}));
}
{
	const s = sheet(53201);
	done('pepperoni', s, ([[0, 2], [38, 14], [100, 13], [162, 14.4], [222, 13], [285, 14]] as const).map(([turn, far]) => {
		const [x, y] = at(turn, far);
		return solid(s, ellipse(x, y, 4, 3.8, 16), '#e0533f', 0.65, () => {
			for (const [dx, dy] of [[-1.3, -0.8], [1.2, 0.3], [-0.3, 1.5]] as const) curve(s, [[x + dx - 0.3, y + dy], [x + dx + 0.3, y + dy + 0.1]], 0.5);
		});
	}).join(''));
}
{
	const s = sheet(53401);
	done('mushrooms', s, ([[68, 8, -20], [130, 7.4, 60], [195, 16.4, 200], [255, 9, 130], [330, 10, 20], [5, 16.4, 280]] as const).map(([turn, far, spin]) => {
		const middle = at(turn, far);
		const cap: P[] = [[-3.6, 0.6], [-3.3, -1.6], [-1.6, -3.2], [1.6, -3.2], [3.3, -1.6], [3.6, 0.6], [1.2, 0.8], [1.3, 3.2], [-1.3, 3.2], [-1.2, 0.8]];
		return solid(s, spun(cap, middle, spin), '#efe0c4', 0.6, () => curve(s, spun([[-2.2, -0.6], [0, -1.5], [2.2, -0.6]], middle, spin), 0.4));
	}).join(''));
}
{
	const s = sheet(53601);
	done('basil', s, ([[20, 8.4, 30], [84, 17, 160], [178, 7.6, 250], [246, 17.4, 40], [306, 6.6, 110], [345, 13.6, 200]] as const).map(([turn, far, spin]) => {
		const middle = at(turn, far);
		const leaf: P[] = [[-3.8, 0], [-2, -1.7], [0.6, -1.9], [3.9, 0], [0.6, 1.9], [-2, 1.7]];
		return solid(s, spun(leaf, middle, spin), '#6fb56f', 0.55, () => ink(s, spun([[-3, 0], [2.8, 0]], middle, spin), 0.35));
	}).join(''));
}
{
	const s = sheet(53801);
	shade(s, [[9, 55], [55, 55], [55, 9], [58, 12], [58, 58], [12, 58]]);
	const box = solid(s, roundRect(4, 4, 55, 55, 1.6), '#dcb27a', 1.1, () => {
		ink(s, [[4.6, 9.4], [54.6, 9.4]], 0.6);
		ink(s, [[9.4, 9.6], [9.4, 54.4]], 0.35);
		ink(s, [[50, 9.6], [50, 54.4]], 0.35);
	});
	const slice = solid(s, [[17.6, 22.4], [23, 19], [30, 17.8], [37, 19], [42.4, 22.4], [30, 47]], '#d9934a', 0.9) +
		solid(s, [[19.4, 25.6], [30, 21.4], [40.6, 25.6], [30, 46]], '#ffd45e', 0.5) +
		([[26, 27.4], [34.4, 28.6], [29.6, 35.6]] as P[]).map(([x, y]) => solid(s, ellipse(x, y, 2.3, 2.2, 12), '#e0533f', 0.5)).join('');
	done('box', s, box + slice);
}
