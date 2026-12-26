// Pick-up sticks for Resuming "a value picked before the page was shown stays put": five painted sticks and the tray the lifted ones go to.
// Run from website/: node --experimental-strip-types scripts/example-art/resuming2-stays-sticks.ts
import { dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const WOOD = '#e6c381';
const PAINTS: Record<string, string[]> = {
	blue: ['#a9cdea', '#a9cdea', '#a9cdea'],
	red: ['#f2917f', '#a9cdea', '#f2917f'],
	green: ['#a8d58e', '#a8d58e', '#a8d58e'],
	yellow: ['#ffd84d', '#f2917f', '#ffd84d'],
	spiral: ['#c9b6e4'],
};

// A stick is 100 x 3 scene units, drawn 4 times larger: 400 x 20, the rod from y 4 to 16 with pointed tips.
const K = 4;
const W = 100 * K;
const H = 20;
const TIP = 26;
const rod = (x0: number, x1: number): P[] => [[x0, 4], [x1, 4], [x1, 16], [x0, 16]];

function stick(name: string, seed: number): string {
	const s = sheet(seed);
	const body: P[] = [[1, 10], [TIP, 4.2], [W - TIP, 4.2], [W - 1, 10], [W - TIP, 15.8], [TIP, 15.8]];
	const marks = onAccent(s, () => {
		dab(s, body, WOOD);
		if (name === 'spiral') {
			for (let x = 70; x < W - 70; x += 22) {
				const band: P[] = [[x, 4], [x + 10, 4], [x + 18, 16], [x + 8, 16]];
				dab(s, band, PAINTS.spiral![0]!);
				draw(s, [[x + 10, 4.4], [x + 18, 15.6]], 1.4);
			}
		} else {
			const [outer, middle] = PAINTS[name]!;
			const bands: [number, number, string][] = [[96, 136, outer!], [168, 232, middle!], [264, 304, outer!]];
			for (const [x0, x1, colour] of bands) {
				dab(s, rod(x0, x1), colour);
				draw(s, [[x0, 4.6], [x0 + 0.6, 15.4]], 1.4);
				draw(s, [[x1, 4.6], [x1 - 0.6, 15.4]], 1.4);
			}
		}
		loop(s, body, 2.4);
		shade(s, [[TIP, 11.6], [W - TIP, 11.6], [W - TIP, 15.4], [TIP, 15.4]], -0.5, 1.6);
		draw(s, [[TIP + 6, 7.2], [W * 0.42, 6.8]], 0.6);
	});
	return finish(s, `0 0 ${W} ${H}`, [], marks);
}

// The tray, seen from above, under the heap in a 180 x 250 scene: outer rim, inner floor, end grain.
function tray(): string {
	const s = sheet(9301);
	const k = 2;
	const outer = roundRect(32 * k, 208 * k, 148 * k, 247 * k, 3 * k);
	const inner = roundRect(36.5 * k, 212.5 * k, 143.5 * k, 242.5 * k, 2 * k);
	const marks = onAccent(s, () => {
		dab(s, outer, WOOD);
		loop(s, outer, 2.4);
		loop(s, inner, 1.8);
		shade(s, [[36.5 * k, 212.5 * k], [143.5 * k, 212.5 * k], [143.5 * k, 215.5 * k], [36.5 * k, 215.5 * k]], -0.9, 2.4);
		shade(s, [[36.5 * k, 212.5 * k], [39.5 * k, 212.5 * k], [39.5 * k, 242.5 * k], [36.5 * k, 242.5 * k]], -0.9, 2.4);
		for (const [x, y] of [[48, 224], [80, 236], [112, 220], [130, 233]]) draw(s, [[x! * k, y! * k], [(x! + 9) * k, (y! + 0.5) * k]], 0.6);
	});
	return finish(s, `0 0 ${180 * k} ${250 * k}`, [], marks);
}

let seed = 9200;
for (const name of Object.keys(PAINTS)) write(`resuming2-stick-${name}`, stick(name, (seed += 17)));
write('resuming2-sticks-tray', tray());
