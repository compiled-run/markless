// Twenty-one at a card table: the felt with its shoe, tray, rail and printed marks; the card faces; the dealer's dealing hand; chips; the verdict marker.
// Run from website/: node --experimental-strip-types scripts/example-art/api-endpoint-r6-twentyone.ts
import { PINK, YELLOW, arc, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish } from './computed-chain-kit.ts';
import { part } from './storage-key2-browser.ts';

const CARD = '#fffaf0';
const SKIN = '#f0c9a0';
const SHIRT = '#f4f1ea';
const WOOD = '#d4a878';
const LEATHER = '#c08a5e';
const TRAY = '#e6dcc4';
const PIP = '#3b342d';
const FELT = '<style>.p{fill:#9fcb95}@media(prefers-color-scheme:dark){.p{fill:#1f3b2d}}</style>';

let s: Sheet = sheet(1);
let ox = 0;
let oy = 0;
let out = '';

const at = (pts: P[]): P[] => pts.map(([x, y]) => [x + ox, y + oy] as P);
const fill = (poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(at(poly), true)}"/>`);
const ink = (pts: P[], w = 1.2) => draw(s, at(pts), w);
const ring = (pts: P[], w = 1.4) => loop(s, at(pts), w);
const hatchIn = (poly: P[], angle = -0.9, gap = 2) => shade(s, at(poly), angle, gap);

/** One opaque piece in dark ink: later pieces cover earlier ones. */
function piece(poly: P[], colour: string, extra: () => void = () => {}, w = 1.4) {
	out += part(s, () => {
		fill(poly, colour);
		ring(poly, w);
		extra();
	});
}

function capsule(a: P, b: P, ra: number, rb: number): P[] {
	const deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
	return [...arc(b[0], b[1], rb, rb, deg - 90, deg + 90, 7), ...arc(a[0], a[1], ra, ra, deg + 90, deg + 270, 7)];
}

// ---------------------------------------------------------------------------------------------
// Suit pips, centred on (x, y), k high from centre to tip.
function heart(x: number, y: number, k: number): P[] {
	const r = k * 0.52;
	return [...arc(x - r, y - k * 0.3, r, r, 140, 360, 9), ...arc(x + r, y - k * 0.3, r, r, 180, 400, 9), [x, y + k]];
}

function pip(suit: string, x: number, y: number, k: number, w = 1) {
	if (suit === 'hearts') piece(heart(x, y, k), RED, () => {}, w);
	if (suit === 'diamonds') piece([[x, y - k], [x + k * 0.72, y], [x, y + k], [x - k * 0.72, y]], RED, () => {}, w);
	if (suit === 'spades') {
		piece([[x, y + k * 0.2], [x + k * 0.38, y + k * 1.05], [x - k * 0.38, y + k * 1.05]], PIP, () => {}, w * 0.8);
		piece(heart(x, y, k).map(([px, py]) => [px, 2 * y - py] as P), PIP, () => {}, w);
	}
	if (suit === 'clubs') {
		piece([[x, y + k * 0.1], [x + k * 0.38, y + k * 1.05], [x - k * 0.38, y + k * 1.05]], PIP, () => {}, w * 0.8);
		const r = k * 0.42;
		for (const [dx, dy] of [[0, -0.5], [-0.5, 0.18], [0.5, 0.18]] as const) piece(ellipse(x + dx * k, y + dy * k, r, r, 12), PIP, () => {}, w);
	}
}

