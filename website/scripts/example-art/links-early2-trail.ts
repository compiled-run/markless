// The trail map for the Links early-fetch round: a ski resort's piste map, the trail signs, the view down each run from its top, fog, the snow report board and the lift ticket.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import { RUNS } from '../../components/figures/links-early2-trail/trail.ts';

const SNOW = '#e6f0f8';
const WOOD = '#d9a86c';
const ROCK = '#b9b4aa';
const PINE = '#7fae78';
const INK_DARK = '#3a3631';
const COLOURS = { green: GREEN, blue: BLUE, red: RED, black: INK_DARK } as const;

const marks: string[] = [];
const accent = (s: Sheet, fill: string, poly: P[], ink: () => void) => {
	dab(s, poly, fill);
	marks.push(onAccent(s, ink));
};
const takeMarks = () => marks.splice(0).join('');

function pine(s: Sheet, x: number, y: number, h: number) {
	const body: P[] = [[x, y - h], [x + h * 0.22, y - h * 0.62], [x + h * 0.14, y - h * 0.62], [x + h * 0.32, y - h * 0.25], [x + h * 0.2, y - h * 0.25], [x + h * 0.38, y - 3], [x - h * 0.38, y - 3], [x - h * 0.2, y - h * 0.25], [x - h * 0.32, y - h * 0.25], [x - h * 0.14, y - h * 0.62], [x - h * 0.22, y - h * 0.62]];
	accent(s, PINE, body, () => {
		loop(s, body, Math.min(1.3, 0.5 + h * 0.03));
		draw(s, [[x - h * 0.12, y - h * 0.6], [x + h * 0.12, y - h * 0.62]], 0.6);
	});
	draw(s, [[x, y - 3], [x, y]], 1.1);
}

function bend(points: readonly P[], steps = 8): P[] {
	const out: P[] = [];
	for (let i = 0; i < points.length - 1; i++) {
		const [a, b, c, d] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]];
		for (let k = 0; k < steps; k++) {
			const t = k / steps;
			const at = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
			out.push([at(0), at(1)]);
		}
	}
	out.push(points[points.length - 1]);
	return out;
}

function band(line: P[], half: number): P[] {
	const side = (sign: number) =>
		line.map(([x, y], i): P => {
			const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
			const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
			const w = half * (0.6 + (0.4 * i) / line.length);
			return [x - ((b[1] - a[1]) / len) * w * sign, y + ((b[0] - a[0]) / len) * w * sign];
		});
	return [...side(1), ...side(-1).reverse()];
}

const RUN_LINES: Record<string, P[]> = {
	pizza: [[330, 124], [306, 150], [334, 180], [304, 206], [276, 226]],
	'french-fries': [[262, 78], [244, 112], [268, 150], [240, 186], [248, 214]],
	'yard-sale': [[112, 100], [96, 132], [120, 168], [112, 200], [172, 228]],
	'mum-said-no': [[186, 54], [174, 90], [160, 126], [168, 164], [150, 204], [160, 232]],
};

