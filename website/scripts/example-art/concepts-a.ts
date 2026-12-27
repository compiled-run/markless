// Drawings for the computed, events and conditionals pages.
import { PINK, YELLOW, arc, dab, dot, draw, guy, loop, shade, sheet, svg, write } from './kit.ts';
import type { Guy } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { seeded } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';

const mark: Guy = { seed: 41, head: [19, 25], hair: 'flat', eyes: 'dots', mouth: 'smile', top: 'tee' };
const ram: Guy = { seed: 11, head: [19, 26], hair: 'messy', eyes: 'wide', mouth: 'grin', top: 'crew', accent: [YELLOW, 'chest'] };
const smeagle: Guy = { seed: 71, head: [23, 21], hair: 'wisps', ears: 'bat', top: 'bare' };

function robot(): string {
	const s = sheet(43);
	const head = roundRect(36, 26, 84, 76, 5);
	dab(s, [[64, 4], [70, 4], [70, 10], [64, 10]], PINK);
	draw(s, [[16, 119], [22, 100], [48, 90], [52, 82]]);
	draw(s, [[104, 119], [98, 100], [72, 90], [68, 82]]);
	draw(s, [[52, 76], [52, 84], [68, 84], [68, 76]], 1.3);
	shade(s, [[74, 96], [96, 104], [98, 119], [76, 119]], -0.9, 3.2);
	loop(s, head, 1.8);
	shade(s, [[70, 28], [82, 28], [82, 74], [70, 74]], -0.9, 2.8);
	draw(s, [[38, 30], [50, 22], [70, 22], [82, 30]], 1.4);
	draw(s, [[67, 22], [67, 11]], 1.1);
	loop(s, ellipse(67, 7.5, 3.6, 3.6, 12), 1);
	for (const x of [48, 72]) {
		loop(s, ellipse(x, 44, 7, 7, 18), 1.3);
		dot(s, x, 44, 2.2);
	}
	loop(s, [[46, 60], [74, 60], [74, 68], [46, 68]], 1.2);
	for (const x of [52, 58, 64, 69]) draw(s, [[x, 61], [x, 67]], 0.8);
	for (const x of [31, 89]) {
		loop(s, ellipse(x, 50, 4, 6, 12), 1.1);
		dot(s, x, 50, 1);
	}
	for (const [x, y] of [[40, 30], [80, 30], [40, 72], [80, 72]] as P[]) dot(s, x, y, 1);
	return svg(s);
}

function target(): string {
	const s = sheet(151);
	draw(s, [[40, 100], [28, 118]], 1.5);
	draw(s, [[80, 100], [92, 118]], 1.5);
	dab(s, ellipse(60, 56, 9, 9, 14), YELLOW);
	for (const r of [50, 37, 24, 10]) loop(s, ellipse(60, 56, r, r, 40), r === 50 ? 1.8 : 1.3);
	shade(s, arc(60, 56, 50, 50, -40, 60, 12).concat(arc(60, 56, 37, 37, 60, -40, 12)), -0.9, 2.6);
	shade(s, arc(60, 56, 24, 24, 120, 220, 10).concat(arc(60, 56, 10, 10, 220, 120, 8)), -0.9, 2.6);
	return svg(s);
}

function arrow(): string {
	const s = sheet(163);
	draw(s, [[6, 12], [100, 12]], 1.6);
	draw(s, [[14, 6], [3, 12], [14, 18]], 1.6);
	for (const x of [96, 104, 112]) {
		draw(s, [[x - 8, 12], [x, 4]], 1.1);
		draw(s, [[x - 8, 12], [x, 20]], 1.1);
	}
	dab(s, [[94, 5], [114, 4], [116, 20], [94, 19]], PINK);
	return svg(s, '0 0 120 24');
}

