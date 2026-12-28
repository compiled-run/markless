// The little people for the Shared "god game" round: one sheet per world, a row per person, a column per pose, pastel parts kept dark-inked in both themes.
import { arc, dot, draw, loop, sheet } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, jitter, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, finish, part } from './shared-kit.ts';

export { finish, part, BLUE, GREEN, RED, box } from './shared-kit.ts';
export { arc, dot, draw, loop, ellipse, roundRect };
export const MINT = '#a8d8c0';
export const LILAC = '#c9b6e4';
export const SAND = '#f0d9a0';
export const GHOST = '#f6f3ec';
export const BARK = '#c9a477';
export const NUT = '#8a5a3a';
export const YELLOW = '#ffd84d';
export const SKINS = ['#e9b98a', '#8d5a3a', '#f3cfae', '#c98d5a', '#b07a4f', '#f3cfae'];
export const TUNICS = ['#e07a6a', '#7fb0d8', '#8fc07a', '#c9b6e4', '#ffd84d', '#a8d8c0'];

/** A pastel fill that sits inside its outline: solid, barely wobbled. */
export const fill = (s: Sheet, poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(jitter(poly, s.seed++, 0.15), true)}"/>`);

export type Pose = 'stand' | 'cheer' | 'climb' | 'ghost' | 'panic' | 'asleep' | 'float' | 'dizzy' | 'grumpy' | 'duck' | 'swim';
export type Hat = 'sprout' | 'goggles' | 'antenna' | 'nightcap';

/** A capsule from a to b, r thick each side. */
export function capsule(a: P, b: P, r: number): P[] {
	const deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
	return [...arc(b[0], b[1], r, r, deg - 90, deg + 90, 6), ...arc(a[0], a[1], r, r, deg + 90, deg + 270, 6)];
}

// People are drawn at four times the frame's units so the pen's wobble stays small on them.
const K = 4;

const ARMS: Record<Pose, [P, P][]> = {
	stand: [[[5, 16], [3.6, 21]], [[11, 16], [12.4, 21]]],
	cheer: [[[5, 16], [2, 10.5]], [[11, 16], [14, 10.5]]],
	climb: [[[5, 16], [4, 11]], [[11, 16], [12, 11]]],
	ghost: [],
	panic: [[[5, 16], [1.8, 12]], [[11, 16], [14.2, 12]]],
	asleep: [[[5, 16], [3.8, 21]], [[11, 16], [12.2, 21]]],
	float: [[[5, 16], [1, 15]], [[11, 16], [15, 15]]],
	dizzy: [[[5, 16], [2.6, 19.5]], [[11, 16], [13.4, 19.5]]],
	grumpy: [[[5, 16], [6.5, 19.5]], [[11, 16], [9.5, 19.5]]],
	duck: [[[5, 17], [5.5, 12]], [[11, 17], [10.5, 12]]],
	swim: [[[5, 16], [1.4, 13.6]], [[11, 16], [14.6, 13.6]]],
};

const LEGS: Record<Pose, [P, P][]> = {
	stand: [[[6.6, 22], [6.4, 25.2]], [[9.4, 22], [9.6, 25.2]]],
	cheer: [[[6.6, 22], [5.6, 24.8]], [[9.4, 22], [10.4, 24.8]]],
	climb: [[[6.6, 22], [4.4, 24.8]], [[9.4, 22], [11.6, 24.8]]],
	ghost: [],
	panic: [[[6.6, 22], [4.8, 25.2]], [[9.4, 22], [11, 24.4]]],
	asleep: [[[6.6, 22], [6.4, 25.2]], [[9.4, 22], [9.6, 25.2]]],
	float: [[[6.6, 22], [5.4, 25.4]], [[9.4, 22], [10.8, 25]]],
	dizzy: [[[6.6, 22], [5.6, 25.2]], [[9.4, 22], [10.4, 25.2]]],
	grumpy: [[[6.6, 22], [6, 25.2]], [[9.4, 22], [10, 25.2]]],
	duck: [[[6.6, 23], [5, 25.2]], [[9.4, 23], [11, 25.2]]],
	swim: [],
};

