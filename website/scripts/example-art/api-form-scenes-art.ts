// The API routes "a form can post straight to an endpoint" round, takes 2 to 4: a bounty board in a desert town, a graffiti wall in an alley, a wish tree.
// Run from website/: node --experimental-strip-types scripts/example-art/api-form-scenes-art.ts
import { PINK, YELLOW, arc, box, dab, dot, draw, ellipse, finish, loop, part, roundRect, sheet } from './pages-run-kit.ts';
import type { P } from './pages-run-kit.ts';
import { shade, write } from './kit.ts';

const WOOD = '#d8a76f';
const DARK_WOOD = '#b98d5c';
const SAND = '#ecd3a0';
const BRICK = '#d98f7a';
const PAPER = '#f3ecdd';

/** The desert town, 200 x 130: a bounty board on two posts (x 70..196, y 8..100), a writing table (x 4..64, y 84..98), sand from y 112. */
function town(): string {
	const s = sheet(9101);
	let marks = '';
	draw(s, [[0, 112], [200, 112]], 1.2);
	marks += part(s, () => {
		dab(s, box(0, 112, 200, 130), SAND);
		for (let i = 0; i < 14; i++) dot(s, 6 + i * 14, 118 + (i % 3) * 3, 0.5);
		for (const x of [78, 186]) {
			dab(s, box(x, 90, x + 6, 114), DARK_WOOD);
			loop(s, box(x, 90, x + 6, 114), 1);
		}
		const board = box(70, 8, 196, 96);
		dab(s, board, WOOD);
		loop(s, board, 1.8);
		for (const y of [30, 52, 74]) draw(s, [[71, y], [195, y]], 0.5);
		const roof: P[] = [[64, 9], [133, 0], [202, 9]];
		draw(s, roof, 1.6);
		const table = box(4, 84, 64, 90);
		dab(s, table, DARK_WOOD);
		loop(s, table, 1.2);
		for (const x of [8, 56]) loop(s, box(x, 90, x + 4, 112), 0.9);
		dab(s, ellipse(164, 118, 8, 2, 12), '#d7bb86');
	});
	dab(s, ellipse(40, 20, 9, 9, 20), YELLOW);
	loop(s, ellipse(40, 20, 9, 9, 24), 1);
	return finish(s, '0 0 200 130', [], marks);
}

/** A wanted poster, 34 x 42, with its header band and a nail at the top. */
function poster(): string {
	const s = sheet(9111);
	const sheetShape: P[] = [[1, 2], [33, 1], [33.5, 41], [1.5, 41.5]];
	const marks = part(s, () => {
		dab(s, sheetShape, PAPER);
		loop(s, sheetShape, 1);
		draw(s, [[4, 11], [30, 10.6]], 0.6);
		draw(s, [[4, 33], [30, 32.6]], 0.6);
		dot(s, 17, 3.2, 1.1);
		loop(s, roundRect(9, 13, 25, 30, 6), 0.7);
		draw(s, arc(17, 20, 3, 3, 0, 360, 10), 0.6);
		draw(s, arc(17, 30, 6, 4, 200, 340, 8), 0.6);
	});
	return finish(s, '0 0 34 42', [], marks);
}

/** A hammer, 30 x 14, head to the right. */
function hammer(): string {
	const s = sheet(9121);
	const marks = part(s, () => {
		const handle = box(1, 6, 22, 9);
		dab(s, handle, WOOD);
		loop(s, handle, 0.9);
		const head = box(21, 1, 29, 13);
		dab(s, head, '#b8c2c9');
		loop(s, head, 1.1);
	});
	return finish(s, '0 0 30 14', [], marks);
}

/** An alley, 200 x 130: a brick wall from y 6 to 104 with room for tags, a pavement, a drainpipe on the right. */
function alley(): string {
	const s = sheet(9131);
	let marks = '';
	marks += part(s, () => {
		dab(s, box(0, 6, 188, 104), BRICK);
		loop(s, box(0, 6, 188, 104), 1.4);
		for (let y = 13; y < 104; y += 7) {
			const shift = (y / 7) % 2 ? 0 : 6;
			for (let x = 2 + shift; x < 186; x += 12) draw(s, [[x, y], [x + 10, y]], 0.3);
		}
		const pipe = box(190, 0, 196, 112);
		dab(s, pipe, '#b8c2c9');
		loop(s, pipe, 1);
		for (const y of [30, 70]) loop(s, box(188, y, 198, y + 4), 0.8);
	});
	draw(s, [[0, 112], [200, 112]], 1.2);
	shade(s, box(0, 104, 200, 112), -0.9, 3);
	return finish(s, '0 0 200 130', [], marks);
}

