// Shared pieces for the Conditionals "@if / @else" variants: a small adventurer in a few poses, three monsters, a hoard and a star.
import { YELLOW, PINK, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, finish, onAccent } from './computed-chain-kit.ts';

export type Pose = 'stand' | 'lunge' | 'run' | 'walk' | 'swing';
export type Kind = 'hero' | 'mage' | 'archer';

export interface Figure {
	kind: Kind;
	/** Where the feet touch the ground. */
	x: number;
	foot: number;
	/** 1 faces right, -1 faces left. */
	dir: 1 | -1;
	pose: Pose;
	size?: number;
	/** Collects the head, so it is drawn on paper over what is behind it. */
	paper?: P[][];
	/** Speed lines behind a runner. */
	streak?: boolean;
	/** A torch in the front hand instead of a weapon. */
	torch?: 'lit' | 'out';
}

const COAT: Record<Kind, string> = { hero: BLUE, mage: PINK, archer: GREEN };

/** Draws one adventurer about 46 units tall; returns the dark marks that sit on their pastel coat. */
export function adventurer(s: Sheet, f: Figure): string {
	const k = f.size ?? 1;
	const at = (dx: number, dy: number): P => [f.x + f.dir * dx * k, f.foot - dy * k];
	const pts = (list: [number, number][]) => list.map(([dx, dy]) => at(dx, dy));
	const lean = f.pose === 'run' ? 6 : f.pose === 'lunge' ? 3 : 0;
	const head = at(lean + 1, 38);
	const long = f.kind === 'mage';
	const coat = pts(
		long
			? [[lean - 5, 30], [lean + 5, 30], [10, 1], [-10, 1]]
			: [[lean - 6, 30], [lean + 6, 30], [8, 13], [-8, 13]],
	);
	dab(s, coat, COAT[f.kind]);
	const hood = f.kind === 'archer' ? pts([[lean - 8, 37], [lean - 2, 49], [lean + 8, 42], [lean + 8, 36]]) : [];
	if (hood.length) dab(s, hood, GREEN);
	const hat = f.kind === 'mage' ? pts([[lean - 11, 44], [lean - 3, 47], [lean - 6, 66], [lean + 6, 47], [lean + 13, 44]]) : [];
	if (hat.length) dab(s, hat.slice(1, 4), PINK);

	let marks = onAccent(s, () => {
		loop(s, coat, 1.4);
		draw(s, pts(long ? [[lean - 3, 22], [lean + 3, 22]] : [[-6, 18], [6, 18]]), 1);
		shade(s, pts([[lean + 1, 29], [lean + 5, 29], [f.kind === 'mage' ? 9 : 7, 14], [2, 14]]), -0.9, 2);
		if (hood.length) loop(s, hood, 1.2);
		if (hat.length) {
			draw(s, hat, 1.4);
			shade(s, hat.slice(1, 4), 0.9, 2.2);
		}
	});

	// Legs and boots, from the hem.
	const legs = ({
		stand: [[[-3, 13], [-4, 0], [-7, 0]], [[3, 13], [4, 0], [7, 0]]],
		walk: [[[-2, 13], [-6, 0], [-9, 0]], [[3, 13], [7, 0], [10, 0]]],
		lunge: [[[-3, 13], [-13, 0], [-16, 0]], [[3, 13], [11, 7], [12, 0], [15, 0]]],
		swing: [[[-3, 13], [-8, 0], [-11, 0]], [[3, 13], [9, 3], [9, 0], [12, 0]]],
		run: [[[-1, 13], [-9, 9], [-18, 14], [-19, 10]], [[4, 13], [13, 7], [16, 0], [20, 0]]],
	} satisfies Record<Pose, [number, number][][]>)[f.pose];
	if (!long || f.pose !== 'stand') for (const leg of legs) draw(s, pts(leg), 1.5);

	// Arms, by pose; the weapon hand is returned for the weapon.
	const shoulder: [number, number] = [lean + 4, 28];
	const back: [number, number] = [lean - 4, 28];
	const arms: Record<Pose, [[number, number][], [number, number][]]> = {
		stand: [[back, [lean - 8, 17]], [shoulder, [lean + 9, 18]]],
		walk: [[back, [lean - 9, 19]], [shoulder, [lean + 10, 20]]],
		lunge: [[back, [lean - 11, 24]], [shoulder, [lean + 11, 30], [lean + 16, 34]]],
		swing: [[back, [lean - 9, 22]], [shoulder, [lean + 8, 36], [lean + 10, 44]]],
		run: [[back, [lean - 10, 36], [lean - 12, 45]], [shoulder, [lean + 12, 32], [lean + 16, 39]]],
	};
	const [rear, front] = arms[f.pose];
	draw(s, pts(rear), 1.3);
	draw(s, pts(front), 1.3);
	const hand = front[front.length - 1]!;

	// The head, eyes towards where they face.
	const face = ellipse(head[0], head[1], 7 * k, 7.5 * k, 18);
	f.paper?.push(face);
	loop(s, face, 1.5);
	const eye = f.pose === 'run' ? 0.9 : 1.2;
	dot(s, head[0] + f.dir * 2.6 * k, head[1] - 0.5 * k, eye);
	dot(s, head[0] + f.dir * -1.6 * k, head[1] - 0.5 * k, eye);
	if (f.kind === 'hero') {
		for (const i of [-2, 0, 2]) draw(s, [[head[0] + i * 2.2 * k, head[1] - 7 * k], [head[0] + (i * 3 - 2 * f.dir) * k, head[1] - 11 * k]], 1);
	}
	if (f.kind === 'archer') draw(s, [[head[0] - 5 * k, head[1] + 2 * k], [head[0] + f.dir * 7 * k, head[1] - 9 * k]], 0.6);

	// The weapon in the front hand.
	const [hx, hy] = at(hand[0], hand[1]);
	const up = f.pose === 'swing' || f.pose === 'lunge';
	if (f.torch) {
		const top: P = [hx + f.dir * 2 * k, hy - 12 * k];
		draw(s, [[hx - f.dir * 1 * k, hy + 6 * k], top], 2.2);
		loop(s, [[top[0] - 3 * k, top[1]], [top[0] + 3 * k, top[1]], [top[0] + 2 * k, top[1] + 4 * k], [top[0] - 2 * k, top[1] + 4 * k]], 1.1);
		if (f.torch === 'lit') {
			const [x, y] = top;
			const flame: P[] = [[x - 4 * k, y], [x - 7 * k, y - 8 * k], [x - 3 * k, y - 14 * k], [x, y - 10 * k], [x + 2 * k, y - 20 * k], [x + 6 * k, y - 10 * k], [x + 7 * k, y - 5 * k], [x + 4 * k, y]];
			const core: P[] = [[x - 2 * k, y], [x - 2 * k, y - 6 * k], [x + 1 * k, y - 11 * k], [x + 3 * k, y - 5 * k], [x + 2 * k, y]];
			dab(s, flame, RED);
			dab(s, core, YELLOW);
			marks += onAccent(s, () => {
				loop(s, flame, 1.1);
				draw(s, core, 0.8);
			});
		} else for (const dx of [-1, 2]) draw(s, [[top[0] + dx * k, top[1] - 2 * k], [top[0] + (dx + 2) * k, top[1] - 7 * k], [top[0] + dx * k, top[1] - 12 * k]], 0.7);
	} else if (f.kind === 'hero') {
		const tip: P = up ? [hx + f.dir * 19 * k, hy - 15 * k] : f.pose === 'run' ? [hx - f.dir * 6 * k, hy - 20 * k] : [hx + f.dir * 3 * k, hy - 22 * k];
		draw(s, [[hx, hy], tip], 2.6);
		const [dx, dy] = [tip[0] - hx, tip[1] - hy];
		const len = Math.hypot(dx, dy);
		const [nx, ny] = [(-dy / len) * 4 * k, (dx / len) * 4 * k];
		draw(s, [[hx + dx * 0.12 - nx, hy + dy * 0.12 - ny], [hx + dx * 0.12 + nx, hy + dy * 0.12 + ny]], 1.6);
		const [bx, by] = at(back[0] - 3, 22);
		const shield = ellipse(bx, by, 5 * k, 6 * k, 14);
		loop(s, shield, 1.3);
		dot(s, bx, by, 1.2);
	}
	if (f.kind === 'mage') {
		const top: P = up ? [hx + f.dir * 6 * k, hy - 14 * k] : [hx + f.dir * 2 * k, hy - 16 * k];
		draw(s, [[hx - f.dir * 2 * k, hy + 14 * k], top], 1.6);
		loop(s, ellipse(top[0], top[1] - 2 * k, 2.6 * k, 2.6 * k, 10), 1.2);
	}
	if (f.kind === 'archer') {
		const bow = arc(hx, hy, 6 * k, 13 * k, f.dir > 0 ? -80 : 100, f.dir > 0 ? 80 : 260, 12);
		draw(s, bow, 1.5);
		draw(s, [bow[0]!, [hx - f.dir * 4 * k, hy], bow[bow.length - 1]!], 0.7);
	}
	// Speed lines behind a runner.
	if (f.streak) for (const dy of [18, 27, 36]) draw(s, pts([[-14 - dy / 6, dy], [-26 - dy / 6, dy]]), 0.8);
	return marks;
}

