// The ambience mixer, for the Elements "label" study-stream take: a girl in headphones writing at her desk by a big window at dusk, the ginger cat asleep on the sill, a record player on her shelf, and under the room the stream's little three-fader mixer. The cat, the record and the rain are their own layers so the page can move them.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { finish, onAccent } from './computed-chain-kit.ts';
import { CUPS, HAIR, SCARF, SKIN, SWEATER, box, ellipse, glowAt, hangingPlant, lamp, pottedPlant, roundRect, sillAt, sleepingCat, smooth, windowAt } from './elements-label2-room.ts';

// The drawing is 240 x 236: the room in y 0 to 150, the mixer panel in y 154 to 232. Window x 10 to 120, y 6 to 104; the sill's top at y 104; the cat sits at x 52 on the sill; the record's centre is (184, 28); the desk top runs y 108 to 116.
export const VIEW = '0 0 240 236';
const SILL = 104;
const DESK = 108;
const FRONT = 116;
export const CAT: P = [52, SILL];
export const RECORD: P = [184, 28];
export const FADERS = [40, 120, 200];
const SLOT_TOP = 162;
const SLOT_BOTTOM = 200;

function girl(s: Sheet): { paper: P[][]; marks: string } {
	const face = smooth([[183, 53], [180, 58], [179.5, 61.5], [177, 66], [179.2, 67.6], [178.6, 69.6], [179.6, 71], [180.8, 73.6], [186, 76], [193, 74], [199, 70], [200, 60], [192, 51]], true);
	const hair = smooth([[181.5, 57.5], [184, 52], [192, 49.5], [201, 53], [205, 61], [204, 70], [201, 77], [197, 72], [196, 62], [190, 56], [185, 58]], true);
	const tail = smooth([[203, 63], [209, 64], [213, 70], [211, 76], [206, 71], [203, 68]], true);
	const cup = ellipse(195, 66, 4.6, 6, 16);
	const band = [...arc(192, 63, 15.5, 15.5, 290, 205, 14).reverse()];
	const bandIn = arc(192, 63, 13.5, 13.5, 285, 210, 14).reverse();
	const scarf = smooth([[182, 76], [189, 78.5], [198, 77], [203, 79], [200, 84], [190, 85], [183, 83]], true);
	const scarfTail = smooth([[185, 82], [190, 84], [188, 96], [184, 97], [184, 88]], true);
	const body = smooth([[183, 83], [192, 82], [204, 81], [212, 86], [216, 98], [216, 110], [212, 117], [178, 116], [177, 104], [180, 92]], true);
	const chinArm = smooth([[170, 113], [177, 112], [186, 84], [181, 80], [176, 84]], true);
	const hand = smooth([[176, 76], [182, 75], [186, 79], [184, 84], [178, 84], [175, 80]], true);
	const writeArm = smooth([[204, 88], [210, 98], [205, 108], [168, 111], [167, 105], [196, 102], [200, 92]], true);
	const fingers = smooth([[160, 106], [168, 105], [169, 110], [161, 111]], true);
	dab(s, face, SKIN);
	dab(s, hand, SKIN);
	dab(s, fingers, SKIN);
	dab(s, hair, HAIR);
	dab(s, tail, HAIR);
	dab(s, body, SWEATER);
	dab(s, chinArm, SWEATER);
	dab(s, writeArm, SWEATER);
	dab(s, scarf, SCARF);
	dab(s, scarfTail, SCARF);
	dab(s, cup, CUPS);
	const marks = onAccent(s, () => {
		loop(s, body, 1.4);
		loop(s, writeArm, 1.2);
		loop(s, chinArm, 1.2);
		// The sweater's ribbed cuffs and a fold at the elbow.
		draw(s, [[171, 105.5], [172, 111]], 0.7);
		draw(s, [[174, 105.2], [175, 110.8]], 0.7);
		draw(s, [[176, 81], [183, 84]], 0.7);
		draw(s, [[199, 95], [205, 99]], 0.6);
		shade(s, smooth([[206, 86], [213, 92], [215, 108], [207, 110], [208, 96]], true), -0.9, 1.6);
		loop(s, scarf, 1.2);
		loop(s, scarfTail, 1.1);
		draw(s, [[186, 88], [189, 89]], 0.6);
		draw(s, [[185.5, 92], [188.5, 92.5]], 0.6);
		draw(s, [[191, 78.6], [192, 84.4]], 0.6);
		loop(s, face, 1.2);
		loop(s, hand, 1.1);
		draw(s, [[178, 79], [183, 78.6]], 0.6);
		draw(s, [[177.5, 81.6], [182.5, 81.4]], 0.6);
		loop(s, fingers, 1);
		// The pencil in her writing hand, its tip on the page.
		draw(s, [[156, 112], [166, 100]], 1.1);
		draw(s, [[157.2, 112.6], [167.2, 100.6]], 0.6);
		// Her eye looks down at the page; a rosy cheek.
		draw(s, arc(183.5, 62.5, 2.2, 1.2, 20, 160, 6), 0.9);
		draw(s, [[181.5, 60], [185.6, 59.4]], 0.7);
		draw(s, arc(181, 70.4, 1.4, 0.8, 200, 340, 4), 0.6);
		loop(s, hair, 1.2);
		loop(s, tail, 1.1);
		for (const strand of [[[186, 53], [192, 56], [196, 63]], [[192, 51], [198, 56], [200, 66]], [[205, 66], [210, 71]]] as P[][]) draw(s, smooth(strand), 0.6);
		shade(s, smooth([[197, 54], [204, 60], [203, 72], [199, 74], [198, 63]], true), -0.9, 1.5);
		draw(s, band, 1.8);
		draw(s, bandIn, 0.8);
		loop(s, cup, 1.4);
		loop(s, ellipse(195.4, 66, 2.4, 3.6, 12), 0.7);
		shade(s, ellipse(196.4, 67, 3, 4.6, 12), -0.9, 1.2);
	});
	return { paper: [face, hair, tail, body, chinArm, hand, writeArm, fingers, scarf, scarfTail, cup], marks };
}

