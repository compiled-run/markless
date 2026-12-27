// Fighting-game art for the "one file answers many addresses" round: eight original fighters in one sprite, their stages, and the menus' frames.
// Run from website/: node --experimental-strip-types scripts/example-art/pages-many3-fighters.ts
import { PINK, YELLOW, arc, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish } from './computed-chain-kit.ts';
import { part } from './storage-key2-browser.ts';

const LILAC = '#b9a3d8';
const CREAM = '#fbf3e2';
const STEEL = '#aaa49a';
const WOOD = '#c9a06a';
const HAIR = '#5a4e44';
const SKIN = { pale: '#f2d3b3', warm: '#e3b98f', tan: '#c48b62', deep: '#8a5a3c' };

// Each fighter is drawn in a 100 x 150 cell, feet on y 146; the sprite puts cell i at x = 100 i.
const CELL = 100;
const FLOOR = 146;

let s: Sheet = sheet(1);
let ox = 0;
let out = '';

const at = (pts: P[]): P[] => pts.map(([x, y]) => [x + ox, y] as P);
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

/** A limb from `a` to `b`, shaded down its far side. */
function limb(a: P, b: P, ra: number, rb: number, colour: string, extra: () => void = () => {}) {
	const poly = capsule(a, b, ra, rb);
	const deg = Math.atan2(b[1] - a[1], b[0] - a[0]);
	const [nx, ny] = [-Math.sin(deg), Math.cos(deg)];
	piece(poly, colour, () => {
		hatchIn([[a[0] + nx * ra * 0.2, a[1] + ny * ra * 0.2], [b[0] + nx * rb * 0.2, b[1] + ny * rb * 0.2], [b[0] + nx * rb, b[1] + ny * rb], [a[0] + nx * ra, a[1] + ny * ra]], deg + 0.9, 1.8);
		extra();
	});
}

function fist(c: P, r: number, colour: string, side: number, wrap = false) {
	const [x, y] = c;
	const poly = [...arc(x, y, r * 1.05, r, 0, 360, 14)];
	piece(poly, colour, () => {
		for (const dy of [-0.35, 0.05, 0.45]) ink([[x + side * r * 0.25, y + dy * r], [x + side * r * 0.9, y + dy * r]], 0.7);
		ink([[x - side * r * 0.6, y - r * 0.2], [x - side * r * 0.1, y + r * 0.5]], 0.8);
		if (wrap) for (const dx of [-0.5, 0.2]) ink([[x + dx * r, y - r * 0.9], [x + dx * r + r * 0.4, y + r * 0.9]], 0.6);
	});
}

function glove(c: P, r: number, colour: string, side: number) {
	const [x, y] = c;
	const cuff: P[] = [[x - r * 0.7, y + r * 0.6], [x + r * 0.7, y + r * 0.6], [x + r * 0.6, y + r * 1.3], [x - r * 0.6, y + r * 1.3]];
	piece(cuff, CREAM);
	piece(ellipse(x, y, r, r * 1.1, 18), colour, () => {
		ink(arc(x + side * r * 0.2, y - r * 0.1, r * 0.55, r * 0.5, side > 0 ? 200 : -20, side > 0 ? 340 : 160, 6), 0.9);
		hatchIn(arc(x, y, r, r * 1.1, 10, 120, 8).concat([[x, y]]), -0.9, 1.6);
	});
}

function openHand(c: P, side: number, colour: string, up = false) {
	const [x, y] = c;
	const palm: P[] = up
		? [[x - 3, y + 3], [x - 3.4, y - 3], [x - 2, y - 7], [x, y - 7.6], [x + 2, y - 7], [x + 3.4, y - 3], [x + 3, y + 3]]
		: [[x - 3, y - 3], [x + side * 2, y - 4], [x + side * 7, y - 1], [x + side * 7.4, y + 2], [x + side * 2, y + 3.5], [x - 3, y + 3]];
	piece(palm, colour, () => {
		if (up) for (const dx of [-1.2, 1.2]) ink([[x + dx, y - 6.6], [x + dx, y - 3.2]], 0.6);
		else for (const dy of [-1, 1]) ink([[x + side * 3, y + dy], [x + side * 6.8, y + dy]], 0.6);
		ink([[x - side * 2.5, y - 1], [x - side * 5, y - 3.5]], 1);
	});
}

function foot(ankle: P, side: number, colour: string, boot = 0) {
	const [x, y] = ankle;
	if (boot) piece([[x - 5, y - boot], [x + 5, y - boot], [x + 5.5, y], [x - 5.5, y]], colour, () => ink([[x - 4, y - boot + 3], [x + 4, y - boot + 3]], 0.7));
	const shoe: P[] = [[x - side * 4.5, y - 3], [x + side * 3, y - 3], [x + side * 10, FLOOR - 2.5], [x + side * 10.5, FLOOR], [x - side * 5, FLOOR]];
	piece(shoe, colour, () => ink([[x - side * 5, FLOOR - 1], [x + side * 10.5, FLOOR - 1]], 0.6));
}

interface Face {
	brow?: 'angry' | 'calm' | 'long';
	mouth?: 'grit' | 'smirk' | 'shout' | 'flat';
	eyes?: 'narrow' | 'glare';
}

