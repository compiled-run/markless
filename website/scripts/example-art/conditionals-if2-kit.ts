// Shared pieces for the second Conditionals "@if / @else" round: the field, the calm little mage floating over it and her boss meter.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { pathOf, wash } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { RED, box, finish, onAccent } from './computed-chain-kit.ts';

// Every scene is 240 x 250 with the ground at y 232; the top 30 units are kept for the meter.
export const GROUND = 232;
export const VIEW = '0 0 240 250';
export const K = 1.25;

// Where she floats: her waist, high over the right of the field, and her size.
export const HER = { x: 156, y: 112, k: 1.2 };

const ROBE = '#fbf8f1';
const HAIR = '#e9e6f2';
const SKIN = '#fbe6d6';
const GLOW =
	'<style>.g{fill:#fff4d2;opacity:.32}@media(prefers-color-scheme:dark){.g{fill:#f3e7c2;opacity:.06}}</style>';

/** Paper under each piece on its own, so overlapping pieces never cut holes in each other; glow under the paper, shadow on the ground. */
export function done(s: Sheet, view: string, paper: P[][], marks = '', glow: P[][] = [], dark: P[][] = []): string {
	const out = finish(s, view, [], marks, dark);
	const at = out.lastIndexOf('</style>') + '</style>'.length;
	const soft = glow.map((pts, i) => `<path class="g" d="${wash(pts, 900 + i, 1.5, 3)}"/>`).join('');
	const fill = paper.map((pts) => `<path class="p" d="${pathOf(pts, true)}"/>`).join('');
	return out.slice(0, at) + (glow.length ? GLOW : '') + soft + fill + out.slice(at);
}

export type MagePose = 'hover' | 'yawn' | 'wave' | 'cast' | 'raise' | 'tip' | 'ruffle' | 'beaten';

// How far her staff dips toward the party (or lifts, when negative), in degrees.
const TILT: Partial<Record<MagePose, number>> = { cast: 24, raise: -30, tip: 30 };

/** Her staff along its own line: `s` from the pivot toward the head, `r` across it. */
function staffOf(x: number, y: number, k: number, pose: MagePose) {
	const a = ((TILT[pose] ?? 0) * Math.PI) / 180;
	const u: P = [-Math.cos(a), Math.sin(a)];
	const n: P = [-u[1], u[0]];
	const pivot: P = [x, y + 3 * k];
	return (sAt: number, r = 0): P => [pivot[0] + (u[0] * sAt + n[0] * r) * k, pivot[1] + (u[1] * sAt + n[1] * r) * k];
}

/** The red gem on her staff's head, where her spell leaves from. */
export const gemOf = (pose: MagePose, { x, y, k } = HER): P => staffOf(x, y, k, pose)(46);

/**
 * The mage floating in the air, front-on, about 80 tall, waist at (x, y): twin tails lifted wide by the air,
 * staff held level across her waist in both hands, a soft light behind her and her shadow on the ground far below.
 * Returns the dark marks on her pale robe, hair and face.
 */