function room(): string {
	const s = sheet(13101);
	const paper: P[][] = [];
	let marks = '';
	marks += windowAt(s, 10, 6, 120, SILL);
	paper.push(...sillAt(s, 4, 126, SILL));
	const pot = pottedPlant(s, 157, 40, 0.62);
	const hanging = hangingPlant(s, 133, 20, 1, 0);
	paper.push(...pot.paper, ...hanging.paper);
	marks += pot.marks + hanging.marks;

	// The shelf with the record player and three books.
	draw(s, [[150, 40], [236, 40]], 1.5);
	shade(s, box(152, 41, 234, 44), -0.9, 1.4);
	for (const x of [158, 228]) draw(s, [[x, 41], [x - 2, 47], [x - 6, 47]], 0.9);
	const plinth = box(162, 31, 213, 40);
	loop(s, plinth, 1.3);
	draw(s, [[205, 35.5], [209, 35.5]], 0.6);
	dot(s, 166, 35.5, 0.7);
	for (const [x, lean] of [[217, 0], [222, 0], [228, -3]] as const) {
		const book = [[x, 40], [x + 4.5, 40], [x + 4.5 + lean, 24], [x + lean, 24]] as P[];
		loop(s, book, 1);
		draw(s, [[x + 1, 28], [x + 3.5, 28]], 0.5);
	}
	dab(s, [[222, 40], [226.5, 40], [226.5, 24], [222, 24]], SCARF);
	marks += onAccent(s, () => loop(s, [[222, 40], [226.5, 40], [226.5, 24], [222, 24]], 1));

	// The lamp's pool of light on the desk and the wall.
	s.wash += `<path class="glow" fill="${YELLOW}" opacity=".55" d="${wash(glowAt(128, DESK + 3, 0.95), s.seed++, 1.5, 2.5)}"/>`;
	const light = lamp(s, 128, DESK + 3, 0.95);
	paper.push(...light.paper);
	marks += light.marks;

	// The desk: top, front edge, a drawer, legs, and her notebook open under the lamp.
	draw(s, [[126, DESK], [167, DESK]], 1.2);
	draw(s, [[214, DESK], [240, DESK]], 1.2);
	draw(s, [[0, FRONT], [240, FRONT]], 1.7);
	draw(s, [[0, FRONT + 8], [240, FRONT + 8]], 1.2);
	// A set of drawers on the left, a leg on the right, shadow in between.
	loop(s, box(6, FRONT + 8, 58, 150), 1.3);
	for (const y of [FRONT + 21, FRONT + 34]) draw(s, [[6, y], [58, y]], 1);
	for (const y of [FRONT + 14.5, FRONT + 27.5, FRONT + 40]) draw(s, [[28, y], [36, y]], 1.1);
	loop(s, roundRect(140, FRONT + 1.8, 170, FRONT + 6.2, 1.5), 0.8);
	draw(s, [[152, FRONT + 4], [158, FRONT + 4]], 1);
	loop(s, box(230, FRONT + 8, 235, 150), 1.2);
	shade(s, box(232.5, FRONT + 9, 235, 149), -0.9, 1.3);
	shade(s, box(60, FRONT + 9, 228, 150), 0.9, 3.4);
	const book: P[] = [[136, DESK + 6], [140, DESK + 1], [168, DESK + 1], [166, DESK + 6]];
	paper.push(book);
	loop(s, book, 1);
	draw(s, [[152, DESK + 1], [151, DESK + 6]], 0.8);
	for (const y of [2.6, 4.2]) draw(s, [[141 - y * 0.4, DESK + y], [149, DESK + y]], 0.4);

	// The chair's back behind her.
	loop(s, box(216, 84, 222, 124), 1.2);
	shade(s, box(218, 86, 222, 122), -0.9, 1.3);
	loop(s, box(212, 124, 228, 128), 1.1);
	draw(s, [[214, 128], [214, 150]], 1.2);
	draw(s, [[226, 128], [226, 150]], 1.2);

	const her = girl(s);
	paper.push(...her.paper);
	marks += her.marks;

	// The floor line under the desk.
	draw(s, [[0, 150], [240, 150]], 1.3);
	paper.push(...mixerPanel(s));
	return finish(s, VIEW, paper, marks).replace('</style>', '@media(prefers-color-scheme:dark){.glow{opacity:.85}}</style>');
}

