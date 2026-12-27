// The calendar from The payload, painted on a kitchen wall with its value crate tied on: take the Next day sticker off and the crate has nothing to carry.
// Run from website/: node --experimental-strip-types scripts/example-art/payload-still.ts
import { outline, pathOf, stroke } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { roundRect } from '../../components/figures/ink/desk.ts';
import { PINK, YELLOW, dot, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { box, finish } from './computed-chain-kit.ts';

const WALL = '#f2c879';
const SKIRTING = '#c98f5a';
const SHEET = '#fbf6ea';
const CRATE = '#c9a27a';
const LID = '#ddb98f';

// Each shape is an opaque fill, then its dark ink, so later shapes cover earlier lines; the colours are the same in both themes.
function layers(s: Sheet) {
	const out: string[] = [];
	const take = (fill: string, marks: () => void) => {
		const [ink, hatch] = [s.ink.length, s.hatch.length];
		marks();
		const i = s.ink.slice(ink);
		const h = s.hatch.slice(hatch);
		s.ink = s.ink.slice(0, ink);
		s.hatch = s.hatch.slice(0, hatch);
		out.push(fill + (h ? `<path class="oah" d="${h}"/>` : '') + (i ? `<path class="oa" d="${i}"/>` : ''));
	};
	const ring = (pts: P[], w: number) => void (s.ink += outline(pts, { w, seed: s.seed++, heavy: 0.6, over: 0.3 }));
	const ink = (pts: P[], w: number) => void (s.ink += stroke(pts, { w, seed: s.seed++, over: 0 }));
	return {
		out,
		ring,
		ink,
		dot: (x: number, y: number, r: number) => dot(s, x, y, r),
		hatch: (poly: P[], angle: number, gap: number) => shade(s, poly, angle, gap),
		piece: (pts: P[], colour: string, w: number, extra: () => void = () => {}) =>
			take(`<path fill="${colour}" d="${pathOf(pts, true)}"/>`, () => {
				if (w) ring(pts, w);
				extra();
			}),
		marks: (marks: () => void) => take('', marks),
	};
}

// The wall, 240 x 160: the calendar hangs from a nail, x 44 to 156, y 18 to 140; the sticker's dashed place is inside it, so only a peeled sticker shows it.
function wall(): string {
	const s = sheet(9101);
	const l = layers(s);
	l.piece(box(0, 0, 240, 160), WALL, 0);
	l.piece(box(0, 146, 240, 160), SKIRTING, 0, () => {
		l.ink([[0, 146], [240, 146]], 1.2);
		l.ink([[0, 150], [240, 150]], 0.6);
	});
	l.marks(() => {
		for (const [x, y] of [[14, 20], [214, 30], [22, 104], [226, 118], [180, 12]] as P[]) l.ink([[x, y], [x + 5, y + 1]], 0.5);
		l.ink([[100, 10], [56, 20]], 0.9);
		l.ink([[100, 10], [144, 20]], 0.9);
	});
	const page = roundRect(44, 18, 156, 140, 3);
	l.piece(page, SHEET, 1.6);
	l.piece(box(44.6, 18.6, 155.4, 40), PINK, 0, () => l.ink([[44, 40], [156, 40]], 1.2));
	for (const x of [56, 144]) l.piece(roundRect(x - 2.4, 15, x + 2.4, 24, 2.4), '#8c8478', 0.9);
	l.piece(roundRect(97.6, 7.6, 102.4, 12.4, 2.4), '#8c8478', 0.9);
	l.piece(box(124.4, 85, 135.4, 93), YELLOW, 0);
	l.marks(() => {
		for (let row = 0; row < 3; row++) for (let col = 0; col < 7; col++) l.ring(box(53 + col * 14.4, 74 + row * 11, 63 + col * 14.4, 82 + row * 11), 0.5);
		for (let x = 67; x < 133; x += 6) for (const y of [117, 131]) l.ink([[x, y], [Math.min(133, x + 3), y]], 0.6);
		for (let y = 117; y < 131; y += 5) for (const x of [67, 133]) l.ink([[x, y], [x, Math.min(131, y + 2.5)]], 0.6);
	});
	return finish(s, '0 0 240 160', [], l.out.join(''));
}

// The Next day sticker, 80 x 24, its corner turned up.
function sticker(): string {
	const s = sheet(9201);
	const l = layers(s);
	l.piece([[4, 3], [70, 3], [76, 9], [76, 21], [4, 21]], PINK, 1.6);
	l.piece([[70, 3], [70, 9], [76, 9]], '#f9c9da', 1.1);
	return finish(s, '0 0 80 24', [], l.out.join(''));
}

// The value crate, 72 x 76, tied to the calendar's edge at its top left.
function crate(): string {
	const s = sheet(9301);
	const l = layers(s);
	l.marks(() => l.ink([[2, 4], [12, 6], [24, 14], [36, 26]], 1));
	const body = box(14, 30, 62, 72);
	l.piece(body, CRATE, 1.6, () => {
		for (const y of [44, 58]) l.ink([[14, y], [62, y]], 0.7);
		l.hatch(box(15, 60, 61, 71), -0.5, 3);
	});
	l.piece(box(12, 24, 64, 32), LID, 1.4);
	l.piece(roundRect(22, 36, 54, 66, 2), SHEET, 1.1);
	l.marks(() => l.dot(36, 26, 1.6));
	return finish(s, '0 0 72 76', [], l.out.join(''));
}

write('payload-still-wall', wall());
write('payload-still-sticker', sticker());
write('payload-still-crate', crate());
