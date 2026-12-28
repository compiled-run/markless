import { PINK, YELLOW, arc, dab, dot, draw, guy, loop, shade, sheet, svg, write } from './kit.ts';
import type { Guy, Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';

const mark: Guy = { seed: 41, head: [19, 25], hair: 'flat', eyes: 'dots', mouth: 'flat', antenna: true, top: 'tee' };
const smeagle: Guy = { seed: 71, head: [23, 21], hair: 'wisps', eyes: 'big', mouth: 'grin', ears: 'bat', top: 'bare' };

/** Draws extra props over a finished portrait. */
function over(base: string, s: Sheet): string {
	return base.replace('</svg>', `${s.wash}<path class="h" d="${s.hatch}"/><path class="i" d="${s.ink}"/></svg>`);
}

function wave(): string {
	const s = sheet(201);
	draw(s, [[94, 104], [100, 80], [101, 52]], 1.5);
	draw(s, [[86, 104], [92, 82], [93, 52]], 1.5);
	loop(s, [[90, 52], [90, 38], [92, 30], [95, 30], [96, 38], [98, 26], [101, 26], [101, 38], [104, 30], [107, 31], [105, 44], [108, 40], [111, 42], [104, 54], [92, 55]], 1.4);
	for (const y of [8, 14]) draw(s, arc(99, 40, 16 + y, 14 + y, 220, 300, 6), 0.9);
	return over(guy({ ...mark, mouth: 'smile' }), s);
}

function sip(): string {
	const s = sheet(211);
	const cup: P[] = [[78, 74], [100, 74], [97, 104], [81, 104]];
	dab(s, [[80, 82], [98, 82], [96, 103], [82, 103]], PINK);
	loop(s, cup, 1.5);
	draw(s, [[80, 82], [98, 82]], 0.9);
	draw(s, [[94, 76], [74, 58], [66, 66]], 1.3);
	shade(s, [[90, 84], [98, 84], [96, 103], [90, 103]], -0.9, 2.4);
	return over(guy({ ...mark, mouth: 'flat' }), s);
}

function frame(): string {
	const s = sheet(221);
	loop(s, roundRect(6, 6, 94, 112, 1.5), 1.8);
	loop(s, roundRect(18, 18, 82, 100, 1), 1.4);
	for (const [a, b] of [[[6, 6], [18, 18]], [[94, 6], [82, 18]], [[6, 112], [18, 100]], [[94, 112], [82, 100]]] as [P, P][]) draw(s, [a, b], 0.9);
	shade(s, [[82, 18], [94, 6], [94, 112], [82, 100]], -0.9, 2.4);
	shade(s, [[18, 100], [82, 100], [94, 112], [6, 112]], -0.9, 2.4);
	draw(s, [[50, 6], [50, 1]], 1);
	loop(s, roundRect(16, 117, 84, 133, 2), 1.2);
	return svg(s, '0 0 100 140');
}

function cloth(): string {
	const s = sheet(231);
	const hem: P[] = [[96, 108], [86, 116], [76, 110], [64, 118], [52, 111], [40, 118], [28, 110], [16, 117], [4, 108]];
	const edge: P[] = [[4, 108], [6, 60], [3, 12], [20, 4], [50, 7], [80, 3], [97, 12], [94, 60], [96, 108]];
	loop(s, [...edge.slice(0, -1), ...hem], 1.6);
	for (const [x, b] of [[16, 117], [40, 118], [64, 118], [86, 116]] as P[]) draw(s, [[x + 4, 14], [x - 2, 60], [x + 2, 90], [x, b - 4]], 0.9);
	for (const x of [28, 52, 76]) shade(s, [[x - 2, 20], [x + 6, 20], [x + 4, 106], [x - 4, 106]], -0.9, 2.4);
	return svg(s, '0 0 100 120');
}

function cookie(s: Sheet, x: number, y: number, r = 12) {
	dab(s, ellipse(x, y, r, r, 18), YELLOW);
	loop(s, ellipse(x, y, r, r, 22), 1.3);
	for (const [dx, dy] of [[-5, -4], [4, -6], [-2, 4], [6, 3], [-7, 2]]) dot(s, x + dx * (r / 12), y + dy * (r / 12), 1.6);
}

const STACK: P[] = [[44, 92], [76, 92], [60, 70]];

function jar(n: number): string {
	const s = sheet(241);
	for (const [x, y] of STACK.slice(0, n)) cookie(s, x, y);
	loop(s, [[30, 34], [90, 34], [96, 46], [96, 102], [88, 110], [32, 110], [24, 102], [24, 46]], 1.7);
	loop(s, roundRect(32, 16, 88, 34, 3), 1.6);
	shade(s, roundRect(32, 16, 88, 34, 3), -0.9, 2.2);
	draw(s, [[30, 52], [30, 96]], 0.9);
	draw(s, [[34, 50], [34, 64]], 0.8);
	if (n === 0) for (const [x, y] of [[52, 106], [66, 105], [74, 107]]) dot(s, x, y, 1.2);
	return svg(s);
}

/** Draws a closed outline, leaving gaps where it passes behind the given circles. */
function behind(s: Sheet, points: P[], holes: P[], r: number, w: number) {
	let run: P[] = [];
	for (const p of [...points, points[0]!]) {
		if (holes.some(([x, y]) => Math.hypot(p[0] - x, p[1] - y) < r + 2)) {
			if (run.length > 1) draw(s, run, w);
			run = [];
		} else run.push(p);
	}
	if (run.length > 1) draw(s, run, w);
}

function dish(n: number): string {
	const s = sheet(251);
	const on = STACK.slice(0, n).map(([x, y]) => [x, y - 8] as P);
	behind(s, ellipse(60, 98, 54, 14, 72), on, 12, 1.6);
	behind(s, ellipse(60, 96, 36, 8, 60), on, 12, 1.1);
	shade(s, arc(60, 98, 54, 14, 10, 170, 16), -0.9, 2.6);
	for (const [x, y] of on) cookie(s, x, y);
	if (n === 0) for (const [x, y] of [[50, 96], [62, 97], [70, 95]]) dot(s, x, y, 1.2);
	return svg(s);
}

function shirt(): string {
	const s = sheet(261);
	loop(s, [[43, 14], [28, 20], [6, 38], [18, 56], [30, 48], [30, 110], [90, 110], [90, 48], [102, 56], [114, 38], [92, 20], [77, 14]], 1.7);
	draw(s, arc(60, 14, 17, 12, 0, 180, 12), 1.4);
	draw(s, [[30, 48], [28, 40]], 1);
	draw(s, [[90, 48], [92, 40]], 1);
	shade(s, [[78, 30], [90, 22], [90, 110], [78, 110]], -0.9, 2.6);
	shade(s, [[6, 38], [18, 56], [24, 52], [12, 34]], -0.9, 2.2);
	return svg(s);
}

function mug(): string {
	const s = sheet(271);
	const body: P[] = [[16, 30], [84, 30], [82, 102], [76, 110], [24, 110], [18, 102]];
	loop(s, body, 1.7);
	loop(s, ellipse(50, 30, 34, 6, 30), 1.3);
	draw(s, [[84, 46], [100, 44], [108, 58], [102, 78], [83, 84]], 1.6);
	draw(s, [[84, 54], [97, 53], [100, 62], [96, 72], [83, 75]], 1.1);
	shade(s, [[70, 36], [83, 36], [82, 102], [76, 108], [70, 108]], -0.9, 2.4);
	for (const x of [38, 52, 64]) draw(s, [[x, 22], [x - 4, 14], [x + 2, 8], [x - 2, 2]], 0.9);
	return svg(s);
}

function seat(): string {
	const s = sheet(281);
	loop(s, roundRect(18, 6, 72, 84, 10), 1.7);
	dab(s, roundRect(24, 10, 66, 30, 6), PINK);
	loop(s, roundRect(24, 10, 66, 30, 6), 1.1);
	loop(s, roundRect(10, 82, 80, 100, 6), 1.6);
	draw(s, [[10, 66], [18, 66]], 1.4);
	draw(s, [[80, 66], [72, 66]], 1.4);
	draw(s, [[10, 66], [10, 90]], 1.4);
	draw(s, [[80, 66], [80, 90]], 1.4);
	draw(s, [[26, 100], [22, 118]], 1.4);
	draw(s, [[64, 100], [68, 118]], 1.4);
	draw(s, [[14, 118], [32, 118]], 1.2);
	draw(s, [[58, 118], [76, 118]], 1.2);
	shade(s, [[60, 34], [70, 34], [70, 80], [60, 80]], -0.9, 2.6);
	shade(s, [[14, 94], [76, 94], [78, 99], [12, 99]], -0.9, 2);
	return svg(s, '0 0 90 120');
}

function rocket(): string {
	const s = sheet(291);
	const nose = arc(30, 34, 15, 30, 180, 360, 16);
	const body: P[] = [...nose, [45, 34], [44, 84], [16, 84], [15, 34]];
	loop(s, body, 1.7);
	dab(s, [[16, 72], [4, 92], [4, 98], [16, 88]], PINK);
	dab(s, [[44, 72], [56, 92], [56, 98], [44, 88]], PINK);
	loop(s, [[16, 72], [4, 92], [4, 98], [16, 88]], 1.4);
	loop(s, [[44, 72], [56, 92], [56, 98], [44, 88]], 1.4);
	loop(s, [[22, 84], [38, 84], [41, 92], [19, 92]], 1.4);
	draw(s, [[15, 50], [45, 50]], 1.1);
	draw(s, [[15, 62], [45, 62]], 1.1);
	loop(s, ellipse(30, 30, 5.5, 5.5, 18), 1.3);
	shade(s, [[38, 14], [45, 34], [44, 84], [38, 84]], -0.9, 2.2);
	return svg(s, '0 0 60 100');
}

function flame(): string {
	const s = sheet(301);
	const outer: P[] = [[3, 2], [27, 2], [25, 14], [28, 26], [21, 34], [23, 46], [15, 58], [12, 44], [5, 36], [7, 24], [3, 14]];
	dab(s, outer, YELLOW);
	loop(s, outer, 1.4);
	draw(s, [[9, 4], [11, 18], [9, 26], [15, 40], [19, 28], [18, 18], [21, 4]], 1);
	return svg(s, '0 0 30 60');
}

function tv(): string {
	const s = sheet(311);
	draw(s, [[56, 30], [36, 4]], 1.3);
	draw(s, [[64, 30], [86, 2]], 1.3);
	dot(s, 36, 4, 2);
	dot(s, 86, 2, 2);
	loop(s, roundRect(4, 28, 116, 112, 8), 1.8);
	loop(s, roundRect(12, 38, 88, 104, 10), 1.5);
	loop(s, ellipse(102, 52, 6, 6, 18), 1.3);
	dab(s, ellipse(102, 52, 5, 5, 12), YELLOW);
	loop(s, ellipse(102, 72, 6, 6, 18), 1.3);
	for (const y of [86, 91, 96, 101]) draw(s, [[95, y], [109, y]], 0.9);
	draw(s, [[20, 112], [14, 119]], 1.4);
	draw(s, [[100, 112], [106, 119]], 1.4);
	shade(s, [[88, 30], [114, 30], [114, 110], [88, 110]], -0.9, 3.2);
	return svg(s);
}

function snow(): string {
	const s = sheet(321);
	let r = 7;
	const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
	for (let i = 0; i < 70; i++) {
		const x = rnd() * 60;
		const y = rnd() * 60;
		if (rnd() < 0.5) dot(s, x, y, 0.5 + rnd() * 0.7);
		else draw(s, [[x, y], [x + 2 + rnd() * 4, y + (rnd() - 0.5)]], 0.6);
	}
	return svg(s, '0 0 60 60');
}

write('components-idle', guy(mark));
write('components-smile', guy({ ...mark, mouth: 'grin', eyes: 'wide' }));
write('components-wave', wave());
write('components-sip', sip());
write('components-frame', frame());
write('components-sheet', cloth());
for (const n of [0, 1, 2, 3]) {
	write(`storage-jar-${n}`, jar(n));
	write(`storage-dish-${n}`, dish(n));
}
write('shared-shirt', shirt());
write('shared-mug', mug());
write('big-idea-seat', seat());
write('state-graph-rocket', rocket());
write('state-graph-flame', flame());
write('lazy-precious', guy({ ...smeagle, accent: [PINK, 'cheek'] }));
write('lazy-nasty', guy({ ...smeagle, eyes: 'angry', mouth: 'frown' }));
write('data-tv', tv());
write('data-static', snow());
