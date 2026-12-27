// Shared pieces for the "Fight or run?" animation round: the sleepy mage in separate layers (body, hair ribbons, glow), the party one hero per drawing, and small ink marks that fly, ping and fall.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, onAccent } from './computed-chain-kit.ts';
import { GROUND, HER, K, VIEW, done } from './conditionals-if2-kit.ts';

export { GROUND, HER, K, VIEW, done };
export const PARTY = { wizard: 24, archer: 62, knight: 100 } as const;
export type Hero = keyof typeof PARTY;

const ROBE = '#fbf8f1';
const HAIR = '#e9e6f2';
const SKIN = '#fbe6d6';

export interface Her {
	eyes: 'shut' | 'peek';
	hand?: 'staff' | 'flick' | 'wave';
	/** Which layers to draw. */
	body?: boolean;
	tails?: boolean;
	glow?: boolean;
	/** A wave travelling out along both ribbons, 0 for still. */
	ripple?: number;
}

const staffOf = (x: number, y: number, k: number) => (sAt: number, r = 0): P => [x - sAt * k, y + 3 * k - r * k];

/** Her head centre, for marks that leave from her face. */
export const headOf = ({ x, y, k } = HER): P => [x, y - 32 * k];

/** The calm floating mage, eyes shut, in the pose and layers asked for; same shapes as the round-2 mage. */
export function her(s: Sheet, o: Her, paper: P[][], glow: P[][], dark: P[][]): string {
	const { x, y, k } = HER;
	const at = (dx: number, dy: number): P => [x + dx * k, y + dy * k];
	const pts = (list: number[][]) => list.map(([dx, dy]) => at(dx!, dy!));
	const [hx, hy] = at(0, -32);
	const h = (dx: number, dy: number): P => [hx + dx * k, hy + dy * k];
	const staff = staffOf(x, y, k);
	const hand = o.hand ?? 'staff';
	let marks = '';

	if (o.glow) glow.push(ellipse(...at(0, -10), 48 * k, 54 * k, 28), ellipse(...at(0, -11), 38 * k, 44 * k, 26), ellipse(...at(0, -12), 28 * k, 34 * k, 24));

	if (o.tails) {
		const ripple = o.ripple ?? 0;
		const spine: P[] = [[11, 3], [18, 5], [26, 2], [34, 3.5], [42, -2], [50, -1], [58, -6.5], [64, -8], [69, -12]].map(([dx, dy], i, all) => {
			const t = i / (all.length - 1);
			return [dx!, dy! + (ripple ? Math.sin(t * 7 - ripple * 2.1) * 3.4 * t : 0)];
		});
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
		paper.push(...tails);
		for (const tail of tails) dab(s, tail, HAIR);
		marks += onAccent(s, () => {
			for (const tail of tails) loop(s, tail, 1.1);
			for (const strand of strands) draw(s, strand, 0.5);
		});
	}
	if (!o.body) return marks;

	const shadow = ellipse(x, GROUND + 1.5, 15 * k, 2.4, 18);
	dark.push(shadow);
	shade(s, shadow, 0.2, 1.4);

	const robe = pts([[-8, -10], [8, -10], [6.5, -1], [17, 18], [12, 21], [6, 19.5], [0, 22], [-6, 19.5], [-12, 21], [-17, 18], [-6.5, -1]]);
	const hem = pts([[17, 18], [12, 21], [6, 19.5], [0, 22], [-6, 19.5], [-12, 21], [-17, 18], [-16.2, 15], [-11.5, 18], [-6, 16.5], [0, 19], [6, 16.5], [11.5, 18], [16.2, 15]]);
	const front = pts([[-1, -9], [1, -9], [1.6, 17.5], [-1.6, 17.5]]);
	const cape = pts([[-4.5, -21], [4.5, -21], [10, -18.5], [14, -13], [14.5, -8.5], [7, -10], [0, -10.5], [-7, -10], [-14.5, -8.5], [-14, -13], [-10, -18.5]]);
	const trim = pts([[-14.5, -8.5], [-7, -10], [0, -10.5], [7, -10], [14.5, -8.5], [14.6, -6.4], [7, -7.8], [0, -8.4], [-7, -7.8], [-14.6, -6.4]]);
	const ears = [-1, 1].map((side) => [h(side * 9.4, -3.5), h(side * 15, -6), h(side * 23, -10), h(side * 15.5, -2), h(side * 10, 3.5)]);
	const face = ellipse(hx, hy, 10.5 * k, 10 * k, 24);
	const crown = arc(hx, hy + 0.5 * k, 11.8 * k, 11.6 * k, 172, 368, 18);
	const fringe = [[10.6, -0.5], [7.5, -4.2], [5.2, -1.2], [2.2, -5.2], [0, -1.6], [-2.8, -5.2], [-5.4, -1.2], [-8, -4.2], [-10.6, -0.5]].map(([dx, dy]) => h(dx!, dy!));
	const hair = [...crown, ...fringe];
	const boots = [-1, 1].map((side) => pts([[side * 0.7, 30], [side * 4.5, 30], [side * 4.2, 35], [side * 3.4, 39.5], [side * 1.6, 39.5], [side * 0.9, 35]]));

	// Hands on the staff; the near hand may come off it, to wave, or to flick one finger at the party without looking.
	const left = hand === 'flick' ? at(-17, 11) : staff(9);
	const right = hand === 'wave' ? at(26, -16) : staff(-8);
	const elbows: [P, P] = [hand === 'flick' ? at(-13, 0) : at(-12.5, -6), hand === 'wave' ? at(16, -10) : at(12.5, -6)];
	const gem = ellipse(...staff(46), 3.6 * k, 3.6 * k, 14);
	const prongs = [-1, 1].map((side) => [[40, 1.2], [44, 5.6], [50, 6.2], [55, 3.6], [50, 4.2], [45.5, 3.4]].map(([sAt, r]) => staff(sAt!, side * r!)));

	paper.push(robe, cape, face, ...ears, hair, ...boots);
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

	for (const side of [-1, 1]) draw(s, pts([[side * 2.6, 21], [side * 2.6, 30]]), 1.3);
	for (const boot of boots) loop(s, boot, 1.2);
	draw(s, [at(-7, -17), elbows[0], left], 1.5);
	draw(s, [at(7, -17), elbows[1], right], 1.5);
	draw(s, [staff(-30), staff(40)], 2.1);
	for (const p of [left, right]) loop(s, ellipse(...p, 2 * k, 2.2 * k, 10), 1.1);
	if (hand === 'wave') for (const [dx, dy] of [[30, -21], [31.5, -16], [30, -11]] as const) draw(s, [at(dx, dy), at(dx + 3, dy - 0.5)], 0.8);
	if (hand === 'flick') {
		// One finger out, and the little snap of the flick.
		draw(s, [at(-18.5, 12), at(-22.5, 14.5)], 1.1);
		for (const [dx, dy] of [[-25, 10], [-26.5, 14.5], [-25, 19]] as const) draw(s, [at(dx, dy), at(dx - 3.5, dy + (dy - 14.5) * 0.5)], 0.8);
	}

	marks += onAccent(s, () => {
		loop(s, robe, 1.4);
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
		// Shut, sleepy eyes; a peek opens the one nearer the party.
		for (const side of [-1, 1]) {
			const ex = hx + side * 4.3 * k;
			const ey = hy + 2.2 * k;
			if (o.eyes === 'peek' && side < 0) {
				loop(s, ellipse(ex, ey, 2.3 * k, 2.1 * k, 12), 1);
				dot(s, ex - 0.8 * k, ey + 0.2 * k, 1.05 * k);
			} else draw(s, arc(ex, ey - 0.4 * k, 2.8 * k, 1.5 * k, 15, 165, 6), 1.1);
		}
		draw(s, [h(-1.4, 6.8), h(1.4, 6.8)], 1.1);
		for (const side of [-1, 1]) draw(s, [h(side * 6.4, 5.4), h(side * 7.4, 5.4)], 0.5);
	});
	return marks;
}