type Pen = {
	fill: (poly: P[], colour: string) => void;
	loop: (poly: P[], w: number) => void;
	draw: (poly: P[], w: number) => void;
	dot: (x: number, y: number, r: number) => void;
};

function pen(s: Sheet, x: number, y: number): Pen {
	const at = (poly: P[]) => poly.map(([px, py]) => [(px + x) * K, (py + y) * K] as P);
	return {
		fill: (poly, colour) => fill(s, at(poly), colour),
		loop: (poly, w) => loop(s, at(poly), w * K),
		draw: (poly, w) => draw(s, at(poly), w * K),
		dot: (px, py, r) => dot(s, (px + x) * K, (py + y) * K, r * K),
	};
}

function blob(p: Pen, poly: P[], colour: string, w = 0.5) {
	p.fill(poly, colour);
	p.loop(poly, w);
}

function hat(p: Pen, kind: Hat, top: number) {
	if (kind === 'sprout') {
		blob(p, capsule([8, top + 0.6], [8, top - 1.6], 0.35), GREEN, 0.25);
		for (const side of [-1, 1]) blob(p, [[8, top - 1.4], [8 + side * 1.6, top - 3.2], [8 + side * 3.2, top - 2.6], [8 + side * 1.6, top - 1.2]], GREEN, 0.4);
	}
	if (kind === 'goggles') {
		blob(p, [[3.8, top + 2.6], [12.2, top + 2.6], [12.2, top + 3.8], [3.8, top + 3.8]], '#8a6a4a', 0.35);
		for (const gx of [6, 10]) blob(p, ellipse(gx, top + 3.2, 1.7, 1.4, 12), BLUE, 0.45);
	}
	if (kind === 'antenna')
		for (const side of [-1, 1]) {
			blob(p, capsule([8 + side * 1.6, top + 0.8], [8 + side * 2.6, top - 2.2], 0.3), YELLOW, 0.22);
			blob(p, ellipse(8 + side * 2.7, top - 2.8, 0.9, 0.9, 10), YELLOW, 0.35);
		}
	if (kind === 'nightcap') {
		blob(p, [[4, top + 2.6], [6.4, top - 0.4], [10, top - 2.2], [13.4, top - 0.4], [12, top + 2.6]], LILAC, 0.45);
		blob(p, ellipse(13.6, top - 0.2, 1.1, 1.1, 10), GHOST, 0.4);
	}
}

function face(p: Pen, pose: Pose, cy: number) {
	const cx = 8;
	if (pose === 'asleep') {
		for (const side of [-1, 1]) p.draw(arc(cx + side * 1.5, cy - 0.6, 0.8, 0.5, 20, 160, 5), 0.4);
		p.draw(arc(cx, cy + 1.2, 0.8, 0.4, 20, 160, 5), 0.35);
		return;
	}
	if (pose === 'dizzy') {
		for (const side of [-1, 1]) p.draw(arc(cx + side * 1.6, cy - 0.4, 0.8, 0.8, 0, 300, 8), 0.35);
		p.draw([[cx - 1.2, cy + 1.8], [cx - 0.4, cy + 1.3], [cx + 0.4, cy + 1.8], [cx + 1.2, cy + 1.3]], 0.35);
		return;
	}
	const wide = pose === 'panic' || pose === 'ghost' || pose === 'duck';
	for (const side of [-1, 1]) {
		if (wide) p.loop(ellipse(cx + side * 1.6, cy - 0.5, 0.75, 0.95, 10), 0.35);
		if (wide) p.dot(cx + side * 1.6, cy - 0.3, 0.28);
		else p.dot(cx + side * 1.5, cy - 0.4, 0.42);
		if (pose === 'grumpy') p.draw([[cx + side * 2.5, cy - 2], [cx + side * 0.7, cy - 1.2]], 0.45);
	}
	if (pose === 'cheer' || pose === 'float' || pose === 'swim') blob(p, arc(cx, cy + 1, 1.4, 1.2, 0, 180, 8), '#7a3b33', 0.35);
	else if (wide) p.loop(ellipse(cx, cy + 1.7, 0.6, 0.75, 10), 0.35);
	else if (pose === 'grumpy') p.draw(arc(cx, cy + 2.2, 1.2, 0.6, 200, 340, 6), 0.4);
	else p.draw(arc(cx, cy + 0.9, 1.1, 0.6, 20, 160, 6), 0.4);
}

