// The frozen video call, for the Async "when loading fails" sample: a laptop with one colleague full frame (six faces, every one caught mid-word), signal bars, and below it a house with the wifi router, the back door and the garden, and you carrying the laptop.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The scene is 240 x 300. The laptop's screen is x 22 to 218, y 12 to 136. The house floor is y 290; the router sits at x 19 and step k stands at x 40 + 20k; the back door is at x 146 to 156, between steps 5 and 6.
const FLOOR = 290;
const DOOR = 146;
const WALL = '#e8e1f2';
const SKIN = '#f6cfb0';
const HAIR = '#d9a46c';
const GREY = '#c9ccd2';

function scene(): string {
	const s = sheet(4101);
	const paper: P[][] = [];
	let marks = '';

	// The laptop: lid, screen edge, camera, and the keyboard deck.
	const lid = roundRect(14, 4, 226, 146, 8);
	const deck: P[] = [[4, 146], [236, 146], [229, 160], [11, 160]];
	paper.push(lid, deck);
	loop(s, lid, 1.9);
	loop(s, roundRect(21, 11, 219, 137, 3), 1.1);
	dot(s, 120, 7.5, 1.3);
	loop(s, deck, 1.7);
	draw(s, [[100, 147], [102, 151], [138, 151], [140, 147]], 1);
	shade(s, [[11, 156], [229, 156], [229, 160], [11, 160]], -0.9, 1.6);

	// The room: back wall, skirting, window, a picture and the sofa.
	const room = box(0, 168, DOOR, FLOOR);
	dab(s, room, WALL);
	marks += onAccent(s, () => {
		loop(s, room, 1.6);
		draw(s, [[0, FLOOR - 6], [DOOR, FLOOR - 6]], 0.8);
		const glass = box(56, 182, 92, 214);
		loop(s, glass, 1.3);
		draw(s, [[74, 182], [74, 214]], 0.9);
		draw(s, [[56, 198], [92, 198]], 0.9);
		draw(s, [[52, 216], [96, 216]], 1.4);
		loop(s, box(112, 186, 132, 204), 1.1);
		draw(s, [[115, 201], [121, 192], [125, 197], [129, 190]], 0.8);
		const sofa: P[] = [[48, 262], [50, 244], [104, 244], [106, 262], [110, 262], [110, 284], [44, 284], [44, 262]];
		loop(s, sofa, 1.4);
		draw(s, [[50, 262], [104, 262]], 1);
		draw(s, [[77, 262], [77, 284]], 0.8);
		shade(s, [[50, 263], [104, 263], [104, 283], [50, 283]], -0.9, 2.6);
	});

	// The router on its shelf, three arcs of signal reaching for the door.
	const router = roundRect(8, 226, 30, 236, 2);
	dab(s, router, GREY);
	marks += onAccent(s, () => {
		loop(s, router, 1.3);
		for (const x of [12, 26]) draw(s, [[x, 226], [x + (x < 19 ? -3 : 3), 214]], 1.2);
		for (const x of [14, 18, 22]) dot(s, x, 231, 0.8);
		draw(s, [[3, 237], [36, 237]], 1.8);
		draw(s, [[7, 237], [7, 243]], 1);
		draw(s, [[32, 237], [32, 243]], 1);
		for (const r of [8, 14, 20]) draw(s, arc(19, 214, r, r, -150, -30, 8), 1.3);
	});

	// The open back door, then the garden: a fence, a tree, a cloud and the grass.
	marks += onAccent(s, () => {
		loop(s, box(DOOR, 196, DOOR + 10, FLOOR), 1.4);
		const leaf: P[] = [[DOOR + 10, 196], [DOOR + 30, 206], [DOOR + 30, FLOOR + 4], [DOOR + 10, FLOOR]];
		loop(s, leaf, 1.3);
		dot(s, DOOR + 26, 248, 1.3);
	});
	draw(s, [[0, FLOOR], [240, FLOOR + 0.5]], 1.8);
	shade(s, box(0, FLOOR + 1.5, 240, 300), 0.6, 3.2);
	for (let x = 180; x < 240; x += 14) {
		draw(s, [[x, 260], [x, FLOOR]], 1);
		draw(s, [[x - 2, 263], [x, 258], [x + 2, 263]], 0.9);
	}
	draw(s, [[178, 268], [240, 268]], 0.9);
	draw(s, [[178, 280], [240, 280]], 0.9);
	const crown = ellipse(214, 214, 22, 20, 22);
	dab(s, crown, GREEN);
	marks += onAccent(s, () => {
		loop(s, crown, 1.4);
		for (const [x, y] of [[204, 208], [220, 220], [212, 202], [226, 206]]) draw(s, arc(x, y, 4, 3, 200, 340, 6), 0.8);
	});
	draw(s, [[211, 233], [210, 262], [208, FLOOR]], 1.6);
	draw(s, [[218, 233], [217, 262], [220, FLOOR]], 1.6);
	draw(s, [...arc(176, 186, 7, 6, 160, 360, 8), ...arc(188, 182, 9, 8, 200, 360, 8), ...arc(200, 187, 7, 6, 200, 380, 8), [170, 190]], 1.1);
	for (const x of [160, 172, 196, 232])
		for (const [dx, dy] of [[-2, -5], [0, -7], [2.5, -4]]) draw(s, [[x, FLOOR], [x + dx, FLOOR + dy]], 0.9);

	return finish(s, '0 0 240 300', paper, marks);
}

