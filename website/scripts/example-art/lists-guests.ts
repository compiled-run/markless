// The dinner-party guest list for the Lists page: a clipboard with its sheet, the metal clip, the grip a guest is dragged by, the pencil rule under each guest, the box for allergies and a plate by the title.
import { arc, dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent } from './computed-chain-kit.ts';

const KRAFT = '#d9b98c';
const STEEL = '#d8d6d0';

// The board, 300 x 400, stretched to the list: kraft with a thick edge, and the sheet clipped to it.
function board(): string {
	const s = sheet(7401);
	const edge = roundRect(8, 8, 292, 392, 16);
	dab(s, edge, KRAFT);
	const sheetEdge: P[] = [[28, 40], [272, 38], [274, 382], [26, 384]];
	const marks = onAccent(s, () => {
		loop(s, edge, 1.8);
		draw(s, arc(150, 392, 140, 4, 10, 170, 20), 1.4);
		shade(s, [[284, 30], [292, 34], [292, 380], [284, 384]], -0.9, 2.4);
		shade(s, [[274, 384], [280, 388], [30, 392], [26, 386]], 0.2, 2.6);
		shade(s, [[274, 44], [282, 50], [282, 390], [274, 384]], -0.9, 2);
	});
	const page = sheet(7411);
	loop(page, sheetEdge, 1.4);
	const paper = `<path class="p" d="${pathOf(sheetEdge, true)}"/><path class="i" d="${page.ink}"/>`;
	return finish(s, '0 0 300 400', [], marks + paper).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

// The metal clip that holds the sheet, 120 x 56.
function clip(): string {
	const s = sheet(7421);
	const plate: P[] = [[14, 52], [22, 18], [40, 10], [80, 10], [98, 18], [106, 52]];
	dab(s, plate, STEEL);
	const marks = onAccent(s, () => {
		loop(s, plate, 1.6);
		loop(s, roundRect(46, 18, 74, 30, 6), 1.1);
		draw(s, [[18, 40], [102, 40]], 0.8);
		shade(s, [[82, 14], [96, 20], [104, 50], [86, 50]], -0.9, 2);
		dot(s, 30, 46, 1.6);
		dot(s, 90, 46, 1.6);
	});
	return finish(s, '0 0 120 56', [], marks);
}

// Two columns of three dots, the handle a guest is dragged by.
function grip(): string {
	const s = sheet(7441);
	for (const x of [15, 25]) for (const y of [11, 20, 29]) dot(s, x, y, 2.4);
	return svg(s, '0 0 40 40');
}

// A pencil line under each guest, stretched to the row.
function rule(): string {
	const s = sheet(7451);
	draw(s, Array.from({ length: 25 }, (_, i): P => [i * 10, 3 + Math.sin(i * 1.9) * 0.6]), 0.9);
	return svg(s, '0 0 240 6').replace('<svg ', '<svg preserveAspectRatio="none" ');
}

// The box a note is written in, stretched to the input.
function field(): string {
	const s = sheet(7461);
	loop(s, roundRect(3, 3, 197, 37, 8), 1.2);
	return svg(s, '0 0 200 40').replace('<svg ', '<svg preserveAspectRatio="none" ');
}

// A plate with a fork and a knife, by the title.
function plate(): string {
	const s = sheet(7471);
	const rim = ellipse(40, 24, 17, 17, 36);
	dab(s, ellipse(40, 24, 10, 10, 24), '#f2c46b');
	loop(s, rim, 1.4);
	loop(s, ellipse(40, 24, 10.5, 10.5, 28), 0.8);
	shade(s, arc(40, 24, 17, 17, -30, 90, 10).concat(arc(40, 24, 11, 11, 90, -30, 10)), -0.9, 2);
	draw(s, [[12, 8], [12, 40]], 1.3);
	for (const x of [9, 12, 15]) draw(s, [[x, 7], [x, 15]], 0.8);
	draw(s, arc(12, 15, 3, 3, 0, 180, 6), 0.9);
	const blade = box(66, 8, 70, 24);
	loop(s, [[66, 24], [66, 10], [68, 7], [70, 10], [70, 24]], 1);
	draw(s, [[68, 24], [68, 41]], 1.4);
	return finish(s, '0 0 80 48', [blade]);
}

write('ls-guests-board', board());
write('ls-guests-clip', clip());
write('ls-guests-grip', grip());
write('ls-guests-rule', rule());
write('ls-guests-field', field());
write('ls-guests-plate', plate());