export function mage(s: Sheet, x: number, y: number, k: number, pose: MagePose, paper: P[][], glow: P[][], dark: P[][], ground = GROUND): string {
	const at = (dx: number, dy: number): P => [x + dx * k, y + dy * k];
	const pts = (list: number[][]) => list.map(([dx, dy]) => at(dx!, dy!));
	const [hx, hy] = at(0, -32);
	const h = (dx: number, dy: number): P => [hx + dx * k, hy + dy * k];
	const staff = staffOf(x, y, k, pose);

	glow.push(ellipse(...at(0, -10), 48 * k, 54 * k, 28), ellipse(...at(0, -11), 38 * k, 44 * k, 26), ellipse(...at(0, -12), 28 * k, 34 * k, 24));
	const shadow = ellipse(x, ground + 1.5, 15 * k, 2.4, 18);
	dark.push(shadow);
	shade(s, shadow, 0.2, 1.4);

	const robe = pts([[-8, -10], [8, -10], [6.5, -1], [17, 18], [12, 21], [6, 19.5], [0, 22], [-6, 19.5], [-12, 21], [-17, 18], [-6.5, -1]]);
	const hem = pts([[17, 18], [12, 21], [6, 19.5], [0, 22], [-6, 19.5], [-12, 21], [-17, 18], [-16.2, 15], [-11.5, 18], [-6, 16.5], [0, 19], [6, 16.5], [11.5, 18], [16.2, 15]]);
	const front = pts([[-1, -9], [1, -9], [1.6, 17.5], [-1.6, 17.5]]);
	const cape = pts([[-4.5, -21], [4.5, -21], [10, -18.5], [14, -13], [14.5, -8.5], [7, -10], [0, -10.5], [-7, -10], [-14.5, -8.5], [-14, -13], [-10, -18.5]]);
	const trim = pts([[-14.5, -8.5], [-7, -10], [0, -10.5], [7, -10], [14.5, -8.5], [14.6, -6.4], [7, -7.8], [0, -8.4], [-7, -7.8], [-14.6, -6.4]]);
	// The tails rise and fan out sideways from the ties, as if the air under her were lifting them, tapering to a point.
	const spine: P[] = [[11, 3], [18, 5], [26, 2], [34, 3.5], [42, -2], [50, -1], [58, -6.5], [64, -8], [69, -12]];
	const thick = [2.4, 3.2, 3.4, 3.2, 3, 2.6, 2, 1.2, 0.2];
	const ribbon = (side: number, sign: number) =>
		spine.map(([dx, dy], i) => {
			const [ax, ay] = spine[Math.max(0, i - 1)]!;
			const [bx, by] = spine[Math.min(spine.length - 1, i + 1)]!;
			const l = Math.hypot(bx - ax, by - ay);
			return h(side * (dx + (sign * (ay - by) * thick[i]!) / l), dy + (sign * (bx - ax) * thick[i]!) / l);
		});
	const tails = [-1, 1].map((side) => [...ribbon(side, 1), ...ribbon(side, -1).reverse()]);
	const strands = [-1, 1].map((side) => spine.slice(1, -1).map(([dx, dy], i) => h(side * dx, dy + (i % 2 ? 0.6 : -0.6))));
	const ears = [-1, 1].map((side) => [h(side * 9.4, -3.5), h(side * 15, -6), h(side * 23, -10), h(side * 15.5, -2), h(side * 10, 3.5)]);
	const face = ellipse(hx, hy, 10.5 * k, 10 * k, 24);
	const crown = arc(hx, hy + 0.5 * k, 11.8 * k, 11.6 * k, 172, 368, 18);
	const fringe = [[10.6, -0.5], [7.5, -4.2], [5.2, -1.2], [2.2, -5.2], [0, -1.6], [-2.8, -5.2], [-5.4, -1.2], [-8, -4.2], [-10.6, -0.5]].map(([dx, dy]) => h(dx!, dy!));
	const hair = [...crown, ...fringe];
	const boots = [-1, 1].map((side) => pts([[side * 0.7, 30], [side * 4.5, 30], [side * 4.2, 35], [side * 3.4, 39.5], [side * 1.6, 39.5], [side * 0.9, 35]]));

	// Hands on the staff, or one of them up: waving, or over a yawn.
	const left = staff(9);
	const right = pose === 'wave' ? at(26, -16) : pose === 'yawn' ? at(7, -22.5) : staff(-8);
	const casting = pose === 'cast' || pose === 'tip';
	const elbows: [P, P] = [
		casting ? at(-13, -5) : at(-12.5, -6),
		pose === 'wave' ? at(16, -10) : pose === 'yawn' ? at(13, -12) : casting ? at(12, -4) : at(12.5, -6),
	];
	const gem = ellipse(...staff(46), 3.6 * k, 3.6 * k, 14);
	const prongs = [-1, 1].map((side) => [[40, 1.2], [44, 5.6], [50, 6.2], [55, 3.6], [50, 4.2], [45.5, 3.4]].map(([sAt, r]) => staff(sAt!, side * r!)));

	paper.push(...tails, robe, cape, face, ...ears, hair, ...boots);
	for (const tail of tails) dab(s, tail, HAIR);
	dab(s, robe, ROBE);
	for (const ear of ears) dab(s, ear, SKIN);
	dab(s, face, SKIN);
	dab(s, cape, ROBE);
	dab(s, [...arc(hx, hy + 0.5 * k, 10.6 * k, 10.4 * k, 176, 364, 18), ...fringe], HAIR);
	dab(s, hem, YELLOW);
	dab(s, front, YELLOW);
	dab(s, trim, YELLOW);
	for (const prong of prongs) dab(s, prong, YELLOW);
	dab(s, gem, RED);

	// Legs together, hanging under the hem, toes pointing down.
	for (const side of [-1, 1]) draw(s, pts([[side * 2.6, 21], [side * 2.6, 30]]), 1.3);
	for (const boot of boots) loop(s, boot, 1.2);

	// Arms hang easy from the shoulders to the hands.
	draw(s, [at(-7, -17), elbows[0], left], 1.5);
	draw(s, [at(7, -17), elbows[1], right], 1.5);

	// The staff, longer than she is tall, held level across her waist.
	draw(s, [staff(-30), staff(40)], 2.1);
	for (const hand of [left, right]) loop(s, ellipse(...hand, 2 * k, 2.2 * k, 10), 1.1);
	if (pose === 'wave') for (const [dx, dy] of [[30, -21], [31.5, -16], [30, -11]] as const) draw(s, [at(dx, dy), at(dx + 3, dy - 0.5)], 0.8);
	if (pose === 'cast') for (const r of [-1, 1]) draw(s, [staff(52, r * 5.5), staff(55, r * 8.5)], 0.8);
	// One hair knocked out of place, sticking up off her crown.
	if (pose === 'ruffle') draw(s, [h(0.5, -11.2), h(1.5, -16), h(4.5, -19.5), h(7.5, -18.5), h(6.5, -16.5)], 0.9);

	let marks = onAccent(s, () => {
		for (const tail of tails) {
			loop(s, tail, 1.1);
		}
		for (const strand of strands) draw(s, strand, 0.5);
		loop(s, robe, 1.4);
		// Lit from behind: her front falls into soft shadow.
		shade(s, pts([[-5.5, 4], [5.5, 4], [15, 17], [-15, 17]]), 0.9, 4.2);
		shade(s, pts([[4, -6], [7, -6], [16, 16], [6, 17]]), -0.9, 2.2);
		draw(s, pts([[-3, 2], [-6, 12], [-7, 18]]), 0.6);
		draw(s, pts([[4, 3], [8, 12], [9, 18]]), 0.6);
		loop(s, cape, 1.3);
		shade(s, pts([[3, -18.5], [9.5, -18], [13.5, -10], [5, -10.5]]), -0.9, 2.4);
		loop(s, hem, 0.9);
		draw(s, [front[0]!, front[3]!], 0.6);
		loop(s, trim, 0.9);
		draw(s, hair, 1.4);
		for (const side of [-1, 1]) {
			draw(s, [h(side * 10.4, -0.5), h(side * 11.6, 4), h(side * 10.8, 7)], 1);
			// The tie at the root of each tail.
			draw(s, [h(side * 10.2, -1.5), h(side * 11.6, 6.5)], 1.6);
		}
		draw(s, [h(-1, -9.5), h(3, -7.6), h(6.5, -8.6)], 0.6);
		for (const prong of prongs) loop(s, prong, 1);
		loop(s, gem, 1.2);
		draw(s, arc(...staff(46.6, 1.2), 1.3 * k, 1.3 * k, 200, 290, 4), 0.8);
	});

	marks += onAccent(s, () => {
		for (const ear of ears) loop(s, ear, 1.3);
		loop(s, face, 1.5);

		// Half-shut, unbothered eyes and a flat little mouth; a yawn shuts them and opens it, a glance slides them aside, defeat opens them wide.
		const yawning = pose === 'yawn' || pose === 'tip';
		for (const side of [-1, 1]) {
			const ex = hx + side * 4.3 * k;
			const ey = hy + 2.2 * k;
			if (yawning) {
				draw(s, arc(ex, ey - 0.4 * k, 2.8 * k, 1.5 * k, 15, 165, 6), 1.1);
				draw(s, [[ex + side * 3.2 * k, ey - 2.6 * k], [ex + side * 4.6 * k, ey - 3.6 * k]], 0.6);
			} else if (pose === 'beaten') {
				loop(s, ellipse(ex, ey, 2.5 * k, 2.9 * k, 14), 1);
				dot(s, ex, ey + 0.3 * k, 0.9 * k);
				draw(s, arc(ex, ey - 4.6 * k, 2.6 * k, 1.2 * k, 200, 340, 5), 0.8);
			} else {
				draw(s, [[ex - side * 3 * k, ey + 0.2 * k], [ex, ey - 0.2 * k], [ex + side * 3.2 * k, ey + 0.9 * k]], 1.6);
				dot(s, ex + (pose === 'raise' ? 1.6 : side * 0.3) * k, ey + (pose === 'raise' ? 1.1 : 1.5) * k, 1 * k);
			}
		}
		if (yawning) loop(s, ellipse(hx, hy + 7 * k, 1.9 * k, 2.4 * k, 12), 1.1);
		else if (pose === 'beaten') loop(s, ellipse(hx, hy + 7 * k, 1.2 * k, 1.5 * k, 10), 1);
		else draw(s, [h(-1.4, 6.8), h(1.4, 6.8)], 1.1);
		for (const side of [-1, 1]) draw(s, [h(side * 6.4, 5.4), h(side * 7.4, 5.4)], 0.5);
	});
	return marks;
}

