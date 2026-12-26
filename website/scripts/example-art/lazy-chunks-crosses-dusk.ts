// The game's brightness screen for Lazy chunks' "your function can use only what the page carries": a dusk landscape with a watchtower, its lookout, a fox in the grass and an owl, all a few shades from black; the fox's eyes; the slider's moon and sun.
import { draw, loop, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf, wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { arc } from './kit.ts';

// A screen is lit the same in both themes, so every colour here is fixed.
interface Plate {
	out: string;
	s: Sheet;
}

const plate = (seed: number): Plate => ({ out: '', s: sheet(seed) });
const fill = (p: Plate, poly: P[], colour: string, rough = 0.6) => void (p.out += `<path fill="${colour}" d="${wash(poly, p.s.seed++, 0.3, rough)}"/>`);
const solid = (p: Plate, poly: P[], colour: string) => void (p.out += `<path fill="${colour}" d="${pathOf(poly, true)}"/>`);
// Ink lines a shade lighter than what they sit on, so they show only once the screen is bright enough.
function lines(p: Plate, colour: string, marks: () => void) {
	const before = p.s.ink.length;
	marks();
	p.out += `<path fill="${colour}" d="${p.s.ink.slice(before)}"/>`;
	p.s.ink = p.s.ink.slice(0, before);
}
const svgOf = (p: Plate, view: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}">${p.out}</svg>`;
const rect = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const ridge = (x0: number, x1: number, base: number, peaks: [number, number][]): P[] => [[x0, base], ...peaks, [x1, base]];

// The picture is 240 x 170.
function land(): string {
	const p = plate(8101);
	solid(p, rect(0, 0, 240, 170), '#15182f');
	const SKY = ['#181b36', '#1c1e3c', '#222242', '#2a2647', '#332b4d', '#3d3153'];
	SKY.forEach((colour, k) => fill(p, rect(-6, 30 + k * 14, 246, 130), colour, 3));

	// A thin moon and a few stars.
	const moon: P[] = [...arc(198, 30, 10, 10, 60, 300, 16), ...arc(203, 28, 8, 9.5, 255, 115, 12)];
	fill(p, moon, '#8f8a78');
	for (const [x, y] of [[24, 18], [62, 34], [120, 12], [160, 40], [226, 58], [92, 52], [176, 16]] as P[]) fill(p, ellipse(x, y, 0.9, 0.9, 6), '#4d5276');

	// Far hills, a row of pines, then the tower's hill.
	fill(p, ridge(-4, 244, 140, [[-4, 112], [26, 104], [60, 112], [100, 100], [146, 110], [190, 98], [244, 108]]), '#29284a');
	const mid = ridge(-4, 244, 140, [[-4, 124], [40, 118], [80, 126], [130, 120], [170, 126], [210, 116], [244, 122]]);
	fill(p, mid, '#212141');
	for (const [x, h] of [[132, 14], [142, 18], [151, 12], [160, 16], [222, 15], [231, 19], [16, 13], [24, 17]] as P[]) fill(p, [[x - 4, 126], [x, 126 - h], [x + 4, 126]], '#1d1d3a', 0.3);
	const hill = ridge(10, 200, 150, [[10, 140], [50, 124], [96, 112], [140, 122], [200, 138]]);
	fill(p, hill, '#1b1c36');

	// The watchtower on top: four legs, a cabin, a roof.
	const tower = '#1a1b33';
	for (const [a, b] of [[86, 89], [106, 103]] as P[]) fill(p, [[a, 114], [b, 74], [b + 2.5, 74], [a + 2.5, 114]], tower);
	for (const y of [86, 100]) fill(p, rect(87, y, 106, y + 1.6), tower);
	fill(p, rect(84, 58, 112, 76), tower);
	fill(p, [[80, 59], [98, 44], [116, 59]], tower);
	solid(p, rect(89, 62, 107, 72), '#262742');
	lines(p, '#2e3052', () => {
		loop(p.s, rect(84, 58, 112, 76), 0.7);
		loop(p.s, [[80, 59], [98, 44], [116, 59]], 0.7);
		draw(p.s, [[86, 114], [89, 76]], 0.6);
		draw(p.s, [[106, 114], [103, 76]], 0.6);
		draw(p.s, [[88, 86], [105, 100]], 0.5);
		draw(p.s, [[105, 86], [88, 100]], 0.5);
	});

	// A bare tree on the right with an owl on its branch.
	const trunk: P[] = [[204, 158], [207, 112], [196, 96], [200, 95], [209, 108], [214, 90], [218, 91], [212, 114], [212, 158]];
	fill(p, trunk, '#17182d');
	fill(p, ellipse(203, 89, 5, 6.5, 14), '#202140');
	fill(p, [[199, 84], [200, 80], [202, 84]], '#202140');
	fill(p, [[204, 84], [206, 80], [207, 84]], '#202140');
	lines(p, '#33355a', () => {
		loop(p.s, ellipse(203, 89, 5, 6.5, 14), 0.6);
		loop(p.s, ellipse(201, 87.5, 1.3, 1.3, 8), 0.5);
		loop(p.s, ellipse(205, 87.5, 1.3, 1.3, 8), 0.5);
		draw(p.s, [[202.5, 90], [203, 91.5], [203.5, 90]], 0.4);
	});

	// The near bank, grass, and the fox crouched in it.
	fill(p, ridge(-4, 244, 174, [[-4, 146], [40, 140], [90, 148], [150, 142], [244, 150]]), '#10122a');
	// A fox sitting up in the grass, facing left, his brush curled round his feet.
	const fox: P[] = [[50, 150], [52, 138], [56, 128], [54, 121], [49, 119], [45, 117], [50, 115], [54, 112], [55, 106], [58, 111], [61, 106], [63, 113], [64, 124], [68, 136], [70, 148], [66, 152]];
	const brush: P[] = [[66, 152], [78, 151], [88, 146], [90, 140], [84, 143], [74, 146], [69, 146]];
	fill(p, fox, '#1d1e39');
	fill(p, brush, '#1d1e39');
	lines(p, '#303258', () => {
		loop(p.s, fox, 0.6);
		loop(p.s, brush, 0.6);
		draw(p.s, [[86, 144], [90, 140]], 0.5);
		draw(p.s, [[58, 140], [57, 150]], 0.5);
	});
	for (const x of [14, 34, 100, 120, 136, 170, 188, 226]) for (const d of [-3, 0, 3]) draw(p.s, [[x, 156], [x + d, 148 - Math.abs(d)]], 0.6);
	p.out += `<path fill="#191b36" d="${p.s.ink}"/>`;
	p.s.ink = '';
	return svgOf(p, '0 0 240 170');
}

// The lookout in the tower's window, 24 x 14, two frames: looking out with his lantern, then a hand over his eyes.
function lookout(): string {
	const p = plate(8201);
	const body = '#2b2c4a';
	for (const x of [0, 24]) {
		fill(p, ellipse(x + 12, 5.5, 3, 3.2, 12), body);
		fill(p, [[x + 6, 14], [x + 8, 9], [x + 16, 9], [x + 18, 14]], body);
		fill(p, [[x + 9, 3.2], [x + 12, 0.8], [x + 15, 3.2]], '#24253f');
	}
	fill(p, rect(19, 6, 22.5, 10.5), '#3a3a52');
	lines(p, '#3d3f66', () => {
		loop(p.s, ellipse(12, 5.5, 3, 3.2, 12), 0.45);
		draw(p.s, [[17, 10], [20.5, 7]], 0.5);
		loop(p.s, ellipse(36, 5.5, 3, 3.2, 12), 0.45);
		draw(p.s, [[30, 10], [33, 4.6], [39, 4.2]], 0.6);
		draw(p.s, [[42, 10], [39, 4.6]], 0.6);
	});
	return svgOf(p, '0 0 48 14');
}

// The fox's eyes, 12 x 5, which shine in the dark: open, then squeezed shut against the glare.
function eyes(): string {
	const p = plate(8301);
	for (const x of [2.5, 8.5]) {
		fill(p, ellipse(x, 2.5, 1.9, 1.3, 10), '#e8f06a');
		solid(p, ellipse(x, 2.5, 0.45, 1.1, 8), '#3b3a1a');
	}
	lines(p, '#e8e3c8', () => {
		for (const x of [14.5, 20.5]) draw(p.s, [[x - 1.8, 3.2], [x, 2], [x + 1.8, 3.2]], 0.55);
	});
	return svgOf(p, '0 0 24 5');
}

// The slider's ends, 12 x 12 each, cream on the screen: a moon for darker, a sun for brighter.
function moon(): string {
	const p = plate(8401);
	lines(p, '#e8e3c8', () => loop(p.s, [...arc(6, 6, 4.2, 4.2, 60, 300, 14), ...arc(7.6, 5.4, 3.2, 3.8, 250, 110, 10)], 0.7));
	return svgOf(p, '0 0 12 12');
}

function sun(): string {
	const p = plate(8501);
	lines(p, '#e8e3c8', () => {
		loop(p.s, ellipse(6, 6, 2.6, 2.6, 12), 0.7);
		for (let k = 0; k < 8; k++) {
			const a = (k / 8) * Math.PI * 2;
			draw(p.s, [[6 + Math.cos(a) * 3.8, 6 + Math.sin(a) * 3.8], [6 + Math.cos(a) * 5.2, 6 + Math.sin(a) * 5.2]], 0.55);
		}
	});
	return svgOf(p, '0 0 12 12');
}

write('lazy-dusk-land', land());
write('lazy-dusk-lookout', lookout());
write('lazy-dusk-eyes', eyes());
write('lazy-dusk-moon', moon());
write('lazy-dusk-sun', sun());
