// The islanders for the Shared "tiny island" round: eight people, one row each, a column per pose; 16 x 26 per frame, feet on y 25.6.
import { arc, draw, dot, loop, sheet } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GHOST, YELLOW, capsule, fill, finish, part } from './shared-god-kit.ts';

export const POSES = ['stand', 'look', 'dangle', 'kick', 'fly', 'dizzy', 'swim', 'wet', 'cheer', 'yawn', 'asleep', 'eat', 'run', 'ghost'] as const;
export type Pose = (typeof POSES)[number];

const SKINS = ['#e9b98a', '#8d5a3a', '#f3cfae', '#c98d5a', '#b07a4f', '#f0c49a', '#6e452c', '#dca878'];
const TUNICS = ['#e07a6a', '#7fb0d8', '#8fc07a', '#c9b6e4', '#ffd84d', '#a8d8c0', '#f7a8c4', '#f0a868'];
const HAIRS = ['#5e4636', '#2f2a28', '#c9733f', '#3f3a36', '#e8d28a', '#8a5a3a', '#2f2a28', '#6b4a35'];
type Hair = 'bun' | 'tuft' | 'bob' | 'curls' | 'band' | 'spikes';
const STYLES: Hair[] = ['bun', 'tuft', 'bob', 'curls', 'band', 'spikes', 'bun', 'bob'];

const K = 4;

const ARMS: Record<Pose, [P, P][]> = {
	stand: [[[5, 16], [3.6, 21]], [[11, 16], [12.4, 21]]],
	look: [[[5, 16], [2.4, 12.2]], [[11, 16], [13.6, 12.2]]],
	dangle: [[[5, 16], [1.6, 12.6]], [[11, 16], [14.4, 12.6]]],
	kick: [[[5, 16], [1.8, 18.8]], [[11, 16], [14.6, 11.6]]],
	fly: [[[5, 16], [1, 10.4]], [[11, 16], [15, 10.4]]],
	dizzy: [[[5, 16], [2.6, 19.5]], [[11, 16], [13.4, 19.5]]],
	swim: [[[5, 16], [0.8, 17.4]], [[11, 16], [15.2, 17.4]]],
	wet: [[[5, 16], [3, 21.6]], [[11, 16], [13, 21.6]]],
	cheer: [[[5, 16], [2, 10.5]], [[11, 16], [14, 10.5]]],
	yawn: [[[5, 16], [3.4, 9.6]], [[11, 16], [12.6, 9.6]]],
	asleep: [[[5, 16], [4.6, 21]], [[11, 16], [11.4, 21]]],
	eat: [[[5, 16], [6.6, 13.4]], [[11, 16], [9.4, 13.4]]],
	run: [[[5, 16], [2.2, 19.4]], [[11, 16], [14, 13.4]]],
	ghost: [],
};

const LEGS: Record<Pose, [P, P][]> = {
	stand: [[[6.6, 22], [6.4, 25.2]], [[9.4, 22], [9.6, 25.2]]],
	look: [[[6.6, 22], [5.8, 25.2]], [[9.4, 22], [10.2, 25.2]]],
	dangle: [[[6.6, 22], [5.8, 25.6]], [[9.4, 22], [10.4, 25.6]]],
	kick: [[[6.6, 22], [3.8, 24.2]], [[9.4, 22], [10.8, 25.8]]],
	fly: [[[6.6, 22], [3.4, 25]], [[9.4, 22], [12.6, 25]]],
	dizzy: [[[6.6, 22], [5.4, 25.2]], [[9.4, 22], [10.6, 25.2]]],
	swim: [[[6.6, 22], [5.6, 25.4]], [[9.4, 22], [10.4, 25.4]]],
	wet: [[[6.6, 22], [6.2, 25.2]], [[9.4, 22], [9.8, 25.2]]],
	cheer: [[[6.6, 22], [5.6, 24.8]], [[9.4, 22], [10.4, 24.8]]],
	yawn: [[[6.6, 22], [6.4, 25.2]], [[9.4, 22], [9.6, 25.2]]],
	asleep: [[[6.6, 22], [6.6, 25.4]], [[9.4, 22], [9.4, 25.4]]],
	eat: [[[6.6, 22], [6.2, 25.2]], [[9.4, 22], [9.8, 25.2]]],
	run: [[[6.6, 22], [3.4, 24.6]], [[9.4, 22], [12, 25.4]]],
	ghost: [],
};

