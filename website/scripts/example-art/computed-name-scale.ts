// The balance scale for the Computed "give a long expression a name" trial: the stand, the beam, a pan with the cat in two moods, an empty pan, and a stack of 1 kg weights.
import { PINK, arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

// The stand is 240 x 180 with the pivot at (120, 40); the beam reaches 80 each way, and each pan is 60 x 70 hung by its hook at (30, 2).
const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const crisp = (s: Sheet, poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" opacity=".85" d="${pathOf(poly, true)}"/>`);

function stand(): string {
	const s = sheet(9701);
	shade(s, [[70, 172], [170, 172], [174, 178], [66, 178]], -0.9, 2.2);
	const base = roundRect(84, 162, 156, 172, 3);
	loop(s, base, 1.8);
	shade(s, box(140, 163, 155, 171), -0.9, 1.6);
	const pillar: P[] = [[114, 46], [126, 46], [128, 162], [112, 162]];
	loop(s, pillar, 1.7);
	shade(s, [[121, 47], [125.5, 47], [127, 161], [121, 161]], -0.9, 1.7);
	loop(s, ellipse(120, 40, 6, 6, 18), 1.5);
	dot(s, 120, 40, 1.4);
	return finish(s, '0 0 240 180', [base, pillar, ellipse(120, 40, 6, 6, 18)]);
}

function beam(): string {
	const s = sheet(9731);
	const bar = roundRect(2, 3, 166, 9, 3);
	loop(s, bar, 1.6);
	shade(s, box(4, 6.5, 164, 8.5), -0.9, 1.3);
	for (const x of [4, 164]) loop(s, ellipse(x, 6, 3, 3, 12), 1.1);
	loop(s, ellipse(84, 6, 4.5, 4.5, 14), 1.2);
	return finish(s, '0 0 168 12', [bar]);
}

// The dish and the three strings up to the hook.
function pan(s: Sheet): P[] {
	loop(s, ellipse(30, 3, 2.4, 2.4, 10), 1.1);
	draw(s, [[30, 5], [5, 59]], 0.8);
	draw(s, [[30, 5], [55, 59]], 0.8);
	const dish: P[] = [[2, 58], [58, 58], [52, 67], [8, 67]];
	loop(s, dish, 1.6);
	shade(s, [[44, 59], [57, 59], [51.5, 66.5], [44, 66.5]], -0.9, 1.5);
	return dish;
}

// The cat sits front-on in the dish: smug while she is heavier, alarmed once she is lifted.
function cat(mood: 'smug' | 'lifted'): string {
	const under = sheet(9751);
	const dish = pan(under);
	const s = sheet(9761);
	const body: P[] = [...arc(30, 46, 17, 13, 180, 360, 14), [47, 57], [13, 57]];
	const head = ellipse(30, 26, 13, 11, 28);
	const ears: P[][] = [
		[[19, 21], [17, 8], [26, 16]],
		[[41, 21], [43, 8], [34, 16]],
	];
	draw(s, [[46, 54], [54, 50], [56, 42], [52, 38]], 1.5);
	loop(s, body, 1.6);
	shade(s, [[38, 40], [46, 46], [47, 56], [38, 56]], -0.9, 1.6);
	for (const x of [24, 36]) draw(s, [[x, 50], [x, 57]], 0.9);
	for (const ear of ears) loop(s, ear, 1.3);
	loop(s, head, 1.6);
	const inner = [[[20, 18], [19, 11], [24, 16]], [[40, 18], [41, 11], [36, 16]]] as P[][];
	for (const ear of inner) crisp(s, ear, PINK);
	const marks = onAccent(s, () => {
		for (const ear of inner) draw(s, ear, 0.6);
	});
	if (mood === 'smug') {
		for (const x of [24.5, 35.5]) draw(s, [[x - 3, 25], [x, 26.2], [x + 3, 25]], 1.2);
		draw(s, [[27, 31], [30, 33], [33, 31]], 1);
	} else {
		for (const x of [24.5, 35.5]) {
			loop(s, ellipse(x, 25, 3.2, 3.6, 14), 1);
			dot(s, x, 25.4, 1.1);
		}
		loop(s, ellipse(30, 32.5, 1.8, 2.2, 10), 1);
		for (const side of [-1, 1]) draw(s, [[30 + side * 16, 12], [30 + side * 19, 6]], 1);
	}
	dot(s, 30, 29, 0.9);
	for (const side of [-1, 1]) for (const dy of [-1.5, 1.5]) draw(s, [[30 + side * 5, 29.5 + dy * 0.6], [30 + side * 14, 29 + dy * 2]], 0.6);
	const cat = finish(s, '0 0 60 70', [body, head, ...ears], marks);
	const open = cat.indexOf('>') + 1;
	return finish(under, '0 0 60 70', [dish]).replace('</svg>', cat.slice(open));
}

function emptyPan(): string {
	const s = sheet(9791);
	const dish = pan(s);
	return finish(s, '0 0 60 70', [dish]);
}

// Ten 1 kg weights stacked, each 6 tall: a row shows whole or not at all.
function weights(): string {
	const s = sheet(9811);
	const blocks: P[][] = [];
	for (let i = 0; i < 10; i++) {
		const y = 60 - (i + 1) * 6;
		const dx = i % 2 ? 1 : -1;
		const block = roundRect(2 + dx, y + 0.6, 22 + dx, y + 5.6, 1.2);
		blocks.push(block);
		loop(s, block, 0.9);
		shade(s, box(17 + dx, y + 1, 21.5 + dx, y + 5.2), -0.9, 1.4);
		draw(s, [[7 + dx, y + 3.1], [11 + dx, y + 3.1]], 0.6);
	}
	return finish(s, '0 0 24 60', blocks);
}

write('computed-name-scale', stand());
write('computed-name-scale-beam', beam());
write('computed-name-scale-cat', cat('smug'));
write('computed-name-scale-up', cat('lifted'));
write('computed-name-scale-pan', emptyPan());
write('computed-name-scale-weights', weights());