/** Her in the layers asked for, as its own 240 x 250 drawing. */
export function herDrawing(seed: number, o: Her): string {
	const s = sheet(seed);
	const [paper, glow, dark]: P[][][] = [[], [], []];
	const marks = her(s, o, paper, glow, dark);
	return done(s, VIEW, paper, marks, glow, dark);
}

export type Pose = 'stand' | 'lunge' | 'run' | 'walk' | 'swing';
const COAT: Record<Hero, string> = { knight: BLUE, wizard: PINK, archer: GREEN };

/** One hero, 46 units tall at K, as in the round-2 party; `hat: false` leaves the wizard's hat off, `hat: 'only'` draws just the hat. */
export function hero(s: Sheet, who: Hero, x: number, pose: Pose, dir: 1 | -1, paper: P[][], o: { hat?: boolean | 'only'; sweat?: boolean; streak?: boolean } = {}): string {
	const k = K;
	const foot = GROUND;
	const at = (dx: number, dy: number): P => [x + dir * dx * k, foot - dy * k];
	const pts = (list: [number, number][]) => list.map(([dx, dy]) => at(dx, dy));
	const lean = pose === 'run' ? 6 : pose === 'lunge' ? 3 : 0;
	const head = at(lean + 1, 38);
	const long = who === 'wizard';
	const hat = who === 'wizard' && o.hat !== false ? pts([[lean - 11, 44], [lean - 3, 47], [lean - 6, 66], [lean + 6, 47], [lean + 13, 44]]) : [];
	if (o.hat === 'only') {
		paper.push(hat);
		dab(s, hat.slice(1, 4), PINK);
		return onAccent(s, () => {
			draw(s, hat, 1.4);
			shade(s, hat.slice(1, 4), 0.9, 2.2);
		});
	}
	const coat = pts(long ? [[lean - 5, 30], [lean + 5, 30], [10, 1], [-10, 1]] : [[lean - 6, 30], [lean + 6, 30], [8, 13], [-8, 13]]);
	dab(s, coat, COAT[who]);
	const hood = who === 'archer' ? pts([[lean - 8, 37], [lean - 2, 49], [lean + 8, 42], [lean + 8, 36]]) : [];
	if (hood.length) dab(s, hood, GREEN);
	if (hat.length) dab(s, hat.slice(1, 4), PINK);

	let marks = onAccent(s, () => {
		loop(s, coat, 1.4);
		draw(s, pts(long ? [[lean - 3, 22], [lean + 3, 22]] : [[-6, 18], [6, 18]]), 1);
		shade(s, pts([[lean + 1, 29], [lean + 5, 29], [long ? 9 : 7, 14], [2, 14]]), -0.9, 2);
		if (hood.length) loop(s, hood, 1.2);
		if (hat.length) {
			draw(s, hat, 1.4);
			shade(s, hat.slice(1, 4), 0.9, 2.2);
		}
	});

	const legs = ({
		stand: [[[-3, 13], [-4, 0], [-7, 0]], [[3, 13], [4, 0], [7, 0]]],
		walk: [[[-2, 13], [-6, 0], [-9, 0]], [[3, 13], [7, 0], [10, 0]]],
		lunge: [[[-3, 13], [-13, 0], [-16, 0]], [[3, 13], [11, 7], [12, 0], [15, 0]]],
		swing: [[[-3, 13], [-8, 0], [-11, 0]], [[3, 13], [9, 3], [9, 0], [12, 0]]],
		run: [[[-1, 13], [-9, 9], [-18, 14], [-19, 10]], [[4, 13], [13, 7], [16, 0], [20, 0]]],
	} satisfies Record<Pose, [number, number][][]>)[pose];
	if (!long || pose !== 'stand') for (const leg of legs) draw(s, pts(leg), 1.5);

	const shoulder: [number, number] = [lean + 4, 28];
	const back: [number, number] = [lean - 4, 28];
	const arms: Record<Pose, [[number, number][], [number, number][]]> = {
		stand: [[back, [lean - 8, 17]], [shoulder, [lean + 9, 18]]],
		walk: [[back, [lean - 9, 19]], [shoulder, [lean + 10, 20]]],
		lunge: [[back, [lean - 11, 24]], [shoulder, [lean + 11, 30], [lean + 16, 34]]],
		swing: [[back, [lean - 9, 22]], [shoulder, [lean + 8, 36], [lean + 10, 44]]],
		run: [[back, [lean - 10, 36], [lean - 12, 45]], [shoulder, [lean + 12, 32], [lean + 16, 39]]],
	};
	const [rear, front] = arms[pose];
	draw(s, pts(rear), 1.3);
	draw(s, pts(front), 1.3);
	const hand = front[front.length - 1]!;

	const face = ellipse(head[0], head[1], 7 * k, 7.5 * k, 18);
	paper.push(face);
	loop(s, face, 1.5);
	const eye = pose === 'run' ? 0.9 : 1.2;
	// Walking back in sheepishly: eyes down at the grass.
	const down = o.sweat ? 1.8 * k : -0.5 * k;
	dot(s, head[0] + dir * 2.6 * k, head[1] + down, eye);
	dot(s, head[0] + dir * -1.6 * k, head[1] + down, eye);
	if (o.sweat) draw(s, [[head[0] - 1.5 * dir * k, head[1] + 4.6 * k], [head[0] + 1.5 * dir * k, head[1] + 4.2 * k]], 0.8);
	if (who === 'knight') for (const i of [-2, 0, 2]) draw(s, [[head[0] + i * 2.2 * k, head[1] - 7 * k], [head[0] + (i * 3 - 2 * dir) * k, head[1] - 11 * k]], 1);
	if (who === 'archer') draw(s, [[head[0] - 5 * k, head[1] + 2 * k], [head[0] + dir * 7 * k, head[1] - 9 * k]], 0.6);
	if (o.sweat) {
		const [sx, sy] = [head[0] + dir * 8 * k, head[1] - 6 * k];
		draw(s, [[sx, sy], [sx - 2, sy + 4], ...arc(sx, sy + 5, 2, 2, 180, 360, 6), [sx, sy]], 1);
	}

	const [hx, hy] = at(hand[0], hand[1]);
	const up = pose === 'swing' || pose === 'lunge';
	if (who === 'knight') {
		const tip: P = up ? [hx + dir * 19 * k, hy - 15 * k] : pose === 'run' ? [hx - dir * 6 * k, hy - 20 * k] : [hx + dir * 3 * k, hy - 22 * k];
		draw(s, [[hx, hy], tip], 2.6);
		const [dx, dy] = [tip[0] - hx, tip[1] - hy];
		const len = Math.hypot(dx, dy);
		const [nx, ny] = [(-dy / len) * 4 * k, (dx / len) * 4 * k];
		draw(s, [[hx + dx * 0.12 - nx, hy + dy * 0.12 - ny], [hx + dx * 0.12 + nx, hy + dy * 0.12 + ny]], 1.6);
		const [bx, by] = at(back[0] - 3, 22);
		loop(s, ellipse(bx, by, 5 * k, 6 * k, 14), 1.3);
		dot(s, bx, by, 1.2);
	}
	if (who === 'wizard') {
		const top: P = up ? [hx + dir * 6 * k, hy - 14 * k] : [hx + dir * 2 * k, hy - 16 * k];
		draw(s, [[hx - dir * 2 * k, hy + 14 * k], top], 1.6);
		loop(s, ellipse(top[0], top[1] - 2 * k, 2.6 * k, 2.6 * k, 10), 1.2);
	}
	if (who === 'archer') {
		const bow = arc(hx, hy, 6 * k, 13 * k, dir > 0 ? -80 : 100, dir > 0 ? 80 : 260, 12);
		draw(s, bow, 1.5);
		draw(s, [bow[0]!, [hx - dir * 4 * k, hy], bow[bow.length - 1]!], 0.7);
	}
	if (o.streak) for (const dy of [18, 27, 36]) draw(s, pts([[-14 - dy / 6, dy], [-26 - dy / 6, dy]]), 0.8);
	return marks;
}