// Her face for one frame: eyes, brows and mouth, caught mid-word.
type Face = {
	eyes: 'open' | 'wide' | 'squint' | 'shut' | 'wink';
	brows: number;
	mouth: 'smile' | 'oo' | 'ee' | 'half' | 'ah' | 'fff';
};

const faces: Face[] = [
	{ eyes: 'open', brows: 0, mouth: 'smile' },
	{ eyes: 'wide', brows: 3, mouth: 'oo' },
	{ eyes: 'squint', brows: -1, mouth: 'ee' },
	{ eyes: 'shut', brows: 4, mouth: 'half' },
	{ eyes: 'wide', brows: 6, mouth: 'ah' },
	{ eyes: 'wink', brows: 2, mouth: 'fff' },
];

// One frame of the call, 196 x 124, her room behind her; she is drawn at 1.65 times around (98, 56), so she fills the frame.
function frame(s: Sheet, ox: number, face: Face): string {
	const at = (x: number, y: number): P => [ox + x, y];
	const Z = 1.65;
	const her = (x: number, y: number): P => [ox + 98 + (x - 98) * Z, 68 + (y - 56) * Z];
	const round = (x: number, y: number, rx: number, ry: number, n = 14) => ellipse(x, y, rx, ry, n).map(([px, py]) => her(px, py));
	const bend = (x: number, y: number, rx: number, ry: number, a: number, b: number, n = 8) => arc(x, y, rx, ry, a, b, n).map(([px, py]) => her(px, py));
	const wall = box(ox, 0, ox + 196, 124);
	dab(s, wall, '#dfe9e4');
	const cx = 98;
	const cy = 56;
	const head = round(cx, cy, 25, 30, 36);
	const hair: P[] = [...bend(cx, cy - 2, 34, 38, 150, 390, 22), her(cx + 30, cy + 26), her(cx + 22, cy + 22), her(cx - 22, cy + 22), her(cx - 30, cy + 26)];
	const body: P[] = [her(cx - 58, 124), her(cx - 52, 100), her(cx - 18, 88), her(cx + 18, 88), her(cx + 52, 100), her(cx + 58, 124)];
	const pot: P[] = [at(10, 74), at(30, 74), at(27, 94), at(13, 94)];
	dab(s, hair, HAIR);
	dab(s, body, PINK);
	dab(s, head, SKIN);
	dab(s, pot, YELLOW);
	return onAccent(s, () => {
		// The shelf and plant behind her, a frame on the wall.
		draw(s, [at(2, 95), at(44, 95)], 1.3);
		loop(s, pot, 1.1);
		for (const [dx, dy] of [[-8, -16], [-2, -22], [5, -18], [10, -10], [-12, -7]]) draw(s, [at(20, 74), at(20 + dx, 74 + dy)], 1);
		loop(s, box(ox + 162, 46, ox + 190, 72), 1.1);
		draw(s, [at(165, 69), at(171, 58), at(176, 64), at(181, 54), at(187, 69)], 0.8);

		// Hair behind, shoulders and cardigan, neck, head.
		loop(s, hair, 1.6);
		loop(s, body, 1.7);
		draw(s, [her(cx - 12, 90), her(cx - 4, 124)], 1.1);
		draw(s, [her(cx + 12, 90), her(cx + 4, 124)], 1.1);
		draw(s, [her(cx - 9, 80), her(cx - 10, 90)], 1.4);
		draw(s, [her(cx + 9, 80), her(cx + 10, 90)], 1.4);
		dab(s, head, SKIN);
		loop(s, head, 1.7);
		for (const side of [-1, 1]) draw(s, bend(cx + side * 25, cy + 2, 4, 6, side < 0 ? 90 : -90, side < 0 ? 270 : 90), 1.2);
		const fringe = bend(cx, cy - 14, 26, 18, 190, 350, 12);
		draw(s, fringe, 1.4);
		shade(s, [...fringe, her(cx + 10, cy - 22), her(cx - 14, cy - 20)], 0.6, 2.6);

		// Brows, eyes, glasses, nose, mouth.
		const ey = cy - 2;
		for (const side of [-1, 1]) {
			const x = cx + side * 10;
			const lift = face.brows * (side < 0 ? 1 : 0.6);
			draw(s, [her(x - 5, ey - 9 - lift), her(x, ey - 11 - lift), her(x + 5, ey - 9 - lift)], 1.5);
			const shut = face.eyes === 'shut' || (face.eyes === 'wink' && side > 0);
			if (shut) draw(s, bend(x, ey, 4, 2, 10, 170, 6), 1.4);
			else if (face.eyes === 'squint') draw(s, [her(x - 4, ey), her(x + 4, ey - 0.5)], 1.6);
			else if (face.eyes === 'wide') {
				loop(s, round(x, ey, 3.8, 4.6), 1.1);
				dot(s, ...her(x, ey + 0.6), 1.8);
			} else dot(s, ...her(x, ey), 2);
			loop(s, round(x, ey, 7.5, 6.5, 18), 1.2);
		}
		draw(s, [her(cx - 2.5, ey), her(cx + 2.5, ey)], 1.1);
		draw(s, [her(cx, ey + 4), her(cx - 3, ey + 11), her(cx + 1.5, ey + 12)], 1.2);
		const my = cy + 18;
		if (face.mouth === 'smile') draw(s, bend(cx, my - 4, 8, 5, 20, 160), 1.6);
		if (face.mouth === 'oo') loop(s, round(cx, my, 3.4, 4.2, 12), 1.6);
		if (face.mouth === 'ee') {
			loop(s, [...bend(cx, my - 2, 10, 2, 180, 360), ...bend(cx, my - 2, 10, 5, 0, 180)], 1.5);
			draw(s, [her(cx - 9, my), her(cx + 9, my)], 0.9);
		}
		if (face.mouth === 'half') {
			loop(s, round(cx + 1, my, 6, 3.4), 1.5);
			shade(s, round(cx + 1, my + 0.5, 4.5, 2.2, 10), 0.4, 1.2);
		}
		if (face.mouth === 'ah') {
			loop(s, round(cx, my + 1, 7, 7.5, 16), 1.6);
			shade(s, round(cx, my + 2, 5.5, 5.5, 12), 0.4, 1.1);
		}
		if (face.mouth === 'fff') {
			draw(s, [her(cx - 8, my - 1), her(cx + 6, my - 3)], 1.5);
			draw(s, [her(cx - 7, my + 1), her(cx + 5, my - 1)], 1);
			draw(s, [her(cx - 4, my + 3), her(cx + 3, my + 2.5)], 1.1);
		}
	});
}

