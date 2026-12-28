// The unlabelled tube, for the Elements "use what the element can already do" sample: a painter's table with brushes in a jar, a palette, a pear sketch on the wall, a blank canvas on a table easel, the tube's cap stood on its end, the tube itself, and the paint that comes out of it.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { pathOf, wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, jitter, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, box, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 200. The table's back edge is y 108 and its front edge y 194. The canvas is x 132 to 220, y 8 to 94. The tube lies at x 14 to 206, y 126 to 186, its nozzle at (202, 156).
const BACK = 108;
const FRONT = 194;
const CANVAS = { x0: 132, y0: 8, x1: 220, y1: 94 };
const WHITE = '#fbf6ea';
const METAL = '#e4e0d6';

function studio(): string {
	const s = sheet(7101);
	const paper: P[][] = [];
	let marks = '';

	// The table: its back edge, front edge, the edge's thickness, a few grain lines, and the tube's shadow.
	draw(s, [[0, BACK], [240, BACK + 0.4]], 1.5);
	draw(s, [[0, FRONT], [240, FRONT - 0.3]], 1.8);
	shade(s, box(0, FRONT + 1.5, 240, 200), 0.5, 2.4);
	for (const [x0, y, x1] of [[4, 118, 40], [150, 124, 196], [6, 172, 12], [98, 190, 150], [212, 190, 236]] as const) draw(s, [[x0, y], [(x0 + x1) / 2, y + 0.6], [x1, y]], 0.5);
	shade(s, [[22, 183], [204, 182], [200, 189], [26, 190]], -0.9, 1.4);

	// A sketch of a pear pinned to the wall.
	const sketch: P[] = [[62, 12], [108, 10], [110, 62], [64, 64]];
	paper.push(sketch);
	loop(s, sketch, 1.2);
	dab(s, ellipse(86, 11, 2.4, 2.4, 10), PINK);
	marks += onAccent(s, () => loop(s, ellipse(86, 11, 2, 2, 10), 0.8));
	const pear: P[] = [...arc(86, 44, 12, 12, -40, 220, 16), [78, 28], [84, 22], [90, 24], [96, 34]];
	draw(s, pear.concat([pear[0]!]), 0.9);
	draw(s, [[86, 22], [88, 16]], 0.8);
	shade(s, [[90, 36], [98, 44], [92, 54], [88, 48]], -0.9, 1.6);
	draw(s, [[70, 58], [102, 57]], 0.6);

	// The jar of brushes, cloudy water in it.
	const jar: P[] = [[14, 72], [46, 72], [44, 116], [16, 116]];
	const water: P[] = [[15.5, 92], [44.8, 92], [44, 115], [16, 115]];
	s.wash += `<path fill="${BLUE}" opacity=".35" d="${pathOf(water, true)}"/>`;
	for (const [x0, x1, tip] of [[22, 18, 26], [28, 30, 18], [34, 40, 32], [40, 50, 22]] as const) {
		draw(s, [[x0, 110], [x1, tip + 14]], 1.6);
		const ferrule: P[] = [[x1 - 2, tip + 14], [x1 + 2, tip + 14], [x1 + 1.6, tip + 6], [x1 - 1.6, tip + 6]];
		loop(s, ferrule, 0.9);
		draw(s, [[x1 - 1.6, tip + 6], [x1 - 1, tip], [x1, tip - 3], [x1 + 1, tip], [x1 + 1.6, tip + 6]], 1);
		shade(s, ferrule, -0.9, 1);
	}
	loop(s, jar, 1.6);
	draw(s, [[14, 72], [13, 69], [47, 69], [46, 72]], 1.2);
	draw(s, [[17, 92], [44, 92]], 0.7);
	draw(s, [[18, 78], [18, 88]], 0.7);

	// The palette lying on the table, its thumb hole and old dabs of paint, a palette knife across it.
	const palette: P[] = [...arc(88, 117, 36, 8, 150, 400, 30)];
	paper.push(palette);
	loop(s, palette, 1.4);
	loop(s, ellipse(62, 118, 4, 2, 12), 1);
	for (const [x, y, c] of [[78, 113, YELLOW], [92, 111, PINK], [106, 113, BLUE], [114, 119, WHITE]] as const) {
		const blob = ellipse(x, y, 4.5, 2, 12);
		dab(s, blob, c);
		marks += onAccent(s, () => loop(s, blob, 0.8));
	}
	draw(s, [[70, 123], [96, 119]], 1);
	loop(s, [[96, 118], [112, 115.5], [114, 117.5], [97, 120.5]], 0.9);

	// The table easel. Only the parts of its legs above and below the canvas show; the back leg shows below it.
	const at = (a: P, b: P, y: number): P => [a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]), y];
	for (const [foot, top] of [[[140, 126], [176, 1]], [[212, 126], [176, 1]], [[176, 126], [176, 1]]] as [P, P][]) {
		draw(s, [top, at(foot, top, CANVAS.y0)], 2.2);
		draw(s, [at(foot, top, CANVAS.y1), foot], 2.2);
	}
	draw(s, [[184, 101], [190, 122]], 1.4);
	loop(s, box(171, 2, 181, 9), 1.1);
	const ledge = box(126, 94, 226, 101);
	paper.push(ledge);
	loop(s, ledge, 1.4);
	shade(s, box(127, 98, 225, 101), -0.9, 1.4);
	const canvas = box(CANVAS.x0, CANVAS.y0, CANVAS.x1, CANVAS.y1);
	const side: P[] = [[CANVAS.x1, CANVAS.y0], [CANVAS.x1 + 4, CANVAS.y0 + 2], [CANVAS.x1 + 4, CANVAS.y1], [CANVAS.x1, CANVAS.y1]];
	dab(s, canvas, WHITE);
	marks += onAccent(s, () => {
		loop(s, canvas, 1.6);
		for (let y = CANVAS.y0 + 6; y < CANVAS.y1; y += 7) dot(s, CANVAS.x1 + 2, y, 0.5);
	});
	loop(s, side, 1.1);
	shade(s, side, -0.9, 1.3);

	// The tube's cap, stood on its end beside it.
	const cap = roundRect(222, 162, 236, 186, 2);
	dab(s, cap, WHITE);
	marks += onAccent(s, () => {
		loop(s, cap, 1.3);
		for (let x = 225; x < 235; x += 2.6) draw(s, [[x, 165], [x, 183]], 0.5);
		draw(s, arc(229, 162, 7, 1.6, 180, 360, 8), 0.9);
	});

	return finish(s, '0 0 240 200', paper, marks);
}

