// The weather window for the Events "read the right property" trial: the frame and curtains, day and night outside, a tree the wind bends, a cloud, rain.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, onPaper } from './events-controls-kit.ts';

const VIEW = '0 0 220 180';
const PANE = { x0: 34, y0: 24, x1: 186, y1: 138 };
const HILL: P[] = [[30, 106], [52, 100], [78, 97], [104, 101], [128, 108], [150, 104], [170, 99], [190, 101]];
const FAR: P[] = [[30, 92], [60, 86], [92, 90], [120, 84], [150, 88], [190, 82]];

// Dark mode is chalk on a dark ground: the big washes drop out, accents stay solid pastels, and what is drawn on them stays dark ink.
const DARK_PAPER = 'oklch(.23 .012 90)';

// A wash like dab(), with a class the dark rules can reach.
const tint = (s: Sheet, poly: P[], colour: string, cls: string) =>
	void (s.wash += `<path class="${cls}" fill="${colour}" opacity=".85" d="${wash(poly, s.seed++, 1.5, 2.5)}"/>`);

// Strokes made by `draw` that sit on a pastel: lifted out of the sheet and kept dark in both themes.
function onAccent(s: Sheet, draw: () => void): string {
	const [ink, hatch] = [s.ink.length, s.hatch.length];
	draw();
	const marks = `<path class="oah" d="${s.hatch.slice(hatch)}"/><path class="oa" d="${s.ink.slice(ink)}"/>`;
	s.ink = s.ink.slice(0, ink);
	s.hatch = s.hatch.slice(0, hatch);
	return marks;
}

const ON_ACCENT = '.oa{fill:#2d2a24}.oah{fill:none;stroke:#2d2a24;stroke-width:.7;stroke-linecap:round;opacity:.75}';

function themed(drawing: string, dark: string, light = '', extra = ''): string {
	const open = drawing.indexOf('>') + 1;
	const style = `<style>${ON_ACCENT}${light}@media(prefers-color-scheme:dark){${dark}}</style>`;
	return drawing.slice(0, open) + style + drawing.slice(open).replace('</svg>', `${extra}</svg>`);
}

const under = (line: P[], bottom: number): P[] => [...line, [190, bottom], [30, bottom]];
const between = (top: P[], bottom: P[]): P[] => [...top, ...bottom.slice().reverse()];

function scene(): string {
	const s = sheet(5101);
	draw(s, FAR, 0.8);
	shade(s, between(FAR, HILL.map(([x, y]) => [x, y - 1] as P)), 0.5, 3.4);
	draw(s, HILL, 1.5);
	// A cottage on the far side of the hill.
	loop(s, box(142, 92, 160, 104), 1.2);
	draw(s, [[139, 93], [151, 83], [163, 93]], 1.3);
	draw(s, [[156, 87], [156, 82], [159, 82], [159, 89]], 0.9);
	loop(s, box(146, 95, 151, 100), 0.8);
	shade(s, box(152, 93, 159.5, 103.5), -0.9, 1.4);
	// A fence running down the hill, and tufts of grass.
	for (let i = 0; i < 6; i++) {
		const x = 92 + i * 9;
		const y = 104 + i * 1.6 + (i > 3 ? -2 : 0);
		draw(s, [[x, y], [x + 0.4, y - 8]], 1);
	}
	draw(s, [[91, 99], [138, 105]], 0.8);
	draw(s, [[91, 102.5], [138, 108.5]], 0.8);
	for (const [x, y] of [[44, 124], [102, 130], [128, 120], [168, 128], [176, 114], [58, 112]] as P[]) {
		draw(s, [[x, y], [x - 2, y - 5]], 0.8);
		draw(s, [[x + 2, y], [x + 2.5, y - 6]], 0.8);
		draw(s, [[x + 4, y], [x + 6.5, y - 4]], 0.8);
	}
	shade(s, under(HILL.map(([x, y]) => [x, y + 16] as P), 138), -0.9, 3.6);
	return svg(s, VIEW);
}

