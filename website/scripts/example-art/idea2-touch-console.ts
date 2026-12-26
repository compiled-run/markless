// The big idea "opening a page runs none of your code" figure: a browser window showing a game hero card page, with its console docked below.
// The window shares one 680 x 490 frame; the buttons, the reload arrow and the wash are their own drawings. Run from website/: node --experimental-strip-types scripts/example-art/idea2-touch-console.ts
import { dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { clipTo, pathOf, wash } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const VIEW = '0 0 680 490';
const STEEL = '#b9cbd8';
const PLUME = '#ec9d8f';
const SKY = '#cfe3f2';
// The page inside the window is a little lighter than the site's paper; the toolbar and the console a little darker.
const TONES =
	'<style>.w{fill:oklch(.955 .016 85)}.t{fill:oklch(.875 .036 79)}' +
	'@media(prefers-color-scheme:dark){.w{fill:oklch(.255 .012 90)}.t{fill:oklch(.205 .012 90)}}</style>';

const tone = (cls: string, poly: P[]) => `<path class="${cls}" d="${pathOf(poly, true)}"/>`;

function window(): string {
	const s = sheet(140501);
	const frame = roundRect(10, 10, 670, 478, 16);
	const bar = clipTo(frame, [[0, 0], [680, 0], [680, 56], [0, 56]]);
	const tools = clipTo(frame, [[0, 312], [680, 312], [680, 490], [0, 490]]);
	const marks = onAccent(s, () => {
		for (const [i, c] of ['#ec9d8f', '#f7d57a', '#a9d18e'].entries()) {
			const lamp = ellipse(34 + i * 19, 33, 5.5, 5.5, 14);
			dab(s, lamp, c);
			loop(s, lamp, 1);
		}
	});
	loop(s, frame, 3);
	draw(s, [[10, 56], [670, 56]], 2);
	draw(s, [[10, 312], [670, 312]], 2.6);
	draw(s, [[10, 348], [670, 348]], 1.2);
	draw(s, [[26, 345], [132, 345]], 3);
	loop(s, roundRect(132, 21, 560, 46, 13), 1.6);
	shade(s, [[12, 14], [668, 14], [668, 54], [12, 54]], -0.95, 5);
	shade(s, [[670, 30], [678, 36], [678, 484], [24, 484], [18, 478], [670, 478]], -0.8, 2.4);
	const tint = TONES + tone('t', bar) + tone('w', [[10, 56], [670, 56], [670, 312], [10, 312]]) + tone('t', tools);
	return finish(s, VIEW, [], marks).replace('</style>', `</style>${tint}`);
}

// A knight's open-faced helm, facing us: a rounded dome, a T-shaped opening, a riveted rim and a red plume.
function helmet(s: Sheet) {
	const plume: P[] = [[118, 104], [116, 92], [124, 82], [140, 77], [162, 77], [182, 84], [198, 96], [182, 95], [166, 91], [150, 91], [137, 97], [130, 104]];
	dab(s, plume, PLUME);
	loop(s, plume, 1.8);
	draw(s, [[124, 100], [127, 88], [140, 82], [162, 82], [190, 92]], 1.1);
	for (let k = 0; k < 6; k++) draw(s, [[138 + k * 9, 79 + k * 0.8], [136 + k * 9, 89 + k * 0.6]], 0.8);
	const helm: P[] = [[76, 242], [74, 172], [78, 142], [90, 120], [106, 106], [124, 100], [142, 106], [158, 120], [170, 142], [174, 172], [172, 242]];
	dab(s, helm, STEEL);
	loop(s, helm, 2.8);
	shade(s, [[76, 172], [80, 142], [92, 122], [96, 150], [94, 242], [76, 242]], -1.1, 3);
	shade(s, [[152, 122], [168, 142], [172, 172], [170, 242], [156, 242]], -0.5, 3.2);
	draw(s, [[124, 101], [124, 226]], 1.6);
	for (const slit of [[[86, 150], [118, 150], [118, 159], [86, 159]], [[130, 150], [162, 150], [162, 159], [130, 159]]] as P[][]) {
		dab(s, slit, '#3a3530');
		loop(s, slit, 1.4);
	}
	for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) dot(s, 138 + c * 9, 184 + r * 10, 2.3);
	draw(s, [[76, 228], [172, 228]], 1.8);
	for (let x = 86; x <= 164; x += 13) dot(s, x, 235, 2.3);
	dab(s, ellipse(104, 126, 7, 4, 12), '#eef4f8');
}

// The hero's portrait, on the page: it fades with the page when the page reloads.
function portrait(): string {
	const s = sheet(140521);
	const frame = roundRect(36, 74, 212, 250, 16);
	const marks = onAccent(s, () => {
		dab(s, frame, SKY);
		helmet(s);
		loop(s, frame, 2.4);
	});
	return finish(s, VIEW, [], marks);
}

function button(seed: number, fill: string): string {
	const s = sheet(seed);
	const face = roundRect(5, 4, 113, 46, 12);
	const lip = roundRect(5, 10, 113, 52, 12);
	const marks = onAccent(s, () => {
		dab(s, lip, '#e6d3ad');
		loop(s, lip, 2.2);
		dab(s, face, fill);
		loop(s, face, 2.4);
	});
	return finish(s, '0 0 118 56', [], marks);
}

// The browser's reload arrow: most of a circle, its arrowhead pointing on round at the top right.
function reload(): string {
	const s = sheet(140531);
	const at = (deg: number, r = 11): P => [20 + Math.cos((deg * Math.PI) / 180) * r, 20 + Math.sin((deg * Math.PI) / 180) * r];
	draw(s, Array.from({ length: 24 }, (_, i) => at(20 + (i * 290) / 23)), 2.8);
	const [ex, ey] = at(310);
	const [tx, ty] = [-Math.sin((310 * Math.PI) / 180), Math.cos((310 * Math.PI) / 180)];
	s.ink += pathOf([[ex + tx * 6, ey + ty * 6], [ex - ty * 6 - tx * 2, ey + tx * 6 - ty * 2], [ex + ty * 6 - tx * 2, ey - tx * 6 - ty * 2]], true);
	return finish(s, '0 0 40 40');
}

// The yellow wash laid under the text that changed.
function highlight(): string {
	const poly = roundRect(6, 6, 194, 42, 10);
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 48"><path fill="#ffd84d" d="${wash(poly, 140541, 2.5, 3)}"/><path fill="#f6c43c" opacity=".45" d="${wash(roundRect(10, 26, 120, 42, 8), 140542, 1.5, 2)}"/></svg>`;
}

write('idea2-touch-window', window());
write('idea2-touch-portrait', portrait());
write('idea2-touch-button-rest', button(140511, '#cfe8c4'));
write('idea2-touch-button-loot', button(140512, '#f7dfa0'));
write('idea2-touch-button-train', button(140513, '#f3c6bd'));
write('idea2-touch-reload', reload());
write('idea2-touch-wash', highlight());
