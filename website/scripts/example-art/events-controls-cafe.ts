// The café cup for the Events "read the right property" trial: a mug on its saucer, three drinks to fill it, whipped cream, steam.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { darkInk, onPaper } from './events-controls-kit.ts';

const VIEW = '0 0 200 170';
const RIM = { x: 100, y: 64, rx: 40, ry: 11 };
const FOOT = 138;

function cup(): string {
	const s = sheet(6101);
	const shell: P[] = [...arc(RIM.x, RIM.y, RIM.rx, RIM.ry, 180, 360, 20), [137, 120], ...arc(100, FOOT - 4, 36, 9, 0, 180, 20), [63, 120]];
	const saucer = ellipse(100, 142, 70, 15, 40);
	const handle: P[] = [...arc(136, 98, 25, 22, -75, 75, 16), ...arc(136, 98, 14, 12, 70, -70, 12)];

	// The counter and the saucer under the mug.
	draw(s, [[6, 150], [194, 150]], 1);
	shade(s, [[30, 152], [176, 152], [170, 162], [36, 162]], 0.55, 2.4);
	loop(s, saucer, 1.8);
	draw(s, arc(100, 140, 52, 10, 10, 170, 16), 0.9);
	// A spoon resting on the saucer.
	loop(s, ellipse(42, 140, 7, 3.6, 14), 1.2);
	draw(s, [[48, 139], [72, 133]], 1.6);

	loop(s, handle, 1.8);
	shade(s, [...arc(136, 98, 24, 21, -10, 70, 8), ...arc(136, 98, 15, 13, 70, -10, 8)], -0.9, 1.6);
	loop(s, shell, 2);
	loop(s, ellipse(RIM.x, RIM.y, RIM.rx, RIM.ry, 36), 1.6);
	loop(s, ellipse(RIM.x, RIM.y + 1, RIM.rx - 3, RIM.ry - 2.5, 32), 0.9);
	shade(s, [[120, 72], [139, 66], [137, 120], [128, 132], [122, 134]], -0.9, 2.2);
	// A band round the mug, where the name goes.
	draw(s, [...arc(100, 84, 39.5, 9, 10, 170, 16)], 0.9);
	draw(s, [...arc(100, 112, 37.5, 9, 10, 170, 16)], 0.9);
	return onPaper(s, VIEW, [[saucer], [handle], [shell]]);
}

// What fills the mug: the top of the drink inside the rim.
const SURFACE = ellipse(RIM.x, RIM.y + 1.5, RIM.rx - 4, RIM.ry - 3.5, 30);

function coffee(): string {
	const s = sheet(6201);
	dab(s, SURFACE, '#9a6a45');
	const heart: P[] = Array.from({ length: 28 }, (_, i) => {
		const t = (i / 28) * Math.PI * 2;
		return [100 + 0.68 * 16 * Math.sin(t) ** 3, 64.5 - 0.22 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))] as P;
	});
	dab(s, heart, '#f1d9b5');
	loop(s, heart, 0.9);
	draw(s, arc(100, 65, 26, 5, 200, 340, 12), 0.7);
	return svg(s, VIEW);
}

function tea(): string {
	const s = sheet(6251);
	dab(s, SURFACE, '#d99a45');
	// The tea bag's string hangs over the rim to a tag.
	draw(s, [[112, 64], [124, 56], [134, 57], [137, 66], [136, 82]], 0.8);
	const tag = roundRect(129, 82, 143, 98, 1.5);
	dab(s, tag, YELLOW);
	loop(s, tag, 1.2);
	draw(s, [[132, 88], [140, 88]], 0.7);
	draw(s, [[132, 92], [138, 92]], 0.7);
	// A slice of lemon floating.
	loop(s, ellipse(86, 64, 9, 3.6, 18), 1);
	dab(s, ellipse(86, 64, 8, 3, 14), '#fff0a0');
	for (const a of [0, 60, 120]) {
		const r = (a * Math.PI) / 180;
		draw(s, [[86 - Math.cos(r) * 7, 64 - Math.sin(r) * 2.6], [86 + Math.cos(r) * 7, 64 + Math.sin(r) * 2.6]], 0.5);
	}
	return svg(s, VIEW);
}

function cocoa(): string {
	const s = sheet(6301);
	dab(s, SURFACE, '#6e4433');
	for (const [x, y, colour] of [[86, 62, '#fffaf0'], [100, 66, PINK], [112, 61, '#fffaf0'], [96, 59, '#fffaf0']] as [number, number, string][]) {
		const mallow = roundRect(x - 5, y - 3.5, x + 5, y + 3.5, 2);
		dab(s, mallow, colour);
		loop(s, mallow, 1);
		draw(s, [[x - 3, y - 1.5], [x + 3, y - 1.5]], 0.5);
	}
	return darkInk(s, VIEW);
}

// Whipped cream piled above the rim, with a cherry on top.
function cream(): string {
	const s = sheet(6401);
	const tiers: [number, number, number][] = [[100, 60, 36], [100, 48, 27], [101, 37, 18], [102, 28, 10]];
	const shapes: P[][] = [];
	for (const [x, y, r] of tiers) {
		const tier: P[] = [];
		for (let i = 0; i <= 24; i++) {
			const a = Math.PI + (i / 24) * Math.PI;
			const bump = 1 + 0.08 * Math.sin(i * 1.7);
			tier.push([x + Math.cos(a) * r * bump, y + Math.sin(a) * r * 0.42 * bump]);
		}
		tier.push(...arc(x, y, r, 4, 0, 180, 10));
		shapes.push(tier);
	}
	for (const tier of shapes) s.wash += `<path fill="#fffaf0" d="${pathOf(tier, true)}"/>`;
	for (const tier of shapes) loop(s, tier, 1.3);
	for (const [x, y, r] of tiers) shade(s, [[x + r * 0.4, y - 4], [x + r, y], [x + r * 0.8, y + 3], [x + r * 0.3, y + 3]], -0.9, 1.6);
	const cherry = ellipse(104, 20, 6, 5.6, 16);
	dab(s, cherry, '#e07a6a');
	loop(s, cherry, 1.3);
	draw(s, [[105, 15], [108, 8], [113, 4]], 1);
	dot(s, 102, 18, 0.8);
	for (const [x, y, colour] of [[86, 48, PINK], [108, 44, YELLOW], [94, 38, '#7fb0d8'], [116, 54, PINK], [80, 58, YELLOW]] as [number, number, string][])
		dab(s, [[x - 2, y], [x + 2, y - 1.2], [x + 2.4, y + 0.4], [x - 1.6, y + 1.4]], colour);
	return darkInk(s, VIEW);
}

function steam(): string {
	const s = sheet(6501);
	for (const x of [84, 100, 116]) draw(s, [[x, 46], [x - 5, 36], [x + 3, 26], [x - 4, 14], [x + 2, 4]], 1);
	return svg(s, VIEW);
}

write('events-controls-cup', cup());
write('events-controls-coffee', coffee());
write('events-controls-tea', tea());
write('events-controls-cocoa', cocoa());
write('events-controls-cream', cream());
write('events-controls-steam', steam());
