// Native targets, "your elements become the phone's own controls": the game's crest, the trailer page an <iframe> shows, and the screen protector's pull tab.
import { arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { finish, onAccent } from './computed-chain-kit.ts';

const PINK = '#f7a8c4';
const SKY = '#bcd7ee';
const EMBER = '#f2a65a';
const STEEL = '#c9ccd4';

// The game's crest behind the title: a knight's helm over two crossed swords.
function crest(): string {
	const s = sheet(201001);
	const helm: P[] = [[60, 18], [84, 26], [92, 56], [86, 92], [60, 104], [34, 92], [28, 56], [36, 26]];
	dab(s, helm, STEEL);
	for (const side of [-1, 1]) {
		draw(s, [[60 + side * 52, 112], [60 - side * 46, 8]], 1.8);
		draw(s, [[60 + side * 40, 98], [60 + side * 52, 92]], 1.6);
		loop(s, ellipse(60 + side * 54, 116, 4, 4, 10), 1.1);
	}
	const marks = onAccent(s, () => {
		loop(s, helm, 2);
		draw(s, [[36, 52], [84, 52]], 1.6);
		draw(s, [[38, 62], [82, 62]], 1.6);
		for (let x = 44; x <= 76; x += 6) draw(s, [[x, 68], [x, 84]], 1);
		draw(s, [[60, 18], [60, 44]], 1.2);
		shade(s, [[66, 22], [84, 28], [90, 56], [84, 90], [66, 98]], -0.9, 2.2);
		draw(s, [[60, 18], [56, 8], [62, 2], [70, 6], [64, 12]], 1.2);
		dab(s, [[56, 8], [62, 2], [70, 6], [64, 12]], PINK);
	});
	return finish(s, '0 0 120 124', [], marks);
}

// The trailer an <iframe> shows: a small web page of its own, with its site's bar, a dragon over the hills and a play button.
function trailer(): string {
	const s = sheet(202001);
	const page = roundRect(2, 2, 262, 158, 6, 4);
	dab(s, roundRect(4, 24, 260, 156, 4, 4), SKY);
	dab(s, [[4, 130], [60, 108], [120, 122], [190, 100], [260, 118], [260, 156], [4, 156]], '#a9c98a');
	const body: P[] = [[128, 86], [150, 72], [182, 70], [204, 80], [196, 92], [170, 96], [146, 96]];
	const wing: P[] = [[160, 74], [150, 34], [170, 46], [182, 30], [190, 50], [204, 40], [188, 74]];
	dab(s, wing, '#e9c46a');
	dab(s, body, EMBER);
	const marks = onAccent(s, () => {
		loop(s, page, 1.6);
		draw(s, [[2, 24], [262, 24]], 1.2);
		for (const x of [12, 22, 32]) loop(s, ellipse(x, 13, 3, 3, 8), 0.9);
		loop(s, roundRect(48, 7, 160, 19, 6, 3), 0.9);
		draw(s, [[56, 13], [120, 13]], 0.8);
		draw(s, [[4, 130], [60, 108], [120, 122], [190, 100], [260, 118]], 1.3);
		// The dragon in profile: wing raised, neck curving up to a horned head, tail trailing back.
		draw(s, [...body, body[0]!], 1.5);
		draw(s, wing, 1.4);
		draw(s, [[204, 80], [216, 66], [222, 54]], 1.6);
		draw(s, [[196, 92], [214, 76], [228, 62]], 1.6);
		const head: P[] = [[218, 52], [236, 50], [248, 56], [238, 62], [226, 64]];
		draw(s, [...head, head[0]!], 1.4);
		draw(s, [[222, 52], [216, 42]], 1.2);
		draw(s, [[228, 50], [226, 40]], 1.2);
		dot(s, 234, 55, 1.4);
		draw(s, [[128, 86], [108, 94], [90, 90], [82, 100], [94, 104]], 1.3);
		for (const x of [150, 164, 180]) draw(s, [[x, 96], [x - 2, 106]], 1.3);
		shade(s, [[148, 86], [190, 84], [186, 94], [150, 96]], -0.9, 2);
		dab(s, [[250, 58], [262, 52], [258, 62], [262, 70], [250, 64]], '#f28c5a');
		draw(s, [[250, 58], [262, 52], [258, 62], [262, 70], [250, 64]], 1);
		// Play button over the picture.
		const disc = ellipse(60, 70, 20, 20, 24);
		loop(s, disc, 1.6);
		draw(s, [[54, 60], [72, 70], [54, 80], [54, 60]], 1.6);
		draw(s, [[14, 146], [250, 146]], 1.2);
		loop(s, ellipse(70, 146, 4, 4, 8), 1);
	});
	return finish(s, '0 0 264 160', [page], marks);
}

// The screen protector's tab, pink because it is the thing to pull, with ridges for a grip.
function tab(): string {
	const s = sheet(203001);
	const body: P[] = [...arc(10, 10, 8, 8, 180, 270, 4), [44, 2], ...arc(50, 30, 16, 28, 270, 450, 12), [10, 58], ...arc(10, 50, 8, 8, 90, 180, 4)];
	dab(s, body, PINK);
	const marks = onAccent(s, () => {
		loop(s, body, 1.8);
		for (const x of [22, 30, 38]) draw(s, [[x, 18], [x, 42]], 1.2);
		draw(s, [[48, 22], [58, 30], [48, 38]], 1.6);
		shade(s, [[44, 6], [62, 20], [62, 40], [44, 54]], -0.9, 2);
	});
	return finish(s, '0 0 70 60', [], marks);
}

write('native-targets-views-crest', crest());
write('native-targets-views-trailer', trailer());
write('native-targets-views-tab', tab());
