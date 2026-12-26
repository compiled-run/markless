// The stubbed-toes calendar for the Shared "a widget used twice" take: a day square in three hands, its bruise wash, the legend strip and the bandaged foot.
import { PINK, arc, dab, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { wash } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';

// From a first bump to four or more: pale pink to a deep bruise, the same in light and dark.
const BRUISES = ['#f7a8c4', '#ec82ad', '#d35a93', '#a83a74'];
const square = (x: number, y = 0): P[] => roundRect(x + 3.5, y + 3.5, x + 20.5, y + 20.5, 4, 4);

// Three slightly different hands of the same empty square, 24 x 24 each.
function squares(): string {
	const s = sheet(7301);
	for (const x of [0, 24, 48]) loop(s, square(x), 0.9);
	return svg(s, '0 0 72 24');
}

// Each level in each hand, filled, its outline in dark ink on the pink in both themes.
function bruises(): string {
	const s = sheet(7321);
	BRUISES.forEach((colour, level) => {
		for (const x of [0, 24, 48]) {
			s.wash += `<path fill="${colour}" d="${wash(square(x, level * 24), s.seed++, 0.6, 1.2)}"/>`;
			loop(s, square(x, level * 24), 0.9);
		}
	});
	return svg(s, '0 0 72 96').replace('<path class="i"', '<path fill="#2d2a24"');
}

// Five squares from no stubs to four or more.
function legend(): string {
	const s = sheet(7341);
	const empty = sheet(7351);
	loop(empty, square(0), 0.9);
	BRUISES.forEach((colour, level) => {
		const box = square((level + 1) * 24);
		s.wash += `<path fill="${colour}" d="${wash(box, s.seed++, 0.6, 1.2)}"/>`;
		loop(s, box, 0.9);
	});
	const filled = svg(s, '0 0 120 24').replace('<path class="i"', '<path fill="#2d2a24"');
	return filled.replace('</svg>', `<path class="i" d="${empty.ink}"/></svg>`);
}

// A bare right foot from above, the big toe pink under a plaster, two throb marks beside it.
function foot(): string {
	const s = sheet(7361);
	const sole: P[] = [
		[15, 22], [22, 18.5], [30, 17.5], [37, 19], [42, 23], [42, 32], [39, 44], [36, 54], [31, 60], [24, 60], [19, 54], [17, 44], [14, 32],
	];
	const toes: [number, number, number][] = [[19, 14, 5], [27, 13.2, 3], [33, 14.4, 2.7], [38, 16.8, 2.4], [42, 20.8, 2.1]];
	const [bx, by, br] = toes[0]!;
	dab(s, ellipse(bx, by, br, br * 1.15, 14), PINK);
	loop(s, sole, 1.4);
	shade(s, [[33, 28], [40, 30], [37, 50], [31, 57]], -0.9, 2.4);
	for (const [x, y, r] of toes) loop(s, ellipse(x, y, r, r * 1.15, 14), 1.1);
	draw(s, [[14.5, 12.4], [23.6, 12.4]], 0.9);
	draw(s, [[14.5, 15.6], [23.6, 15.6]], 0.9);
	draw(s, arc(bx, by, 8.5, 8.5, 195, 245, 5), 1);
	draw(s, arc(bx, by, 11.5, 11.5, 200, 240, 5), 1);
	return svg(s, '5 1 42 62');
}

write('swidget2-square', squares());
write('swidget2-bruise', bruises());
write('swidget2-legend', legend());
write('swidget2-foot', foot());