function hub(): string {
	const s = sheet(8101);
	// The sun, a cloud and the far peaks behind.
	const sun = ellipse(356, 30, 13, 13, 22);
	accent(s, YELLOW, sun, () => loop(s, sun, 1.3));
	for (let a = 0; a < 360; a += 45) draw(s, arc(356, 30, 19, 19, a, a + 1, 1).concat(arc(356, 30, 24, 24, a, a + 1, 1)), 0.9);
	for (const [x, y] of [[128, 24], [282, 18]] as P[]) draw(s, [...arc(x, y, 9, 6, 180, 360, 8), ...arc(x + 14, y - 3, 9, 8, 200, 360, 8), ...arc(x + 26, y + 1, 7, 5, 220, 360, 8), [x + 33, y + 1], [x - 9, y + 1]], 1);
	draw(s, [[0, 120], [30, 92], [52, 104], [80, 70], [104, 86]], 1.1);
	draw(s, [[300, 82], [330, 60], [352, 76], [376, 58], [400, 74]], 1.1);

	const mountain: P[] = [[0, 176], [22, 160], [40, 152], [58, 134], [76, 126], [96, 106], [112, 92], [132, 66], [146, 76], [160, 58], [178, 44], [196, 28], [206, 36], [214, 32], [230, 48], [246, 54], [262, 66], [282, 72], [300, 90], [318, 96], [340, 112], [358, 120], [380, 136], [400, 146], [400, 260], [0, 260]];
	accent(s, SNOW, mountain, () => {
		draw(s, mountain.slice(0, 24), 1.6);
		shade(s, [[214, 32], [400, 146], [400, 158], [330, 128], [268, 92], [232, 62]], -0.9, 3.2);
		shade(s, [[132, 66], [146, 76], [130, 104], [118, 96]], -0.9, 2.4);
		for (const [x, y] of [[196, 28], [160, 58], [262, 66], [318, 96]] as P[]) draw(s, [[x, y], [x - 3, y + 10], [x + 2, y + 16]], 0.7);
		draw(s, [[196, 28], [190, 40], [200, 46], [206, 36]], 0.9);
	});
	// Everything on the snow is drawn in dark ink, in both themes.
	marks.push(onAccent(s, () => {
		for (const rock of [[[132, 82], [146, 78], [150, 92], [136, 96]], [[226, 56], [238, 60], [234, 70], [222, 66]], [[290, 96], [304, 98], [300, 108], [286, 104]], [[52, 136], [66, 132], [68, 146], [54, 146]]] as P[][]) {
			accent(s, ROCK, rock, () => {
				loop(s, rock, 1.1);
				shade(s, rock, -0.9, 1.4);
			});
		}

		for (const run of RUNS) {
			const line = bend(RUN_LINES[run.slug]);
			const path = band(line, 4.5);
			accent(s, COLOURS[run.colour], path, () => loop(s, path, 0.9));
		}

		// The lift: a cable from the lodge to the summit, towers and chairs.
		draw(s, [[214, 216], [210, 46]], 0.9);
		draw(s, [[219, 216], [215, 46]], 0.9);
		for (const t of [0.22, 0.5, 0.78]) {
			const [x, y] = [211 - t, 208 - 162 * t];
			draw(s, [[x - 4, y - 2], [x + 9, y - 2]], 1);
			draw(s, [[x + 2.5, y - 2], [x + 2.5, y + 14]], 1.2);
		}
		for (const t of [0.12, 0.36, 0.64, 0.9]) {
			const [x, y] = [211 - t, 208 - 162 * t];
			draw(s, [[x, y], [x, y + 5], [x - 3, y + 5], [x - 3, y + 8], [x + 3, y + 8]], 0.8);
		}
		const top: P[] = [[202, 40], [222, 40], [222, 50], [202, 50]];
		accent(s, WOOD, top, () => loop(s, top, 1.1));

		// The lodge at the bottom.
		const lodge: P[] = [[184, 252], [184, 228], [242, 228], [242, 252]];
		const roof: P[] = [[178, 230], [213, 206], [248, 230]];
		accent(s, WOOD, lodge, () => {
			loop(s, lodge, 1.4);
			for (const x of [192, 226]) loop(s, box(x, 234, x + 9, 242), 0.9);
			draw(s, [[210, 252], [210, 238], [217, 238], [217, 252]], 1);
		});
		accent(s, RED, roof, () => loop(s, roof, 1.4));
		draw(s, [[230, 218], [230, 208], [235, 208], [235, 221]], 1);
		draw(s, arc(233, 202, 3, 3, 180, 360, 6), 0.7);

		for (const [x, y, h] of [[14, 190, 22], [130, 244, 16], [44, 182, 18], [70, 170, 16], [96, 190, 14], [374, 196, 24], [392, 226, 26], [356, 222, 22], [366, 252, 24], [334, 246, 20], [304, 252, 18], [348, 176, 16], [312, 232, 14], [62, 146, 12], [378, 164, 14]] as const) pine(s, x, y, h);

	}));
	// The legend box, top left.
	const legend: P[] = [[6, 6], [104, 6], [104, 44], [6, 44]];
	accent(s, '#fbf6ea', legend, () => {
		loop(s, legend, 1.2);
		loop(s, ellipse(14, 17, 3.5, 3.5, 12), 0.9);
		loop(s, box(23, 13.5, 30, 20.5), 0.9);
		loop(s, box(36, 13.5, 43, 20.5), 0.9);
		loop(s, [[53, 13], [57, 17], [53, 21], [49, 17]], 0.9);
		draw(s, [[10, 28], [100, 28]], 0.5);
	});
	dab(s, ellipse(14, 17, 3.5, 3.5, 12), GREEN);
	dab(s, box(23, 13.5, 30, 20.5), BLUE);
	dab(s, box(36, 13.5, 43, 20.5), RED);
	dab(s, [[53, 13], [57, 17], [53, 21], [49, 17]], INK_DARK);

	return finish(s, '0 0 400 260', [box(0, 0, 400, 260)], takeMarks());
}