/** One hero alone on a 240 x 250 sheet. */
export function heroDrawing(seed: number, who: Hero, pose: Pose, dir: 1 | -1 = 1, o: Parameters<typeof hero>[5] = {}, x: number = PARTY[who]): string {
	const s = sheet(seed);
	const paper: P[][] = [];
	const marks = hero(s, who, x, pose, dir, paper, o);
	return done(s, VIEW, paper, marks);
}

/** The pose each hero strikes at her in the round-2 menu. */
export const FIGHT_POSE: Record<Hero, Pose> = { wizard: 'swing', archer: 'lunge', knight: 'swing' };

/** A drawing of only the marks `make` draws, on a 240 x 250 sheet. */
export function marksDrawing(seed: number, make: (s: Sheet) => string | void): string {
	const s = sheet(seed);
	const marks = make(s) ?? '';
	return done(s, VIEW, [], marks);
}

/** A small hand-lettered word, `h` units tall, starting at (x, y) on the baseline. */
export function letters(s: Sheet, word: string, x: number, y: number, h: number, w = 0.9) {
	let cx = x;
	for (const ch of word) {
		const at = (dx: number, dy: number): P => [cx + dx * h, y - dy * h];
		if (ch === 't') {
			draw(s, [at(0.15, 1.05), at(0.18, 0.1), at(0.42, 0)], w);
			draw(s, [at(0, 0.7), at(0.42, 0.72)], w);
			cx += 0.55 * h;
		} else if (ch === 'i') {
			draw(s, [at(0.1, 0.68), at(0.12, 0)], w);
			dot(s, ...at(0.1, 0.98), w * 0.75);
			cx += 0.35 * h;
		} else if (ch === 'n') {
			draw(s, [at(0.05, 0.7), at(0.05, 0)], w);
			draw(s, [at(0.06, 0.45), ...arc(cx + 0.3 * h, y - 0.42 * h, 0.24 * h, 0.26 * h, 190, 350, 6), at(0.55, 0)], w);
			cx += 0.75 * h;
		} else if (ch === 'k') {
			draw(s, [at(0.05, 1.05), at(0.05, 0)], w);
			draw(s, [at(0.45, 0.7), at(0.08, 0.32), at(0.48, 0)], w);
			cx += 0.65 * h;
		} else if (ch === 'z') {
			draw(s, [at(0, 0.7), at(0.58, 0.72)], w);
			draw(s, [at(0.58, 0.72), at(0.02, 0.02)], w);
			draw(s, [at(0.02, 0.02), at(0.62, 0)], w);
			cx += 0.75 * h;
		} else if (ch === '!') {
			draw(s, [at(0.1, 1.05), at(0.12, 0.3)], w);
			dot(s, ...at(0.12, 0.04), w * 0.75);
			cx += 0.4 * h;
		}
	}
}