function sky(night: boolean): string {
	const s = sheet(night ? 5201 : 5251);
	const skyLine = HILL.map(([x, y]) => [x, y + 1] as P);
	const skyShape: P[] = [[PANE.x0 - 2, PANE.y0 - 2], [PANE.x1 + 2, PANE.y0 - 2], ...skyLine.slice().reverse()];
	tint(s, skyShape, night ? '#4f5d94' : '#bcdcf0', 'sky');
	tint(s, under(HILL, PANE.y1 + 2), night ? '#5f7a72' : '#a9d18e', 'sky');
	let face = '';
	if (night) {
		const moon = [...arc(150, 44, 11, 11, -60, 200, 18), ...arc(156, 40, 9, 9, 180, -30, 14)];
		dab(s, moon, '#ffe98a');
		loop(s, moon, 1.2);
		for (const [x, y, r] of [[60, 36, 1.6], [92, 52, 1.2], [124, 30, 1.8], [174, 66, 1.3], [48, 68, 1.1], [104, 34, 1]] as [number, number, number][]) {
			dab(s, [[x, y - r * 2.2], [x + r * 0.6, y - r * 0.6], [x + r * 2.2, y], [x + r * 0.6, y + r * 0.6], [x, y + r * 2.2], [x - r * 0.6, y + r * 0.6], [x - r * 2.2, y], [x - r * 0.6, y - r * 0.6]], YELLOW);
		}
		dab(s, box(146, 95, 151, 100), YELLOW);
	} else {
		dab(s, ellipse(150, 44, 12, 12, 22), YELLOW);
		loop(s, ellipse(150, 44, 11, 11, 24), 1.4);
		for (let i = 0; i < 10; i++) {
			const a = (i * 36 * Math.PI) / 180;
			draw(s, [[150 + Math.cos(a) * 15, 44 + Math.sin(a) * 15], [150 + Math.cos(a) * 20, 44 + Math.sin(a) * 20]], 1.1);
		}
		face = onAccent(s, () => {
			draw(s, arc(150, 46, 5, 3.5, 20, 160, 8), 0.9);
			dot(s, 147, 41.5, 0.9);
			dot(s, 153, 41.5, 0.9);
		});
	}
	// In dark, day is loose pale-blue chalk across the sky; night is the dark ground itself.
	const chalk = sheet(5291);
	if (!night) shade(chalk, skyShape, -0.18, 5.2);
	const daylight = `<path class="dh" d="${chalk.hatch}"/>`;
	return themed(
		svg(s, VIEW),
		'.sky{display:none}.dh{display:inline}[opacity]{opacity:1}',
		'.dh{display:none;fill:none;stroke:#bcdcf0;stroke-width:1.1;stroke-linecap:round}',
		face,
	).replace('<path class="sky"', `${daylight}<path class="sky"`);
}

// The tree stands on the hill at (70, 121); the CSS bends it from there.
function tree(): string {
	const s = sheet(5301);
	const crown: P[] = [];
	for (let i = 0; i < 14; i++) {
		const a0 = (i / 14) * 360 - 90;
		crown.push(...arc(70, 72, 25 + (i % 3) * 1.6, 21 + (i % 2) * 2, a0, a0 + 360 / 14, 4).map(([x, y], k) => {
			const bump = Math.sin((k / 4) * Math.PI) * 3.2;
			const a = Math.atan2(y - 72, x - 70);
			return [x + Math.cos(a) * bump, y + Math.sin(a) * bump] as P;
		}));
	}
	const trunk: P[] = [[66, 121], [67.5, 98], [64, 90], [68.5, 92], [70, 84], [72, 92], [76, 88], [73, 99], [75, 121]];
	tint(s, crown, '#8fc07a', 'crown');
	loop(s, crown, 1.6);
	loop(s, trunk, 1.4);
	shade(s, [[71, 96], [73.5, 96], [75, 120], [71, 120]], -0.9, 1.4);
	const leaves = onAccent(s, () => {
		shade(s, [...arc(70, 72, 25, 21, -20, 100, 10), [70, 76]], -0.9, 2.4);
		for (const [x, y] of [[56, 62], [64, 52], [82, 60], [76, 76], [58, 80], [88, 70]] as P[]) draw(s, arc(x, y, 3.5, 2.6, 200, 330, 5), 0.8);
		for (const [x, y] of [[61, 70], [79, 52], [86, 80]] as P[]) {
			dab(s, ellipse(x, y, 2.2, 2.2, 8), '#e07a6a');
			loop(s, ellipse(x, y, 2, 2, 10), 0.8);
		}
	});
	return themed(svg(s, VIEW), '.crown{fill:#cde6bd}[opacity]{opacity:1}', '', leaves);
}