/** A spark burst, yellow, for a hit; returns its marks. */
export function spark(s: Sheet, x: number, y: number, r = 9): string {
	const star: P[] = Array.from({ length: 16 }, (_, i) => {
		const a = (i / 16) * Math.PI * 2;
		const d = i % 2 ? r * 0.42 : r;
		return [x + Math.cos(a) * d, y + Math.sin(a) * d];
	});
	dab(s, star, YELLOW);
	return onAccent(s, () => loop(s, star, 1.1));
}

/** Two puffs of dust behind running feet. */
export function dust(s: Sheet, x: number, y: number, dir: 1 | -1) {
	draw(s, arc(x, y - 3, 5, 4, 150, 390, 10), 0.9);
	draw(s, arc(x - dir * 9, y - 5, 4, 3, 150, 390, 10), 0.8);
	draw(s, [[x + dir * 4, y - 9], [x + dir * 12, y - 9]], 0.7);
}

/** A sweat drop by a worried head. */
export function sweat(s: Sheet, x: number, y: number) {
	draw(s, [[x, y], [x - 2, y + 4], ...arc(x, y + 5, 2, 2, 180, 360, 6), [x, y]], 1);
}

/** The 24 x 24 star for the level readout. */
export function readouts(seed: number) {
	const s = sheet(seed);
	const star: P[] = Array.from({ length: 10 }, (_, i) => {
		const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
		const d = i % 2 ? 4.6 : 10.5;
		return [12 + Math.cos(a) * d, 13 + Math.sin(a) * d];
	});
	dab(s, star, YELLOW);
	write('if-star', finish(s, '0 0 24 24', [], onAccent(s, () => loop(s, star, 1.3))));
}

