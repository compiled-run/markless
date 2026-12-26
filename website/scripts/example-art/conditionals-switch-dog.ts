// The trick dog for the Conditionals "@switch" variants: a back yard, and the dog front-on in one pose per word he knows, plus the head tilt for any word he doesn't.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, box, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 170, the ground at y 150; the dog stands centred on x 124. His poses are drawn in the same units and shown 1.25 times larger about his feet.
const VIEW = '0 0 240 170';
const POSE = '24.8 30 192 136';
const GROUND = 150;
const X = 124;
const COAT = '#ecd2a6';
const EARS = '#c99b6d';
const SKIN = '#f6d5bd';

const turn = (points: P[], [cx, cy]: P, degrees: number): P[] => {
	const a = (degrees * Math.PI) / 180;
	const [c, s] = [Math.cos(a), Math.sin(a)];
	return points.map(([x, y]): P => [cx + x * c - y * s, cy + x * s + y * c]);
};

function yard(): string {
	const s = sheet(9101);
	draw(s, [[0, GROUND], [240, GROUND + 0.5]], 1.8);
	shade(s, box(0, GROUND + 1.5, 240, 170), 0.6, 4);

	// The fence: pointed pickets on two rails.
	for (const y of [86, 112]) draw(s, [[66, y], [240, y + 0.4]], 1.1);
	for (let x = 72; x < 240; x += 16) draw(s, [[x - 5, GROUND], [x - 5, 76], [x, 68], [x + 5, 76], [x + 5, GROUND]], 1.1);

	// The kennel, its roof and dark doorway.
	const roof: P[] = [[4, 98], [35, 70], [66, 98]];
	const door: P[] = [[24, GROUND], [24, 124], ...arc(35, 124, 11, 11, 180, 360, 10), [46, GROUND]];
	loop(s, [[10, 96], [60, 96], [60, GROUND], [10, GROUND]], 1.5);
	draw(s, roof, 1.7);
	shade(s, [[8, 97], [35, 73], [62, 97]], 0.6, 3);
	for (const y of [108, 120, 132, 144]) draw(s, [[11, y], [59, y]], 0.6);

	const sun = ellipse(214, 24, 11, 11, 18);
	dab(s, sun, YELLOW);
	let marks = onAccent(s, () => loop(s, sun, 1.3));
	draw(s, [...arc(80, 26, 10, 7, 180, 360, 8), ...arc(94, 22, 11, 9, 200, 360, 8), ...arc(108, 27, 8, 6, 220, 360, 8), [116, 29], [70, 29]], 1.1);

	// A bone on the grass and the water bowl.
	const bowl: P[] = [[186, 140], [214, 140], [210, GROUND], [190, GROUND]];
	dab(s, bowl, BLUE);
	marks += onAccent(s, () => loop(s, bowl, 1.3));
	draw(s, [[192, 140], [208, 140]], 0.8);
	for (const [x, y] of [[226, 157], [212, 163]] as P[]) loop(s, ellipse(x, y, 2.6, 2.2, 8), 1);
	draw(s, [[214, 161], [224, 158]], 1.4);
	for (const x of [80, 168, 236]) for (const [dx, dy] of [[-3, -6], [0, -8], [3, -5]]) draw(s, [[x, GROUND], [x + dx, GROUND + dy]], 0.8);
	return finish(s, VIEW, [], marks, [door]);
}

interface Head {
	at: P;
	tilt?: number;
	eyes?: 'open' | 'happy' | 'up';
	tongue?: boolean;
}

/** Draws the head; returns its outline (for the paper under it) and its marks on pastel. */
function head(s: Sheet, h: Head): { shape: P[]; marks: string } {
	const t = (points: P[]) => turn(points, h.at, h.tilt ?? 0);
	const skull = t(ellipse(0, 0, 17, 15, 28));
	const ears = [-1, 1].map((side) => t([[side * 12, -12], [side * 25, -4], [side * 24, 14], [side * 15, 10], [side * 13, 0]]));
	const tongue = t([[-3.5, 10], [3.5, 10], [3, 16], [0, 18], [-3, 16]]);
	dab(s, skull, COAT);
	for (const ear of ears) dab(s, ear, EARS);
	if (h.tongue) dab(s, tongue, PINK);
	const marks = onAccent(s, () => {
		loop(s, skull, 1.7);
		for (const ear of ears) loop(s, ear, 1.4);
		loop(s, t(ellipse(0, 7, 9.5, 6.5, 18)), 1.1);
		const [nx, ny] = t([[0, 3]])[0] ?? h.at;
		dot(s, nx, ny, 2.8);
		draw(s, t([[0, 5], [0, 9]]), 1);
		draw(s, t(arc(-3.5, 9, 3.5, 2.6, 0, 150, 6)), 1);
		draw(s, t(arc(3.5, 9, 3.5, 2.6, 30, 180, 6)), 1);
		if (h.tongue) loop(s, tongue, 1);
		for (const side of [-1, 1]) {
			const [ex, ey] = t([[side * 7, -4]])[0] ?? h.at;
			if (h.eyes === 'happy') draw(s, t(arc(side * 7, -2.5, 3.4, 3, 200, 340, 6)), 1.3);
			else dot(s, ex, h.eyes === 'up' ? ey - 1.4 : ey, 2);
		}
		if (h.eyes === 'up') draw(s, t([[4, -11], [8, -13], [12, -11]]), 1);
		shade(s, t(arc(0, 0, 15, 13, 20, 100, 8).concat([[0, 0]])), -0.9, 2.6);
	});
	return { shape: skull, marks };
}

