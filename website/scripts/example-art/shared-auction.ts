// Going once, for the Shared "calculate it once" take: a saleroom with a very serious cat in oils on the easel, the auctioneer at the rostrum, Amira on the phones under the price board, four bidders from behind, and your paddle.
import { PINK, YELLOW, arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, DARK, GREEN, box, finish, onAccent } from './computed-chain-kit.ts';

const CREAM = '#fbf6ea';
const GOLD = '#e0b85a';
const WOOD = '#c98f5a';
const LILAC = '#b9a7d9';
const SLATE = '#6c6f86';
const FUR = '#bdb7ad';

// Small fills laid flat under the ink, a little off the line like the larger washes.
const tint = (s: Sheet, poly: P[], colour: string) =>
	void (s.wash += `<path fill="${colour}" opacity=".85" d="${pathOf(poly.map(([x, y]): P => [x + 0.35, y - 0.25]), true)}"/>`);
const band = (points: P[], w: number, colour: string) =>
	`<path fill="none" stroke="${DARK}" stroke-width="${w + 1.2}" stroke-linecap="round" stroke-linejoin="round" d="${pathOf(points)}"/>` +
	`<path fill="none" stroke="${colour}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${pathOf(points)}"/>`;

// The painting: a grey cat in a black doublet and a white ruff, staring out of a gilt frame. Frame over (210, 30) to (266, 102).
function painting(s: Sheet, paper: P[][]): string {
	const frame = box(210, 30, 266, 102);
	const canvas = box(216, 36, 260, 96);
	const doublet: P[] = [[220, 96], [222, 84], [230, 79], [246, 79], [254, 84], [256, 96]];
	const ruff = Array.from({ length: 28 }, (_, i): P => {
		const a = (i / 28) * Math.PI * 2;
		const r = i % 2 ? 1 : 1.18;
		return [238 + Math.cos(a) * 12 * r, 78 + Math.sin(a) * 4.6 * r];
	});
	const face: P[] = [[226, 64], [227, 52], [229, 44], [233, 50], [243, 50], [247, 44], [249, 52], [250, 64], [246, 72], [238, 75], [230, 72]];
	paper.push(frame);
	tint(s, frame, GOLD);
	tint(s, canvas, '#55705e');
	tint(s, doublet, SLATE);
	tint(s, ruff, CREAM);
	tint(s, face, FUR);
	return onAccent(s, () => {
		loop(s, frame, 1.5);
		loop(s, canvas, 1.1);
		for (const [x, y] of [[213, 33], [263, 33], [213, 99], [263, 99]] as P[]) loop(s, ellipse(x, y, 2, 2, 10), 0.7);
		for (let x = 222; x < 258; x += 8) dot(s, x, 33, 0.6);
		loop(s, doublet, 1);
		for (const y of [86, 91]) dot(s, 238, y, 0.7);
		loop(s, ruff, 0.9);
		loop(s, face, 1.2);
		draw(s, [[230.5, 50], [230, 46.5]], 0.6);
		draw(s, [[245.5, 50], [246, 46.5]], 0.6);
		// Eyes half shut, brows down: very serious.
		for (const x of [233, 243]) {
			loop(s, ellipse(x, 60, 3, 1.6, 12), 0.8);
			dot(s, x, 60.4, 0.9);
			draw(s, [[x - 3.4, 57.6 - (x < 238 ? 0.8 : 0)], [x + 3.4, 57.6 - (x < 238 ? 0 : 0.8)]], 1.1);
		}
		s.ink += pathOf([[236.6, 65], [239.4, 65], [238, 66.6]], true);
		draw(s, [[234, 69.5], [238, 68.4], [242, 69.5]], 0.8);
		for (const dy of [-1, 1.2]) {
			draw(s, [[234, 67 + dy], [222, 66 + dy * 2]], 0.4);
			draw(s, [[242, 67 + dy], [254, 66 + dy * 2]], 0.4);
		}
		for (const [x, y] of [[228, 56], [248, 56], [238, 52]] as P[]) draw(s, [[x - 1.5, y], [x + 1.5, y - 1]], 0.4);
	});
}