/** The field every scene stands on: ground, grass, far hills and one cloud, kept below the meter. */
export function field(seed: number): string {
	const s = sheet(seed);
	draw(s, [[0, GROUND], [240, GROUND + 0.5]], 1.8);
	shade(s, box(0, GROUND + 1.5, 240, 250), 0.6, 4);
	for (const x of [8, 62, 118, 150, 228]) draw(s, [[x, GROUND - 1], [x + 2, GROUND - 7], [x + 4, GROUND - 1], [x + 7, GROUND - 6]], 0.8);
	draw(s, [[0, 186], [26, 174], [52, 182], [84, 170], [120, 180], [148, 174], [176, 184], [210, 176], [240, 182]], 1);
	draw(s, [...arc(30, 74, 9, 6, 180, 360, 8), ...arc(42, 70, 9, 8, 180, 360, 8), ...arc(54, 75, 8, 5, 180, 360, 8), [30, 75]], 0.8);
	return done(s, VIEW, []);
}

// The boss meter is 240 x 28: its frame runs x 6 to 204, the bar inside x 8 to 202.
export const BAR = { x0: 8, x1: 202, y0: 7, y1: 21 };

function meterFrame(seed: number): string {
	const s = sheet(seed);
	const frame = box(6, 5, 204, 23);
	loop(s, frame, 1.7);
	for (let x = 6 + 19.8; x < 204; x += 19.8) draw(s, [[x, 20], [x, 23]], 0.7);
	return done(s, '0 0 240 28', [frame]);
}

