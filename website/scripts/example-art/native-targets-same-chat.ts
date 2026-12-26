// Native targets, "the same page on the web and on both phones": a browser window, an iPhone and an Android phone, the chat app's people, its keep and a cat photo.
import { arc, dab, dot, draw, guy, loop, shade, sheet, svg, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { GREEN, finish, onAccent } from './computed-chain-kit.ts';

const VIEW = '0 0 352 724';

// The devices' materials in both themes: steel, sage aluminium, black glass, the browser's grey strip.
const TONES =
	'<style>.steel{fill:oklch(.82 .012 250)}.sage{fill:oklch(.85 .035 150)}.glass{fill:#1f1d1a}.strip{fill:oklch(.86 .01 80)}' +
	'@media(prefers-color-scheme:dark){.steel{fill:oklch(.42 .012 250)}.sage{fill:oklch(.42 .03 150)}.glass{fill:#0d0c0b}.strip{fill:oklch(.32 .01 80)}}</style>';
const tone = (cls: string, shapes: P[][]) => `<path class="${cls}" fill-rule="evenodd" d="${shapes.map((pts) => pathOf(pts, true)).join('')}"/>`;
const toned = (drawing: string, under: string) => drawing.replace('<style>', `${TONES}<style>`).replace('<path class="h"', `${under}<path class="h"`);
const PURPLE = '#b9a6e8';
const STONE = '#cfc6b4';
const MOSS = '#a9c98a';

// Every device shows its page through the same 300 x 660 hole, x 22 to 322, so the page lays out alike in all three.
const SCREEN: [number, number, number, number] = [22, 22, 322, 682];

// A soft hatched shadow on the paper under a device's lower right edge.
function floorShadow(s: Sheet, x0: number, x1: number, y: number) {
	shade(s, [[x0 + 30, y - 4], [x1 + 8, y - 6], [x1 + 14, y + 10], [x0 + 40, y + 16]], -0.5, 3.2);
	draw(s, [[x0 + 36, y + 15], [x1 + 12, y + 10]], 0.7);
}

// Signal bars, the wifi fan and a battery, drawn where the HTML clock leaves room.
function statusIcons(s: Sheet, x: number, y: number, kind: 'ios' | 'android') {
	if (kind === 'ios') {
		for (let i = 0; i < 4; i++) loop(s, roundRect(x + i * 6, y + 9 - i * 3, x + i * 6 + 3.6, y + 13, 1, 2), 0.8);
		for (const r of [4, 8, 12]) draw(s, arc(x + 40, y + 14, r, r, 225, 315, 6), 1.3);
		dot(s, x + 40, y + 13, 1.4);
		const cell = roundRect(x + 56, y + 2, x + 80, y + 14, 3.5, 3);
		loop(s, cell, 1.1);
		dab(s, roundRect(x + 58, y + 4, x + 74, y + 12, 2, 2), GREEN);
		loop(s, roundRect(x + 81, y + 6, x + 83, y + 10, 1, 1), 0.9);
		return;
	}
	for (const r of [5, 9, 13]) draw(s, arc(x + 8, y + 14, r, r, 225, 315, 6), 1.2);
	draw(s, [[x + 22, y + 14], [x + 34, y + 14], [x + 34, y + 1], [x + 22, y + 14]], 1.1);
	shade(s, [[x + 26, y + 13], [x + 33, y + 13], [x + 33, y + 5]], -0.9, 1.4);
	const cell = roundRect(x + 42, y + 1, x + 50, y + 15, 1.5, 2);
	loop(s, cell, 1);
	dab(s, roundRect(x + 43.5, y + 5, x + 48.5, y + 13.5, 1, 2), GREEN);
}

// The iPhone: a rounded steel band, the black glass edge, the island, the side buttons and the home bar.
function iphone(): string {
	const s = sheet(91001);
	const body = roundRect(10, 10, 334, 694, 58, 12);
	const band = roundRect(15, 15, 329, 689, 53, 12);
	const glass = roundRect(SCREEN[0], SCREEN[1], SCREEN[2], SCREEN[3], 46, 12);
	floorShadow(s, 10, 334, 700);
	// Action button and volume on the left, the side button on the right, each standing proud of the band.
	for (const [a, b] of [[118, 146], [172, 224], [238, 290]] as const) {
		loop(s, roundRect(4, a, 11, b, 2.5, 3), 1.3);
		shade(s, [[5, a + 2], [10, a + 2], [10, b - 2], [5, b - 2]], -0.9, 1.4);
	}
	loop(s, roundRect(333, 196, 340, 286, 2.5, 3), 1.3);
	shade(s, [[334, 198], [339, 198], [339, 284], [334, 284]], -0.9, 1.4);
	loop(s, body, 2.4);
	loop(s, band, 1.1);
	// The band's far side catches the light; the near side is in shade.
	shade(s, [[318, 60], [329, 70], [329, 640], [318, 650]], -1.1, 2.2);
	shade(s, [[70, 685], [280, 685], [280, 689], [70, 689]], -0.3, 2);
	loop(s, glass, 1);
	const island = roundRect(134, 33, 210, 57, 12, 6);
	loop(s, island, 1);
	statusIcons(s, 232, 33, 'ios');
	const home = roundRect(117, 666, 227, 671, 2.5, 3);
	loop(s, home, 0.9);
	return toned(finish(s, VIEW, []), tone('steel', [body, band]) + tone('glass', [band, glass, island]) + tone('i', [home]));
}

// The Android phone: flatter corners, a punch-hole camera, power and volume on the right, a gesture bar.
function android(): string {
	const s = sheet(92001);
	const body = roundRect(12, 10, 332, 694, 40, 10);
	const band = roundRect(17, 15, 327, 689, 35, 10);
	const glass = roundRect(SCREEN[0], SCREEN[1], SCREEN[2], SCREEN[3], 30, 10);
	floorShadow(s, 12, 332, 700);
	for (const [a, b] of [[150, 196], [226, 318]] as const) {
		loop(s, roundRect(331, a, 339, b, 2.5, 3), 1.3);
		shade(s, [[332, a + 2], [338, a + 2], [338, b - 2], [332, b - 2]], -0.9, 1.4);
	}
	loop(s, body, 2.4);
	loop(s, band, 1.1);
	shade(s, [[316, 50], [327, 58], [327, 650], [316, 658]], -1.1, 2.2);
	shade(s, [[60, 685], [290, 685], [290, 689], [60, 689]], -0.3, 2);
	loop(s, glass, 1);
	const hole = ellipse(172, 44, 7, 7, 18);
	loop(s, hole, 1);
	dot(s, 172, 44, 2.4);
	statusIcons(s, 262, 37, 'android');
	const pill = roundRect(127, 668, 217, 671.5, 1.75, 3);
	loop(s, pill, 0.9);
	return toned(finish(s, VIEW, []), tone('sage', [body, band]) + tone('glass', [band, glass, hole]) + tone('i', [pill]));
}

// The browser: a window whose page is as big as the phones' pages, one tab, a toolbar with an address pill. Its back arrow is drawn on its own.
function browser(): string {
	const s = sheet(93001);
	const win = roundRect(16, 10, 328, 654, 14, 6);
	const page = roundRect(22, 90, 322, 648, 3, 3);
	floorShadow(s, 16, 328, 660);
	loop(s, win, 2.4);
	shade(s, [[316, 30], [328, 30], [328, 640], [316, 640]], -1.1, 2.4);
	// The tab rises from the strip with curved feet; the strip's other dots are the window's buttons.
	const tab: P[] = [[24, 52], [32, 50], [36, 24], [44, 18], [214, 18], [222, 24], [226, 50], [234, 52]];
	draw(s, tab, 1.4);
	draw(s, [[18, 52], [24, 52]], 1.2);
	draw(s, [[234, 52], [326, 52]], 1.2);
	draw(s, [[206, 30], [214, 38]], 1.1);
	draw(s, [[214, 30], [206, 38]], 1.1);
	draw(s, [[250, 34], [262, 34]], 1.2);
	draw(s, [[256, 28], [256, 40]], 1.2);
	for (const x of [290, 302, 314]) loop(s, ellipse(x, 31, 3.6, 3.6, 10), 0.9);
	shade(s, [[236, 18], [326, 18], [326, 50], [236, 50]], -0.9, 3.4);
	// Forward is greyed, reload is a curl, the address pill holds a padlock.
	draw(s, [[70, 71], [82, 71]], 1);
	draw(s, [[77, 65], [83, 71], [77, 77]], 1);
	draw(s, arc(106, 71, 7, 7, -60, 230, 12), 1.3);
	draw(s, [[109, 62], [112, 66], [108, 68]], 1.1);
	const pill = roundRect(124, 58, 316, 84, 13, 6);
	loop(s, pill, 1.2);
	loop(s, roundRect(134, 69, 143, 77, 1.5, 2), 0.9);
	draw(s, arc(138.5, 69, 3, 3.6, 180, 360, 6), 0.9);
	draw(s, [[22, 88], [322, 88]], 1.2);
	loop(s, page, 0.8);
	return toned(finish(s, VIEW, [roundRect(24, 18, 234, 88, 4, 3), roundRect(18, 52, 326, 88, 2, 2)]), tone('strip', [win, page]));
}

// Each platform's own way back: iOS's round glass button, Android's arrow, the browser's toolbar arrow.
function back(kind: 'ios' | 'android' | 'web'): string {
	const s = sheet(94001 + kind.length);
	if (kind === 'ios') {
		const disc = ellipse(24, 24, 20, 20, 30);
		loop(s, disc, 1.3);
		shade(s, arc(24, 24, 19, 19, 20, 120, 8).concat([[24, 30]]), -0.9, 2.4);
		draw(s, [[28, 13], [18, 24], [28, 35]], 2.4);
		return finish(s, '0 0 48 48', [disc]);
	}
	if (kind === 'android') {
		draw(s, [[10, 24], [38, 24]], 2.4);
		draw(s, [[22, 12], [10, 24], [22, 36]], 2.4);
		return svg(s, '0 0 48 48');
	}
	draw(s, [[12, 24], [36, 24]], 2);
	draw(s, [[22, 14], [12, 24], [22, 34]], 2);
	return svg(s, '0 0 48 48');
}

// The guild's keep on its hill: stone towers, a banner on the tallest, moss down the walls.
function keep(): string {
	const s = sheet(95001);
	const hill: P[] = [[0, 118], [30, 96], [90, 82], [150, 78], [210, 82], [270, 96], [300, 118]];
	dab(s, [...hill, [300, 120], [0, 120]], MOSS);
	const wall: P[] = [[96, 86], [96, 52], [204, 52], [204, 86]];
	dab(s, [[96, 86], [96, 52], [204, 52], [204, 86]], STONE);
	dab(s, [[120, 54], [120, 20], [150, 20], [150, 54]], STONE);
	dab(s, [[176, 54], [176, 30], [198, 30], [198, 54]], STONE);
	dab(s, [[222, 32], [246, 36], [222, 42]], PURPLE);
	const marks = onAccent(s, () => {
		draw(s, hill, 1.6);
		draw(s, wall, 1.6);
		for (let x = 96; x < 204; x += 12) draw(s, [[x, 52], [x, 46], [x + 6, 46], [x + 6, 52]], 1.2);
		draw(s, [[120, 54], [120, 20], [150, 20], [150, 54]], 1.6);
		for (let x = 120; x < 150; x += 10) draw(s, [[x, 20], [x, 14], [x + 5, 14], [x + 5, 20]], 1.1);
		draw(s, [[176, 54], [176, 30], [198, 30], [198, 54]], 1.6);
		draw(s, [[176, 30], [187, 16], [198, 30]], 1.4);
		draw(s, [[187, 16], [187, 4]], 1.1);
		draw(s, [[187, 4], [200, 8], [187, 12]], 1.1);
		draw(s, [[138, 86], [138, 70], ...arc(150, 70, 12, 12, 180, 360, 8), [162, 86]], 1.4);
		shade(s, [[140, 72], [160, 72], [160, 86], [140, 86]], -0.9, 1.6);
		for (const [x, y] of [[106, 62], [128, 34], [186, 40], [110, 74], [192, 66]] as const) loop(s, roundRect(x, y, x + 7, y + 9, 2, 2), 0.9);
		shade(s, [[150, 22], [150, 52], [146, 52], [146, 22]], -0.9, 1.5);
		shade(s, [[196, 54], [204, 54], [204, 86], [196, 86]], -0.9, 1.8);
		// Moss and ivy over the stone, and a few tufts on the hill.
		for (const [x, y] of [[100, 60], [104, 76], [184, 80], [130, 46], [200, 60]] as const) draw(s, [[x, y], [x + 3, y + 4], [x + 1, y + 8], [x + 4, y + 12]], 0.8);
		for (const x of [30, 60, 240, 270, 80, 220]) draw(s, [[x, 108 - (x % 3)], [x + 3, 101], [x + 5, 108]], 0.8);
		draw(s, [[222, 30], [222, 54]], 1.1);
		draw(s, [[222, 32], [246, 36], [222, 42]], 1.1);
	});
	return finish(s, '0 0 300 120', [], marks);
}

// A photo in the pet channel: a round cat in a cardboard box too small for him, on a pastel ground.
function cat(): string {
	const s = sheet(96001);
	dab(s, roundRect(4, 4, 196, 126, 10, 4), '#f4dcb0');
	dab(s, [[48, 92], [152, 92], [146, 124], [54, 124]], '#d9b07a');
	dab(s, ellipse(100, 70, 46, 34, 30), '#e9a15f');
	const marks = onAccent(s, () => {
		loop(s, roundRect(4, 4, 196, 126, 10, 4), 1.4);
		const head = ellipse(100, 68, 46, 34, 36);
		loop(s, head, 1.8);
		for (const side of [-1, 1]) {
			draw(s, [[100 + side * 30, 44], [100 + side * 40, 22], [100 + side * 44, 52]], 1.7);
			draw(s, [[100 + side * 34, 44], [100 + side * 39, 31], [100 + side * 40, 46]], 0.9);
			loop(s, ellipse(100 + side * 17, 64, 6, 7.5, 16), 1.2);
			dot(s, 100 + side * 16, 65, 3);
			for (const k of [0, 1]) draw(s, [[100 + side * 30, 78 + k * 5], [100 + side * 58, 74 + k * 9]], 0.8);
		}
		draw(s, [[96, 76], [104, 76], [100, 80], [96, 76]], 1.1);
		draw(s, [[100, 80], [100, 84], ...arc(94, 84, 6, 4, 0, 160, 6)], 1);
		draw(s, [[100, 84], ...arc(106, 84, 6, 4, 180, 20, 6)], 1);
		for (const [x, y] of [[84, 44], [100, 40], [116, 44]] as const) draw(s, [[x, y], [x + 2, y + 9]], 1.2);
		// The box: the cat spills over its rim on every side.
		draw(s, [[48, 92], [152, 92], [146, 124], [54, 124], [48, 92]], 1.6);
		draw(s, [[48, 92], [36, 84], [58, 82]], 1.3);
		draw(s, [[152, 92], [166, 86], [146, 82]], 1.3);
		shade(s, [[130, 94], [150, 94], [144, 122], [128, 122]], -0.9, 2);
		draw(s, [[70, 104], [94, 104]], 0.9);
		draw(s, [[70, 110], [86, 110]], 0.9);
	});
	return finish(s, '0 0 200 130', [], marks);
}

// A fingertip pressing down, seen from above: the pad, the nail's edge, a few whorl lines.
function finger(): string {
	const s = sheet(97001);
	const pad = ellipse(30, 30, 18, 22, 30);
	dab(s, pad, '#f3c9a8');
	const marks = onAccent(s, () => {
		loop(s, pad, 1.8);
		draw(s, arc(30, 16, 10, 6, 200, 340, 8), 1.1);
		for (const r of [5, 9, 13]) draw(s, arc(30, 34, r, r * 0.8, 200, 520, 14), 0.6);
		shade(s, arc(30, 30, 17, 21, 10, 110, 8).concat([[34, 40]]), -0.9, 2);
	});
	return finish(s, '0 0 60 60', [], marks);
}

// The test's tick: a green ring stamped with a checkmark.
function tick(): string {
	const s = sheet(98001);
	const ring = ellipse(20, 20, 16, 16, 30);
	dab(s, ring, GREEN);
	const marks = onAccent(s, () => {
		loop(s, ring, 1.5);
		draw(s, [[11, 21], [18, 28], [30, 12]], 2.6);
	});
	return finish(s, '0 0 40 40', [], marks);
}

// The send button's face: a paper plane on the pink the reader presses.
function send(): string {
	const s = sheet(99001);
	const marks = onAccent(s, () => {
		draw(s, [[8, 22], [38, 10], [28, 38], [22, 26], [8, 22]], 1.8);
		draw(s, [[22, 26], [38, 10]], 1.2);
		shade(s, [[22, 26], [38, 10], [28, 38]], -0.9, 2);
	});
	return finish(s, '0 0 46 46', [], marks);
}

write('native-targets-same-iphone', iphone());
write('native-targets-same-android', android());
write('native-targets-same-browser', browser());
for (const kind of ['ios', 'android', 'web'] as const) write(`native-targets-same-back-${kind}`, back(kind));
write('native-targets-same-keep', keep());
write('native-targets-same-cat', cat());
write('native-targets-same-finger', finger());
write('native-targets-same-tick', tick());
write('native-targets-same-send', send());

// The guild's people, each a bust on their own pastel; `you` is the reader.
const PEOPLE = {
	juno: { seed: 100101, hair: 'curly', eyes: 'wide', mouth: 'grin', top: 'hoodie', bust: true },
	rafa: { seed: 100201, hair: 'quiff', eyes: 'angry', mouth: 'smirk', beard: 'full', top: 'blazer', bust: true },
	mei: { seed: 100301, hair: 'long', eyes: 'dots', mouth: 'smile', glasses: true, top: 'tee', bust: true },
	tobi: { seed: 100401, hair: 'messy', eyes: 'lids', mouth: 'wobble', ears: 'pointy', top: 'crew', bust: true },
	you: { seed: 100501, hair: 'flat', eyes: 'big', mouth: 'smile', top: 'hoodie', bust: true },
} as const;
for (const [name, look] of Object.entries(PEOPLE)) write(`native-targets-same-${name}`, guy(look));