// ---------------------------------------------------------------------------------------------
// The felt, 220 x 250, from your seat: the dealer's side at the top with the chip tray and the shoe
// under the dealer's left hand, the printed arc, the betting circle, the two signals, the rail.
{
	s = sheet(71001);
	out = '';
	ox = 0;
	oy = 0;
	// Printed on the felt: the arc, the betting circle, and the two hand signals.
	ink(arc(110, 4, 102, 92, 18, 162, 40), 1.1);
	ink(arc(110, 4, 106, 96, 17, 163, 40), 0.7);
	ink(ellipse(110, 204, 21, 15, 36).concat([[131, 204]]), 1.2);
	ink(ellipse(110, 204, 24, 17.5, 36).concat([[134, 204]]), 0.7);
	// Tap: the back of a hand, one finger down on the felt, and the rings the tap makes.
	{
		const [x, y] = [32, 204];
		const hand: P[] = [
			[x - 3.4, y - 3], [x - 3.6, y - 15], [x - 9, y - 16], [x - 11, y - 21], [x - 10, y - 30],
			[x + 8, y - 30], [x + 10, y - 24], [x + 9.4, y - 17], [x + 6, y - 15], [x + 1.4, y - 15], [x + 1.4, y - 3],
		];
		ink(hand.concat([hand[0]]), 1.2);
		ink(arc(x - 1, y - 3, 2.4, 2, 0, 180, 6), 1.2);
		for (const dx of [0, 4.4]) ink(arc(x + 3 + dx, y - 16.4, 2.2, 1.6, 0, 180, 6), 0.8);
		ink([[x - 10, y - 21], [x - 4.6, y - 19.4], [x - 2, y - 21]], 0.8);
		ink([[x - 8, y - 30], [x - 8, y - 37]], 1);
		ink([[x + 6, y - 30], [x + 7, y - 37]], 1);
		ink(arc(x - 1, y + 1, 6.5, 2.2, 0, 180, 10), 0.9);
		ink(arc(x - 1, y + 1, 11, 3.6, 15, 165, 12), 0.7);
	}
	// Wave: a flat hand seen from above, palm down, and arrows for the sweep.
	{
		const [x, y] = [188, 180];
		const palm: P[] = [[x - 14, y - 6], [x - 2, y - 8], [x + 13, y - 7.5], [x + 15, y - 4], [x + 14, y + 4], [x + 2, y + 5], [x - 3, y + 9], [x - 7, y + 8], [x - 8, y + 4], [x - 14, y + 5]];
		ink(palm.concat([palm[0]]), 1.2);
		for (const dy of [-4.4, -1.2, 1.8]) ink([[x + 2, y + dy], [x + 13.6, y + dy]], 0.6);
		ink([[x - 22, y + 15], [x + 22, y + 15]], 1.1);
		ink([[x - 17, y + 11.5], [x - 22, y + 15], [x - 17, y + 18.5]], 1.1);
		ink([[x + 17, y + 11.5], [x + 22, y + 15], [x + 17, y + 18.5]], 1.1);
	}
	// The chip tray on the dealer's side, its columns of chips.
	piece(roundRect(58, -6, 152, 18, 4), TRAY, () => {
		hatchIn([[58, 12], [152, 12], [152, 18], [58, 18]], -0.9, 1.6);
	}, 1.5);
	[RED, BLUE, GREEN, YELLOW, PINK, CARD, RED, BLUE, GREEN].forEach((colour, i) => {
		const x = 62 + i * 9.8;
		piece(roundRect(x, -4, x + 8.2, 14, 3), colour, () => {
			for (let y = -1; y < 13; y += 2.4) ink([[x + 1, y], [x + 7.2, y]], 0.45);
		}, 1);
	});
	// The shoe, its mouth towards the middle of the table, a card waiting in it.
	piece([[172, 2], [214, 2], [214, 46], [176, 46], [170, 40], [170, 8]], WOOD, () => {
		hatchIn([[206, 4], [214, 4], [214, 46], [206, 46]], -0.9, 1.6);
		ink([[176, 8], [208, 8]], 0.7);
		ink([[176, 40], [208, 40]], 0.7);
	}, 1.6);
	piece([[164, 14], [176, 12], [176, 42], [164, 40]], '#5a5046', () => {}, 1.3);
	piece([[160, 17], [175, 16], [175, 38], [160, 37]], BLUE, () => {
		for (let k = 0; k < 4; k++) ink([[161, 19 + k * 5], [174, 18 + k * 5]], 0.5);
	}, 1.1);
	// The dealer's left hand, resting on the shoe, the white sleeve coming in from the top.
	piece([[184, -6], [206, -6], [204, 8], [186, 8]], SHIRT, () => {
		hatchIn([[198, -6], [206, -6], [204, 8], [198, 8]], -0.9, 1.4);
	}, 1.4);
	piece([[185, 7], [205, 7], [205, 11], [185, 11]], SHIRT, () => {}, 1.2);
	piece([[184, 10], [206, 10], [207, 20], [200, 26], [188, 26], [183, 20]], SKIN, () => {
		for (const x of [188, 193, 198, 203]) ink([[x, 20], [x - 0.6, 25]], 0.6);
	}, 1.3);
	for (const [x, len] of [[187, 7], [192, 8.5], [197, 8.5], [202, 7]] as const) {
		piece(capsule([x, 22], [x - 0.8, 22 + len], 2.3, 2.1), SKIN, () => {}, 1.1);
	}
	piece(capsule([183, 16], [178, 24], 2.6, 2.2), SKIN, () => {}, 1.1);
	// The padded rail in front of you, bowing towards you in the middle.
	const top = Array.from({ length: 23 }, (_, i) => [-2 + i * 10.6, 228 + 12 * Math.sin((Math.PI * i) / 22)] as P);
	const rail: P[] = [...top, [222, 254], [-2, 254]];
	piece(rail, LEATHER, () => {
		const stitch = top.map(([x, y]) => [x, y + 4] as P);
		for (let i = 0; i < stitch.length - 1; i++) {
			const [a, b] = [stitch[i], stitch[i + 1]];
			ink([a, [a[0] + (b[0] - a[0]) * 0.5, a[1] + (b[1] - a[1]) * 0.5]], 0.6);
		}
		hatchIn([[-2, 244], [222, 244], [222, 254], [-2, 254]], -0.9, 1.8);
	}, 1.6);
	write('twentyone-felt', finish(s, '0 0 220 250', [box(-2, -2, 222, 252)], out).replace('</svg>', `${FELT}</svg>`));
}