const SYMBOLS: Record<string, (s: Sheet, x: number, y: number) => void> = {
	green: (s, x, y) => {
		const shape = ellipse(x, y, 6, 6, 16);
		accent(s, GREEN, shape, () => loop(s, shape, 1));
	},
	blue: (s, x, y) => {
		const shape = box(x - 5.5, y - 5.5, x + 5.5, y + 5.5);
		accent(s, BLUE, shape, () => loop(s, shape, 1));
	},
	red: (s, x, y) => {
		const shape = box(x - 5.5, y - 5.5, x + 5.5, y + 5.5);
		accent(s, RED, shape, () => loop(s, shape, 1));
	},
	black: (s, x, y) => {
		const shape: P[] = [[x, y - 7], [x + 7, y], [x, y + 7], [x - 7, y]];
		accent(s, INK_DARK, shape, () => loop(s, shape, 1));
	},
};

// The trail signs: a board on a post, one cell of 80 x 56 per run, the symbol at the left.
function signs(): string {
	const s = sheet(8201);
	RUNS.forEach((run, i) => {
		const x = i * 80;
		marks.push(onAccent(s, () => {
			draw(s, [[x + 38, 30], [x + 38, 54]], 1.5);
			draw(s, [[x + 42, 30], [x + 42, 54]], 1.5);
			draw(s, arc(x + 40, 55, 12, 2.5, 180, 360, 8), 0.8);
		}));
		const board: P[] = [[x + 2, 2], [x + 78, 3], [x + 77, 30], [x + 3, 29]];
		accent(s, WOOD, board, () => {
			loop(s, board, 1.4);
			draw(s, [[x + 22, 8], [x + 70, 8]], 0.4);
			dot(s, x + 6, 6, 0.8);
			dot(s, x + 74, 6, 0.8);
		});
		SYMBOLS[run.colour](s, x + 13, 16);
	});
	return finish(s, '0 0 320 56', [], takeMarks());
}

// The lamp plate under a sign: unlit, then lit.
function plate(): string {
	const s = sheet(8301);
	for (const [i, lit] of [[0, false], [1, true]] as const) {
		const x = i * 44;
		const body: P[] = [[x + 6, 4], [x + 38, 4], [x + 38, 18], [x + 6, 18]];
		accent(s, lit ? YELLOW : '#d6d2c8', body, () => loop(s, body, 1.1));
		draw(s, [[x + 12, 4], [x + 12, 0]], 0.8);
		draw(s, [[x + 32, 4], [x + 32, 0]], 0.8);
		if (lit)
			for (const [dx, dy, ex, ey] of [[2, 8, -1, 7], [2, 14, -1, 15], [42, 8, 45, 7], [42, 14, 45, 15]] as const) draw(s, [[x + dx, dy], [x + ex, ey]], 0.8);
	}
	return finish(s, '0 0 88 22', [], takeMarks());
}