function face([x, y]: P, f: Face) {
	const brow = f.brow ?? 'angry';
	for (const side of [-1, 1]) {
		const ex = x + side * 3.6;
		if (brow === 'angry') ink([[ex + side * 3, y - 4.2], [ex - side * 1.6, y - 1.8]], 1.5);
		if (brow === 'calm') ink([[ex + side * 2.6, y - 3.2], [ex - side * 1.8, y - 3]], 1.2);
		if (brow === 'long') {
			ink([[ex - side * 1.8, y - 3.4], [ex + side * 3, y - 2.8], [ex + side * 6, y + 1.5]], 1.4);
		}
		if ((f.eyes ?? 'narrow') === 'narrow') ink([[ex - 1.6, y - 0.4], [ex + 1.6, y - 0.4]], 1.2);
		else {
			ink([[ex - 1.8, y - 0.8], [ex + 1.8, y - 0.8]], 0.9);
			s.ink += pathOf(at(ellipse(ex, y + 0.1, 0.9, 0.9, 8)), true);
		}
	}
	ink([[x + 0.6, y + 0.5], [x - 0.6, y + 3.6], [x + 1, y + 3.9]], 0.9);
	const mouth = f.mouth ?? 'grit';
	if (mouth === 'grit') {
		ink([[x - 3.4, y + 6.4], [x + 3.4, y + 6.2]], 1.1);
		for (const dx of [-1.2, 1.2]) ink([[x + dx, y + 5.6], [x + dx, y + 7]], 0.6);
	}
	if (mouth === 'smirk') ink([[x - 3, y + 6.6], [x + 1, y + 6.8], [x + 3.4, y + 5.4]], 1.1);
	if (mouth === 'shout') piece(ellipse(x, y + 6.6, 2.6, 1.8, 12), '#7a3b34', () => ink([[x - 2, y + 5.6], [x + 2, y + 5.6]], 0.6), 0.9);
	if (mouth === 'flat') ink([[x - 2.6, y + 6.4], [x + 2.6, y + 6.4]], 1);
}

function head(c: P, skin: string, f: Face, extra: () => void = () => {}, under: () => void = () => {}) {
	const [x, y] = c;
	under();
	piece(ellipse(x, y, 8.4, 10, 24), skin, () => {
		for (const side of [-1, 1]) ink(arc(x + side * 8.6, y + 1, 1.8, 2.8, side < 0 ? 90 : -90, side < 0 ? 270 : 90, 6), 1);
		hatchIn(arc(x, y, 8.4, 10, 300, 420, 10).concat([[x + 3, y + 2]]), -0.9, 1.7);
		face(c, f);
		extra();
	});
}

function torso(poly: P[], colour: string, extra: () => void = () => {}) {
	piece(poly, colour, () => {
		const right = poly.filter(([px]) => px > (Math.min(...poly.map(([q]) => q)) + Math.max(...poly.map(([q]) => q))) / 2);
		if (right.length > 2) hatchIn(right, -0.9, 2.2);
		extra();
	});
}

// A flowing cloth tail from `root`, waving back to the left.
function tail(root: P, length: number, drop: number, colour: string, width = 2.4) {
	const line = Array.from({ length: 8 }, (_, i): P => {
		const t = i / 7;
		return [root[0] - t * length, root[1] + t * drop + Math.sin(t * Math.PI * 1.6) * 3];
	});
	const poly = [...line.map(([x, y], i): P => [x, y - width * (1 - (i / 7) * 0.6)]), ...line.slice().reverse().map(([x, y], i): P => [x, y + width * (0.4 + (i / 7) * 0.6)])];
	piece(poly, colour, () => {}, 1.1);
}