/** The horned brute, front-on, about 118 tall and 92 wide, feet at (x, foot); returns its dark marks. */
export function brute(s: Sheet, x: number, foot: number, k = 1, paper?: P[][]): string {
	const at = (dx: number, dy: number): P => [x + dx * k, foot - dy * k];
	const pts = (list: [number, number][]) => list.map(([dx, dy]) => at(dx, dy));
	const body = pts([[-30, 6], [-38, 40], [-34, 78], [-22, 98], [0, 104], [22, 98], [34, 78], [38, 40], [30, 6]]);
	const belly = pts([[-18, 14], [-22, 44], [-12, 66], [12, 66], [22, 44], [18, 14]]);
	const horns = [
		pts([[-20, 96], [-34, 110], [-44, 118], [-40, 106], [-30, 92]]),
		pts([[20, 96], [34, 110], [44, 118], [40, 106], [30, 92]]),
	];
	const eyes = [ellipse(...at(-10, 80), 5 * k, 4 * k, 12), ellipse(...at(10, 80), 5 * k, 4 * k, 12)];
	paper?.push(body, ...[-1, 1].map((side) => ellipse(...at(side * 46, 18), 9 * k, 8 * k, 14)));
	for (const eye of eyes) dab(s, eye, YELLOW);
	const marks = onAccent(s, () => {
		for (const eye of eyes) loop(s, eye, 1.2);
		dot(s, ...at(-9, 80), 1.7 * k);
		dot(s, ...at(9, 80), 1.7 * k);
	});
	loop(s, body, 2);
	draw(s, belly, 1.1);
	shade(s, pts([[16, 98], [34, 78], [38, 40], [30, 6], [20, 6], [26, 44], [24, 80]]), -0.9, 2);
	for (const horn of horns) {
		loop(s, horn, 1.5);
		shade(s, horn, 0.5, 1.8);
	}
	draw(s, pts([[-18, 88], [-4, 84]]), 2);
	draw(s, pts([[18, 88], [4, 84]]), 2);
	draw(s, pts([[-14, 64], [-6, 60], [6, 60], [14, 64]]), 1.5);
	draw(s, pts([[-8, 61], [-7, 55], [-5, 61]]), 1.1);
	draw(s, pts([[8, 61], [7, 55], [5, 61]]), 1.1);
	// Arms hanging, fists on the ground either side, and two short legs.
	for (const side of [-1, 1]) {
		draw(s, pts([[side * 34, 76], [side * 48, 52], [side * 50, 24]]), 1.8);
		draw(s, pts([[side * 36, 60], [side * 42, 44], [side * 42, 24]]), 1.4);
		loop(s, ellipse(...at(side * 46, 18), 9 * k, 8 * k, 14), 1.6);
		draw(s, pts([[side * 10, 6], [side * 12, 0], [side * 26, 0], [side * 26, 6]]), 1.6);
	}
	return marks;
}