/** Bars drawn on the sheet, one per box, red unless told; returns their dark marks. */
export function bars(s: Sheet, boxes: P[][], colour = RED): string {
	for (const fill of boxes) dab(s, fill, colour);
	return onAccent(s, () => {
		for (const fill of boxes) {
			shade(s, fill, -0.9, 2.6);
			draw(s, [[fill[0]![0] + 2, fill[0]![1] + 2.5], [fill[1]![0] - 2, fill[1]![1] + 2.5]], 0.6);
		}
	});
}

/** One star slot for a level row, 24 x 24, filled or empty. */
function star(seed: number, filled: boolean): string {
	const s = sheet(seed);
	const pts: P[] = Array.from({ length: 10 }, (_, i) => {
		const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
		const d = i % 2 ? 4.6 : 10.5;
		return [12 + Math.cos(a) * d, 13 + Math.sin(a) * d];
	});
	if (!filled) {
		loop(s, pts, 1);
		return done(s, '0 0 24 24', []);
	}
	dab(s, pts, YELLOW);
	return done(s, '0 0 24 24', [], onAccent(s, () => loop(s, pts, 1.3)));
}

/** Her alone in one pose, floating at HER, as its own drawing. */
export function herDrawing(seed: number, pose: MagePose): string {
	const s = sheet(seed);
	const [paper, glow, dark]: P[][][] = [[], [], []];
	const marks = mage(s, HER.x, HER.y, HER.k, pose, paper, glow, dark);
	return done(s, VIEW, paper, marks, glow, dark);
}

/** Writes the field, her four poses, the meter and the star slots every variant uses. */
export function writeShared() {
	write('if2-field', field(6101));
	for (const [i, pose] of (['hover', 'yawn', 'wave', 'cast'] as const).entries()) {
		write(pose === 'hover' ? 'if2-mage' : `if2-mage-${pose}`, herDrawing(6201 + i * 50, pose));
	}
	write('if2-meter', meterFrame(6401));
	const red = sheet(6451);
	write('if2-meter-red', done(red, '0 0 240 28', [], bars(red, [box(BAR.x0, BAR.y0, BAR.x1, BAR.y1)])));
	const chip = sheet(6461);
	write('if2-meter-chip', done(chip, '0 0 240 28', [], bars(chip, [box(BAR.x0, BAR.y0, BAR.x1, BAR.y1)], YELLOW)));
	write('if2-star', star(6501, true));
	write('if2-slot', star(6551, false));
}