const fighters: Array<() => void> = [
	// Rin: a kickboxer in a red tank top, wrapped fists up, a headband whose tails stream behind.
	() => {
		const skin = SKIN.pale;
		limb([43, 80], [35, 108], 7.5, 6.4, CREAM);
		limb([35, 108], [29, 138], 6.2, 5, CREAM, () => ink([[30, 112], [25, 136]], 0.9));
		foot([29, 140], -1, skin);
		limb([57, 80], [67, 106], 7.5, 6.4, CREAM);
		limb([67, 106], [74, 138], 6.2, 5, CREAM, () => ink([[72, 110], [79, 136]], 0.9));
		foot([74, 140], 1, skin);
		tail([44, 14], 30, 14, RED);
		tail([44, 16], 26, 22, RED, 2);
		piece([[46, 32], [54, 32], [55, 40], [45, 40]], skin);
		torso([[36, 40], [64, 40], [61, 60], [59, 80], [41, 80], [39, 60]], RED, () => {
			ink([[43, 40], [50, 50], [57, 40]], 1);
			ink([[42, 74], [58, 74]], 0.9);
		});
		head([50, 22], skin, { mouth: 'grit' }, () => {
			const band: P[] = [[41.5, 14], [58.5, 14], [58.8, 18], [41.2, 18]];
			fill(band, RED);
			ring(band, 1);
		}, () => {
			const spikes: P[] = [[40, 22], [37, 12], [42, 13], [41, 5], [46, 10], [49, 2], [52, 10], [57, 4], [57, 12], [63, 11], [60, 22]];
			piece(spikes, HAIR, () => hatchIn(spikes, 0.4, 1.2));
		});
		limb([37, 42], [32, 60], 4.6, 4, skin);
		limb([32, 60], [40, 44], 4, 3.6, skin, () => ink([[34, 54], [38, 49]], 0.6));
		fist([40, 42], 4.6, CREAM, 1, true);
		limb([63, 42], [69, 58], 4.6, 4, skin);
		limb([69, 58], [61, 38], 4, 3.6, skin, () => ink([[66, 50], [63, 45]], 0.6));
		fist([61, 36], 4.6, CREAM, 1, true);
	},
	// Kaito: karate in a blue gi with a black belt, sleeves torn off, punching right from a long stance.
	() => {
		const skin = SKIN.warm;
		limb([44, 80], [34, 110], 7.6, 6.6, BLUE);
		limb([34, 110], [22, 138], 6.6, 5.4, BLUE);
		foot([21, 140], -1, skin);
		limb([57, 80], [68, 104], 7.6, 6.6, BLUE);
		limb([68, 104], [72, 138], 6.6, 5.4, BLUE);
		foot([72, 140], 1, skin);
		piece([[46, 32], [54, 32], [55, 40], [45, 40]], skin);
		torso([[35, 40], [65, 40], [62, 62], [60, 82], [40, 82], [38, 62]], BLUE, () => {
			ink([[42, 40], [56, 66]], 1.1);
			ink([[58, 40], [46, 60]], 1.1);
		});
		piece([[39, 72], [61, 72], [61.5, 77], [38.5, 77]], '#3b342d');
		piece([[52, 76], [56, 76], [58, 92], [54, 92]], '#3b342d');
		piece([[55, 76], [58, 76], [63, 90], [60, 90]], '#3b342d');
		head([51, 22], skin, { mouth: 'shout' }, () => {}, () => {
			const hair: P[] = [[41.5, 20], [42, 13], [47, 10], [55, 10], [59.5, 14], [60, 20], [55, 15], [47, 15]];
			piece(hair, HAIR, () => hatchIn(hair, 0.5, 1.1));
			piece(ellipse(51, 8, 3.4, 3, 12), HAIR);
		});
		limb([37, 44], [31, 62], 5.6, 5, BLUE, () => ink([[27, 60], [30, 66], [33, 61], [36, 66]], 0.9));
		limb([31, 63], [38, 72], 4, 3.6, skin);
		fist([40, 72], 4.6, skin, 1);
		limb([63, 44], [75, 47], 5.6, 5, BLUE, () => ink([[77, 42], [74, 46], [79, 48], [75, 52]], 0.9));
		limb([75, 47], [86, 48], 4, 3.6, skin);
		fist([89, 48], 4.8, skin, 1);
		for (const dy of [-5, 0, 5]) ink([[92, 48 + dy], [98, 48 + dy * 1.4]], 0.8);
	},
	// Mara: a staff fighter in a pink tunic and gold sash, a long braid, shins wrapped.
	() => {
		const skin = SKIN.tan;
		tail([44, 22], 14, 46, HAIR, 2.6);
		limb([44, 80], [36, 110], 7, 6, CREAM);
		limb([36, 110], [30, 138], 5.6, 4.6, CREAM, () => { for (let y = 116; y < 136; y += 4) ink([[27, y], [35, y + 2]], 0.6); });
		foot([30, 140], -1, skin);
		limb([56, 80], [66, 108], 7, 6, CREAM);
		limb([66, 108], [70, 138], 5.6, 4.6, CREAM, () => { for (let y = 114; y < 136; y += 4) ink([[66, y], [74, y + 2]], 0.6); });
		foot([70, 140], 1, skin);
		piece([[46, 32], [54, 32], [55, 40], [45, 40]], skin);
		torso([[37, 40], [63, 40], [61, 62], [62, 86], [38, 86], [39, 62]], PINK, () => ink([[44, 40], [50, 47], [56, 40]], 1));
		piece([[38, 70], [62, 70], [62, 76], [38, 76]], YELLOW);
		tail([60, 74], -10, 16, YELLOW, 2);
		head([50, 22], skin, { mouth: 'smirk' }, () => {}, () => {
			const hair: P[] = [[41, 24], [40.6, 14], [45, 10], [52, 9], [58, 11], [60, 16], [59.6, 24], [56, 16], [50, 15], [44, 17]];
			piece(hair, HAIR, () => hatchIn(hair, 0.4, 1.1));
		});
		piece(capsule([12, 104], [90, 14], 2, 2), WOOD, () => {
			for (const t of [0.12, 0.88]) ink([[12 + 78 * t - 2, 104 - 90 * t - 1.5], [12 + 78 * t + 2, 104 - 90 * t + 1.5]], 0.8);
		}, 1.2);
		limb([38, 42], [33, 60], 4.4, 3.8, skin);
		limb([33, 60], [36, 76], 3.8, 3.4, skin);
		fist([35, 78], 4.4, skin, -1);
		limb([62, 42], [69, 56], 4.4, 3.8, skin);
		limb([69, 56], [67, 42], 3.8, 3.4, skin);
		fist([67, 40], 4.4, skin, 1);
	},
	// Bo: a heavyweight wrestler in a gold singlet, bald with a full beard, arms wide to grapple.
	() => {
		const skin = SKIN.warm;
		limb([40, 84], [30, 110], 9.4, 8, skin);
		limb([30, 110], [24, 132], 8, 6.6, skin);
		foot([24, 134], -1, YELLOW, 10);
		limb([60, 84], [70, 110], 9.4, 8, skin);
		limb([70, 110], [76, 132], 8, 6.6, skin);
		foot([76, 134], 1, YELLOW, 10);
		torso([[28, 44], [72, 44], [77, 66], [71, 90], [29, 90], [23, 66]], skin, () => {
			ink(arc(50, 70, 8, 5, 20, 160, 8), 0.8);
		});
		const suit: P[] = [[33, 46], [39, 46], [40, 60], [60, 60], [61, 46], [67, 46], [74, 66], [70, 90], [30, 90], [26, 66]];
		piece(suit, YELLOW, () => hatchIn([[62, 60], [74, 66], [70, 90], [60, 90]], -0.9, 2.2));
		piece([[27, 76], [73, 76], [72, 84], [28, 84]], '#8d8478', () => {});
		piece(ellipse(50, 80, 7, 5.4, 16), YELLOW, () => ring(ellipse(50, 80, 4, 3, 12), 0.8));
		head([50, 26], skin, { mouth: 'shout' }, () => {
			ink(arc(50, 18, 6, 2, 200, 340, 6), 0.7);
		}, () => {
			const beard: P[] = [[40.6, 26], [42, 36], [46, 40], [50, 41], [54, 40], [58, 36], [59.4, 26], [56, 30], [44, 30]];
			piece(beard, HAIR, () => hatchIn(beard, 1.2, 1.2));
		});
		piece(ellipse(50, 34, 4, 2.4, 12), '#7a3b34', () => ink([[47, 33], [53, 33]], 0.6), 1);
		limb([30, 46], [17, 64], 7, 6, skin);
		limb([17, 64], [13, 48], 6, 5, skin);
		openHand([13, 44], -1, skin, true);
		limb([70, 46], [83, 64], 7, 6, skin);
		limb([83, 64], [87, 48], 6, 5, skin);
		openHand([87, 44], 1, skin, true);
	},
	// Juno: a boxer, bare-chested in green shorts and big green gloves, puff of curls, high boots.
	() => {
		const skin = SKIN.deep;
		limb([45, 82], [40, 110], 6.6, 5.6, skin);
		limb([40, 110], [35, 132], 5.6, 4.6, skin);
		foot([35, 134], -1, CREAM, 12);
		limb([55, 82], [62, 110], 6.6, 5.6, skin);
		limb([62, 110], [68, 132], 5.6, 4.6, skin);
		foot([68, 134], 1, CREAM, 12);
		piece([[46, 32], [54, 32], [55, 40], [45, 40]], skin);
		torso([[36, 40], [64, 40], [61, 60], [59, 80], [41, 80], [39, 60]], skin, () => {
			ink([[50, 50], [50, 74]], 0.7);
			for (const y of [60, 67]) ink([[45, y], [55, y]], 0.6);
			ink(arc(44, 48, 6, 3, 20, 160, 6), 0.7);
			ink(arc(56, 48, 6, 3, 20, 160, 6), 0.7);
		});
		const shorts: P[] = [[40, 76], [60, 76], [64, 96], [52, 96], [50, 86], [48, 96], [36, 96]];
		piece(shorts, GREEN, () => {
			ink([[40, 80], [60, 80]], 1);
			hatchIn([[54, 80], [60, 80], [64, 96], [54, 96]], -0.9, 2);
		});
		head([50, 22], skin, { mouth: 'grit', eyes: 'glare' }, () => {}, () => {
			for (const [x, y, r] of [[50, 9, 7], [43, 12, 5], [57, 12, 5], [41, 18, 3.6], [59, 18, 3.6]] as const) piece(ellipse(x, y, r, r * 0.9, 14), HAIR, () => hatchIn(ellipse(x, y, r, r * 0.9, 10), 0.6, 1.3));
		});
		limb([37, 42], [32, 60], 4.8, 4.2, skin);
		limb([32, 60], [41, 46], 4.2, 3.8, skin);
		glove([41, 40], 6.4, GREEN, 1);
		limb([63, 42], [68, 58], 4.8, 4.2, skin);
		limb([68, 58], [60, 44], 4.2, 3.8, skin);
		glove([59, 37], 6.4, GREEN, 1);
	},
	// Tess: hooded and masked, scarf tails flying, arm guards, low stance with a blade hand forward.
	() => {
		const skin = SKIN.pale;
		const cloth = '#8d8478';
		tail([46, 34], 40, -4, LILAC, 2.4);
		tail([46, 36], 34, 10, LILAC, 2);
		limb([44, 84], [30, 112], 7, 6, cloth);
		limb([30, 112], [22, 138], 6, 5, cloth, () => { for (let y = 118; y < 136; y += 4) ink([[19, y], [27, y + 1.5]], 0.6); });
		foot([21, 140], -1, cloth);
		limb([56, 84], [72, 112], 7, 6, cloth);
		limb([72, 112], [79, 138], 6, 5, cloth, () => { for (let y = 118; y < 136; y += 4) ink([[75, y], [83, y + 1.5]], 0.6); });
		foot([79, 140], 1, cloth);
		torso([[36, 42], [64, 42], [62, 64], [60, 86], [40, 86], [38, 64]], LILAC, () => {
			ink([[40, 44], [58, 72]], 1);
			ink([[60, 44], [52, 56]], 1);
		});
		piece([[39, 74], [61, 74], [61, 79], [39, 79]], cloth);
		head([50, 24], skin, { eyes: 'glare', mouth: 'flat' }, () => {
			const mask: P[] = [[41.4, 26], [58.6, 26], [57, 32], [50, 34.4], [43, 32]];
			fill(mask, '#9a86bd');
			ring(mask, 1.1);
			ink([[45, 29], [55, 29]], 0.6);
		}, () => {
			const hood: P[] = [[38, 34], [37, 20], [41, 11], [50, 8], [59, 11], [63, 20], [62, 34], [58, 36], [58, 20], [50, 16], [42, 20], [42, 36]];
			piece(hood, LILAC, () => hatchIn([[58, 12], [63, 20], [62, 34], [58, 34]], -0.9, 1.5));
		});
		limb([37, 44], [29, 62], 4.6, 4, LILAC);
		limb([29, 62], [36, 74], 4.2, 3.8, cloth, () => { for (const t of [0.3, 0.65]) ink([[29 + 7 * t - 3, 62 + 12 * t + 1], [29 + 7 * t + 3, 62 + 12 * t - 2]], 0.7); });
		fist([37, 76], 4.2, skin, 1);
		limb([63, 44], [74, 52], 4.6, 4, LILAC);
		limb([74, 52], [84, 46], 4.2, 3.8, cloth, () => { for (const t of [0.3, 0.65]) ink([[74 + 10 * t, 52 - 6 * t - 3], [74 + 10 * t + 1.5, 52 - 6 * t + 3]], 0.7); });
		openHand([86, 45], 1, skin);
	},
	// Ozu: an old master in a long robe, white beard to his chest, a staff in one hand and the other palm out.
	() => {
		const skin = SKIN.warm;
		const robe = '#a9c4d6';
		piece(capsule([20, 30], [22, 144], 1.8, 1.8), WOOD, () => ink([[18, 66], [23, 64]], 0.8), 1.1);
		foot([38, 140], -1, '#8d8478');
		foot([64, 140], 1, '#8d8478');
		torso([[37, 42], [65, 42], [70, 92], [74, 136], [28, 136], [32, 92]], robe, () => {
			ink([[44, 42], [52, 64], [58, 42]], 1);
			ink([[51, 82], [50, 136]], 0.9);
			hatchIn([[60, 96], [72, 120], [74, 136], [60, 136]], -0.9, 2);
		});
		piece([[33, 76], [69, 76], [69, 82], [33, 82]], '#5f7f99');
		head([52, 24], skin, { brow: 'long', mouth: 'flat' }, () => {
			for (const dy of [-6, -3.6]) ink(arc(52, 24 + dy, 4, 1.2, 200, 340, 6), 0.6);
		}, () => {});
		const beard: P[] = [[44, 28], [46, 34], [52, 35], [58, 34], [60, 28], [61, 40], [57, 52], [52, 60], [47, 52], [43, 40]];
		piece(beard, '#fbf8f0', () => { for (const x of [48, 52, 56]) ink([[x, 38], [x + (x - 52) * 0.2, 54]], 0.6); });
		ink([[48, 31], [52, 32.5], [56, 31]], 1);
		limb([38, 44], [28, 58], 6, 7.4, robe);
		limb([28, 58], [22, 66], 6.6, 7, robe);
		fist([22, 68], 4.2, skin, -1);
		limb([64, 44], [72, 58], 6, 7.4, robe);
		limb([72, 58], [80, 52], 6.6, 7, robe);
		openHand([84, 48], 1, skin, true);
	},
	// The boss: horned and armoured, eyes lit, arms crossed in front of a torn cape.
	() => {
		const cape = '#c2584a';
		const metal = STEEL;
		const capePoly: P[] = [[26, 40], [74, 40], [88, 96], [96, 146], [86, 140], [78, 146], [66, 138], [56, 146], [44, 138], [34, 146], [22, 138], [14, 146], [4, 146], [12, 96]];
		piece(capePoly, cape, () => {
			hatchIn(capePoly, -0.9, 1.4);
			hatchIn(capePoly, 0.6, 2.2);
		}, 1.6);
		limb([40, 84], [30, 112], 8.4, 7.4, metal, () => ink([[24, 110], [36, 112]], 0.9));
		limb([30, 112], [26, 132], 7.4, 6.6, '#7d776e');
		foot([26, 134], -1, '#7d776e', 8);
		limb([60, 84], [70, 112], 8.4, 7.4, metal, () => ink([[64, 112], [76, 110]], 0.9));
		limb([70, 112], [74, 132], 7.4, 6.6, '#7d776e');
		foot([74, 134], 1, '#7d776e', 8);
		piece([[43, 28], [57, 28], [60, 44], [40, 44]], '#7d776e', () => { for (const y of [34, 39]) ink([[42, y], [58, y]], 0.7); });
		torso([[30, 42], [70, 42], [68, 64], [64, 86], [36, 86], [32, 64]], metal, () => {
			ink([[50, 44], [50, 80]], 0.9);
			ink(arc(50, 58, 12, 5, 20, 160, 8), 0.9);
			for (const y of [68, 74]) ink([[38, y], [62, y]], 0.8);
		});
		piece([[34, 78], [66, 78], [66, 85], [34, 85]], '#5c5650');
		piece(ellipse(50, 81.5, 5, 4, 12), RED);
		head([50, 24], metal, { eyes: 'glare', mouth: 'flat' }, () => {
			const visor: P[] = [[42, 20], [58, 20], [57, 28], [43, 28]];
			fill(visor, '#3b342d');
			ring(visor, 1);
			for (const side of [-1, 1]) {
				const eye: P[] = [[50 + side * 2, 22.6], [50 + side * 6, 21.6], [50 + side * 5.6, 24], [50 + side * 2.2, 24.6]];
				fill(eye, YELLOW);
			}
			for (const dx of [-4, -1.4, 1.4, 4]) ink([[50 + dx, 30], [50 + dx, 33]], 0.8);
		}, () => {
			for (const side of [-1, 1]) {
				const horn: P[] = [[50 + side * 5, 14], [50 + side * 14, 8], [50 + side * 19, 0], [50 + side * 23, -3], [50 + side * 21, 8], [50 + side * 15, 16], [50 + side * 8, 22]];
				piece(horn, CREAM, () => { for (const t of [0.35, 0.6]) ink([[50 + side * (8 + t * 12), 16 - t * 12], [50 + side * (11 + t * 11), 20 - t * 12]], 0.7); });
			}
		});
		for (const side of [-1, 1]) {
			const pad: P[] = arc(50 + side * 22, 46, 11, 8, 180, 360, 12);
			piece(pad, metal, () => {
				hatchIn(pad, -0.9, 1.6);
			});
			for (const dx of [-5, 1, 7]) piece([[50 + side * (22 + dx) - 2.4, 40 + Math.abs(dx) * 0.3], [50 + side * (22 + dx) + 2.4, 40 + Math.abs(dx) * 0.3], [50 + side * (22 + dx + 1), 30 + Math.abs(dx) * 0.4]], CREAM, () => {}, 1);
		}
		limb([30, 48], [30, 66], 6.4, 6, metal);
		limb([30, 66], [60, 62], 6, 5.6, '#7d776e', () => { for (const x of [40, 48]) ink([[x, 58], [x, 66]], 0.8); });
		fist([63, 62], 5.4, '#7d776e', 1);
		limb([70, 48], [70, 68], 6.4, 6, metal);
		limb([70, 68], [40, 70], 6, 5.6, '#7d776e', () => { for (const x of [52, 60]) ink([[x, 65], [x, 74]], 0.8); });
		fist([37, 70], 5.4, '#7d776e', -1);
	},
];

