// The shirt printer: a heat press with a shirt laid back up, its lid open and shut, steam, the teammate who points at his back, and the line-up photo with the players' backs.
// Run from website/: node --experimental-strip-types scripts/example-art/api-form-r6-shirt.ts
import { PINK, YELLOW, arc, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, finish } from './computed-chain-kit.ts';
import { part } from './storage-key2-browser.ts';

const STEEL = '#c9cdd3';
const PLATE = '#e4e6e9';
const SKIN = '#f0c9a0';
const SKIN2 = '#c98f62';
const HAIR = '#5a4636';
const GRASS = '#a8d59a';
const SKY = '#cfe4f2';
const PRINT = '#fffdf6';

let s: Sheet = sheet(1);
let out = '';
let ox = 0;
let oy = 0;

const at = (pts: P[]): P[] => pts.map(([x, y]) => [x + ox, y + oy] as P);
const fill = (poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(at(poly), true)}"/>`);
const ink = (pts: P[], w = 1.2) => draw(s, at(pts), w);
const ring = (pts: P[], w = 1.4) => loop(s, at(pts), w);
const hatchIn = (poly: P[], angle = -0.9, gap = 2) => shade(s, at(poly), angle, gap);

/** One opaque piece in dark ink on its pastel, in both themes: later pieces cover earlier ones. */
function piece(poly: P[], colour: string, extra: () => void = () => {}, w = 1.4) {
	out += part(s, () => {
		fill(poly, colour);
		ring(poly, w);
		extra();
	});
}

function start(seed: number) {
	s = sheet(seed);
	out = '';
	ox = 0;
	oy = 0;
}

// ---------------------------------------------------------------------------------------------
// The shirt laid back up: collar at the top, sleeves out, hem at the bottom. Centre x 100.
function shirtOutline(top: number, half: number, sleeve: number, hem: number): P[] {
	const cx = 100;
	return [
		[cx - 15, top], [cx - half, top + 6], [cx - half - sleeve, top + 24], [cx - half - sleeve + 8, top + 40],
		[cx - half + 2, top + 32], [cx - half + 3, hem], [cx + half - 3, hem], [cx + half - 2, top + 32],
		[cx + half + sleeve - 8, top + 40], [cx + half + sleeve, top + 24], [cx + half, top + 6], [cx + 15, top],
		...arc(cx, top - 1, 15, 4, 0, 180, 8).reverse().map(([x, y]) => [x, 2 * top - y + 2] as P),
	];
}

// The press, 200 x 280: the base and its padded lower platen, the shirt on it, the post at the back.
{
	start(91001);
	// The base frame, outline only so dark mode keeps a dark ground.
	ring(roundRect(16, 96, 184, 274, 7), 1.7);
	ring(roundRect(24, 103, 176, 267, 4), 1.1);
	hatchIn([[176, 103], [184, 100], [184, 274], [176, 267]], -0.9, 1.8);
	hatchIn([[16, 267], [184, 267], [184, 274], [16, 274]], -0.9, 1.8);
	// Feet of the base.
	for (const x of [22, 170]) ink([[x, 274], [x, 278], [x + 8, 278], [x + 8, 274]], 1.1);
	// The post behind the hinge, and the hinge pins.
	piece(roundRect(86, 84, 114, 99, 3), STEEL, () => {
		hatchIn([[104, 84], [114, 84], [114, 99], [104, 99]], -0.9, 1.5);
	}, 1.5);
	for (const x of [62, 138]) piece(roundRect(x - 6, 93, x + 6, 101, 2), STEEL, () => {}, 1.2);
	// The shirt: yellow, a green collar and cuffs, a small club tag inside the collar.
	const top = 114;
	const half = 50;
	const sleeve = 26;
	const hem = 258;
	piece(shirtOutline(top, half, sleeve, hem), YELLOW, () => {
		// Folds and the side seams.
		ink([[100 - half + 6, top + 40], [100 - half + 9, hem - 10]], 0.6);
		ink([[100 + half - 6, top + 40], [100 + half - 9, hem - 10]], 0.6);
		ink([[70, 232], [84, 238]], 0.5);
		ink([[124, 220], [134, 228]], 0.5);
		hatchIn([[100 + half - 10, top + 40], [100 + half - 3, top + 36], [100 + half - 3, hem], [100 + half - 12, hem]], -0.9, 2.2);
	}, 1.6);
	// Collar band.
	piece([...arc(100, top + 1, 16, 5, 180, 360, 10), ...arc(100, top + 1, 13, 3, 0, -180, 10)], GREEN, () => {}, 1.1);
	// Cuffs.
	piece([[100 - half - sleeve, top + 24], [100 - half - sleeve + 5, top + 21], [100 - half - sleeve + 13, top + 37], [100 - half - sleeve + 8, top + 40]], GREEN, () => {}, 1.1);
	piece([[100 + half + sleeve, top + 24], [100 + half + sleeve - 5, top + 21], [100 + half + sleeve - 13, top + 37], [100 + half + sleeve - 8, top + 40]], GREEN, () => {}, 1.1);
	// Hem stitching.
	for (let x = 100 - half + 6; x < 100 + half - 6; x += 5) ink([[x, hem - 3], [x + 2.6, hem - 3]], 0.5);
	write('kit-press', finish(s, '0 0 200 280', [], out));
}