/** A slime, a domed blob about 30 wide, its bottom at (x, foot); `squashed` flattens it. */
export function slime(s: Sheet, x: number, foot: number, k = 1, colour = BLUE): string {
	const blob: P[] = [...arc(x, foot - 1, 15 * k, 17 * k, 180, 360, 18), [x + 16 * k, foot], [x - 16 * k, foot]];
	dab(s, blob, colour);
	return onAccent(s, () => {
		loop(s, blob, 1.5);
		dot(s, x - 5 * k, foot - 9 * k, 1.6 * k);
		dot(s, x + 5 * k, foot - 9 * k, 1.6 * k);
		draw(s, arc(x, foot - 7 * k, 3 * k, 2 * k, 20, 160, 6), 1);
		draw(s, arc(x - 7 * k, foot - 13 * k, 3 * k, 3 * k, 200, 260, 4), 0.8);
	});
}

/** The dragon sitting up, front-on, wings spread, about 124 tall, feet at (x, foot); returns its dark marks. */
export function dragon(s: Sheet, x: number, foot: number, k = 1): string {
	const at = (dx: number, dy: number): P => [x + dx * k, foot - dy * k];
	const pts = (list: [number, number][]) => list.map(([dx, dy]) => at(dx, dy));
	const wings = [-1, 1].map((side) =>
		pts([[side * 22, 70], [side * 40, 92], [side * 62, 106], [side * 60, 84], [side * 64, 66], [side * 52, 70], [side * 50, 54], [side * 38, 58], [side * 30, 48]]),
	);
	const body = pts([[-32, 2], [-40, 24], [-34, 50], [-18, 66], [18, 66], [34, 50], [40, 24], [32, 2]]);
	const belly = pts([[-17, 4], [-20, 30], [-12, 56], [12, 56], [20, 30], [17, 4]]);
	const neck = pts([[-10, 62], [-12, 80], [-8, 88], [8, 88], [12, 80], [10, 62]]);
	const head = pts([[-19, 88], [-21, 102], [-13, 112], [13, 112], [21, 102], [19, 88], [10, 82], [-10, 82]]);
	const tail = pts([[30, 8], [52, 4], [66, 8], [70, 18], [62, 22], [62, 14], [52, 12], [36, 16]]);
	for (const part of [...wings, tail, body, neck, head]) dab(s, part, GREEN);
	dab(s, belly, '#d8e8b0');
	const eyes = [-1, 1].map((side) => ellipse(...at(side * 8, 101), 4.4 * k, 3.6 * k, 12));
	for (const eye of eyes) dab(s, eye, YELLOW);
	return onAccent(s, () => {
		for (const wing of wings) {
			loop(s, wing, 1.3);
			const [root, , tip] = wing;
			draw(s, [root!, tip!], 0.8);
			draw(s, [root!, wing[5]!], 0.7);
		}
		loop(s, tail, 1.4);
		loop(s, body, 1.8);
		loop(s, belly, 1.1);
		for (let dy = 12; dy < 56; dy += 9) draw(s, pts([[-17 + Math.abs(dy - 30) * 0.2, dy], [17 - Math.abs(dy - 30) * 0.2, dy]]), 0.7);
		shade(s, pts([[26, 60], [34, 50], [40, 24], [32, 2], [22, 2], [28, 30]]), -0.9, 2);
		loop(s, neck, 1.4);
		loop(s, head, 1.6);
		for (const eye of eyes) loop(s, eye, 1.1);
		for (const side of [-1, 1]) {
			dot(s, ...at(side * 8, 101), 1.4 * k);
			draw(s, pts([[side * 11, 111], [side * 17, 120], [side * 22, 124], [side * 20, 116], [side * 15, 110]]), 1.3);
			dot(s, ...at(side * 5, 89), 1 * k);
			// A front foot with three claws.
			loop(s, ellipse(...at(side * 24, 6), 9 * k, 6 * k, 14), 1.4);
			for (const dx of [-5, 0, 5]) draw(s, pts([[side * 24 + dx, 1], [side * 24 + dx, -2]]), 1.1);
		}
		draw(s, pts([[-9, 86], [-3, 84], [3, 84], [9, 86]]), 1);
		for (const dx of [-4, 4]) draw(s, pts([[dx, 85], [dx, 82]]), 0.9);
	});
}

/** A heap of coins, front-on, `w` wide at its base on `foot`. */
export function hoard(s: Sheet, x: number, foot: number, w: number, h: number): string {
	const heap: P[] = [[x - w / 2, foot], ...arc(x, foot, w / 2, h, 185, 355, 14), [x + w / 2, foot]];
	dab(s, heap, YELLOW);
	return onAccent(s, () => {
		draw(s, heap, 1.4);
		for (let i = 0; i < 14; i++) {
			const cx = x + (((i * 37) % 100) / 100 - 0.5) * w * 0.8;
			const top = foot - Math.sqrt(Math.max(0, 1 - ((cx - x) / (w / 2)) ** 2)) * h;
			const cy = top + 4 + ((i * 53) % 10) * ((foot - top - 6) / 12);
			draw(s, arc(cx, cy, 3.2, 1.4, 0, 360, 10), 0.8);
		}
	});
}

export { BLUE, GREEN };