/** Coat-coloured shapes in order, each outlined; returns their marks on pastel. */
function coat(s: Sheet, shapes: P[][], heavy = 1.6): string {
	for (const shape of shapes) dab(s, shape, COAT);
	return onAccent(s, () => shapes.forEach((shape) => loop(s, shape, heavy)));
}

const collar = (s: Sheet, y: number): string => {
	const band: P[] = [[X - 13, y - 2], [X + 13, y - 2], [X + 12, y + 3], [X - 12, y + 3]];
	const tag = ellipse(X, y + 7, 3.4, 3.4, 10);
	dab(s, band, BLUE);
	dab(s, tag, YELLOW);
	return onAccent(s, () => {
		loop(s, band, 1.1);
		loop(s, tag, 1);
	});
};

const paws = (xs: number[]): P[][] => xs.map((x) => ellipse(x, GROUND - 2, 7, 3.6, 14));

// Sitting up straight, tongue out.
function sit(): string {
	const s = sheet(9201);
	const body: P[] = [[X - 11, 92], [X - 22, 118], [X - 30, 140], [X - 30, GROUND - 1], [X + 30, GROUND - 1], [X + 30, 140], [X + 22, 118], [X + 11, 92]];
	const legs: P[][] = [-1, 1].map((side): P[] => [[X + side * 4, 116], [X + side * 13, 116], [X + side * 13, GROUND - 3], [X + side * 4, GROUND - 3]]);
	draw(s, [[X + 30, 144], [X + 42, 134], [X + 46, 120]], 1.6);
	let marks = coat(s, [body, ...legs, ...paws([X - 9, X + 9])]);
	marks += onAccent(s, () => {
		for (const side of [-1, 1]) draw(s, arc(X + side * 24, 138, 9, 11, side < 0 ? 100 : -100, side < 0 ? 250 : 80, 8), 1.2);
		shade(s, [[X + 14, 120], [X + 28, 140], [X + 28, GROUND - 2], [X + 15, GROUND - 2]], -0.9, 2.4);
	});
	marks += collar(s, 94);
	const top = head(s, { at: [X, 78], eyes: 'happy', tongue: true });
	return finish(s, POSE, [body, top.shape], marks + top.marks);
}

// Sitting, one front paw up in your hand.
function paw(): string {
	const s = sheet(9301);
	const body: P[] = [[X - 11, 92], [X - 22, 118], [X - 30, 140], [X - 30, GROUND - 1], [X + 30, GROUND - 1], [X + 30, 140], [X + 22, 118], [X + 11, 92]];
	const standing: P[] = [[X + 4, 116], [X + 13, 116], [X + 13, GROUND - 3], [X + 4, GROUND - 3]];
	const lifted: P[] = [[X - 6, 112], [X - 30, 104], [X - 34, 112], [X - 10, 122]];
	const pad = ellipse(X - 38, 107, 6, 6.5, 14);
	const sleeve: P[] = [[30, 98], [56, 100], [56, 118], [30, 120]];
	const hand: P[] = [[56, 101], [72, 99], [84, 103], [86, 111], [80, 117], [62, 118], [56, 116]];
	draw(s, [[X + 30, 144], [X + 42, 134], [X + 46, 120]], 1.6);
	let marks = coat(s, [body, standing, ...paws([X + 9]), lifted, pad]);
	dab(s, sleeve, BLUE);
	dab(s, hand, SKIN);
	marks += onAccent(s, () => {
		loop(s, hand, 1.5);
		draw(s, [[82, 105], [72, 107]], 0.9);
		draw(s, arc(X + 24, 138, 9, 11, -100, 80, 8), 1.2);
		draw(s, arc(X - 24, 138, 9, 11, 100, 250, 8), 1.2);
		loop(s, sleeve, 1.3);
		for (const y of [104, 110]) draw(s, [[34, y], [52, y + 1]], 0.7);
	});
	marks += collar(s, 94);
	const top = head(s, { at: [X, 78], tilt: -6, eyes: 'happy', tongue: true });
	return finish(s, POSE, [body, top.shape], marks + top.marks);
}