/** A spray can, 20 x 40, nozzle at the top. */
function can(): string {
	const s = sheet(9141);
	const marks = part(s, () => {
		const body = roundRect(3, 9, 17, 39, 3);
		dab(s, body, PINK);
		loop(s, body, 1.2);
		const shoulder: P[] = [[3, 11], [6, 6], [14, 6], [17, 11]];
		dab(s, shoulder, '#d9d9d9');
		loop(s, shoulder, 0.9);
		dab(s, box(8, 1, 12, 6), '#f3ecdd');
		loop(s, box(8, 1, 12, 6), 0.9);
		draw(s, [[4, 20], [16, 20]], 0.6);
		draw(s, [[4, 30], [16, 30]], 0.6);
	});
	return finish(s, '0 0 20 40', [], marks);
}

/** A sketchbook page, 60 x 30, for writing the tag. */
function pad(): string {
	const s = sheet(9151);
	const page: P[] = [[2, 3], [58, 2], [58, 28], [3, 28.5]];
	loop(s, page, 1.1);
	for (let x = 6; x < 56; x += 7) loop(s, ellipse(x, 2.4, 1.2, 1.8, 8), 0.5);
	return finish(s, '0 0 60 30', [page]).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

/** The wish tree, 200 x 130: a trunk, five branches ending at known points, a lantern, a bench with paper and pen at x 6..62. */
function tree(): string {
	const s = sheet(9161);
	let marks = '';
	draw(s, [[0, 118], [200, 118]], 1.2);
	shade(s, box(0, 118, 200, 126), -0.9, 4);
	const trunk: P[] = [[112, 118], [116, 80], [114, 50], [122, 50], [124, 80], [130, 118]];
	marks += part(s, () => {
		dab(s, trunk, DARK_WOOD);
		loop(s, trunk, 1.6);
		for (const [a, b] of [[[118, 60], [70, 34]], [[120, 58], [176, 30]], [[118, 72], [76, 62]], [[121, 70], [178, 60]], [[119, 52], [118, 12]]] as const) {
			draw(s, [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 4], b], 2.2);
		}
		for (const [x, y] of [[70, 30], [96, 22], [150, 20], [176, 26], [118, 10], [84, 56], [168, 54]] as const) {
			const leaf = ellipse(x, y, 12, 7, 16);
			dab(s, leaf, '#a9c99a');
			loop(s, leaf, 0.7);
		}
		const bench = box(6, 98, 62, 103);
		dab(s, bench, WOOD);
		loop(s, bench, 1.1);
		for (const x of [10, 56]) loop(s, box(x, 103, x + 3, 118), 0.8);
		dab(s, ellipse(186, 84, 5, 7, 14), YELLOW);
		loop(s, ellipse(186, 84, 5, 7, 16), 0.9);
		draw(s, [[186, 77], [186, 61]], 0.5);
	});
	return finish(s, '0 0 200 130', [], marks);
}

/** A paper strip, 12 x 34, with its string loop at the top. */
function strip(): string {
	const s = sheet(9171);
	const paper: P[] = [[1.5, 5], [10.5, 4.5], [11, 33], [2, 33.5]];
	const marks = part(s, () => {
		dab(s, paper, PAPER);
		loop(s, paper, 0.8);
		draw(s, [[6, 5], [6, 0.5]], 0.6);
		loop(s, ellipse(6, 1.5, 1.6, 1.2, 8), 0.5);
	});
	return finish(s, '0 0 12 34', [], marks).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

write('api-form-town', town());
write('api-form-poster', poster());
write('api-form-hammer', hammer());
write('api-form-alley', alley());
write('api-form-spray', can());
write('api-form-pad', pad());
write('api-form-tree', tree());
write('api-form-strip', strip());