function feed(): string {
	const s = sheet(4201);
	const marks = faces.map((face, k) => frame(s, k * 196, face)).join('');
	return finish(s, `0 0 ${faces.length * 196} 124`, [], marks);
}

// Signal bars, 24 x 18 each: none, one, two, three.
function bars(): string {
	const s = sheet(4301);
	for (let k = 0; k < 4; k++)
		for (let b = 0; b < 3; b++) {
			const x = k * 24 + 5 + b * 6;
			const bar = box(x, 15 - (b + 1) * 4, x + 4, 15);
			if (b < k) shade(s, bar, -0.9, 0.9);
			loop(s, bar, 0.9);
		}
	return finish(s, '0 0 96 18', []);
}

// You, 44 x 64, carrying the laptop open in both hands.
function you(): string {
	const s = sheet(4401);
	const shirt: P[] = [[10, 50], [12, 26], [22, 22], [32, 26], [34, 50]];
	const lid = roundRect(7, 28, 37, 46, 2);
	const head = ellipse(22, 13, 8, 9, 20);
	dab(s, shirt, YELLOW);
	dab(s, head, SKIN);
	dab(s, lid, BLUE);
	const marks = onAccent(s, () => {
		loop(s, shirt, 1.4);
		loop(s, head, 1.4);
		draw(s, [...arc(22, 11, 9, 8, 190, 350, 8), [26, 8], [19, 9]], 1.2);
		dot(s, 19, 14, 0.9);
		dot(s, 25, 14, 0.9);
		loop(s, lid, 1.4);
		dot(s, 22, 37, 1);
		draw(s, [[7, 46], [37, 46]], 1.6);
		draw(s, [[16, 50], [15, 62], [11, 63]], 1.4);
		draw(s, [[28, 50], [29, 62], [33, 63]], 1.4);
	});
	return finish(s, '0 0 44 64', [shirt, head, lid], marks);
}

write('as-call-scene', scene());
write('as-call-feed', feed());
write('as-call-bars', bars());
write('as-call-you', you());