function flames(seed: number): string {
	const s = sheet(seed);
	const tongue = (x: number, w: number, h: number, lean: number): P[] => [
		[x - w * 0.7, 80], [x - w, 80 - h * 0.18], [x - w * 0.85, 80 - h * 0.4], [x - w * 0.35 + lean * 0.3, 80 - h * 0.62],
		[x - w * 0.1 + lean * 0.6, 80 - h * 0.82], [x + lean, 80 - h], [x + w * 0.25 + lean * 0.4, 80 - h * 0.7],
		[x + w * 0.75, 80 - h * 0.45], [x + w, 80 - h * 0.2], [x + w * 0.7, 80],
	];
	const tongues: [number, number, number, number][] = [[16, 14, 52, 6], [44, 16, 72, -8], [74, 15, 60, 8], [104, 14, 48, -4]];
	for (const [x, w, h, lean] of tongues) {
		dab(s, tongue(x, w * 0.55, h * 0.6, lean * 0.5), YELLOW);
		draw(s, tongue(x, w, h, lean), 1.5);
		draw(s, tongue(x, w * 0.5, h * 0.55, lean * 0.5).slice(0, -1), 1);
		shade(s, [[x + w * 0.3, 80 - h * 0.4], [x + w, 80 - h * 0.25], [x + w * 0.9, 80], [x + w * 0.3, 80]], -0.9, 2.6);
	}
	return svg(s, '0 0 120 80');
}

function door(open: boolean): string {
	const s = sheet(181);
	const inner = [[26, 116], [26, 64]].concat(arc(60, 64, 34, 36, 180, 360, 18), [[94, 64], [94, 116]]) as P[];
	draw(s, [[4, 116], [116, 116]], 1.4);
	draw(s, [[12, 116], [12, 64]].concat(arc(60, 64, 48, 52, 180, 360, 24), [[108, 64], [108, 116]]) as P[], 1.7);
	draw(s, inner, 1.6);
	for (let a = 195; a < 360; a += 22) {
		const r = (a * Math.PI) / 180;
		draw(s, [[60 + Math.cos(r) * 35, 64 + Math.sin(r) * 37], [60 + Math.cos(r) * 47, 64 + Math.sin(r) * 51]], 1.1);
	}
	for (const y of [78, 96]) {
		draw(s, [[12, y], [26, y]], 1);
		draw(s, [[94, y], [108, y]], 1);
	}
	shade(s, [[96, 64], [108, 64], [108, 116], [96, 116]], -0.9, 3);
	if (open) {
		draw(s, [[26, 116], [26, 64], [36, 70], [36, 110], [26, 116]], 1.3);
		draw(s, [[94, 116], [94, 64], [84, 70], [84, 110], [94, 116]], 1.3);
		shade(s, [[26, 64], [36, 70], [36, 110], [26, 116]], 1.2, 2.2);
		shade(s, [[94, 64], [84, 70], [84, 110], [94, 116]], 1.2, 2.2);
		return svg(s);
	}
	draw(s, [[60, 28], [60, 116]], 1.4);
	for (const x of [37, 48, 72, 83]) {
		const top = 64 - Math.sqrt(Math.max(0, 1 - ((x - 60) / 34) ** 2)) * 36;
		draw(s, [[x, top + 2], [x, 115]], 0.8);
	}
	dab(s, ellipse(53, 86, 4, 4, 10), YELLOW);
	dab(s, ellipse(67, 86, 4, 4, 10), YELLOW);
	loop(s, ellipse(53, 88, 3.5, 4.5, 12), 1.1);
	loop(s, ellipse(67, 88, 3.5, 4.5, 12), 1.1);
	shade(s, [[62, 30], [92, 50], [93, 115], [62, 115]], -0.9, 3.4);
	return svg(s);
}

function snow(): string {
	const s = sheet(191);
	const rnd = seeded(191);
	for (let i = 0; i < 160; i++) {
		const x = rnd() * 48;
		const y = rnd() * 48;
		if (rnd() < 0.55) dot(s, x, y, 0.35 + rnd() * 0.4);
		else draw(s, [[x, y], [x + 1 + rnd() * 2.5, y]], 0.5);
	}
	return svg(s, '0 0 48 48');
}

write('computed-human', guy(mark));
write('computed-robot', robot());
write('computed-target', target());
write('computed-arrow', arrow());
write('events-flames', flames(171));
write('events-door', door(false));
write('events-door-open', door(true));
write('events-precious', guy({ ...smeagle, eyes: 'big', mouth: 'smile', accent: [PINK, 'cheek'] }));
write('events-nasty', guy({ ...smeagle, eyes: 'angry', mouth: 'grin' }));
write('conditionals-calm', guy(ram));
write('conditionals-warm', guy({ ...ram, eyes: 'lids', mouth: 'wobble' }));
write('conditionals-hot', guy({ ...ram, eyes: 'big', mouth: 'frown', accent: [PINK, 'cheek'] }));
write('conditionals-flames', flames(173));
write('conditionals-static', snow());