// The ski school sign by the lodge.
function school(): string {
	const s = sheet(8351);
	marks.push(onAccent(s, () => {
		draw(s, [[14, 30], [14, 52]], 1.5);
		draw(s, [[94, 30], [94, 52]], 1.5);
	}));
	const board: P[] = [[2, 3], [106, 2], [105, 31], [3, 30]];
	accent(s, WOOD, board, () => {
		loop(s, board, 1.4);
		const head = ellipse(14, 10, 3, 3, 10);
		loop(s, head, 0.9);
		draw(s, [[14, 13], [12, 20], [17, 24]], 1);
		draw(s, [[12, 20], [8, 25]], 1);
		draw(s, [[5, 26], [22, 23]], 1.1);
	});
	return finish(s, '0 0 108 56', [], takeMarks());
}

// The view down a run from its top; `fall` is the far edge where the slope drops out of sight.
function view(seed: number, colour: string, fall: number, extra: (s: Sheet, x0: number) => void): string {
	const s = sheet(seed);
	const x0 = 0;
	const at = (x: number, y: number): P => [x0 + x, y];
	const far: P[] = [at(0, 96), at(40, 58), at(70, 74), at(110, 40), at(150, 66), at(196, 46), at(240, 72), at(280, 50), at(330, 78), at(366, 56), at(400, 70), at(400, fall - 16), at(0, fall - 16)];
	accent(s, SNOW, far, () => {
		draw(s, far.slice(0, 11), 1.3);
		for (const [x, y] of [[110, 40], [196, 46], [280, 50]] as P[]) draw(s, [at(x, y), at(x - 6, y + 14), at(x + 2, y + 10), at(x + 8, y + 18)], 0.8);
	});
	const valley: P[] = [at(0, fall - 18), at(400, fall - 18), at(400, fall + 6), at(0, fall + 6)];
	accent(s, PINE, valley, () => {
		for (let x = 6; x < 400; x += 11) draw(s, [at(x - 3, fall - 8 + (x % 3)), at(x, fall - 16 + (x % 4)), at(x + 3, fall - 8 + (x % 3))], 0.6);
	});
	for (const [x, y] of [[150, fall - 2], [168, fall], [186, fall - 3], [214, fall - 1], [236, fall - 2]] as P[]) {
		const house: P[] = [at(x - 4, y + 4), at(x - 4, y), at(x, y - 3.5), at(x + 4, y), at(x + 4, y + 4)];
		accent(s, '#fbf6ea', house, () => loop(s, house, 0.8));
	}
	const slope: P[] = [at(0, 260), at(0, fall + 4), at(400, fall + 4), at(400, 260)];
	accent(s, SNOW, slope, () => draw(s, [at(0, fall + 4), at(400, fall + 4)], 1.5));
	// Everything on the snow is drawn in dark ink, in both themes.
	marks.push(onAccent(s, () => {
		for (let i = 0; i < 6; i++) {
			const t = (i + 0.5) / 6;
			for (const side of [-1, 1]) {
				const x = 200 + side * (24 + 116 * t * t);
				const y = fall + 6 + (254 - fall) * t * t;
				const h = 6 + 22 * t * t;
				draw(s, [at(x, y), at(x, y - h)], 0.8 + 1.2 * t);
				const top = [at(x - 1.2 - t, y - h), at(x + 1.2 + t, y - h), at(x + 1.2 + t, y - h * 0.55), at(x - 1.2 - t, y - h * 0.55)];
				accent(s, colour, top, () => loop(s, top, 0.6 + t));
			}
		}
		draw(s, [at(60, 260), at(176, fall + 6)], 0.5);
		draw(s, [at(340, 260), at(224, fall + 6)], 0.5);
		for (const [x, y, h] of [[24, 250, 110], [74, fall + 60, 56], [112, fall + 30, 32], [376, 252, 116], [326, fall + 62, 58], [290, fall + 30, 30]] as const) pine(s, x0 + x, Math.min(258, y), h);
		extra(s, x0);
		// The ski tips at the bottom: you are standing at the top.
		for (const side of [-1, 1]) {
			const tip: P[] = [at(200 + side * 22 - 9, 262), at(200 + side * 18 - 7, 228), at(200 + side * 18, 218), at(200 + side * 18 + 7, 228), at(200 + side * 22 + 9, 262)];
			accent(s, PINK, tip, () => {
				loop(s, tip, 1.5);
				draw(s, [at(200 + side * 20, 232), at(200 + side * 21, 258)], 0.7);
			});
		}
	}));
	return finish(s, '0 0 400 260', [box(0, 0, 400, 260)], takeMarks());
}