function star(p: Pen, sx: number, sy: number, size = 1.4) {
	const points = Array.from({ length: 10 }, (_, i) => {
		const r = i % 2 ? size * 0.45 : size;
		const angle = (i * Math.PI) / 5 - Math.PI / 2;
		return [sx + Math.cos(angle) * r, sy + Math.sin(angle) * r] as P;
	});
	blob(p, points, YELLOW, 0.3);
}

/** One person in one pose, drawn into the frame at (x, y) in frame units; feet on y 25.6, 16 wide. */
export function person(s: Sheet, x: number, y: number, pose: Pose, skin: string, tunic: string, hatKind: Hat): string {
	return part(s, () => {
		const p = pen(s, x, y);
		if (pose === 'ghost') {
			blob(p, [[2.6, 12.6], [0.6, 11], [0.9, 13.6], [2.8, 15.4]], GHOST, 0.4);
			blob(p, [[13.4, 12.6], [15.4, 11], [15.1, 13.6], [13.2, 15.4]], GHOST, 0.4);
			blob(p, [...arc(8, 10, 5.6, 6, 180, 360, 14), [13.6, 20], [12, 22.6], [10.4, 20.8], [8, 23], [5.6, 20.8], [4, 22.6], [2.4, 20]], GHOST, 0.5);
			face(p, pose, 10.4);
			hat(p, hatKind, 4);
			return;
		}
		const lift = pose === 'duck' ? 1.4 : 0;
		for (const [a, b] of LEGS[pose]) blob(p, capsule(a, b, 0.85), skin, 0.4);
		for (const [a, b] of ARMS[pose]) blob(p, capsule([a[0], a[1] + lift], b, 0.8), skin, 0.4);
		blob(p, roundRect(4.2, 14.4 + lift, 11.8, 23 + lift / 2, 2.6), tunic);
		p.draw([[5, 20.6 + lift / 2], [11, 20.6 + lift / 2]], 0.3);
		if (pose === 'swim') blob(p, [[0, 21], [16, 21], [16, 26], [0, 26]], BLUE, 0);
		const headY = 9.4 + lift * 1.6;
		blob(p, ellipse(8, headY, 4.4, 4.1, 22), skin, 0.55);
		face(p, pose, headY + 0.4);
		if (pose === 'asleep') {
			p.draw([[12.6, 2.6], [14.8, 2.6], [12.6, 5], [14.8, 5]], 0.4);
		}
		if (pose === 'dizzy') {
			star(p, 2.6, 3);
			star(p, 13.4, 2.4);
		}
		hat(p, hatKind, headY - 4.1);
	});
}

/** A sheet of `rows` people (one per row), each in every pose, 16 x 26 per frame. */
export function folkSheet(seed: number, poses: Pose[], rows: number, hatKind: Hat): string {
	const s = sheet(seed);
	let marks = '';
	for (let row = 0; row < rows; row++)
		for (let i = 0; i < poses.length; i++) marks += person(s, i * 16, row * 26, poses[i], SKINS[row % SKINS.length], TUNICS[row % TUNICS.length], hatKind);
	return finish(s, `0 0 ${poses.length * 16 * K} ${rows * 26 * K}`, [], marks);
}
