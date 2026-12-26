// Seen, for the Elements page: a phone open on a group chat (the frame, header icons, doodle wallpaper and message bar) and the six people in it.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The phone is 240 x 440: its screen runs x 22 to 218, y 14 to 426; the header ends at y 66 and the message bar starts at y 392.
const SCREEN = roundRect(22, 14, 218, 426, 18);
const HEADER = 66;
const BAR = 392;
const CHAT_GREEN = '#7cc59a';
const LILAC = '#c9b6e4';
const TAN = '#e6c48f';

function phone(): string {
	const s = sheet(5101);
	let marks = '';
	const body = roundRect(12, 2, 228, 438, 28);
	loop(s, body, 2);
	loop(s, SCREEN, 1.3);
	shade(s, [[222, 40], [228, 40], [228, 400], [222, 400]], -0.9, 1.6);
	for (const [y0, y1] of [[70, 100], [110, 150]] as const) loop(s, [[228, y0], [231, y0 + 2], [231, y1 - 2], [228, y1]], 1.1);
	loop(s, [[12, 92], [9, 94], [9, 122], [12, 124]], 1.1);
	loop(s, ellipse(120, 22, 3.6, 3.6, 12), 1);

	// The status bar: signal bars, wifi and battery on the right.
	for (const [i, h] of [3, 5, 7, 9].entries()) draw(s, [[176 + i * 3, 30], [176 + i * 3, 30 - h]], 1.1);
	for (const r of [3, 6]) draw(s, arc(196, 30, r, r, 225, 315, 6), 1);
	loop(s, roundRect(202, 22, 213, 29, 1.5), 1);
	const charge = box(203.5, 23.5, 210, 27.5);
	dab(s, charge, GREEN);
	marks += onAccent(s, () => loop(s, charge, 0.6));
	for (const [x, w] of [[34, 5], [41, 6]] as const) draw(s, [[x, 26], [x + w, 26]], 1.4);

	// The header: back arrow, the group's picture (balloons), the call button and the menu dots.
	draw(s, [[22, HEADER], [218, HEADER]], 1.3);
	draw(s, [[38, 42], [31, 49], [38, 56]], 1.4);
	const picture = ellipse(56, 49, 12, 12, 24);
	dab(s, picture, YELLOW);
	const balloons = [ellipse(52, 46, 3.6, 4.4, 14), ellipse(60.5, 44.5, 3.6, 4.4, 14)];
	dab(s, balloons[0] ?? [], PINK);
	dab(s, balloons[1] ?? [], BLUE);
	marks += onAccent(s, () => {
		loop(s, picture, 1.2);
		for (const balloon of balloons) loop(s, balloon, 0.9);
		draw(s, [[52, 50.4], [53, 54], [55.6, 57.6]], 0.6);
		draw(s, [[60.5, 48.9], [59, 53], [56.4, 57.6]], 0.6);
	});
	draw(s, [[188, 44], [186, 47], [190, 53], [194, 55], [196, 53], [193, 50], [191, 51], [189, 48], [190, 46], [188, 44]], 1.1);
	for (const y of [44, 49, 54]) dot(s, 208, y, 1.1);

	// The wallpaper: faint doodles the messages scroll over.
	const doodles: P[] = [];
	for (let y = 84; y < BAR - 10; y += 34)
		for (let x = 34; x < 214; x += 40) doodles.push([x + ((y / 34) % 2) * 18, y]);
	doodles.forEach(([x, y], i) => {
		const kind = i % 4;
		if (kind === 0) draw(s, arc(x, y, 4, 4, 0, 330, 10), 0.45);
		if (kind === 1) draw(s, [[x - 4, y + 3], [x, y - 4], [x + 4, y + 3], [x - 4, y + 3]], 0.45);
		if (kind === 2) draw(s, [[x - 4, y], [x + 4, y]], 0.45);
		if (kind === 3) for (const dx of [-3, 0, 3]) dot(s, x + dx, y, 0.5);
	});

	// The message bar: the field with its smiley, clip and camera, and the round mic button.
	draw(s, [[22, BAR], [218, BAR]], 0.8);
	loop(s, roundRect(28, BAR + 6, 186, BAR + 28, 11), 1.2);
	loop(s, ellipse(41, BAR + 17, 5, 5, 14), 0.9);
	for (const dx of [-2, 2]) dot(s, 41 + dx, BAR + 15.6, 0.6);
	draw(s, arc(41, BAR + 17.5, 2.6, 2, 20, 160, 6), 0.7);
	draw(s, [[160, BAR + 21], [156, BAR + 13], [159, BAR + 11], [163, BAR + 19]], 0.9);
	loop(s, roundRect(168, BAR + 13, 179, BAR + 22, 2), 0.9);
	loop(s, ellipse(173.5, BAR + 17.5, 2.2, 2.2, 10), 0.7);
	const mic = ellipse(202, BAR + 17, 11, 11, 24);
	dab(s, mic, CHAT_GREEN);
	marks += onAccent(s, () => {
		loop(s, mic, 1.2);
		loop(s, roundRect(199.5, BAR + 10, 204.5, BAR + 19, 2.4), 0.9);
		draw(s, arc(202, BAR + 17, 4.6, 4.4, 10, 170, 8), 0.8);
		draw(s, [[202, BAR + 21.4], [202, BAR + 24]], 0.8);
	});
	return finish(s, '0 0 240 440', [], marks);
}

