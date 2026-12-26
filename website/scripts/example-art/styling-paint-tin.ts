// The paint tin for the Styling "send a number to your CSS" take: a workbench, an open tin, two droppers on a rack and a stack of fresh tins.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, box, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 300. The bench top runs from y 236 to 256; the open tin stands at x 20 to 150 and the fresh tins at x 160 to 236.
const TOP = 236;
const FRONT = 256;

function bench(): string {
	const s = sheet(8101);
	const marks: string[] = [];
	const board = roundRect(8, 8, 232, 226, 4);

	// The pegboard on the wall, its holes, and a hammer and a brush hanging on it.
	loop(s, board, 1.4);
	for (let y = 20; y < 222; y += 14)
		for (let x = 20; x < 228; x += 14) {
			const rack = x > 18 && x < 146 && y > 62 && y < 86;
			const tools = x > 160 && y < 82;
			if (!rack && !tools) dot(s, x, y, 0.9);
		}
	draw(s, [[184, 14], [184, 24]], 1);
	const head: P[] = [[168, 24], [198, 24], [198, 33], [168, 33]];
	const shaft: P[] = [[180, 33], [187, 33], [187, 78], [180, 78]];
	loop(s, shaft, 1.3);
	shade(s, shaft, -0.9, 2.2);
	loop(s, head, 1.5);
	shade(s, head, 0.4, 1.8);
	draw(s, [[168, 28], [163, 31]], 1.2);
	draw(s, [[216, 12], [216, 22]], 1);
	const handle: P[] = [[213, 22], [219, 22], [220, 52], [212, 52]];
	loop(s, handle, 1.4);
	shade(s, handle, -0.9, 2.2);
	const bristles: P[] = [[209, 52], [223, 52], [225, 74], [207, 74]];
	dab(s, [[207, 65], [225, 65], [225, 74], [207, 74]], YELLOW);
	marks.push(onAccent(s, () => draw(s, [[207, 65], [225, 65]], 0.8)));
	loop(s, bristles, 1.4);
	for (const x of [212, 216, 220]) draw(s, [[x, 55], [x, 62]], 0.6);

	// The dropper rack, hooked on the pegboard, with a clip for each dropper over the tin.
	for (const x of [28, 136]) draw(s, [[x, 64], [x, 58], [x + 4, 58]], 1.2);
	const bar: P[] = [[22, 64], [142, 64], [142, 71], [22, 71]];
	loop(s, bar, 1.5);
	shade(s, bar, -0.3, 2.2);
	for (const x of [60, 110]) loop(s, roundRect(x - 10, 69, x + 10, 80, 2), 1.3);

	// The bench: its top, the front edge and the grain, and the legs.
	draw(s, [[0, TOP], [240, TOP + 0.5]], 1.6);
	draw(s, [[0, FRONT], [240, FRONT]], 1.8);
	draw(s, [[0, FRONT + 8], [240, FRONT + 8.5]], 1);
	shade(s, box(0, FRONT + 1, 240, FRONT + 8), -0.3, 2.4);
	for (const [x0, x1, y] of [[4, 40, 242], [150, 236, 250], [60, 130, 253]] as const) draw(s, [[x0, y], [x1, y + 0.4]], 0.6);
	for (const x of [12, 218]) {
		const leg = box(x, FRONT + 9, x + 10, 300);
		loop(s, leg, 1.3);
		shade(s, leg, -0.9, 2.6);
	}

	// Old yellow splashes on the bench, from earlier tins.
	for (const blob of [ellipse(10, 247, 6, 1.6, 14), ellipse(154, 251, 4, 1.3, 12), ellipse(140, 254, 3, 1, 10)]) dab(s, blob, YELLOW);

	return finish(s, '0 0 240 300', [board], marks.join(''));
}

// The open tin, 100 x 84: the rim, a hole where the paint shows, and the label band.
function tin(): string {
	const s = sheet(8201);
	const body: P[] = [...arc(50, 12, 46, 11, 180, 360, 24), [96, 72], ...arc(50, 72, 46, 11, 0, 180, 24), [4, 12]];
	const hole = ellipse(50, 13, 41, 8.6, 32);
	const label: P[] = [...arc(50, 30, 46, 9, 0, 180, 20).reverse(), ...arc(50, 60, 46, 9, 0, 180, 20)];
	dab(s, label, YELLOW);
	const ink = onAccent(s, () => {
		draw(s, arc(50, 30, 46, 9, 0, 180, 20), 1);
		draw(s, arc(50, 60, 46, 9, 0, 180, 20), 1);
	});
	loop(s, body, 1.6);
	loop(s, ellipse(50, 12, 46, 11, 36), 1.4);
	loop(s, hole, 1.1);
	draw(s, arc(50, 14, 43.5, 9.8, 15, 165, 18), 0.6);
	shade(s, [[80, 70], [92, 66], [95, 30], [86, 26]], -0.9, 2.2);
	shade(s, [[78, 78], [92, 74], [94, 70], [80, 74]], -0.9, 1.8);
	for (const side of [-1, 1]) loop(s, ellipse(50 + side * 44, 22, 2.6, 3.4, 10), 1);
	draw(s, arc(50, 22, 44, 50, 18, 162, 24), 1);
	return finish(s, '0 0 100 84', [body, hole], ink);
}

