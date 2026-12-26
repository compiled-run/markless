// The pizza for the Events "pass your own values" sample: the pie on its board, one scatter per topping, and the order slip.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf, seeded } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';

const CX = 100;
const CY = 92;
const PAPER = '.p{fill:oklch(.914 .033 79)}@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}}';
const CRUST = '#d9b47a';
const SAUCE = '#ea9b7d';

const filled = (s: Sheet, shapes: P[][], box: string) =>
	svg(s, box)
		.replace('<style>', `<style>${PAPER}`)
		.replace('</style>', `</style><path class="p" fill-rule="evenodd" d="${shapes.map((pts) => pathOf(pts, true)).join('')}"/>`);

const wobbly = (cx: number, cy: number, rx: number, ry: number, seed: number, amount: number, steps = 48): P[] => {
	const rnd = seeded(seed);
	const bumps = Array.from({ length: 7 }, () => rnd() * Math.PI * 2);
	return Array.from({ length: steps }, (_, i) => {
		const a = (i / steps) * Math.PI * 2;
		const k = 1 + amount * bumps.reduce((sum, phase, n) => sum + Math.sin(a * (n + 2) + phase) / (n + 2), 0);
		return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k] as P;
	});
};

function pie(): string {
	const s = sheet(1201);
	// The board and its shadow on the table.
	const board = ellipse(CX + 2, CY + 8, 96, 78, 48);
	shade(s, arc(CX + 6, CY + 14, 96, 78, -10, 150, 18).concat(arc(CX + 2, CY + 8, 92, 74, 150, -10, 18)), -0.9, 2);
	shade(s, arc(CX + 6, CY + 14, 96, 78, 30, 120, 10).concat(arc(CX + 2, CY + 8, 94, 76, 120, 30, 10)), 0.6, 1.6);
	loop(s, board, 2.2);
	draw(s, arc(CX + 2, CY + 11, 95, 77, 15, 165, 20), 1.1);
	for (const [y, from, to] of [[40, 30, 70], [60, 12, 40], [128, 150, 182], [150, 120, 160], [112, 8, 24]] as const)
		draw(s, [[from, y], [(from + to) / 2, y - 1.5], [to, y + 0.5]], 0.6);
	loop(s, roundRect(188, CY - 4, 216, CY + 10, 5), 1.6);
	dot(s, 207, CY + 3, 2.2);

	// Crust, sauce, cheese.
	const crust = wobbly(CX, CY, 84, 68, 3, 0.035);
	const sauce = wobbly(CX, CY, 68, 53, 9, 0.05);
	dab(s, crust, CRUST);
	dab(s, sauce, SAUCE);
	const cheese = [[66, 72, 16, 9], [104, 60, 18, 10], [138, 84, 15, 11], [80, 108, 19, 10], [122, 116, 16, 9], [100, 89, 13, 8]];
	const melt = cheese.map(([x, y, rx, ry]) => wobbly(x, y, rx, ry, x + y, 0.22, 22));
	s.wash += `<path fill="#f7ead0" d="${melt.map((m) => pathOf(m, true)).join('')}"/>`;
	loop(s, crust, 2.1);
	loop(s, sauce, 1.4);
	shade(s, arc(CX, CY, 84, 68, 20, 140, 16).concat(arc(CX, CY, 72, 57, 140, 20, 16)), -0.9, 2.1);
	for (const [a, len] of [[200, 14], [235, 10], [300, 16], [340, 9], [20, 12], [160, 10]])
		draw(s, arc(CX, CY, 77, 61.5, a, a + len, 5), 0.8);
	for (const a of [190, 250, 320, 45, 110]) dot(s, CX + Math.cos((a * Math.PI) / 180) * 78, CY + Math.sin((a * Math.PI) / 180) * 63, 0.8);
	for (const blob of melt) draw(s, blob.slice(4, 18), 0.7);
	return filled(s, [board], '0 0 220 190');
}

// One set of spots spread over the sauce, dealt out in turn so the toppings sit between each other.
const SPOTS: P[] = (() => {
	const rnd = seeded(1209);
	const spots: P[] = [];
	for (let tries = 0; spots.length < 28 && tries < 4000; tries++) {
		const a = rnd() * Math.PI * 2;
		const r = Math.sqrt(rnd()) * 0.86;
		const spot: P = [CX + Math.cos(a) * 62 * r, CY + Math.sin(a) * 47 * r];
		if (spots.every(([x, y]) => Math.hypot(x - spot[0], (y - spot[1]) * 1.25) > 19)) spots.push(spot);
	}
	return spots;
})();

// A topping is its share of the spots; each piece has paper behind it so it covers the cheese.
function scatter(seed: number, deal: number, draw1: (s: Sheet, x: number, y: number, turn: number) => P[][]): string {
	const s = sheet(seed);
	const rnd = seeded(seed);
	const shapes: P[][] = [];
	SPOTS.forEach(([x, y], i) => {
		if (i % 4 === deal) shapes.push(...draw1(s, x, y, rnd() * Math.PI * 2));
	});
	return filled(s, shapes, '0 0 220 190');
}

const turned = (pts: P[], x: number, y: number, turn: number): P[] =>
	pts.map(([px, py]) => [x + (px * Math.cos(turn) - py * Math.sin(turn)) * 1.3, y + (px * Math.sin(turn) + py * Math.cos(turn)) * 1.04] as P);