/** A little ping off her glow: a few short rays and a lettered "tink". */
export function tink(s: Sheet, x: number, y: number) {
	for (const a of [200, 245, 290, 335, 20]) {
		const r = (a * Math.PI) / 180;
		draw(s, [[x + Math.cos(r) * 3, y + Math.sin(r) * 3], [x + Math.cos(r) * 7.5, y + Math.sin(r) * 7.5]], 0.9);
	}
	letters(s, 'tink', x - 26, y + 14, 10, 1.1);
}

/** A z, lettered, `h` tall. */
export const zee = (s: Sheet, x: number, y: number, h: number) => draw(s, [[x, y - h], [x + h, y - h], [x, y], [x + h, y]], h > 10 ? 1.6 : 1.4);

/** An arrow from tail to tip, fletched; returns its dark marks. */
export function arrow(s: Sheet, tail: P, tipAt: P): string {
	const [dx, dy] = [tipAt[0] - tail[0], tipAt[1] - tail[1]];
	const len = Math.hypot(dx, dy);
	const [ux, uy] = [dx / len, dy / len];
	const [nx, ny] = [-uy, ux];
	draw(s, [tail, tipAt], 1.1);
	const head: P[] = [[tipAt[0] + ux * 1.5, tipAt[1] + uy * 1.5], [tipAt[0] - ux * 4 + nx * 2.4, tipAt[1] - uy * 4 + ny * 2.4], [tipAt[0] - ux * 4 - nx * 2.4, tipAt[1] - uy * 4 - ny * 2.4]];
	loop(s, head, 0.9);
	for (const side of [-1, 1]) draw(s, [[tail[0] + ux * 4, tail[1] + uy * 4], [tail[0] + side * nx * 2.6, tail[1] + side * ny * 2.6]], 0.8);
	dab(s, [[tail[0] + ux * 4, tail[1] + uy * 4], [tail[0] + nx * 2.6, tail[1] + ny * 2.6], [tail[0] - nx * 2.6, tail[1] - ny * 2.6]], RED);
	return '';
}