// A bidder seen from behind at (cx, 196): the back of the head and the shoulders, cut by the bottom of the room.
function bidder(s: Sheet, cx: number, look: 'bun' | 'turban' | 'bald' | 'bob', hair: string, skin: string, coat: string, paper: P[][]): string {
	const cy = 194;
	const r = 11;
	const shoulders: P[] = [[cx - 9, 204], [cx + 9, 204], [cx + 22, 212], [cx + 25, 250], [cx - 25, 250], [cx - 22, 212]];
	const neck = box(cx - 5, 200, cx + 5, 208);
	const skull = ellipse(cx, cy, r, r * 1.12, 24);
	paper.push(shoulders, skull, neck);
	tint(s, neck, skin);
	tint(s, shoulders, coat);
	const ears = [ellipse(cx - r - 0.6, cy + 2, 2.2, 3.4, 10), ellipse(cx + r + 0.6, cy + 2, 2.2, 3.4, 10)];
	for (const ear of ears) tint(s, ear, skin);
	const bun = ellipse(cx, cy - r - 3.5, 6, 5, 16);
	const wrap: P[] = [...arc(cx, cy - 1, r + 2, r * 1.12 + 5, 170, 370, 18), [cx + r * 0.8, cy + 6], [cx - r * 0.8, cy + 6]];
	if (look === 'bun') {
		paper.push(bun);
		tint(s, bun, hair);
	}
	tint(s, skull, look === 'bald' ? skin : hair);
	if (look === 'bald') tint(s, [...arc(cx, cy, r, r * 1.12, 10, 170, 12), [cx - r * 0.9, cy + 2], [cx + r * 0.9, cy + 2]], hair);
	if (look === 'turban') {
		paper.push(wrap);
		tint(s, wrap, hair);
	}
	return onAccent(s, () => {
		loop(s, shoulders, 1.3);
		draw(s, [[cx, 210], [cx, 250]], 0.5);
		for (const ear of ears) loop(s, ear, 0.8);
		loop(s, skull, 1.3);
		if (look === 'bun') {
			loop(s, bun, 1.1);
			for (const a of [200, 250, 300]) draw(s, arc(cx, cy - r - 3.5, 4, 3, a, a + 50, 4), 0.5);
			for (let i = -2; i <= 2; i++) draw(s, [[cx + i * 3, cy - r + 2], [cx + i * 4, cy + 6]], 0.45);
		}
		if (look === 'turban') {
			loop(s, wrap, 1.2);
			// The folds of the wrap cross the back of the head.
			for (let i = 0; i < 5; i++) draw(s, [[cx - r - 1 + i * 2, cy + 4 - i * 0.6], [cx - 4 + i * 4.4, cy - r - 2 + i * 1.2], [cx + r + 1.6, cy - 6 + i * 2.4]], 0.6);
		}
		if (look === 'bald') {
			draw(s, arc(cx, cy, r, r * 1.12, 10, 170, 12), 0.6);
			draw(s, arc(cx - 3, cy - 4, 3, 2, 200, 300, 5), 0.6);
		}
		if (look === 'bob') for (let i = -3; i <= 3; i++) draw(s, [[cx + i * 2, cy - r], [cx + i * 3.2, cy + r * 0.9]], 0.45);
	});
}

// A finished drawing's insides, moved (and mirrored when flip is given) into the room.
const place = (drawing: string, transform: string) => `<g transform="${transform}">${drawing.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</g>`;