function mushroom(s: Sheet, x: number, y: number, turn: number): P[][] {
	const t = (pts: P[]) => turned(pts, x, y, turn * 0.4 - 0.2);
	const cap = t([...arc(0, 0, 10, 8, 180, 360, 12), [10, 0.5], [3.5, 1.5], [3.5, 8], [-3.5, 8], [-3.5, 1.5], [-10, 0.5]]);
	dab(s, cap, CRUST);
	loop(s, cap, 1.4);
	draw(s, t([[-8, -1.5], [8, -1.5]]), 0.6);
	for (const gx of [-5, -2, 1, 4]) draw(s, t([[gx, -1], [gx + 1, -4]]), 0.5);
	shade(s, t([[0, 1.5], [3.5, 1.5], [3.5, 7.5], [0, 7.5]]), -0.9, 1.2);
	return [cap];
}

function olive(s: Sheet, x: number, y: number, turn: number): P[][] {
	const outer = turned(ellipse(0, 0, 6, 5.5, 18), x, y, turn);
	const hole = turned(ellipse(0.4, 0, 2.4, 2.1, 12), x, y, turn);
	loop(s, outer, 1.6);
	loop(s, hole, 0.9);
	const flesh = [...outer, outer[0] as P, ...hole.slice().reverse(), hole[hole.length - 1] as P];
	shade(s, flesh, -0.9, 1.1);
	shade(s, flesh, 0.7, 1.5);
	return [outer, hole];
}

function pepperoni(s: Sheet, x: number, y: number, turn: number): P[][] {
	const disc = turned(wobbly(0, 0, 8.5, 8, Math.round(x * y), 0.05, 26), x, y, turn);
	dab(s, disc, '#d4675a');
	loop(s, disc, 1.5);
	for (const [dx, dy] of [[-3, -2.5], [2.5, -3], [4, 2.5], [-1.5, 3.5]] as P[]) dot(s, ...turned([[dx, dy]], x, y, turn)[0] as P, 1);
	draw(s, turned(arc(0, 0, 6, 5.5, 20, 120, 8), x, y, turn), 0.6);
	return [disc];
}

function basil(s: Sheet, x: number, y: number, turn: number): P[][] {
	const leaf = turned([[-13, 0], [-7, -6], [2, -7], [12, -1], [13, 0], [12, 1], [2, 7], [-7, 6]], x, y, turn);
	dab(s, leaf, '#8db86b');
	loop(s, leaf, 1.3);
	draw(s, turned([[-15, 0.5], [-4, 0], [10, 0]], x, y, turn), 0.8);
	for (const vx of [-6, 0, 5]) {
		draw(s, turned([[vx, 0], [vx + 3, -4]], x, y, turn), 0.5);
		draw(s, turned([[vx, 0], [vx + 3, 4]], x, y, turn), 0.5);
	}
	return [leaf];
}

// The order slip the toppings are written on.
function slip(): string {
	const s = sheet(1261);
	const edge: P[] = [[4, 4], [96, 3], [97, 128], ...Array.from({ length: 9 }, (_, i) => [96 - i * 11.5, 128 + (i % 2 ? -3 : 1)] as P), [4, 128]];
	shade(s, [[97, 6], [101, 9], [101, 130], [97, 129]], -0.9, 1.5);
	loop(s, edge, 1.5);
	draw(s, [[10, 24], [90, 23.5]], 1);
	loop(s, ellipse(50, 3, 4, 2.5, 10), 1.1);
	dab(s, [[30, -2], [70, -2], [72, 8], [28, 8]], YELLOW);
	return filled(s, [edge], '0 -4 104 136').replace('<svg ', '<svg preserveAspectRatio="none" ');
}

// A small bowl of one topping, for its button.
function bowl(piece: (s: Sheet, x: number, y: number, turn: number) => P[][], seed: number): string {
	const s = sheet(seed);
	const body: P[] = [...arc(24, 14, 20, 5.5, 180, 360, 14), ...arc(24, 16, 18, 14, 0, 180, 16)];
	draw(s, arc(24, 14, 20, 5.5, 180, 360, 14), 1.4);
	for (const [x, y, turn] of [[16, 11, 0.4], [31, 10, 2.2], [24, 7, 4.1]] as const) piece(s, x, y, turn);
	draw(s, arc(24, 14, 20, 5.5, 0, 180, 14), 1.6);
	draw(s, arc(24, 16, 18, 14, 5, 175, 16), 2);
	shade(s, arc(24, 16, 18, 14, 5, 90, 10).concat(arc(24, 15, 14, 6, 90, 5, 8)), -0.9, 1.5);
	return filled(s, [body], '0 -2 48 34');
}

function cutter(): string {
	const s = sheet(1271);
	const wheel = ellipse(16, 18, 12, 12, 26);
	loop(s, wheel, 1.8);
	loop(s, ellipse(16, 18, 2.2, 2.2, 10), 1);
	draw(s, [[18, 16], [30, 6], [44, 2]], 1.4);
	loop(s, [[30, 3], [46, -2], [47, 3], [32, 8]], 1.6);
	shade(s, [[31, 5], [46, 1], [46.5, 3], [32, 7]], -0.9, 1.2);
	shade(s, arc(16, 18, 12, 12, 0, 110, 10).concat([[16, 18]]), -0.9, 1.8);
	return filled(s, [wheel], '0 -4 48 36');
}

write('events-pass-pie', pie());
write('events-pass-bowl-mushroom', bowl(mushroom, 1281));
write('events-pass-bowl-olive', bowl(olive, 1282));
write('events-pass-bowl-pepperoni', bowl(pepperoni, 1283));
write('events-pass-bowl-basil', bowl(basil, 1284));
write('events-pass-cutter', cutter());
write('events-pass-mushroom', scatter(1211, 0, mushroom));
write('events-pass-olive', scatter(1221, 1, olive));
write('events-pass-pepperoni', scatter(1231, 2, pepperoni));
write('events-pass-basil', scatter(1241, 3, basil));
write('events-pass-slip', slip());