// ---------------------------------------------------------------------------------------------
// The lid open: tipped back past upright, its hot plate facing you, the pink handle along its far edge.
{
	start(92001);
	const plate: P[] = [[22, 98], [178, 98], [186, 32], [14, 32]];
	piece(plate, STEEL, () => {
		hatchIn([[170, 98], [178, 98], [186, 32], [176, 32]], -0.9, 1.6);
	}, 1.7);
	piece([[30, 92], [170, 92], [176, 40], [24, 40]], PLATE, () => {
		// The heating element's track, seen through the plate.
		for (const k of [0, 1, 2]) ink([[44 + k * 4, 82 - k * 12], [156 - k * 4, 82 - k * 12]], 0.6);
		ink([[44, 82], [40, 70], [44, 58]], 0.6);
		ink([[156, 82], [160, 70], [156, 58]], 0.6);
	}, 1.2);
	// Brackets up to the handle.
	for (const x of [64, 136]) piece([[x - 4, 34], [x + 4, 34], [x + 5, 18], [x - 5, 18]], STEEL, () => {}, 1.2);
	// The handle: a long pink grip with ridges.
	piece(roundRect(50, 6, 150, 22, 7), PINK, () => {
		for (let x = 60; x <= 140; x += 8) ink([[x, 9], [x, 19]], 0.6);
		hatchIn([[50, 17], [150, 17], [150, 22], [50, 22]], -0.9, 1.6);
	}, 1.7);
	write('kit-lid-open', finish(s, '0 0 200 280', [], out));
}

// ---------------------------------------------------------------------------------------------
// The lid shut: the hood down over the platen, its dial and display, the handle at the front.
{
	start(93001);
	piece(roundRect(14, 92, 186, 268, 8), STEEL, () => {
		ink(roundRect(22, 100, 178, 260, 5).concat([[27, 100]]), 0.8);
		hatchIn([[176, 100], [186, 96], [186, 268], [176, 260]], -0.9, 1.6);
		hatchIn([[14, 260], [186, 260], [186, 268], [14, 268]], -0.9, 1.6);
	}, 1.8);
	// The control box on the hood: a display and a dial.
	piece(roundRect(70, 140, 130, 176, 4), PLATE, () => {}, 1.3);
	piece(roundRect(76, 146, 112, 162, 2), '#3b3a36', () => {}, 1);
	piece(ellipse(121, 154, 5, 5, 16), STEEL, () => ink([[121, 154], [123, 150]], 0.9), 1.1);
	// Brackets down to the handle.
	for (const x of [64, 136]) piece([[x - 4, 262], [x + 4, 262], [x + 5, 268], [x - 5, 268]], STEEL, () => {}, 1.2);
	piece(roundRect(50, 264, 150, 278, 6), PINK, () => {
		for (let x = 60; x <= 140; x += 8) ink([[x, 267], [x, 275]], 0.6);
	}, 1.7);
	write('kit-lid-shut', finish(s, '0 0 200 280', [], out));
}