// The auctioneer at the rostrum, gavel up, drawn facing right of the room before she is mirrored.
function rostrum(): string {
	const s = sheet(9811);
	const marks: string[] = [];
	const blazer: P[] = [[172, 96], [194, 96], [204, 104], [206, 116], [160, 116], [162, 104]];
	const skin = ellipse(183, 82, 8.5, 9.8, 22);
	const curls = Array.from({ length: 9 }, (_, i) => {
		const a = ((195 + i * 18.75) * Math.PI) / 180;
		return ellipse(183 + Math.cos(a) * 8.6, 80 + Math.sin(a) * 10, 3, 2.6, 10);
	});
	const sleeve: P[] = [[164, 104], [156, 82], [151, 74]];
	const gavel = [box(141, 64, 154, 70), box(146.2, 70, 148.8, 82)];
	const lectern: P[] = [[156, 114], [210, 114], [206, 168], [160, 168]];
	const top = box(154, 110, 212, 116);
	tint(s, blazer, BLUE);
	for (const curl of curls) tint(s, curl, '#e4dfd6');
	tint(s, skin, '#6e4a33');
	for (const part of gavel) tint(s, part, WOOD);
	tint(s, lectern, WOOD);
	tint(s, top, WOOD);
	const crest = ellipse(183, 138, 8, 9, 18);
	tint(s, crest, GOLD);
	marks.push(
		onAccent(s, () => {
			loop(s, blazer, 1.2);
			draw(s, [[183, 96], [183, 110]], 0.6);
			draw(s, [[178, 96], [183, 104], [188, 96]], 0.8);
			for (const curl of curls) loop(s, curl, 0.6);
			loop(s, skin, 1.2);
			loop(s, ellipse(180, 82, 2.4, 2, 10), 0.6);
			loop(s, ellipse(186, 82, 2.4, 2, 10), 0.6);
			draw(s, [[182.4, 82], [183.6, 82]], 0.5);
			dot(s, 180, 82.2, 0.6);
			dot(s, 186, 82.2, 0.6);
			draw(s, arc(183, 87, 3, 1.6, 20, 160, 6), 0.7);
			// The chain on her glasses.
			draw(s, [[177.6, 82.5], [176, 92], [178, 98]], 0.4);
			draw(s, [[188.4, 82.5], [190, 92], [188, 98]], 0.4);
			for (const part of gavel) loop(s, part, 0.9);
			loop(s, lectern, 1.4);
			loop(s, top, 1.2);
			loop(s, crest, 1);
			draw(s, [[183, 132], [183, 144]], 0.7);
			draw(s, [[178, 137], [188, 137]], 0.7);
			shade(s, [[196, 117], [207, 117], [204, 167], [195, 167]], -0.9, 2.6);
		}),
	);
	marks.push(band(sleeve, 5, BLUE));
	const fist = ellipse(151, 74, 3, 3, 10);
	tint(s, fist, '#6e4a33');
	marks.push(onAccent(s, () => loop(s, fist, 0.8)));
	return finish(s, '0 0 300 230', [], marks.join(''));
}

// The easel and the cat on it.
function easel(): string {
	const s = sheet(9821);
	const marks: string[] = [];
	const paper: P[][] = [];
	// The legs show above and below the painting only; the painting is drawn 30 higher and moved down onto the ledge.
	draw(s, [[222, 168], [226.5, 136]], 1.6);
	draw(s, [[254, 168], [249.5, 136]], 1.6);
	draw(s, [[243.6, 136], [246, 168]], 1);
	draw(s, [[237.3, 60], [238, 54], [238.7, 60]], 1.6);
	const ledge = box(206, 132, 270, 136);
	tint(s, ledge, WOOD);
	marks.push(onAccent(s, () => loop(s, ledge, 1)));
	const art = sheet(9825);
	marks.push(place(finish(art, '0 0 300 230', paper, painting(art, paper)), 'translate(0 30)'));
	return finish(s, '0 0 300 230', [], marks.join(''));
}

// Amira at the phones: her hijab, the headset over it, her laptop and the desk phone.
function phones(): string {
	const s = sheet(9831);
	const marks: string[] = [];
	const desk = box(8, 130, 112, 136);
	const front = box(12, 136, 108, 168);
	const shoulders: P[] = [[34, 108], [50, 108], [58, 116], [60, 132], [24, 132], [26, 116]];
	const face = ellipse(42, 96, 6.6, 7.6, 20);
	const hijab: P[] = [...arc(42, 96.4, 8.8, 9.8, 150, 390, 18), [52, 112], [42, 115], [32, 112]];
	const lid: P[] = [[62, 112], [88, 112], [90, 130], [60, 130]];
	tint(s, shoulders, GREEN);
	tint(s, hijab, LILAC);
	tint(s, face, '#c08a62');
	tint(s, lid, '#d6d2ca');
	tint(s, desk, WOOD);
	tint(s, front, WOOD);
	marks.push(
		onAccent(s, () => {
			loop(s, shoulders, 1.2);
			loop(s, hijab, 1.1);
			loop(s, face, 1.1);
			for (const x of [39.5, 44.5]) dot(s, x, 96, 0.7);
			draw(s, arc(42, 99, 2.2, 1.6, 20, 160, 6), 0.6);
			// The headset: the band over her hijab, the ear cup and the microphone.
			draw(s, arc(42, 96, 10.2, 11.4, 190, 350, 14), 1.4);
			loop(s, roundRect(48.6, 92, 53.4, 100, 1.6), 1);
			draw(s, [[51, 99], [49, 104], [45, 104.6]], 0.9);
			dot(s, 44.6, 104.6, 0.9);
			loop(s, lid, 1.1);
			dot(s, 75, 121, 1.3);
			loop(s, desk, 1.2);
			loop(s, front, 1.2);
			// A desk phone beside her.
			loop(s, roundRect(94, 124, 106, 130, 1.5), 0.9);
			draw(s, [[95, 124], [96, 121.5], [104, 121.5], [105, 124]], 1.1);
		}),
	);
	return finish(s, '0 0 300 230', [], marks.join(''));
}