// A fair-weather cloud: puffs on top, a flat foot.
function cloud(): string {
	const s = sheet(5401);
	const puffs: [number, number, number][] = [[84, 47, 8], [95, 40, 11], [109, 42, 10], [120, 47, 7]];
	const top: P[] = [];
	for (let x = 76; x <= 127; x += 1.5) {
		const y = Math.min(...puffs.map(([cx, cy, r]) => (Math.abs(x - cx) < r ? cy - Math.sqrt(r * r - (x - cx) ** 2) : 99)));
		top.push([x, Math.min(y, 52)]);
	}
	const shape: P[] = [...top, [127, 53], [76, 53]];
	tint(s, shape, '#ffffff', 'puff');
	loop(s, shape, 1.3);
	draw(s, arc(97, 46, 6, 4, 200, 320, 6), 0.7);
	shade(s, [[80, 49], [124, 49], [125, 52.5], [79, 52.5]], -0.9, 1.8);
	return themed(svg(s, VIEW), `.puff{fill:${DARK_PAPER};opacity:1}`);
}

// The storm overhead: its belly hangs into the top of the window.
function storm(): string {
	const s = sheet(5451);
	const belly: P[] = [];
	for (let i = 0; i < 9; i++) belly.push(...arc(38 + i * 18 + 9, 46 + (i % 3) * 3, 9.5, 7 + (i % 2) * 2, 180, 0, 8));
	const shape: P[] = [[30, 18], [190, 18], ...belly.slice().reverse()];
	tint(s, shape, '#7c8597', 'puff');
	draw(s, belly, 1.4);
	shade(s, [[30, 26], [190, 26], ...belly.slice().reverse()], 0.5, 2.4);
	for (let i = 0; i < 8; i++) draw(s, arc(47 + i * 18 + 9, 38 + (i % 2) * 4, 6, 3, 30, 150, 6), 0.7);
	return themed(svg(s, VIEW), `.puff{fill:${DARK_PAPER};opacity:1}`);
}

// A tall strip of rain, tiled down the view; the CSS slides it.
function rain(): string {
	const s = sheet(5501);
	for (let i = 0; i < 26; i++) {
		const x = (i * 37) % 120;
		const y = (i * 23) % 60;
		draw(s, [[x, y], [x - 2.4, y + 9]], 1.1);
	}
	return svg(s, '0 0 120 60').replace('.i{fill:#2d2a24}', '.i{fill:#4f86c6}').replace('.i{fill:#ebe2cc}', '.i{fill:#8fb8e8}');
}

function windowFrame(): string {
	const s = sheet(5601);
	const outer = roundRect(24, 14, 196, 148, 2);
	const panes = [box(PANE.x0, PANE.y0, 107, 78), box(113, PANE.y0, PANE.x1, 78), box(PANE.x0, 83, 107, PANE.y1), box(113, 83, PANE.x1, PANE.y1)];
	const sill: P[] = [[12, 146], [208, 146], [212, 158], [8, 158]];
	loop(s, outer, 2.2);
	for (const pane of panes) loop(s, pane, 1.5);
	shade(s, box(25, 15, 33, 147), -0.9, 2.2);
	shade(s, box(108, 24, 112.5, 138), -0.9, 1.6);
	loop(s, sill, 1.9);
	shade(s, [[10, 158], [210, 158], [206, 166], [14, 166]], 0.55, 1.8);
	draw(s, [[12, 149.5], [208, 149.5]], 0.7);

	return onPaper(s, VIEW, [[outer, ...panes], [sill]]);
}