// Two droppers, 40 x 80 a frame: blue in the first column, white in the second; the bulb squeezed in the second row.
function droppers(): string {
	const s = sheet(8301);
	const marks: string[] = [];
	const paper: P[][] = [];
	for (const [col, bulb, liquid] of [[0, BLUE, '#4d74d6'], [1, '#e8e2d2', '#fbf8f0']] as const)
		for (const row of [0, 1]) {
			const x = col * 40 + 20;
			const y = row * 80;
			const squeezed = row === 1;
			const rubber = squeezed ? ellipse(x, y + 19, 13, 9.5, 24) : ellipse(x, y + 15, 10, 13.5, 24);
			const tube: P[] = [[x - 5, y + 36], [x + 5, y + 36], [x + 5, y + 64], [x + 1.6, y + 77], [x - 1.6, y + 77], [x - 5, y + 64]];
			const fluid: P[] = [[x - 4, y + 50], [x + 4, y + 50], [x + 4, y + 64], [x + 1.2, y + 75], [x - 1.2, y + 75], [x - 4, y + 64]];
			paper.push(tube);
			dab(s, rubber, bulb);
			dab(s, fluid, liquid);
			marks.push(onAccent(s, () => {
				loop(s, rubber, 1.4);
				draw(s, arc(x - 3, y + (squeezed ? 16 : 10), 4, 4, 190, 260, 5), 0.8);
				loop(s, roundRect(x - 7, y + 28, x + 7, y + 36, 1.5), 1.3);
				draw(s, [[x - 4, y + 50], [x + 4, y + 50]], 0.8);
				if (squeezed) for (const side of [-1, 1]) draw(s, [[x + side * 16, y + 15], [x + side * 19, y + 19]], 0.9);
			}));
			loop(s, tube, 1.3);
			draw(s, [[x - 2.5, y + 40], [x - 2.5, y + 47]], 0.6);
		}
	return finish(s, '0 0 80 160', paper, marks.join(''));
}

// A stack of two fresh tins, lids on, 50 x 96.
function spares(): string {
	const s = sheet(8401);
	const marks: string[] = [];
	const paper: P[][] = [];
	for (const [y, x] of [[52, 25], [8, 26.5]] as const) {
		const body: P[] = [...arc(x, y + 6, 22, 5.5, 180, 360, 20), [x + 22, y + 36], ...arc(x, y + 36, 22, 5.5, 0, 180, 20), [x - 22, y + 6]];
		paper.push(body);
		const label: P[] = [...arc(x, y + 15, 22, 5, 0, 180, 16).reverse(), ...arc(x, y + 30, 22, 5, 0, 180, 16)];
		dab(s, label, YELLOW);
		marks.push(onAccent(s, () => {
			draw(s, arc(x, y + 15, 22, 5, 0, 180, 16), 0.9);
			draw(s, arc(x, y + 30, 22, 5, 0, 180, 16), 0.9);
			loop(s, ellipse(x, y + 24, 3.6, 3.4, 12), 0.9);
			for (let i = 0; i < 8; i++) {
				const a = (i / 8) * Math.PI * 2;
				draw(s, [[x + Math.cos(a) * 5.4, y + 24 + Math.sin(a) * 5], [x + Math.cos(a) * 7.6, y + 24 + Math.sin(a) * 7]], 0.7);
			}
		}));
		loop(s, body, 1.5);
		loop(s, ellipse(x, y + 6, 22, 5.5, 28), 1.3);
		draw(s, arc(x, y + 6, 18, 4, 20, 160, 12), 0.6);
		shade(s, [[x + 12, y + 38], [x + 20, y + 36], [x + 21, y + 14], [x + 14, y + 14]], -0.9, 2);
	}
	return finish(s, '0 0 50 96', paper, marks.join(''));
}

write('st-tin-bench', bench());
write('st-tin-can', tin());
write('st-tin-droppers', droppers());
write('st-tin-spares', spares());