// ---------------------------------------------------------------------------------------------
// The cards, one 34 x 48 cell each: spades, hearts, diamonds, clubs, and the back.
{
	s = sheet(72001);
	out = '';
	['spades', 'hearts', 'diamonds', 'clubs', 'back'].forEach((suit, index) => {
		ox = index * 34;
		oy = 0;
		const edge = roundRect(1.2, 1.2, 32.8, 46.8, 3.4);
		if (suit === 'back') {
			piece(edge, CARD, () => {}, 1.4);
			piece(roundRect(4, 4, 30, 44, 2), BLUE, () => {
				for (let x = 8; x < 28; x += 6) {
					for (let y = 9; y < 42; y += 6.5) ink([[x, y - 2.6], [x + 2.2, y], [x, y + 2.6], [x - 2.2, y], [x, y - 2.6]], 0.5);
				}
			}, 1.1);
			return;
		}
		piece(edge, CARD, () => {
			hatchIn([[28, 6], [32.6, 8], [32.6, 46], [26, 46.6]], -0.9, 1.7);
		}, 1.4);
		pip(suit, 7.2, 19, 3.2, 0.8);
		pip(suit, 17, 30, 7.4, 1.1);
	});
	ox = 0;
	write('twentyone-cards', finish(s, '0 0 170 48', [], out));
}

// ---------------------------------------------------------------------------------------------
// The dealer's right hand that brings each card, 36 x 54: the sleeve from the top, palm down,
// fingertips at the bottom, where they press the card onto the felt.
{
	s = sheet(73001);
	out = '';
	ox = 0;
	oy = 0;
	piece([[8, -4], [30, -4], [29, 16], [9, 16]], SHIRT, () => {
		hatchIn([[22, -4], [30, -4], [29, 16], [22, 16]], -0.9, 1.4);
		ink([[13, 2], [13.6, 12]], 0.5);
	}, 1.4);
	piece([[8.6, 15], [29.4, 15], [29.4, 20], [8.6, 20]], SHIRT, () => {
		ink([[19, 16], [19, 19]], 0.5);
	}, 1.2);
	piece([[9, 19], [29, 19], [30, 31], [27, 38], [11, 38], [8, 31]], SKIN, () => {
		hatchIn([[24, 20], [29, 20], [29.6, 31], [26, 37]], -0.9, 1.6);
	}, 1.4);
	for (const [x, len] of [[12, 12], [17, 15], [22, 15], [26.6, 12]] as const) {
		piece(capsule([x, 34], [x + (x - 19) * 0.06, 34 + len], 2.5, 2.3), SKIN, () => {
			ink([[x - 1, 34 + len * 0.55], [x + 1, 34 + len * 0.55]], 0.5);
		}, 1.1);
	}
	piece(capsule([9, 27], [3, 38], 3, 2.4), SKIN, () => {}, 1.1);
	write('twentyone-hand', finish(s, '0 0 36 54', [], out));
}

// ---------------------------------------------------------------------------------------------
// Chips: your stack (pink) and the stack the dealer pays you (blue), one 28 x 26 cell each.
{
	s = sheet(74001);
	out = '';
	[PINK, BLUE].forEach((colour, index) => {
		ox = index * 28;
		oy = 0;
		for (let k = 0; k < 5; k++) {
			const y = 20 - k * 3.4;
			const side: P[] = [...arc(14, y + 2.8, 11, 4.2, 0, 180, 12), ...arc(14, y, 11, 4.2, 180, 0, 12)];
			piece(side, colour, () => {
				for (const dx of [-6, 1, 7]) ink([[14 + dx, y + 3], [14 + dx, y + 5.2]], 0.6);
			}, 1.1);
			piece(ellipse(14, y, 11, 4.2, 24), colour, () => {
				ink(ellipse(14, y, 7, 2.6, 18).concat([[21, y]]), 0.5);
			}, 1.1);
		}
	});
	ox = 0;
	write('twentyone-chips', finish(s, '0 0 56 26', [], out));
}

// ---------------------------------------------------------------------------------------------
// The verdict marker the dealer sets down, 44 x 44: a cream disc with a notched ring.
{
	s = sheet(75001);
	out = '';
	ox = 0;
	oy = 0;
	piece(ellipse(22, 22, 20, 20, 40), CARD, () => {
		ink(ellipse(22, 22, 16.4, 16.4, 36).concat([[38.4, 22]]), 0.7);
		for (let k = 0; k < 12; k++) {
			const a = (k / 12) * Math.PI * 2;
			ink([[22 + Math.cos(a) * 17.6, 22 + Math.sin(a) * 17.6], [22 + Math.cos(a) * 19.4, 22 + Math.sin(a) * 19.4]], 1);
		}
		hatchIn(arc(22, 22, 20, 20, 300, 420, 10).concat([[30, 22]]), -0.9, 1.8);
	}, 1.6);
	write('twentyone-marker', finish(s, '0 0 44 44', [], out));
}
