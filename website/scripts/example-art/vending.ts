// Drawings for the vending machine Map sample: the cabinet, its flap, one drawing per snack, and the press wash.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';

const LIPS = [88, 136, 184];

function coil(s: Sheet, x0: number, y: number) {
	const turns = 6;
	const pts: P[] = [];
	for (let i = 0; i <= turns * 14; i++) {
		const t = (i / 14) * Math.PI * 2;
		pts.push([x0 + (t / (Math.PI * 2)) * 6 + Math.sin(t) * 3.4, y - Math.cos(t) * 4.2]);
	}
	draw(s, pts, 0.75);
}

function machine(): string {
	const s = sheet(401);
	const floor: P[] = [[10, 230], [156, 230], [160, 239], [16, 239]];
	shade(s, floor, -0.9, 2.2);
	shade(s, [[120, 230], [158, 230], [160, 238], [126, 238]], 0.55, 1.6);
	const side: P[] = [[150, 7], [157, 13], [157, 226], [150, 226]];
	shade(s, side, -0.9, 1.6);
	shade(s, side, 0.5, 2.2);
	draw(s, [[149, 6], [157.5, 12.5], [157, 227]], 1.8);
	loop(s, roundRect(8, 6, 150, 226, 5), 2.2);
	draw(s, [[148, 30], [148, 222]], 1.4);

	dab(s, roundRect(20, 16, 140, 30, 2), YELLOW);
	loop(s, roundRect(17, 13, 143, 33, 2.5), 1.5);

	loop(s, roundRect(17, 39, 111, 187, 2.5), 1.7);
	draw(s, [[20, 42], [108, 42]], 0.6);
	draw(s, [[20, 42], [20, 183]], 0.6);
	shade(s, [[104, 42], [109, 42], [109, 185], [104, 185]], -0.9, 2.6);
	for (const lip of LIPS) {
		draw(s, [[18, lip], [110, lip]], 1.4);
		if (lip < 184) draw(s, [[19, lip + 3], [109, lip + 3]], 0.7);
		if (lip < 184) shade(s, [[19, lip + 0.5], [109, lip + 0.5], [109, lip + 3], [19, lip + 3]], -0.9, 1.5);
		for (const x of [22, 66]) coil(s, x, lip - 5);
		draw(s, [[64, lip - 2], [64, lip + (lip < 184 ? 3 : 0)]], 0.7);
	}
	draw(s, [[94, 46], [104, 44]], 0.6);
	draw(s, [[90, 50], [104, 48]], 0.5);

	loop(s, roundRect(121, 44, 139, 60, 2), 1.2);
	draw(s, [[130, 47], [130, 57]], 1.7);
	draw(s, [[124, 63], [136, 63]], 0.6);
	for (const y of [68, 76, 84, 92])
		for (const x of [120, 127.5, 135]) {
			loop(s, roundRect(x, y, x + 5, y + 5, 1.2), 0.75);
			draw(s, [[x + 0.8, y + 5.6], [x + 5.4, y + 5.6], [x + 5.6, y + 1]], 0.5);
		}
	loop(s, roundRect(121, 104, 139, 116, 2.5), 1.2);
	draw(s, [[124, 109], [136, 109]], 0.9);
	shade(s, [[123, 109.5], [137, 109.5], [137, 114], [123, 114]], -0.9, 1.3);
	shade(s, [[123, 109.5], [137, 109.5], [137, 114], [123, 114]], 0.6, 1.8);
	for (const y of [128, 133, 138]) draw(s, [[122, y], [138, y]], 0.6);

	const recess: P[] = [[25, 193], [103, 193], [103, 217], [25, 217]];
	shade(s, recess, -0.9, 3);
	shade(s, [[25, 193], [103, 193], [103, 197], [25, 197]], 0.5, 1.8);
	loop(s, roundRect(21, 189, 107, 221, 3), 1.9);
	draw(s, [[24, 193], [104, 193]], 0.9);
	draw(s, [[24, 193], [24, 218]], 0.9);
	shade(s, [[142, 150], [146, 150], [146, 222], [142, 222]], -0.9, 3.4);

	for (const x of [16, 126]) {
		loop(s, roundRect(x, 225, x + 14, 233, 1.5), 1.4);
		shade(s, [[x + 1, 226], [x + 13, 226], [x + 13, 232], [x + 1, 232]], -0.9, 1.6);
	}
	return svg(s, '0 0 160 240');
}