/** The wizard's spark: a small yellow star ball with a short tail behind it. */
export function sparkBall(s: Sheet, x: number, y: number, from: P): string {
	const star: P[] = Array.from({ length: 12 }, (_, i) => {
		const a = (i / 12) * Math.PI * 2;
		const d = i % 2 ? 2.3 : 5;
		return [x + Math.cos(a) * d, y + Math.sin(a) * d];
	});
	dab(s, star, YELLOW);
	const [dx, dy] = [from[0] - x, from[1] - y];
	const len = Math.hypot(dx, dy);
	for (const side of [-1, 0, 1]) draw(s, [[x + (dx / len) * 7 - (dy / len) * side * 2.5, y + (dy / len) * 7 + (dx / len) * side * 2.5], [x + (dx / len) * 13 - (dy / len) * side * 3, y + (dy / len) * 13 + (dx / len) * side * 3]], 0.7);
	return onAccent(s, () => loop(s, star, 1));
}

/** The knight's slash: a thin crescent of air flung off the sword, bowed toward where it flies. */
export function slashWave(s: Sheet, x: number, y: number): string {
	const outer = arc(x - 6, y + 6, 11, 11, -95, 5, 10);
	const inner = arc(x - 4, y + 4, 8, 8, 5, -95, 10);
	const blade = [...outer, ...inner];
	dab(s, blade, BLUE);
	return onAccent(s, () => loop(s, blade, 0.9));
}

/** Writes her layers and the party, one hero per drawing, for every variant. */
export function writeFightShared() {
	write('fight-her', herDrawing(8101, { eyes: 'shut', body: true, tails: true, glow: true }));
	write('fight-her-peek', herDrawing(8101, { eyes: 'peek', body: true, tails: true, glow: true }));
	write('fight-her-flick', herDrawing(8101, { eyes: 'shut', hand: 'flick', body: true, tails: true, glow: true }));
	write('fight-her-wave', herDrawing(8101, { eyes: 'shut', hand: 'wave', body: true, tails: true, glow: true }));
	write('fight-body', herDrawing(8101, { eyes: 'shut', body: true }));
	write('fight-body-wave', herDrawing(8101, { eyes: 'shut', hand: 'wave', body: true }));
	for (const ripple of [0, 1, 2, 3]) write(`fight-tails-${ripple}`, herDrawing(8151, { eyes: 'shut', tails: true, glow: true, ripple }));
	for (const who of ['wizard', 'archer', 'knight'] as const) write(`fight-${who}`, heroDrawing(8201 + PARTY[who], who, FIGHT_POSE[who]));
}
