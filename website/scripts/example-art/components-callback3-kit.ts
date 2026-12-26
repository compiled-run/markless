// Shared pieces for the Components "let a component tell you what happened" takes: flat tints, a paper tag, a speech bubble and the pencil arrow note.
import { arc, draw, loop, sheet, svg } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-chain-kit.ts';

export const PAPER = '#fbf6ea';

export const tint = (s: Sheet, poly: P[], colour: string) =>
	void (s.wash += `<path fill="${colour}" opacity=".85" d="${pathOf(poly, true)}"/>`);

export const move = (pts: P[], [ox, oy]: P): P[] => pts.map(([x, y]): P => [x + ox, y + oy]);

// Joins finished drawings of one size into one, later ones over earlier ones.
export const layers = (view: string, ...drawings: string[]) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}">${drawings.map((d) => `<g>${d.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</g>`).join('')}</svg>`;

// A paper luggage tag, 50 x 14, its hole at the left.
export function tag(seed: number): string {
	const s = sheet(seed);
	const card: P[] = [[6, 1], [49, 1], [49, 13], [6, 13], [1, 7]];
	tint(s, card, PAPER);
	const marks = onAccent(s, () => {
		loop(s, card, 0.9);
		loop(s, ellipse(5.5, 7, 1.3, 1.3, 10), 0.5);
	});
	return finish(s, '0 0 50 14', [card], marks);
}

// A speech bubble, 120 x 50, its tail pointing down at `tail` (0 to 1 along the bottom).
export function bubble(seed: number, tail = 0.35): string {
	const s = sheet(seed);
	const tx = 120 * tail;
	const at = (x: number) => (Math.acos(Math.max(-1, Math.min(1, (x - 60) / 56))) * 180) / Math.PI;
	const shape: P[] = [...arc(60, 21, 56, 18, -90, at(tx + 6), 22), [tx - 2, 49], [tx - 4, 38], ...arc(60, 21, 56, 18, at(tx - 6), 270, 16)];
	tint(s, shape, PAPER);
	const marks = onAccent(s, () => loop(s, shape, 1.4));
	return finish(s, '0 0 120 50', [shape], marks).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

// The grey pencil note with a curved arrow, 60 x 40, pointing down and left at what to press.
export function note(seed: number): string {
	const s = sheet(seed);
	const curve = arc(56, 24, 18, 18, 172, 240, 12);
	draw(s, curve, 0.7);
	const [tx, ty] = curve[curve.length - 1]!;
	const a = (240 * Math.PI) / 180;
	const [dx, dy] = [-Math.sin(a), Math.cos(a)];
	for (const side of [-1, 1]) {
		const t = side * 0.6;
		const [bx, by] = [dx * Math.cos(t) - dy * Math.sin(t), dx * Math.sin(t) + dy * Math.cos(t)];
		draw(s, [[tx - bx * 3.6, ty - by * 3.6], [tx, ty]], 0.7);
	}
	return svg(s, '0 0 60 40').replace('.i{fill:#2d2a24}', '.i{fill:#8a8478}').replace('.i{fill:#ebe2cc}', '.i{fill:#9d9688}');
}