// Three bidders in the front row.
function front(): string {
	const s = sheet(9841);
	const paper: P[][] = [];
	const marks = [
		bidder(s, 30, 'bun', '#c0603a', '#f0c8a8', GREEN, paper),
		bidder(s, 84, 'turban', BLUE, '#a8714a', CREAM, paper),
		bidder(s, 138, 'bob', '#d8d3cc', '#8d5a3b', PINK, paper),
	];
	return finish(s, '0 0 240 250', paper, marks.join(''));
}

// The room, 240 x 262: the price board's bezel across the top at (8, 10) to (232, 66), the floor at y 178, Amira's desk on the left, the rostrum in the middle, the easel on the right and the front row at the bottom.
function room(): string {
	const s = sheet(9801);
	draw(s, [[-2, 178], [242, 178.4]], 1.6);
	draw(s, [[-2, 4], [242, 3.6]], 1.4);
	loop(s, roundRect(8, 10, 232, 66, 3), 1.8);
	for (const x of [40, 200]) draw(s, [[x, 66], [x, 72]], 1.4);
	// The dado rail and the panels under it, seen only to the right of the rostrum.
	draw(s, [[170, 138], [242, 138]], 1);
	loop(s, box(176, 144, 236, 172), 0.6);
	return finish(s, '0 0 240 262', [], [place(phones(), 'translate(-6 10)'), place(rostrum(), 'translate(319 10) scale(-1 1)'), place(easel(), 'translate(-30 10)'), place(front(), 'translate(0 16)')].join(''));
}

// Your paddle and your arm, 60 x 136: the paddle's face round (30, 26), the handle down to the fist at y 66, the sleeve running on past the bottom of the room.
function paddle(): string {
	const s = sheet(9901);
	const face = ellipse(30, 26, 25, 21, 32);
	const handle = box(27, 46, 33, 72);
	const fist = roundRect(22, 60, 38, 74, 5);
	const sleeve: P[] = [[20, 72], [40, 72], [46, 136], [14, 136]];
	tint(s, face, CREAM);
	tint(s, handle, WOOD);
	tint(s, sleeve, YELLOW);
	tint(s, fist, '#8d5a3b');
	const marks = onAccent(s, () => {
		loop(s, face, 1.6);
		loop(s, handle, 1);
		loop(s, sleeve, 1.2);
		draw(s, [[21, 80], [39.6, 80]], 0.8);
		loop(s, fist, 1.2);
		for (const y of [64, 67.5, 71]) draw(s, [[24, y], [32, y]], 0.6);
	});
	return finish(s, '0 0 60 136', [face, handle, sleeve, fist], marks);
}

// The bubble Amira speaks into the phone with, 84 x 34, its tail pointing left to her.
function bubble(): string {
	const s = sheet(9951);
	const body = roundRect(6, 2, 82, 32, 9);
	const tail: P[] = [[8, 14], [0, 24], [12, 22]];
	tint(s, body, CREAM);
	tint(s, tail, CREAM);
	const marks = onAccent(s, () => {
		loop(s, body, 1.2);
		draw(s, [[7, 14], [0, 24], [11, 23]], 1.1);
	});
	return finish(s, '0 0 84 34', [body, tail], marks);
}

write('sh-lot-room', room());
write('sh-lot-paddle', paddle());
write('sh-lot-bubble', bubble());