// The roster sprite: one cell per fighter, in the order of the names list.
{
	s = sheet(23001);
	out = '';
	fighters.forEach((drawFighter, index) => {
		ox = index * CELL;
		drawFighter();
	});
	ox = 0;
	write('pages-many3-fighters', finish(s, `0 -4 ${CELL * fighters.length} 154`, [], out));
}

// The roster's portraits: each fighter's head and shoulders in a 32 x 32 cell, centred on the head.
{
	const heads: P[] = [[50, 22], [51, 22], [50, 22], [50, 26], [50, 22], [50, 24], [52, 24], [50, 24]];
	s = sheet(23001);
	let faces = '';
	fighters.forEach((drawFighter, index) => {
		ox = 0;
		out = '';
		drawFighter();
		const [cx, cy] = heads[index]!;
		faces += `<svg x="${index * 32}" y="0" width="32" height="32" viewBox="${cx - 13} ${cy - 11} 26 26">${out}</svg>`;
	});
	write('pages-many3-faces', finish(s, `0 0 ${32 * fighters.length} 32`, [], faces));
}

/** A pastel scene in dark ink, the same in both themes. */
function scene(seed: number, view: string, paint: () => void): string {
	s = sheet(seed);
	out = '';
	ox = 0;
	paint();
	return finish(s, view, [], out);
}