// Fog over a run while its report has not come in.
function fog(): string {
	const s = sheet(8501);
	draw(s, [[-10, 260], [140, 112], [260, 112], [410, 260]], 1);
	for (const [y, rx, ry] of [[70, 230, 40], [130, 260, 46], [190, 240, 44], [240, 250, 40]] as const) {
		const bank = Array.from({ length: 28 }, (_, i): P => {
			const a = (i / 28) * Math.PI * 2;
			return [200 + Math.cos(a) * rx * (1 + 0.08 * Math.sin(a * 5)), y + Math.sin(a) * ry * (1 + 0.1 * Math.cos(a * 4))];
		});
		accent(s, '#eef1f2', bank, () => draw(s, bank.slice(14, 26), 0.7));
	}
	return finish(s, '0 0 400 260', [box(0, 0, 400, 260)], takeMarks());
}

// The snow report board: planks on two posts with a roof.
function board(): string {
	const s = sheet(8601);
	marks.push(onAccent(s, () => {
		draw(s, [[24, 140], [24, 168]], 1.5);
		draw(s, [[106, 140], [106, 168]], 1.5);
	}));
	const roof: P[] = [[4, 18], [65, 2], [126, 18]];
	accent(s, RED, roof, () => loop(s, roof, 1.3));
	const planks: P[] = [[10, 18], [120, 18], [120, 142], [10, 142]];
	accent(s, WOOD, planks, () => {
		loop(s, planks, 1.5);
		const paper: P[] = [[18, 26], [112, 26], [112, 136], [18, 136]];
		dab(s, paper, '#fbf6ea');
		loop(s, paper, 1);
		for (const [x, y] of [[22, 30], [108, 30]] as P[]) dot(s, x, y, 1.1);
	});
	return finish(s, '0 0 130 170', [], takeMarks());
}

// The lift ticket on its lanyard, and the back-to-map arrow sign.
function ticket(): string {
	const s = sheet(8701);
	draw(s, [[18, 0], [24, 10]], 1);
	draw(s, [[30, 0], [26, 10]], 1);
	const card: P[] = [[4, 12], [176, 12], [176, 56], [4, 56]];
	accent(s, '#bfe3d0', card, () => {
		loop(s, card, 1.4);
		loop(s, ellipse(25, 18, 3, 2, 10), 0.9);
		draw(s, [[10, 26], [170, 26]], 0.5);
	});
	return finish(s, '0 0 180 58', [], takeMarks());
}

function arrowSign(): string {
	const s = sheet(8751);
	marks.push(onAccent(s, () => draw(s, [[56, 28], [56, 40]], 1.5)));
	const board: P[] = [[14, 3], [108, 3], [108, 28], [14, 28], [2, 15.5]];
	accent(s, WOOD, board, () => {
		loop(s, board, 1.4);
		dot(s, 100, 15, 0.9);
	});
	return finish(s, '0 0 112 42', [], takeMarks());
}

write('links-early2-trail-map', hub());
write('links-early2-trail-signs', signs());
write('links-early2-trail-plate', plate());
write('links-early2-trail-school', school());
write('links-early2-trail-fog', fog());
write('links-early2-trail-board', board());
write('links-early2-trail-ticket', ticket());
write('links-early2-trail-back', arrowSign());