const HEAVY = 2.2;
const FINE = 1.2;

// A paper-coloured silhouette under the ink, so a snack hides the ones queued behind it.
function snack(s: Sheet, shapes: P[][]): string {
	const fill = `<path class="p" fill-rule="evenodd" d="${shapes.map((pts) => pathOf(pts, true)).join('')}"/>`;
	return svg(s, '0 0 60 60')
		.replace('<style>', '<style>.p{fill:oklch(.914 .033 79)}@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}}')
		.replace('</style>', `</style>${fill}`);
}

function chocolate(): string {
	const s = sheet(421);
	const bar: P[] = [[16, 5], [44, 4], [45, 55], [15, 56]];
	const tear: P[] = [[15.5, 24], [20, 20.5], [24, 25], [29, 20.5], [34, 25], [39, 20.5], [44.5, 24]];
	shade(s, [[17, 6], [43, 5], [43, 22], [17, 22]], -0.9, 1.4);
	shade(s, [[17, 6], [43, 5], [43, 22], [17, 22]], 0.6, 1.8);
	loop(s, bar, HEAVY);
	draw(s, tear, 1.6);
	draw(s, [[30, 5], [30, 22]], FINE);
	draw(s, [[16, 13.5], [44, 13]], FINE);
	draw(s, [[16, 40], [44, 32]], FINE);
	draw(s, [[16, 47], [44, 39]], FINE);
	dot(s, 30, 39.5, 1.8);
	shade(s, [[37, 26], [44, 25], [44.5, 54], [37, 55]], -0.9, 2.2);
	return snack(s, [bar]);
}

function cookie(): string {
	const s = sheet(431);
	const edge = ellipse(30, 31, 22, 21, 26);
	loop(s, edge, HEAVY);
	for (const [x, y] of [[21, 22], [34, 18], [40, 30], [24, 36], [33, 41], [17, 30], [44, 40]] as P[]) dot(s, x, y, 2.3);
	draw(s, [[12, 38], [17, 42], [20, 40]], FINE);
	shade(s, arc(30, 31, 22, 21, -10, 110, 10).concat([[30, 44], [44, 34]]), -0.9, 2.6);
	return snack(s, [edge]);
}

function crisps(): string {
	const s = sheet(441);
	const zig = (y: number, from: number, to: number): P[] =>
		Array.from({ length: 9 }, (_, i) => [from + ((to - from) * i) / 8, y + (i % 2 ? 2 : -0.5)] as P);
	const body: P[] = [...zig(4, 12, 48), [50, 12], [52, 30], [50, 50], ...zig(56, 48, 12), [10, 50], [8, 30], [10, 12]];
	loop(s, body, HEAVY);
	draw(s, [[11, 10], [49, 10]], FINE);
	draw(s, [[11, 50], [49, 50]], FINE);
	loop(s, ellipse(30, 30, 12, 11, 18), 1.5);
	draw(s, [[22, 31], [26, 25], [33, 24], [38, 28], [35, 35], [27, 36], [22, 31]], FINE);
	shade(s, [[41, 12], [50, 13], [51, 47], [41, 48]], -0.9, 2.2);
	return snack(s, [body]);
}

function doughnut(): string {
	const s = sheet(451);
	const outer = ellipse(30, 32, 25, 20, 28);
	const hole = ellipse(30, 30, 7, 5, 14);
	loop(s, outer, HEAVY);
	loop(s, hole, 1.6);
	const icing = Array.from({ length: 23 }, (_, i) => {
		const a = (i / 22) * Math.PI * 2;
		const r = 1 + (i % 2 ? 0.1 : -0.04);
		return [30 + Math.cos(a) * 19 * r, 30 + Math.sin(a) * 14 * r] as P;
	});
	draw(s, icing, FINE);
	for (const [x, y, dx, dy] of [[18, 22, 3, -2], [36, 20, 3, 1], [42, 30, 1, 3], [21, 36, 3, 1], [33, 39, 3, -1], [14, 30, 0, 3]])
		draw(s, [[x, y], [x + dx, y + dy]], 1.6);
	shade(s, arc(30, 32, 25, 20, 10, 170, 14).concat(arc(30, 30, 19, 14, 170, 10, 12)), -0.9, 2.2);
	return snack(s, [outer, hole]);
}