// The mixer under the room: a small box with three channel strips, each a fader slot over a blank strip of tape where the page writes its name.
function mixerPanel(s: Sheet): P[][] {
	const face = roundRect(4, 156, 236, 232, 5);
	loop(s, face, 1.6);
	shade(s, box(6, 232, 234, 235), -0.9, 1.3);
	for (const [i, cx] of FADERS.entries()) {
		if (i > 0) draw(s, [[cx - 40, 162], [cx - 40, 226]], 0.6);
		const slot = roundRect(cx - 2.2, SLOT_TOP, cx + 2.2, SLOT_BOTTOM, 2.2);
		loop(s, slot, 1.1);
		shade(s, slot, -0.9, 1);
		for (let t = 0; t <= 8; t++) {
			const y = SLOT_TOP + (t * (SLOT_BOTTOM - SLOT_TOP)) / 8;
			const long = t % 4 === 0;
			draw(s, [[cx + 7, y], [cx + (long ? 13 : 10), y]], long ? 0.7 : 0.45);
			draw(s, [[cx - 7, y], [cx - (long ? 13 : 10), y]], long ? 0.7 : 0.45);
		}
		// The strip of tape the name is written on.
		const tape = [[cx - 30, 207], [cx + 30, 206], [cx + 31, 226], [cx - 29, 227]] as P[];
		loop(s, tape, 0.9);
	}
	return [face];
}