// Lying down, chin on his front paws.
function down(): string {
	const s = sheet(9401);
	const body: P[] = [[X - 50, GROUND - 1], ...arc(X - 30, 136, 22, 16, 180, 270, 6), ...arc(X + 30, 136, 22, 16, 270, 360, 6), [X + 50, GROUND - 1]];
	const legs: P[][] = [-1, 1].map((side): P[] => [[X + side * 4, 130], [X + side * 17, 130], [X + side * 17, GROUND - 4], [X + side * 4, GROUND - 4]]);
	draw(s, [[X + 50, 146], [X + 62, 142], [X + 72, 146]], 1.6);
	let marks = coat(s, [body, ...legs]);
	marks += onAccent(s, () => {
		for (const side of [-1, 1]) draw(s, arc(X + side * 36, 140, 10, 9, side < 0 ? 120 : -120, side < 0 ? 240 : 60, 8), 1.1);
		shade(s, [[X + 22, 124], [X + 46, 134], [X + 48, GROUND - 2], [X + 22, GROUND - 2]], -0.9, 2.4);
	});
	const top = head(s, { at: [X, 116], eyes: 'up' });
	marks += top.marks;
	marks += coat(s, paws([X - 11, X + 11]), 1.4);
	return finish(s, POSE, [body, top.shape], marks);
}

// Rolled over on his back, paws in the air, head upside down.
function roll(): string {
	const s = sheet(9501);
	const body = ellipse(X + 8, 130, 44, 18, 30);
	const belly = ellipse(X + 10, 124, 26, 9, 20);
	const legs: P[][] = [-22, -8, 22, 36].map((dx, i): P[] => {
		const x = X + dx;
		const lean = i < 2 ? -1 : 1;
		return [[x - 4, 120], [x + 4, 120], [x + 4 + lean * 4, 102], [x + lean * 8, 96], [x - 4 + lean * 4, 100]];
	});
	draw(s, [[X + 52, 132], [X + 64, 124], [X + 66, 112]], 1.6);
	let marks = coat(s, [...legs, body]);
	marks += onAccent(s, () => {
		loop(s, belly, 0.9);
		for (const [x, y] of [[X + 2, 124], [X + 14, 122], [X + 22, 126]] as P[]) dot(s, x, y, 0.9);
		shade(s, arc(X + 8, 130, 42, 16, 20, 160, 12).concat([[X + 8, 140]]), -0.9, 2.6);
	});
	const top = head(s, { at: [X - 42, 128], tilt: 160, eyes: 'happy', tongue: true });
	for (const [x, y] of [[X - 64, 104], [X + 64, 96]] as P[]) {
		draw(s, [[x - 4, y], [x + 4, y]], 0.9);
		draw(s, [[x, y - 4], [x, y + 4]], 0.9);
	}
	return finish(s, POSE, [body, top.shape], marks + top.marks);
}

// Standing, head tilted, with a question mark: a word he doesn't know.
function tilt(): string {
	const s = sheet(9601);
	const back: P[] = [[X - 27, GROUND - 1], [X - 29, 128], ...arc(X, 118, 28, 18, 180, 360, 14), [X + 29, 128], [X + 27, GROUND - 1]];
	const chest = ellipse(X, 110, 17, 16, 24);
	const legs: P[][] = [-1, 1].map((side): P[] => [[X + side * 4, 116], [X + side * 14, 116], [X + side * 14, GROUND - 3], [X + side * 4, GROUND - 3]]);
	draw(s, [[X + 28, 108], [X + 40, 96], [X + 38, 84]], 1.6);
	let marks = coat(s, [back, chest, ...legs, ...paws([X - 9, X + 9])]);
	marks += onAccent(s, () => {
		for (const side of [-1, 1]) draw(s, [[X + side * 20, 128], [X + side * 20, GROUND - 3]], 1.1);
		shade(s, [[X + 16, 104], [X + 28, 112], [X + 28, GROUND - 2], [X + 16, GROUND - 2]], -0.9, 2.4);
	});
	marks += collar(s, 96);
	const top = head(s, { at: [X, 80], tilt: 24, eyes: 'up' });
	const mark: P[] = [...arc(X + 38, 40, 8, 8, 200, 400, 12), [X + 38, 50], [X + 38, 56]];
	draw(s, mark, 2.2);
	dot(s, X + 38, 64, 2.2);
	return finish(s, POSE, [back, chest, top.shape], marks + top.marks);
}

write('sw-dog-yard', yard());
write('sw-dog-sit', sit());
write('sw-dog-paw', paw());
write('sw-dog-down', down());
write('sw-dog-roll', roll());
write('sw-dog-tilt', tilt());
