// The nail salon, for the Styling "the look changes when the state does" sample: a hand resting on a striped towel, a shelf for the polish bottles and the remover, and the pieces the CSS colours (a nail and its rim, a bottle and its polish, the brush).
import { PINK, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// Runs `marks` and lifts its washes and ink out of the sheet, so they sit over everything drawn before.
function above(s: Sheet, marks: () => void): string {
	const wash = s.wash.length;
	const ink = onAccent(s, marks);
	const fills = s.wash.slice(wash).replaceAll('opacity=".85"', '');
	s.wash = s.wash.slice(0, wash);
	return fills + ink;
}

// The scene is 240 x 272. The shelf top is at y 64; the towel runs x 18 to 222 from y 78 down; the hand comes in from the bottom.
const SKIN = '#f2c6a4';
const WOOD = '#e6c48f';
const GLASS = '#f4f1ea';
const CAP = '#cfc8bb';
const WHITE = '#fbf6ea';
const NAIL = { w: 17, h: 22 };

// Each finger: where it leaves the palm, its lean in degrees from upright, its length and width. The nail sits 13 back from the tip.
const fingers = [
	{ base: [66, 186], lean: -27, length: 58, width: 21 },
	{ base: [94, 172], lean: -10, length: 76, width: 23 },
	{ base: [122, 168], lean: 5, length: 82, width: 24 },
	{ base: [150, 174], lean: 19, length: 72, width: 23 },
	{ base: [164, 216], lean: 56, length: 60, width: 26 },
] as const;

const rad = (deg: number) => (deg * Math.PI) / 180;
const along = (p: readonly number[], lean: number, d: number): P => [p[0]! + Math.sin(rad(lean)) * d, p[1]! - Math.cos(rad(lean)) * d];
const turn = (pts: P[], centre: P, lean: number): P[] =>
	pts.map(([x, y]) => {
		const [dx, dy] = [x - centre[0], y - centre[1]];
		const [c, s] = [Math.cos(rad(lean)), Math.sin(rad(lean))];
		return [centre[0] + dx * c - dy * s, centre[1] + dx * s + dy * c];
	});

export const nails = fingers.map(({ base, lean, length }) => {
	const [x, y] = along(base, lean, length - 13);
	return { x: Math.round(x), y: Math.round(y), lean };
});

// A nail, upright, centred on (0, 0): a rounded tip and a squarer cuticle end.
function nailShape(w: number, h: number): P[] {
	const tip = arc(0, -h / 2 + w / 2, w / 2, w / 2, 180, 360, 14);
	const base = arc(0, h / 2 - 3, w / 2, 3, 0, 180, 8);
	return [...tip, ...base];
}

// The finger, upright from its base: straight sides and a round tip.
function fingerShape(base: readonly number[], lean: number, length: number, width: number): P[] {
	const [bx, by] = [base[0]!, base[1]!];
	const r = width / 2;
	const upright: P[] = [[bx + r, by + 8], [bx + r * 1.02, by - length + r], ...arc(bx, by - length + r, r, r * 1.05, 0, -180, 16), [bx - r * 1.02, by - length + r], [bx - r, by + 8]];
	return turn(upright, [bx, by], lean);
}

function table(): string {
	const s = sheet(7101);
	let marks = '';

	// The shelf, a plank on two brackets, and the wall above it.
	const plank = roundRect(4, 62, 236, 70, 2);
	dab(s, plank, WOOD);
	marks += onAccent(s, () => {
		loop(s, plank, 1.5);
		draw(s, [[30, 66], [70, 66.3]], 0.5);
		draw(s, [[150, 66.2], [200, 66]], 0.5);
	});
	for (const x of [18, 222]) draw(s, [[x - 5, 70], [x + 5, 70], [x, 78], [x - 5, 70]], 1.1);

	// The towel: a pink band near the top, ribbed lines below, a fringe at its top edge.
	const towel = box(18, 82, 222, 272);
	draw(s, [[18, 82], [222, 82.4]], 1.6);
	draw(s, [[18, 82], [17.6, 272]], 1.6);
	draw(s, [[222, 82.4], [222.4, 272]], 1.6);
	for (let x = 22; x < 220; x += 6) draw(s, [[x, 82], [x - 1, 77]], 0.6);
	const band = box(19, 92, 221, 102);
	dab(s, band, PINK);
	marks += onAccent(s, () => {
		draw(s, [[19, 92], [221, 92.3]], 0.8);
		draw(s, [[19, 102], [221, 102.2]], 0.8);
	});
	for (let y = 112; y < 272; y += 9) draw(s, [[24, y], [216, y + 0.4]], 0.35);
	shade(s, box(214, 84, 222, 272), -0.9, 2.2);

	// The hand: palm and wrist, then each finger with its knuckle creases.
	const palm: P[] = [[58, 272], [56, 230], [54, 196], [70, 176], [122, 166], [158, 176], [176, 206], [184, 236], [174, 272]];
	marks += above(s, () => {
		for (const f of fingers) dab(s, fingerShape(f.base, f.lean, f.length, f.width), SKIN);
		dab(s, palm, SKIN);
		for (const [i, f] of fingers.entries()) {
			const shape = fingerShape(f.base, f.lean, f.length, f.width);
			draw(s, shape, 1.5);
			for (const d of i === 4 ? [26] : [24, 44]) {
				const [cx, cy] = along(f.base, f.lean, d);
				draw(s, turn([[cx - f.width * 0.28, cy], [cx, cy - 1.2], [cx + f.width * 0.28, cy]], [cx, cy], f.lean), 0.6);
			}
			shade(s, turn(box(f.base[0] + f.width * 0.3, f.base[1] - f.length + 24, f.base[0] + f.width * 0.48, f.base[1] - 6), [f.base[0], f.base[1]], f.lean), -0.9, 2.6);
		}
		draw(s, [[58, 272], [56, 232], [55, 198]], 1.6);
		draw(s, [[174, 272], [182, 240], [184, 228]], 1.6);
		draw(s, [[86, 236], [104, 226], [118, 228]], 0.6);
		shade(s, [[160, 240], [178, 240], [174, 268], [162, 266]], -0.9, 3);
	});
	shade(s, [[176, 238], [190, 236], [192, 272], [178, 272]], -0.9, 1.8);

	return finish(s, '0 0 240 272', [towel], marks);
}

// One nail, 20 x 26, as a mask; and its rim and shine, drawn on top of the colour.
const nailBox = '-10 -13 20 26';
const nail = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${nailBox}"><path fill="#fff" d="${pathOf(nailShape(NAIL.w, NAIL.h), true)}"/></svg>`;

function rim(): string {
	const s = sheet(7301);
	const marks = onAccent(s, () => {
		loop(s, nailShape(NAIL.w, NAIL.h), 1.1);
		draw(s, arc(0, NAIL.h / 2 - 3, NAIL.w / 2 - 1.5, 2.2, 15, 165, 8), 0.5);
	});
	const shine = `<path fill="#fff" opacity=".75" d="${pathOf([[-4.6, -6], [-2.6, -8.4], [-2.2, 3], [-3.8, 4]], true)}"/>`;
	return finish(s, nailBox, [], shine + marks);
}

// A bottle, 40 x 58: a pale glass body and its cap; the polish inside is a mask the CSS fills; then the outline on top.
const body = roundRect(4, 24, 36, 56, 7);
const neck = roundRect(13, 18, 27, 25, 1);
const capShape = roundRect(12, 2, 28, 19, 3);
const liquid = roundRect(7, 30, 33, 53, 5);

function glass(): string {
	const s = sheet(7401);
	dab(s, body, GLASS);
	dab(s, neck, GLASS);
	dab(s, capShape, CAP);
	const marks = onAccent(s, () => shade(s, capShape, -0.9, 1.8));
	return finish(s, '0 0 40 58', [], marks);
}

const polish = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 58"><path fill="#fff" d="${pathOf(liquid, true)}"/></svg>`;

function bottleInk(): string {
	const s = sheet(7501);
	const marks = onAccent(s, () => {
		loop(s, body, 1.5);
		loop(s, neck, 1.1);
		loop(s, capShape, 1.4);
		draw(s, [[14, 7], [26, 7]], 0.6);
		draw(s, [[7, 30], [33, 30.3]], 0.5);
	});
	const shine = `<path fill="#fff" opacity=".8" d="${pathOf([[9, 34], [11, 32], [11.6, 47], [9.4, 48]], true)}"/>`;
	return finish(s, '0 0 40 58', [], shine + marks);
}

// The thing in your hand, 2 frames of 30 x 64: the bottle's cap with its brush (the tip coloured by CSS through a mask), then a cotton pad soaked in remover. The tip of each is at (15, 62).
const bristles: P[] = [[11, 46], [19, 46], [20, 54], [16, 63], [14, 63], [10, 54]];

function held(): string {
	const s = sheet(7601);
	const cap = roundRect(7, 2, 23, 22, 3);
	dab(s, cap, CAP);
	const stem = roundRect(13.4, 21, 16.6, 47, 1.2);
	s.wash += `<path fill="${CAP}" d="${pathOf(stem, true)}"/>`;
	const pad = ellipse(45, 50, 13, 10, 22);
	dab(s, pad, WHITE);
	const marks = onAccent(s, () => {
		loop(s, cap, 1.4);
		shade(s, cap, -0.9, 1.8);
		loop(s, stem, 0.9);
		loop(s, bristles, 1.1);
		loop(s, pad, 1.3);
		for (const [x, y] of [[40, 47], [48, 52], [44, 55], [51, 45]] as P[]) dot(s, x, y, 0.6);
		draw(s, arc(45, 50, 9, 6, 200, 300, 6), 0.6);
	});
	return finish(s, '0 0 60 64', [], marks);
}

// The remover, 40 x 58 like a bottle: a pump pot and a cotton pad leaning on it.
function remover(): string {
	const s = sheet(7701);
	const pot = roundRect(4, 26, 30, 56, 4);
	const pump = roundRect(12, 14, 22, 26, 1.5);
	const pad = ellipse(31, 46, 8, 11, 20);
	dab(s, pot, BLUE);
	dab(s, pump, CAP);
	dab(s, pad, WHITE);
	const marks = onAccent(s, () => {
		loop(s, pot, 1.4);
		loop(s, pump, 1.1);
		draw(s, [[17, 14], [17, 8], [28, 8], [28, 11]], 1.2);
		draw(s, [[7, 36], [27, 36.3]], 0.6);
		draw(s, [[7, 48], [27, 48.2]], 0.6);
		loop(s, pad, 1.2);
		for (const [x, y] of [[29, 42], [33, 48], [30, 52]] as P[]) dot(s, x, y, 0.55);
	});
	return finish(s, '0 0 40 58', [], marks);
}

const tip = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 64"><path fill="#fff" d="${pathOf(bristles, true)}"/></svg>`;

write('st-nails-table', table());
write('st-nails-nail', nail());
write('st-nails-rim', rim());
write('st-nails-glass', glass());
write('st-nails-polish', polish());
write('st-nails-bottle', bottleInk());
write('st-nails-held', held());
write('st-nails-tip', tip());
write('st-nails-remover', remover());
console.log(JSON.stringify(nails));