const skyline = (x0: number, x1: number, base: number, seed: number): P[] => {
	const pts: P[] = [[x0, base]];
	let x = x0;
	let k = seed;
	while (x < x1) {
		k = (k * 9301 + 49297) % 233280;
		const h = 6 + (k / 233280) * 14;
		const w = 7 + ((k * 7) % 9);
		pts.push([x, base - h], [Math.min(x1, x + w), base - h]);
		x += w;
	}
	pts.push([x1, base]);
	return pts;
};

// The rooftop at dusk, 120 x 120: sun behind the city, lanterns on a line, a tar roof underfoot.
write('pages-many3-stage-roof', scene(23101, '0 0 120 120', () => {
	piece(box(0, 0, 120, 120), '#f6d3ae', () => {}, 0.1);
	piece(ellipse(78, 72, 17, 17, 24), YELLOW, () => {}, 1.2);
	const city = skyline(0, 120, 92, 7);
	piece(city, '#d9b08c', () => {
		hatchIn(city, -0.9, 2.4);
		for (let x = 6; x < 120; x += 9) for (const y of [84, 88]) ink([[x, y], [x + 2, y]], 0.9);
	}, 1.1);
	out += part(s, () => ink(arc(60, -24, 80, 46, 30, 150, 16), 0.9));
	for (let i = 0; i < 8; i++) {
		const a = ((30 + i * 17) * Math.PI) / 180;
		const [x, y] = [60 + Math.cos(a) * 80, -24 + Math.sin(a) * 46];
		piece(ellipse(x, y + 4, 2.6, 3.4, 12), i % 2 ? PINK : RED, () => ink([[x - 2.6, y + 4], [x + 2.6, y + 4]], 0.5), 0.8);
	}
	const roof = box(0, 92, 120, 120);
	piece(roof, '#c7a98e', () => {
		for (let y = 98; y < 120; y += 6) ink([[0, y], [120, y + 0.4]], 0.6);
		hatchIn(box(0, 108, 120, 120), 0.4, 2.6);
	}, 1.2);
	piece([[8, 92], [8, 74], [22, 74], [22, 92]], '#b9a38e', () => { ink([[8, 80], [22, 80]], 0.7); ink([[15, 66], [15, 74]], 1); });
}));