write('links-early2-trail-view-0', view(8401, GREEN, 104, (s, x0) => {
	for (let i = 0; i < 5; i++) {
		const y = 140 + i * 22;
		draw(s, [[x0 + 186 - i * 6, y], [x0 + 200, y + 16], [x0 + 214 + i * 6, y]], 0.6);
	}
}));
write('links-early2-trail-view-1', view(8431, BLUE, 112, (s, x0) => {
	for (const dx of [-6, 6]) draw(s, [[x0 + 200 + dx * 0.4, 122], [x0 + 190 + dx, 170], [x0 + 214 + dx * 1.6, 214], [x0 + 196 + dx * 2.2, 258]], 0.6);
}));
write('links-early2-trail-view-2', view(8461, RED, 124, (s, x0) => {
	draw(s, [[x0 + 160, 200], [x0 + 196, 186]], 1.4);
	const glove: P[] = [[x0 + 232, 176], [x0 + 246, 172], [x0 + 250, 182], [x0 + 240, 188], [x0 + 230, 184]];
	accent(s, YELLOW, glove, () => loop(s, glove, 1.1));
	const hat = [...arc(x0 + 182, 150, 8, 7, 180, 360, 10), [x0 + 190, 150] as P];
	accent(s, PINK, hat, () => {
		loop(s, hat, 1.1);
		dot(s, x0 + 182, 142, 1.6);
	});
	draw(s, [[x0 + 214, 140], [x0 + 228, 150]], 1.2);
}));
write('links-early2-trail-view-3', view(8491, INK_DARK, 150, (s, x0) => {
	for (const [x, y, r] of [[176, 176, 10], [214, 170, 9], [194, 196, 12], [232, 200, 13], [160, 214, 14], [206, 226, 15], [250, 232, 14]] as const) {
		draw(s, arc(x0 + x, y, r, r * 0.45, 190, 350, 10), 1);
		shade(s, [...arc(x0 + x, y, r, r * 0.45, 270, 350, 6), [x0 + x + r * 0.6, y + 2], [x0 + x, y + 2]], -0.9, 1.6);
	}
}));
// The ski school meeting point: a carved bear, the school's flag and four small skiers in a line.
write('links-early2-trail-view-4', view(8521, YELLOW, 104, (s, x0) => {
	const bear: P[] = [[x0 + 120, 210], [x0 + 118, 178], [x0 + 124, 160], [x0 + 118, 150], [x0 + 124, 140], [x0 + 136, 138], [x0 + 146, 142], [x0 + 150, 152], [x0 + 144, 162], [x0 + 150, 180], [x0 + 148, 210]];
	accent(s, WOOD, bear, () => {
		loop(s, bear, 1.5);
		dot(s, x0 + 130, 148, 1.2);
		dot(s, x0 + 140, 148, 1.2);
		loop(s, ellipse(x0 + 135, 154, 4, 3, 10), 0.9);
		for (const ex of [124, 146]) loop(s, ellipse(x0 + ex, 140, 3.5, 3.5, 10), 0.9);
		draw(s, [[x0 + 126, 176], [x0 + 142, 176]], 0.6);
	});
	draw(s, [[x0 + 250, 214], [x0 + 250, 136]], 1.4);
	const flag: P[] = [[x0 + 250, 136], [x0 + 286, 142], [x0 + 250, 152]];
	accent(s, RED, flag, () => loop(s, flag, 1.2));
	for (let i = 0; i < 4; i++) {
		const [x, y, k] = [x0 + 178 + i * 22, 172 + i * 12, 0.8 + i * 0.12];
		const helmet = ellipse(x, y - 14 * k, 4.5 * k, 4.2 * k, 12);
		accent(s, [PINK, BLUE, GREEN, YELLOW][i], helmet, () => loop(s, helmet, 1));
		const body: P[] = [[x - 4 * k, y - 9 * k], [x + 4 * k, y - 9 * k], [x + 5 * k, y + 2 * k], [x - 5 * k, y + 2 * k]];
		accent(s, [BLUE, YELLOW, PINK, GREEN][i], body, () => loop(s, body, 1));
		draw(s, [[x - 3 * k, y + 2 * k], [x - 3 * k, y + 8 * k]], 1);
		draw(s, [[x + 3 * k, y + 2 * k], [x + 3 * k, y + 8 * k]], 1);
		draw(s, [[x - 10 * k, y + 9 * k], [x + 10 * k, y + 8 * k]], 1.1);
	}
}));