function sweet(): string {
	const s = sheet(461);
	const body = ellipse(30, 30, 14, 12, 22);
	const left: P[] = [[18, 26], [5, 16], [8, 30], [4, 44], [18, 34]];
	const right: P[] = [[42, 26], [56, 16], [52, 30], [56, 44], [42, 34]];
	loop(s, left, 1.7);
	loop(s, right, 1.7);
	for (const x of [9, 12]) draw(s, [[x, 22], [x + 1, 38]], 0.8);
	for (const x of [48, 51]) draw(s, [[x, 22], [x - 1, 38]], 0.8);
	loop(s, body, HEAVY);
	draw(s, [[22, 21], [30, 40]], FINE);
	draw(s, [[30, 19], [38, 39]], FINE);
	shade(s, arc(30, 30, 14, 12, -30, 100, 10).concat([[30, 30]]), -0.9, 2.2);
	return snack(s, [left, right, body]);
}

function can(): string {
	const s = sheet(471);
	const body: P[] = [...arc(30, 8, 14, 4.5, 180, 360, 12), [44, 50], ...arc(30, 50, 14, 4.5, 0, 180, 12), [16, 8]];
	loop(s, ellipse(30, 8, 14, 4.5, 22), HEAVY);
	draw(s, [[16, 8], [16, 50]], HEAVY);
	draw(s, [[44, 8], [44, 50]], HEAVY);
	draw(s, arc(30, 50, 14, 4.5, 0, 180, 12), HEAVY);
	loop(s, ellipse(33, 7.5, 4, 1.5, 10), 1);
	draw(s, arc(30, 19, 14, 4.5, 10, 170, 10), FINE);
	draw(s, arc(30, 40, 14, 4.5, 10, 170, 10), FINE);
	draw(s, [[17, 33], [23, 27], [30, 32], [37, 26], [43, 30]], 1.5);
	draw(s, [[17, 26], [23, 23], [28, 26]], 0.9);
	shade(s, [[36, 12], [44, 11], [44, 51], [36, 54]], -0.9, 2);
	return snack(s, [body]);
}

// The flap is its own drawing so it can swing; it hides the tray below its hinge.
function flap(pink: boolean): string {
	const s = sheet(491);
	const plate = roundRect(1, 1.5, 83, 13, 2);
	if (pink) dab(s, roundRect(8, 4.5, 76, 11.5, 3.5), PINK);
	loop(s, plate, 1.6);
	draw(s, [[3, 4], [81, 3.8]], 0.9);
	for (const x of [12, 70]) loop(s, roundRect(x, 0.5, x + 4, 4, 1), 0.8);
	shade(s, [[73, 5], [82, 5], [82, 12], [73, 12]], -0.9, 2.2);
	const fill = `<path class="p" d="${pathOf(plate, true)}"/>`;
	return svg(s, '0 0 84 14')
		.replace('<svg ', '<svg preserveAspectRatio="none" ')
		.replace('<style>', '<style>.p{fill:oklch(.914 .033 79)}@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}}')
		.replace('</style>', `</style>${fill}`);
}

function press(): string {
	const s = sheet(481);
	dab(s, roundRect(3, 4, 41, 44, 7), PINK);
	return svg(s, '0 0 44 48').replace('<svg ', '<svg preserveAspectRatio="none" ');
}

write('vending-machine', machine());
write('vending-chocolate', chocolate());
write('vending-cookie', cookie());
write('vending-crisps', crisps());
write('vending-doughnut', doughnut());
write('vending-sweet', sweet());
write('vending-can', can());
write('vending-press', press());
write('vending-flap', flap(false));
write('vending-flap-pressed', flap(true));