// The harbour at night, 200 x 120: moon, a crane, crates, the water and a plank pier lit by one spotlight.
write('pages-many3-stage-dock', scene(23201, '0 0 200 120', () => {
	piece(box(-4, -4, 204, 124), '#cbd5ea', () => {}, 0.1);
	piece(ellipse(160, 22, 10, 10, 20), YELLOW, () => ink(arc(163, 20, 3, 2, 0, 360, 8), 0.6), 1.1);
	out += part(s, () => {
		for (const [x, y] of [[20, 14], [46, 30], [112, 12], [186, 44], [84, 24]] as P[]) {
			ink([[x - 2, y], [x + 2, y]], 0.7);
			ink([[x, y - 2], [x, y + 2]], 0.7);
		}
	});
	const crane: P[] = [[22, 74], [26, 18], [74, 22], [74, 26], [30, 24], [28, 74]];
	piece(crane, '#a8b3c9', () => { for (let y = 30; y < 72; y += 8) ink([[24, y], [29, y + 6]], 0.7); ink([[66, 24], [66, 44]], 0.8); }, 1.1);
	const ship: P[] = [[120, 74], [126, 62], [176, 62], [184, 74]];
	piece(ship, '#a8b3c9', () => hatchIn(ship, -0.9, 2.2), 1.1);
	piece(box(140, 50, 156, 62), '#a8b3c9', () => {}, 1);
	const water = box(0, 72, 200, 84);
	piece(water, '#9cc3d8', () => { for (let x = 4; x < 200; x += 14) ink(arc(x, 79, 4, 1.4, 200, 340, 6), 0.7); }, 1);
	const pier = box(0, 84, 200, 120);
	piece(pier, '#d9bb92', () => {
		for (let y = 90; y < 120; y += 7) ink([[0, y], [200, y + 0.5]], 0.6);
		for (let x = 10; x < 200; x += 26) ink([[x, 84], [x + 3, 120]], 0.5);
	}, 1.2);
	piece(ellipse(100, 96, 40, 7, 28), '#f5e3a8', () => {}, 0.6);
	for (const [x, w, h] of [[4, 22, 22], [174, 22, 18], [178, 14, 12]] as const) {
		const crate = box(x, 96 - h, x + w, 96);
		piece(crate, WOOD, () => {
			ink([[x, 96 - h], [x + w, 96]], 0.8);
			ink([[x + w, 96 - h], [x, 96]], 0.8);
			hatchIn(box(x + w * 0.6, 96 - h, x + w, 96), -0.9, 1.8);
		});
	}
}));