type Pen = {
	blob: (poly: P[], colour: string, w?: number) => void;
	loop: (poly: P[], w: number) => void;
	draw: (poly: P[], w: number) => void;
	dot: (x: number, y: number, r: number) => void;
};

function pen(s: Sheet, x: number, y: number): Pen {
	const at = (poly: P[]) => poly.map(([px, py]) => [(px + x) * K, (py + y) * K] as P);
	return {
		blob: (poly, colour, w = 0.5) => {
			fill(s, at(poly), colour);
			loop(s, at(poly), w * K);
		},
		loop: (poly, w) => loop(s, at(poly), w * K),
		draw: (poly, w) => draw(s, at(poly), w * K),
		dot: (px, py, r) => dot(s, (px + x) * K, (py + y) * K, r * K),
	};
}

function hair(p: Pen, style: Hair, colour: string, top: number) {
	const cap: P[] = [...arc(8, top + 4.1, 4.5, 4.2, 182, 358, 14), [12.2, top + 4.6], [10, top + 2.6], [6, top + 2.6], [3.8, top + 4.6]];
	if (style === 'bob') p.blob([...arc(8, top + 4.1, 4.7, 4.4, 175, 365, 14), [12.8, top + 7.4], [11.6, top + 7.4], [11, top + 3], [5, top + 3], [4.4, top + 7.4], [3.2, top + 7.4]], colour, 0.45);
	else p.blob(cap, colour, 0.45);
	if (style === 'bun') p.blob(ellipse(8, top - 0.6, 1.9, 1.6, 12), colour, 0.45);
	if (style === 'tuft') p.blob([[7, top + 0.4], [7.6, top - 2.6], [8.4, top - 0.8], [9.6, top - 2.2], [9.4, top + 0.6]], colour, 0.4);
	if (style === 'curls') for (const cx of [4.6, 6.8, 9.2, 11.4]) p.blob(ellipse(cx, top + 1.2 + Math.abs(cx - 8) * 0.3, 1.4, 1.3, 10), colour, 0.4);
	if (style === 'band') p.blob(roundRect(3.8, top + 1.2, 12.2, top + 2.3, 0.5), '#e07a6a', 0.35);
	if (style === 'spikes')
		for (const cx of [5, 8, 11]) p.blob([[cx - 1.4, top + 1], [cx + (cx - 8) * 0.25, top - 2.4], [cx + 1.4, top + 1]], colour, 0.4);
}

function face(p: Pen, pose: Pose, cy: number) {
	const cx = 8;
	if (pose === 'asleep' || pose === 'yawn') {
		for (const side of [-1, 1]) p.draw(arc(cx + side * 1.5, cy - 0.6, 0.8, 0.5, 20, 160, 5), 0.4);
		if (pose === 'yawn') p.blob(ellipse(cx, cy + 1.9, 1.1, 1.4, 12), '#7a3b33', 0.35);
		else p.draw(arc(cx, cy + 1.2, 0.8, 0.4, 20, 160, 5), 0.35);
		return;
	}
	if (pose === 'dizzy') {
		for (const side of [-1, 1]) p.draw(arc(cx + side * 1.6, cy - 0.4, 0.8, 0.8, 0, 300, 8), 0.35);
		p.draw([[cx - 1.2, cy + 1.8], [cx - 0.4, cy + 1.3], [cx + 0.4, cy + 1.8], [cx + 1.2, cy + 1.3]], 0.35);
		return;
	}
	const wide = pose === 'look' || pose === 'dangle' || pose === 'kick' || pose === 'ghost' || pose === 'run';
	const up = pose === 'look' || pose === 'dangle' ? -0.35 : 0;
	for (const side of [-1, 1]) {
		if (wide) {
			p.loop(ellipse(cx + side * 1.6, cy - 0.5, 0.75, 0.95, 10), 0.35);
			p.dot(cx + side * 1.6, cy - 0.3 + up, 0.28);
		} else p.dot(cx + side * 1.5, cy - 0.4, 0.42);
		if (pose === 'wet') p.draw([[cx + side * 2.4, cy - 1.4], [cx + side * 0.8, cy - 1.9]], 0.4);
	}
	if (pose === 'cheer' || pose === 'fly') p.blob(arc(cx, cy + 1, 1.4, 1.2, 0, 180, 8), '#7a3b33', 0.35);
	else if (pose === 'eat') {
		for (const side of [-1, 1]) p.loop(ellipse(cx + side * 2.4, cy + 1.2, 0.9, 0.7, 8), 0.3);
		p.draw([[cx - 1, cy + 1.6], [cx + 1, cy + 1.6]], 0.4);
	} else if (wide) p.loop(ellipse(cx, cy + 1.7, 0.6, 0.75, 10), 0.35);
	else if (pose === 'wet') p.draw(arc(cx, cy + 2.2, 1.1, 0.5, 200, 340, 6), 0.4);
	else p.draw(arc(cx, cy + 0.9, 1.1, 0.6, 20, 160, 6), 0.4);
}