// Curtains on a rod, tied back, and a pot on the sill: a layer over the frame.
function curtains(): string {
	const s = sheet(5651);
	draw(s, [[4, 8], [216, 8]], 1.8);
	for (const x of [4, 216]) loop(s, ellipse(x, 8, 3, 3, 10), 1.3);
	const inner: P[] = [];
	for (let y = 9; y <= 88; y += 8) inner.push([48 - 18 * ((y - 9) / 79) ** 1.4, y]);
	for (let y = 96; y <= 142; y += 8) inner.push([30 + 11 * ((y - 92) / 50) ** 0.8, y]);
	const hem: P[] = [[38, 144], [31, 141.5], [24, 144.5], [16, 141.5], [8, 144]];
	const left: P[] = [[8, 9], ...inner, ...hem];
	const mirror = (pts: P[]) => pts.map(([x, y]) => [220 - x, y] as P);
	const shapes: P[][] = [];
	for (const flip of [false, true]) {
		const at = (pts: P[]) => (flip ? mirror(pts) : pts);
		const curtain = at(left);
		shapes.push(curtain);
		tint(s, curtain, PINK, 'cloth');
		loop(s, curtain, 1.6);
		for (const k of [0.25, 0.5, 0.75]) {
			const x0 = 8 + k * 40;
			draw(s, at([[x0, 11], [8 + k * 30, 50], [8 + k * 21, 86]]), 0.7);
			draw(s, at([[8 + k * 21, 94], [8 + k * 27, 120], [8 + k * 31, 141]]), 0.7);
		}
		shade(s, at([[9, 10], [18, 10], [14, 86], [9, 86]]), -0.9, 2.2);
		shade(s, at([[9, 94], [15, 94], [18, 142], [9, 142]]), -0.9, 2.2);
		const tie = at(roundRect(6, 85, 33, 94, 3));
		shapes.push(tie);
		loop(s, tie, 1.4);
		loop(s, at(ellipse(30, 89.5, 4, 3, 10)), 1.1);
		draw(s, at([[30, 92], [33, 101]]), 1);
		draw(s, at([[31, 92], [36, 99]]), 1);
	}

	const pot: P[] = [[140, 146], [156, 146], [154, 131], [142, 131]];
	const rim = box(139, 127, 157, 131.5);
	shapes.push(pot, rim);
	loop(s, pot, 1.4);
	loop(s, rim, 1.2);
	shade(s, [[149, 132], [154, 132], [155.5, 145], [149, 145]], -0.9, 1.4);
	for (const [dx, dy] of [[-8, -16], [-2, -22], [6, -18], [10, -10]] as P[]) draw(s, [[148, 127], [148 + dx / 2, 127 + dy / 2 - 2], [148 + dx, 127 + dy]], 1.1);
	dab(s, ellipse(146, 104, 3.4, 3.4, 10), YELLOW);
	loop(s, ellipse(146, 104, 3, 3, 12), 0.9);
	dot(s, 146, 104, 0.9);
	return themed(onPaper(s, VIEW, shapes.map((shape) => [shape])), '.cloth{display:none}[opacity]{opacity:1}');
}

write('events-controls-window', windowFrame());
write('events-controls-curtains', curtains());
write('events-controls-scene', scene());
write('events-controls-day', sky(false));
write('events-controls-night', sky(true));
write('events-controls-tree', tree());
write('events-controls-cloud', cloud());
write('events-controls-storm', storm());
write('events-controls-rain', rain());