// The versus screen, 200 x 120: a red corner and a blue corner split by a bolt, speed lines out of the middle.
write('pages-many3-versus', scene(23301, '0 0 200 120', () => {
	const bolt: P[] = [[104, 0], [92, 44], [106, 50], [90, 120]];
	const left: P[] = [[0, 0], ...bolt, [0, 120]];
	const right: P[] = [[200, 0], ...bolt, [200, 120]];
	piece(left, '#f2b0a4', () => {}, 0.1);
	piece(right, '#afcbe6', () => {}, 0.1);
	out += part(s, () => {
		for (let i = 0; i < 26; i++) {
			const a = (i / 26) * Math.PI * 2 + 0.1;
			const [c, sn] = [Math.cos(a), Math.sin(a)];
			ink([[100 + c * 52, 60 + sn * 40], [100 + c * 140, 60 + sn * 110]], 0.7);
		}
	});
	const flash: P[] = [[106, -2], [94, 42], [110, 48], [88, 122], [84, 122], [98, 54], [82, 48], [100, -2]];
	piece(flash, YELLOW, () => {}, 1.4);
	const floor = box(0, 108, 200, 120);
	piece(floor, '#e8d5b5', () => { for (let x = 0; x < 200; x += 12) ink([[x, 108], [x - 6, 120]], 0.6); }, 1.1);
}));