function star(p: Pen, sx: number, sy: number, size = 1.4) {
	const points = Array.from({ length: 10 }, (_, i) => {
		const r = i % 2 ? size * 0.45 : size;
		const angle = (i * Math.PI) / 5 - Math.PI / 2;
		return [sx + Math.cos(angle) * r, sy + Math.sin(angle) * r] as P;
	});
	p.blob(points, YELLOW, 0.3);
}

function drop(p: Pen, x: number, y: number) {
	p.blob([[x, y - 1.1], [x + 0.6, y + 0.1], [x, y + 0.7], [x - 0.6, y + 0.1]], BLUE, 0.25);
}

/** One islander, `row` picks the person, at (x, y) in frame units. */
export function islander(s: Sheet, x: number, y: number, pose: Pose, row: number): string {
	return part(s, () => {
		const p = pen(s, x, y);
		if (pose === 'ghost') {
			p.blob([[2.6, 12.6], [0.6, 11], [0.9, 13.6], [2.8, 15.4]], GHOST, 0.4);
			p.blob([[13.4, 12.6], [15.4, 11], [15.1, 13.6], [13.2, 15.4]], GHOST, 0.4);
			p.blob([...arc(8, 10, 5.6, 6, 180, 360, 14), [13.6, 20], [12, 22.6], [10.4, 20.8], [8, 23], [5.6, 20.8], [4, 22.6], [2.4, 20]], GHOST, 0.5);
			face(p, pose, 10.4);
			return;
		}
		const skin = SKINS[row];
		for (const [a, b] of LEGS[pose]) p.blob(capsule(a, b, 0.85), skin, 0.4);
		for (const [a, b] of ARMS[pose]) p.blob(capsule(a, b, 0.8), skin, 0.4);
		p.blob(roundRect(4.2, 14.4, 11.8, 23, 2.6), TUNICS[row]);
		p.draw([[5, 20.6], [11, 20.6]], 0.3);
		p.blob(ellipse(8, 9.4, 4.4, 4.1, 22), skin, 0.55);
		hair(p, STYLES[row], HAIRS[row], 5.3);
		face(p, pose, 9.8);
		if (pose === 'dizzy') {
			star(p, 2.2, 3.2);
			star(p, 13.8, 2.6);
			star(p, 8, 1.2, 1.1);
		}
		if (pose === 'wet') {
			drop(p, 2.6, 10);
			drop(p, 13.6, 12.4);
			drop(p, 3.2, 17.6);
			drop(p, 12.8, 22.4);
		}
	});
}

/** `rows` islanders, a row each, these poses across. */
export function folkSheet(seed: number, poses: readonly Pose[], rows = 5): string {
	const s = sheet(seed);
	let marks = '';
	for (let row = 0; row < rows; row++) for (let i = 0; i < poses.length; i++) marks += islander(s, i * 16, row * 26, poses[i], row);
	return finish(s, `0 0 ${poses.length * 16 * K} ${rows * 26 * K}`, [], marks);
}