// The cat on its own, cropped to x 18 to 76, y 78 to 108.
function cat(): string {
	const s = sheet(13301);
	const loaf = sleepingCat(s, CAT[0], CAT[1], 1);
	return finish(s, '18 78 58 30', loaf.paper, loaf.marks);
}

// The tonearm, drawn over the record: cropped to x 188 to 214, y 16 to 34.
function arm(): string {
	const s = sheet(13351);
	loop(s, ellipse(208, 28, 2.6, 2.6, 10), 0.9);
	draw(s, [[208, 28], [207, 20], [196, 23]], 1.1);
	draw(s, [[196, 23], [193.5, 27]], 1.7);
	return finish(s, '188 16 26 18', []);
}

// The record, drawn face-on: the page squashes it into the platter's ellipse and turns it.
function record(): string {
	const s = sheet(13401);
	const label = ellipse(20, 20, 6, 6, 18);
	dab(s, ellipse(20, 20, 18.5, 18.5, 40), '#3b3631');
	dab(s, label, SCARF);
	const marks = onAccent(s, () => {
		loop(s, ellipse(20, 20, 18.5, 18.5, 40), 1.2);
		loop(s, label, 0.9);
		dot(s, 20, 20, 0.8);
		// A light catching the grooves on one side only, so the turn shows.
		for (const r of [9, 11.5, 14, 16.5]) draw(s, arc(20, 20, r, r, 200, 250, 6), 0.35);
		draw(s, [[17, 16.5], [23, 16.5]], 0.6);
	});
	const groove = onAccent(s, () => {
		for (const r of [10, 13, 15.5]) draw(s, arc(20, 20, r, r, 20, 70, 6), 0.4);
	}).replace(/class="oa"/, 'fill="#ebe2cc"').replace(/class="oah"/, 'fill="none"');
	return finish(s, '0 0 40 40', [], marks + groove);
}

// Rain running down the glass, a tile the page repeats down the window and slides; one tile per strength.
function rain(seed: number, count: number, long: number): string {
	const s = sheet(seed);
	let rnd = seed;
	const next = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
	const drops: string[] = [];
	for (let i = 0; i < count; i++) {
		const x = 2 + next() * 112;
		const y = next() * 100;
		const length = long * (0.5 + next());
		drops.push(`M${x.toFixed(1)} ${y.toFixed(1)}l${(-length * 0.08).toFixed(1)} ${length.toFixed(1)}`);
		if (y + length > 100) drops.push(`M${x.toFixed(1)} ${(y - 100).toFixed(1)}l${(-length * 0.08).toFixed(1)} ${length.toFixed(1)}`);
	}
	void s;
	return (
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 116 100">' +
		`<path d="${drops.join('')}" fill="none" stroke="#f4f6ff" stroke-width=".9" stroke-linecap="round" opacity=".9"/>` +
		`<path d="${drops.join('')}" fill="none" stroke="#5b6b9a" stroke-width=".4" stroke-linecap="round" opacity=".7" transform="translate(.5 .3)"/>` +
		'</svg>'
	);
}

// The fader's cap: a ridged block with a white line across its middle.
function cap(): string {
	const s = sheet(13501);
	const body = roundRect(1, 1, 21, 11, 2);
	dab(s, body, '#e9e4d8');
	const marks = onAccent(s, () => {
		loop(s, body, 1.2);
		for (const y of [3.4, 8.6]) draw(s, [[4, y], [18, y]], 0.5);
		draw(s, [[2, 6], [20, 6]], 1.1);
	});
	return finish(s, '0 0 22 12', [], marks);
}

write('elements-label2-room1', room());
write('elements-label2-cat1', cat());
write('elements-label2-disc1', record());
write('elements-label2-arm1', arm());
write('elements-label2-rain1', rain(7, 14, 9));
write('elements-label2-rain2', rain(11, 30, 13));
write('elements-label2-rain3', rain(19, 60, 18));
write('elements-label2-fader', cap());