// The temple courtyard, 120 x 120: mountains, a gong on its frame, two hanging banners, stone flags.
write('pages-many3-stage-temple', scene(23401, '0 0 120 120', () => {
	piece(box(0, 0, 120, 120), '#d8e6cf', () => {}, 0.1);
	const hills: P[] = [[0, 70], [18, 40], [34, 58], [56, 26], [78, 56], [96, 38], [120, 64], [120, 92], [0, 92]];
	piece(hills, '#b8cfae', () => hatchIn([[56, 26], [78, 56], [96, 38], [120, 64], [120, 92], [56, 92]], -0.9, 2.4), 1.1);
	for (const x of [6, 98]) {
		piece(box(x, 0, x + 16, 52), RED, () => { ink([[x + 4, 12], [x + 12, 12]], 0.8); ring(ellipse(x + 8, 28, 4, 4, 12), 0.8); }, 1.1);
	}
	piece(box(40, 52, 44, 92), WOOD, () => {}, 1);
	piece(box(76, 52, 80, 92), WOOD, () => {}, 1);
	piece(box(36, 48, 84, 54), WOOD, () => hatchIn(box(36, 51, 84, 54), 0, 1.4), 1.1);
	out += part(s, () => {
		ink([[52, 54], [55, 60]], 0.8);
		ink([[68, 54], [65, 60]], 0.8);
	});
	piece(ellipse(60, 72, 13, 13, 24), YELLOW, () => { ring(ellipse(60, 72, 5, 5, 14), 0.8); hatchIn(arc(60, 72, 13, 13, 300, 420, 10).concat([[60, 72]]), -0.9, 1.6); }, 1.3);
	const yard = box(0, 92, 120, 120);
	piece(yard, '#d8cdb8', () => {
		for (const y of [100, 110]) ink([[0, y], [120, y]], 0.6);
		for (let x = 8; x < 120; x += 18) ink([[x, 92], [x - 2, 120]], 0.6);
	}, 1.2);
}));

// The boss's lair, 120 x 120: a red sky, broken pillars, a bolt, the ground cracked.
write('pages-many3-stage-lair', scene(23501, '0 0 120 120', () => {
	piece(box(0, 0, 120, 120), '#e2988a', () => {}, 0.1);
	const bolt: P[] = [[86, 0], [78, 22], [86, 24], [74, 52], [77, 26], [70, 24], [80, 0]];
	piece(bolt, YELLOW, () => {}, 1);
	for (const [x, top] of [[8, 34], [100, 48]] as const) {
		const pillar: P[] = [[x, 92], [x, top + 4], [x + 4, top], [x + 8, top + 5], [x + 12, top + 1], [x + 12, 92]];
		piece(pillar, '#c9b8a8', () => { hatchIn(pillar, -0.9, 1.8); for (const dx of [4, 8]) ink([[x + dx, top + 8], [x + dx, 90]], 0.6); }, 1.2);
	}
	const ground = box(0, 92, 120, 120);
	piece(ground, '#a9786c', () => {
		ink([[20, 96], [32, 104], [28, 112], [40, 120]], 0.9);
		ink([[86, 94], [78, 104], [92, 110], [88, 120]], 0.9);
		hatchIn(box(0, 104, 120, 120), 0.4, 2);
	}, 1.2);
}));

// The select screen's frame for the grid, 200 x 120: a cabinet bezel with speed lines behind the banner.
{
	s = sheet(23601);
	out = '';
	loop(s, roundRect(2, 2, 198, 118, 6), 1.8);
	for (let i = 0; i < 9; i++) draw(s, [[8 + i * 4, 18 - i * 0.2], [20 + i * 10, 18 - i * 0.2]], 0.6);
	write('pages-many3-grid-frame', finish(s, '0 0 200 120', []));
}

// The arcade ladder's tower, 70 x 120: two posts, eight shelves, a pointed roof with a flag.
{
	s = sheet(23701);
	out = '';
	ox = 0;
	draw(s, [[6, 118], [6, 16]], 1.6);
	draw(s, [[64, 118], [64, 16]], 1.6);
	draw(s, [[0, 18], [35, 2], [70, 18]], 1.6);
	draw(s, [[35, 2], [35, -6]], 1);
	for (let i = 0; i < 8; i++) draw(s, [[3, 30 + i * 11.5], [67, 30 + i * 11.5]], 0.8);
	shade(s, box(60, 18, 64, 118), -0.9, 1.6);
	out += part(s, () => {
		const flag: P[] = [[35, -6], [46, -3], [35, 0]];
		fill(flag, RED);
		ring(flag, 0.8);
	});
	write('pages-many3-ladder-tower', finish(s, '0 -8 70 128', [], out));
}

// The carousel's arrows: an ink chevron on a red arcade key.
{
	s = sheet(23801);
	out = '';
	ox = 0;
	piece(ellipse(12, 12, 10.5, 10.5, 24), RED, () => {
		ink(arc(12, 12, 7.6, 7.6, 200, 330, 8), 0.8);
		const chevron: P[] = [[9, 6], [17, 12], [9, 18], [9, 15], [13, 12], [9, 9]];
		fill(chevron, CREAM);
		ring(chevron, 0.9);
	}, 1.4);
	write('pages-many3-arrow', finish(s, '0 0 24 24', [], out));
}