interface Face {
	skin: string;
	ground: string;
	hair: 'puffs' | 'short' | 'waves' | 'beard' | 'bun' | 'scarf';
	glasses?: boolean;
}

// Amara, Kenji, Lucía, Yusuf, Priya and Noor.
const FACES: Face[] = [
	{ skin: '#8a5433', ground: YELLOW, hair: 'puffs' },
	{ skin: '#efcfa8', ground: BLUE, hair: 'short', glasses: true },
	{ skin: '#dcaa82', ground: PINK, hair: 'waves' },
	{ skin: '#b98058', ground: GREEN, hair: 'beard' },
	{ skin: '#a86c45', ground: LILAC, hair: 'bun' },
	{ skin: '#f1d2b3', ground: TAN, hair: 'scarf', glasses: true },
];

// One round profile picture, 40 x 40, centred on (cx, 20).
function face(s: Sheet, f: Face, cx: number): string {
	const frame = ellipse(cx, 20, 17, 17, 32);
	const head = ellipse(cx, 18, 7.5, 9, 24);
	const shoulders: P[] = [[cx - 14, 38], ...arc(cx, 38, 14, 10, 180, 360, 12), [cx + 14, 38]];
	dab(s, frame, f.ground);
	dab(s, shoulders, '#fbf6ea');
	if (f.hair === 'scarf') dab(s, [...arc(cx, 18, 11, 12, 180, 360, 14), [cx + 12, 32], [cx - 12, 32]], BLUE);
	dab(s, head, f.skin);
	return onAccent(s, () => {
		loop(s, frame, 1.2);
		draw(s, shoulders, 1.1);
		if (f.hair === 'scarf') {
			draw(s, [...arc(cx, 18, 11, 12, 160, 380, 18), [cx + 12, 32]], 1.1);
			draw(s, [[cx - 10.4, 22], [cx - 12, 32]], 1.1);
		}
		loop(s, head, 1.1);
		for (const side of [-1, 1]) dot(s, cx + side * 3, 17.5, 0.8);
		draw(s, arc(cx, 21.5, 3, 1.8, 20, 160, 6), 0.8);
		if (f.glasses) for (const side of [-1, 1]) loop(s, ellipse(cx + side * 3.2, 17.4, 2.4, 2.1, 10), 0.6);
		if (f.hair === 'puffs') {
			for (const side of [-1, 1]) {
				const puff = ellipse(cx + side * 8, 8, 5, 4.6, 14);
				loop(s, puff, 1);
				shade(s, puff, 0.6, 1.2);
			}
			shade(s, arc(cx, 18, 7.5, 9, 200, 340, 8), 0.6, 1.2);
		}
		if (f.hair === 'short') {
			const cap: P[] = [...arc(cx, 17, 8.4, 10, 185, 355, 12), [cx + 7, 12], [cx - 2, 11], [cx - 7, 13]];
			loop(s, cap, 1);
			shade(s, cap, 0.3, 1.1);
		}
		if (f.hair === 'waves')
			for (const side of [-1, 1]) {
				draw(s, [[cx, 8.4], [cx + side * 9, 11], [cx + side * 10, 20], [cx + side * 8, 26], [cx + side * 11, 31]], 1.1);
				draw(s, [[cx, 9], [cx + side * 5, 12], [cx + side * 7, 16]], 0.8);
			}
		if (f.hair === 'beard') {
			const beard: P[] = [[cx - 7, 20], ...arc(cx, 20, 7.4, 7.6, 180, 0, 10).reverse(), [cx + 7, 20], [cx + 3, 23], [cx - 3, 23]];
			shade(s, beard, 1.2, 1.1);
			draw(s, arc(cx, 17, 7.8, 9.6, 190, 350, 10), 1.3);
		}
		if (f.hair === 'bun') {
			loop(s, ellipse(cx, 6.6, 4, 3.4, 12), 1);
			const top: P[] = [...arc(cx, 17.4, 8, 9.6, 190, 350, 12), [cx + 4, 12], [cx - 4, 12]];
			shade(s, top, 0.5, 1.1);
			draw(s, arc(cx, 17.4, 8, 9.6, 190, 350, 12), 1);
			for (const side of [-1, 1]) dot(s, cx + side * 8, 22, 0.9);
		}
	});
}

function faces(): string {
	const s = sheet(5201);
	let marks = '';
	FACES.forEach((f, k) => (marks += face(s, f, k * 40 + 20)));
	return finish(s, `0 0 ${FACES.length * 40} 40`, [], marks);
}

// The round button that jumps down to the next unread message: a chevron in a circle.
function down(): string {
	const s = sheet(5301);
	const disc = ellipse(20, 20, 16, 16, 28);
	dab(s, disc, '#fbf6ea');
	const marks = onAccent(s, () => {
		loop(s, disc, 1.3);
		draw(s, [[13, 17], [20, 24], [27, 17]], 1.6);
	});
	return finish(s, '0 0 40 40', [], marks);
}

write('el-seen-phone', phone());
write('el-seen-faces', faces());
write('el-seen-down', down());