// ---------------------------------------------------------------------------------------------
// Steam: curls rising off the shut lid's edges, outline only.
{
	start(94001);
	const curl = (x: number, y: number, k: number) => {
		ink([[x, y], [x - 3 * k, y - 6 * k], [x + 2 * k, y - 12 * k], [x - 2 * k, y - 18 * k], [x + 3 * k, y - 25 * k]], 1.1);
		ink([[x + 5 * k, y - 2 * k], [x + 2 * k, y - 8 * k], [x + 7 * k, y - 14 * k]], 0.8);
	};
	for (const [x, y, k] of [[20, 112, 1.2], [24, 190, 1], [180, 130, 1.1], [176, 214, 1], [60, 94, 1], [140, 94, 1.1], [100, 90, 1.3]] as const) curl(x, y, k);
	write('kit-steam', finish(s, '0 0 200 280', [], out));
}

// ---------------------------------------------------------------------------------------------
// Letters drawn in ink for Gaz's back: each glyph in a 1 x 1.4 box, scaled by k at (x, y).
const GLYPHS: Record<string, P[][]> = {
	G: [[[1, 0.2], [0.7, 0], [0.3, 0], [0, 0.35], [0, 1.05], [0.3, 1.4], [0.7, 1.4], [1, 1.15], [1, 0.75], [0.55, 0.75]]],
	A: [[[0, 1.4], [0.5, 0], [1, 1.4]], [[0.2, 0.9], [0.8, 0.9]]],
	Z: [[[0.05, 0], [1, 0], [0, 1.4], [0.95, 1.4]]],
	'7': [[[0, 0], [1, 0], [0.4, 1.4]], [[0.3, 0.7], [0.85, 0.7]]],
};
function letters(text: string, x: number, y: number, k: number, gap: number, w: number) {
	[...text].forEach((glyph, index) => {
		for (const stroke of GLYPHS[glyph]) ink(stroke.map(([gx, gy]) => [x + index * (k + gap) + gx * k, y + gy * k] as P), w);
	});
}

