// The owl for the Events "events from anywhere on the page" section: a tall night with a tree and its branch, the owl, the pupils the page moves, and its shut eyes.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { GREEN, box, finish, onAccent } from './computed-chain-kit.ts';

// The night is 240 x 320 with the branch's top at y 214. The owl is drawn in its own 70 x 96 box from (86, 40); its eyes sit at (106, 74) and (134, 74), in the 56 x 28 box from (92, 60).
const FEATHER = '#e2c29b';
const BELLY = '#f3e3c8';
const EYES: P[] = [[106, 74], [134, 74]];
const GROUND = 300;

function night(): string {
	const s = sheet(7111);

	const moon: P[] = [...arc(44, 44, 18, 18, 60, 300, 18), ...arc(53, 41, 14, 17, 255, 115, 14)];
	dab(s, moon, YELLOW);
	const moonInk = onAccent(s, () => loop(s, moon, 1.4));
	const stars: P[] = [[96, 18], [150, 40], [188, 14], [22, 108], [72, 92], [128, 104], [176, 74], [36, 160], [106, 150], [12, 222], [30, 268], [100, 262]];
	for (const [x, y] of stars) {
		draw(s, [[x - 3, y], [x + 3, y]], 0.9);
		draw(s, [[x, y - 3], [x, y + 3]], 0.9);
	}

	// The tree on the right: a trunk to the ground, bark, and the branch it holds out.
	const trunk: P[] = [[204, 0], [236, 0], [238, GROUND], [196, GROUND + 1], [200, 240], [202, 120]];
	loop(s, trunk, 2);
	for (const [y0, y1, x] of [[20, 60, 214], [90, 140, 226], [170, 205, 212], [250, 290, 222]] as const) draw(s, [[x, y0], [x + 2, (y0 + y1) / 2], [x - 1, y1]], 0.8);
	shade(s, [[224, 0], [236, 0], [238, GROUND], [222, GROUND]], -0.9, 2);
	draw(s, [[196, GROUND + 1], [186, GROUND + 4]], 1.2);
	draw(s, [[238, GROUND], [240, GROUND + 3]], 1.2);

	const branch: P[] = [[52, 215], [110, 214], [160, 212], [203, 208], [202, 230], [160, 230], [110, 233], [54, 232]];
	loop(s, branch, 1.9);
	loop(s, ellipse(53, 223.5, 3.5, 8, 12), 1.1);
	for (const [x0, x1, y] of [[64, 92, 222], [140, 176, 221]] as const) draw(s, [[x0, y], [(x0 + x1) / 2, y + 1.2], [x1, y - 0.5]], 0.7);
	shade(s, [[54, 226], [202, 222], [202, 230], [54, 232]], -0.9, 2);
	draw(s, [[176, 212], [170, 196], [164, 186]], 1.3);
	const leaves = [
		[[170, 196], [160, 192], [152, 182], [164, 184], [170, 196]],
		[[164, 186], [162, 174], [168, 164], [172, 176], [164, 186]],
		[[167, 191], [178, 188], [186, 180], [174, 182], [167, 191]],
	] as P[][];
	for (const leaf of leaves) dab(s, leaf, GREEN);
	const leafInk = onAccent(s, () => {
		for (const leaf of leaves) loop(s, leaf, 1);
	});

	// The ground under the tree, and grass.
	draw(s, [[0, GROUND], [196, GROUND + 0.5]], 1.6);
	shade(s, box(0, GROUND + 1.5, 240, 320), 0.6, 4);
	for (const x of [16, 58, 104, 150, 182]) for (const [dx, dy] of [[-2, -6], [0, -8], [2.5, -5]]) draw(s, [[x, GROUND], [x + dx, GROUND + dy]], 0.9);

	return finish(s, '0 0 240 320', [trunk, branch], moonInk + leafInk);
}

// The owl: tufted body, wings, the pale face round the eyes, the beak and its feet.
function owl(): string {
	const s = sheet(7121);
	const body: P[] = [[120, 58], [106, 55], [96, 46], [92, 62], [88, 80], [88, 104], [94, 121], [106, 131], [134, 131], [146, 121], [152, 104], [152, 80], [148, 62], [144, 46], [134, 55]];
	const belly: P[] = [[104, 96], [120, 90], [136, 96], [140, 112], [132, 126], [108, 126], [100, 112]];
	const face = EYES.map(([x, y]) => ellipse(x, y, 15, 15, 24));
	const irises = EYES.map(([x, y]) => ellipse(x, y, 10, 10, 22));
	dab(s, body, FEATHER);
	dab(s, belly, BELLY);
	for (const disc of face) dab(s, disc, BELLY);
	for (const iris of irises) dab(s, iris, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, body, 1.9);
		draw(s, [[92, 82], [86, 100], [92, 118], [102, 124]], 1.3);
		draw(s, [[148, 82], [154, 100], [148, 118], [138, 124]], 1.3);
		shade(s, [[90, 86], [96, 112], [102, 122], [92, 116], [88, 100]], -0.9, 1.8);
		shade(s, [[150, 86], [144, 112], [138, 122], [148, 116], [152, 100]], 0.9, 1.8);
		for (const disc of face) loop(s, disc, 1.2);
		for (const iris of irises) loop(s, iris, 1.3);
		draw(s, [[120, 82], [116, 88], [120, 95], [124, 88], [120, 82]], 1.3);
		for (const [x, y] of [[110, 104], [120, 108], [130, 104], [114, 116], [126, 116]] as P[]) draw(s, [[x - 3, y - 2], [x, y + 1], [x + 3, y - 2]], 0.9);
		for (const x of [108, 132]) for (const dx of [-4, 0, 4]) draw(s, [[x + dx * 0.4, 128], [x + dx, 134]], 1.4);
	});
	return finish(s, '86 40 70 96', [body], marks).replaceAll('opacity=".85"', 'opacity="1"');
}

// The pupils, moved as one by the page.
function pupils(): string {
	const s = sheet(7201);
	const marks = onAccent(s, () => {
		for (const x of [14, 42]) {
			dot(s, x, 14, 4.6);
			dot(s, x, 14, 3.4);
		}
	});
	return finish(s, '0 0 56 28', [], marks);
}

// Shut eyes: the irises covered, a sleepy curve on each.
function lids(): string {
	const s = sheet(7301);
	const covers = [14, 42].map((x) => ellipse(x, 14, 12.8, 12.8, 22));
	for (const cover of covers) dab(s, cover, BELLY);
	const marks = onAccent(s, () => {
		for (const x of [14, 42]) draw(s, arc(x, 12, 8, 6, 20, 160, 10), 1.5);
	});
	return finish(s, '0 0 56 28', [], marks).replaceAll('opacity=".85"', 'opacity="1"');
}

// The snore, drawn above its head.
function snore(): string {
	const s = sheet(7401);
	for (const [x, y, size] of [[4, 26, 7], [16, 16, 9], [30, 4, 11]] as const) draw(s, [[x, y], [x + size, y], [x, y + size], [x + size, y + size]], 1.2);
	return svg(s, '0 0 44 38');
}

write('events-anywhere-owl-night', night());
write('events-anywhere-owl-body', owl());
write('events-anywhere-owl-pupils', pupils());
write('events-anywhere-owl-lids', lids());
write('events-anywhere-owl-snore', snore());