// The tube, 192 x 60: the crimped end, the body with a blank label and an empty swatch box, the shoulder and the threaded neck, its mouth open.
function tube(): string {
	const s = sheet(7201);
	const body: P[] = [[3, 2], [14, 3], [40, 6], [158, 5], [166, 9], [174, 23], [186, 23], [186, 37], [174, 37], [166, 51], [158, 55], [40, 54], [14, 57], [3, 58]];
	const label = box(34, 11, 152, 49);
	dab(s, body, METAL);
	dab(s, label, WHITE);
	const marks = onAccent(s, () => {
		loop(s, body, 1.6);
		for (let y = 7; y < 56; y += 4) draw(s, [[4, y], [12, y + 0.3]], 0.6);
		draw(s, [[14, 3], [14.5, 57]], 1.1);
		draw(s, [[18, 14], [27, 22], [24, 38]], 0.6);
		draw(s, [[158, 5], [158.5, 55]], 0.8);
		loop(s, label, 1.1);
		draw(s, [[34, 14], [152, 14]], 0.5);
		draw(s, [[34, 46], [152, 46]], 0.5);
		loop(s, box(37, 20, 57, 40), 0.8);
		for (let x = 176; x < 186; x += 2.6) draw(s, [[x, 23.5], [x + 1, 36.5]], 0.6);
		draw(s, arc(186, 30, 2, 7, -90, 90, 8), 1.1);
		draw(s, [[42, 8], [150, 7.5]], 0.6);
		shade(s, [[14, 50], [40, 51], [158, 50], [166, 51], [158, 55], [40, 54], [14, 57]], -0.9, 1.3);
	});
	return finish(s, '0 0 192 60', [], marks);
}

// The paint that comes out of the nozzle and curls onto the table, 16 x 26, as a mask (a little wider than its line) and as its ink line.
const curl: P[] = [[2, 3], [7, 2], [12, 5], [14, 11], [13, 18], [15, 23], [9, 24.5], [3, 23], [5, 18], [8, 12], [6, 8], [2, 9]];

function curlInk(): string {
	const s = sheet(7301);
	const marks = onAccent(s, () => {
		loop(s, curl, 1.1);
		draw(s, [[9, 6], [11, 11], [10, 16]], 0.6);
	});
	return finish(s, '0 0 16 26', [], marks);
}

const mask = (view: string, d: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}"><path fill="#fff" d="${d}"/></svg>`;

// The painting, 88 x 86 over the canvas: five loose brush strokes, as a mask, and the bristle streaks inside them.
const bands = [
	{ y: 11, a: 6, b: 80, h: 10, tilt: 3 },
	{ y: 26, a: 3, b: 86, h: 12, tilt: -2 },
	{ y: 42, a: 9, b: 83, h: 11, tilt: 4 },
	{ y: 58, a: 4, b: 78, h: 13, tilt: -3 },
	{ y: 74, a: 12, b: 85, h: 9, tilt: 2 },
];
const strokes: P[][] = bands.map(({ y, a, b, h, tilt }) => [
	[a, y - h * 0.6 + tilt],
	[a + 10, y - h],
	[(a + b) / 2, y - h * 0.9 - tilt * 0.5],
	[b - 6, y - h - tilt],
	[b, y - h * 0.4 - tilt],
	[b + 1, y + h * 0.7 - tilt],
	[b - 8, y + h * 0.9 - tilt],
	[(a + b) / 2, y + h + tilt * 0.3],
	[a + 6, y + h * 0.8 + tilt],
	[a - 1, y + h * 0.4 + tilt],
]);

function painting(): string {
	return mask('0 0 88 86', strokes.map((poly, i) => wash(jitter(poly, 7400 + i, 0.8), 7410 + i, 0.5, 1.6)).join(''));
}

function streaks(): string {
	const s = sheet(7501);
	const marks = onAccent(s, () => {
		for (const { y, a, b, h, tilt } of bands)
			for (const k of [-0.55, -0.2, 0.15, 0.5]) {
				const dy = k * h * 1.6;
				draw(s, [[a + 5, y + dy + tilt * 0.8], [(a + b) / 2, y + dy + 0.6], [b - 5, y + dy - tilt * 0.8]], 0.35);
			}
	});
	return finish(s, '0 0 88 86', [], marks).replace('<path class="oa"', '<path class="oa" opacity=".45"');
}

write('el-tube-studio', studio());
write('el-tube-tube', tube());
write('el-tube-curl', curlInk());
write('el-tube-curl-mask', mask('0 0 16 26', pathOf(jitter(curl, 7302, 0.2).map(([x, y]) => [8 + (x - 8) * 1.12, 13 + (y - 13) * 1.08] as P), true)));
write('el-tube-painting', painting());
write('el-tube-streaks', streaks());