// ---------------------------------------------------------------------------------------------
// Gaz, 110 x 120, waist up, from behind: bald, glancing back over his left shoulder with a grin,
// both thumbs jabbing at GAZ 7 on his own back.
{
	start(95001);
	const cx = 55;
	const skin = SKIN2;
	// Upper arms behind the shirt's sleeves.
	piece([[10, 62], [6, 92], [14, 104], [20, 100], [18, 70]], skin, () => {}, 1.3);
	piece([[100, 62], [104, 92], [96, 104], [90, 100], [92, 70]], skin, () => {}, 1.3);
	// The shirt's back.
	piece([[8, 66], [18, 50], [36, 44], [74, 44], [92, 50], [102, 66], [92, 72], [90, 120], [20, 120], [18, 72]], YELLOW, () => {
		hatchIn([[84, 54], [92, 56], [90, 120], [82, 120]], -0.9, 2.2);
		letters('GAZ', 37, 56, 9, 3.5, 1.9);
		letters('7', 43, 74, 22, 0, 3.2);
	}, 1.7);
	piece([...arc(cx, 44, 12, 3.5, 180, 360, 8), ...arc(cx, 44.5, 10, 2, 0, -180, 8)], GREEN, () => {}, 1);
	// Forearms coming in to the small of his back, fists with the thumbs up at the number.
	piece([[14, 104], [20, 100], [38, 108], [36, 114]], skin, () => {}, 1.3);
	piece([[96, 104], [90, 100], [72, 108], [74, 114]], skin, () => {}, 1.3);
	piece(roundRect(34, 104, 46, 116, 4), skin, () => ink([[37, 108], [44, 108]], 0.6), 1.3);
	piece(roundRect(64, 104, 76, 116, 4), skin, () => ink([[66, 108], [73, 108]], 0.6), 1.3);
	piece([[41, 105], [44, 94], [47, 95], [45, 106]], skin, () => {}, 1.1);
	piece([[69, 105], [66, 94], [63, 95], [65, 106]], skin, () => {}, 1.1);
	// Neck and the bald head, turned so his face shows on the left.
	piece([[47, 30], [63, 30], [64, 45], [46, 45]], skin, () => {}, 1.3);
	piece(ellipse(cx, 20, 15, 17, 30), skin, () => {
		hatchIn([[cx + 6, 6], [cx + 15, 16], [cx + 13, 30], [cx + 6, 34]], -0.9, 2);
		// Ear at the back of his head, and the face round the left edge: brow, eye, nose, grin.
		ink(arc(cx + 2, 21, 3.4, 5, -90, 90, 8), 1.1);
		ink([[cx - 13, 14], [cx - 8, 13]], 1.1);
		ink(ellipse(cx - 10, 18, 1.2, 1.4, 8).concat([[cx - 8.8, 18]]), 1.2);
		ink([[cx - 13, 26], [cx - 8, 28], [cx - 5, 26]], 1.2);
		ink(arc(cx, 8, 4, 2, 200, 340, 6), 0.6);
	}, 1.6);
	// His nose past the edge of his head.
	ink([[cx - 14.6, 17], [cx - 18, 22], [cx - 14.6, 23]], 1.2);
	write('kit-gaz', finish(s, '0 0 110 120', [], out));
}

// ---------------------------------------------------------------------------------------------
// The line-up photo, 200 x 280: a white-bordered print, a pitch with a goal and a hedge behind.
{
	start(96001);
	piece(roundRect(4, 6, 196, 240, 3), PRINT, () => {
		hatchIn([[190, 10], [196, 8], [196, 240], [190, 236]], -0.9, 2);
	}, 1.6);
	piece([[12, 14], [188, 14], [188, 206], [12, 206]], SKY, () => {
		ink(arc(40, 40, 12, 6, 180, 360, 10).concat(arc(54, 40, 8, 5, 200, 360, 8)), 0.9);
		ink(arc(150, 32, 14, 6, 180, 360, 10).concat(arc(166, 32, 8, 4, 200, 360, 8)), 0.9);
	}, 1.1);
	piece([[12, 92], [188, 88], [188, 104], [12, 108]], GREEN, () => {
		for (let x = 18; x < 186; x += 9) ink(arc(x, 94, 4, 3, 180, 360, 6), 0.6);
	}, 1);
	piece([[12, 104], [188, 100], [188, 206], [12, 206]], GRASS, () => {
		for (let y = 116; y < 204; y += 14) ink([[16, y], [184, y - 2]], 0.4);
		// The goal they are facing.
		ink([[56, 112], [56, 64], [144, 64], [144, 112]], 1.6);
	}, 1);
	out += part(s, () => {
		for (let x = 64; x < 144; x += 8) ink([[x, 66], [x - 1, 110]], 0.4);
		for (let y = 72; y < 112; y += 8) ink([[58, y], [142, y]], 0.4);
	});
	// The crest on the print's caption strip: a shield with a duck.
	piece([[16, 214], [30, 214], [30, 225], [23, 231], [16, 225]], YELLOW, () => {
		ink(arc(22.5, 222.5, 4.5, 3, 0, 180, 6), 0.8);
		ink(arc(25.6, 218.6, 2, 2, 0, 360, 8), 0.8);
		ink([[27.4, 218.4], [29.4, 219.2]], 0.8);
	}, 1.2);
	write('kit-photo', finish(s, '0 0 200 280', [], out));
}

// ---------------------------------------------------------------------------------------------
// The players from behind, one 40 x 80 cell each, picked by shirt number % 7: bald (Gaz, 7),
// curls (1), short (9), ponytail, bun (4), flat-top, buzz with a headband.
{
	start(97001);
	const looks = ['bald', 'curls', 'short', 'tail', 'bun', 'flat', 'band'] as const;
	looks.forEach((look, index) => {
		ox = index * 40;
		oy = 0;
		const cx = 20;
		const skin = [SKIN2, SKIN, '#8a5a3c', SKIN, SKIN2, '#e8b896', '#8a5a3c'][index];
		piece([[3, 40], [1, 66], [5, 80], [11, 80], [10, 44]], skin, () => {}, 1.2);
		piece([[37, 40], [39, 66], [35, 80], [29, 80], [30, 44]], skin, () => {}, 1.2);
		piece([[1, 44], [7, 32], [15, 29], [25, 29], [33, 32], [39, 44], [34, 50], [33, 80], [7, 80], [6, 50]], YELLOW, () => {
			hatchIn([[29, 34], [33, 34], [33, 80], [28, 80]], -0.9, 2);
		}, 1.4);
		piece([...arc(cx, 29, 6, 2, 180, 360, 6), ...arc(cx, 29.5, 5, 1.2, 0, -180, 6)], GREEN, () => {}, 0.9);
		piece([[16, 22], [24, 22], [25, 30], [15, 30]], skin, () => {}, 1);
		const head = ellipse(cx, 15, 9, 10.5, 24);
		const cap: P[] = [...arc(cx, 15, 9.4, 10.8, 180, 360, 12), [29, 17], [24, 14], [16, 14], [11, 17]];
		if (look === 'bald') {
			piece(head, skin, () => {
				hatchIn([[24, 8], [29, 14], [27, 22], [23, 24]], -0.9, 1.8);
				ink(arc(cx, 9, 3, 1.5, 200, 340, 5), 0.6);
			}, 1.3);
		} else if (look === 'curls') {
			piece(head, HAIR, () => {
				for (let k = 0; k < 9; k++) {
					const a = (k / 9) * Math.PI * 2;
					ink(ellipse(cx + Math.cos(a) * 6, 15 + Math.sin(a) * 7, 2.4, 2.2, 8).concat([[cx + Math.cos(a) * 6 + 2.4, 15 + Math.sin(a) * 7]]), 0.6);
				}
			}, 1.3);
		} else if (look === 'tail' || look === 'bun') {
			if (look === 'tail') piece([[17, 22], [23, 22], [24, 38], [20, 42], [16, 38]], HAIR, () => {}, 1.1);
			piece(head, HAIR, () => {
				for (const dx of [-4, 0, 4]) ink([[cx + dx, 6], [cx + dx * 0.6, 22]], 0.5);
			}, 1.3);
			if (look === 'tail') piece(roundRect(17, 21, 23, 24, 1), PINK, () => {}, 0.8);
			if (look === 'bun') piece(ellipse(cx, 5, 5, 4, 14), HAIR, () => {}, 1.1);
		} else if (look === 'flat') {
			piece(head, skin, () => {}, 1.3);
			piece([[10.5, 12], [11, 2], [29, 2], [29.5, 12], [26, 10], [14, 10]], HAIR, () => {
				for (let x = 13; x < 28; x += 3) ink([[x, 3], [x, 9]], 0.5);
			}, 1.2);
		} else {
			piece(head, skin, () => {}, 1.3);
			piece(cap, HAIR, () => {
				for (const dx of [-5, -1, 3]) ink([[cx + dx, 6], [cx + dx + 2, 12]], 0.5);
			}, 1.3);
			if (look === 'band') piece([[11, 13], [29, 13], [29, 17], [11, 17]], GREEN, () => {}, 1);
		}
		for (const side of [-1, 1]) ink(arc(cx + side * 9, 16, 2, 3.4, side < 0 ? 90 : -90, side < 0 ? 270 : 90, 6), 0.9);
	});
	ox = 0;
	write('kit-backs', finish(s, '0 0 280 80', [], out));
}
