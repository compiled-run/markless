// The awards envelope for The payload "everything in state is in the page": a microphone on its stand beside a gold envelope, its flap, its front and the winner's card.
// Run from website/: node --experimental-strip-types scripts/example-art/payload2-secret-envelope.ts
import { arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent, RED } from './computed-chain-kit.ts';

const GOLD = '#e6c36a';
const CARD = '#f4f1ea';
const STEEL = '#aeb6c4';
const WOOD = '#c9a27a';

// The scene is 210 x 372, the envelope resting on a lectern. The envelope's body is 40..200 across, 126..228 down; its flap hinges on the top edge.
export const ENVELOPE = { x0: 40, y0: 126, x1: 200, y1: 228 };
const { x0, y0, x1, y1 } = ENVELOPE;
const mid = (x0 + x1) / 2;
const h = y1 - y0;

// What stays still: the lectern, the microphone on its stand, and the back of the envelope with its inside showing.
function scene(): string {
	const s = sheet(9101);
	const back = box(x0, y0, x1, y1);
	const inside: P[] = [[x0 + 2, y0 + 2], [x1 - 2, y0 + 2], [mid, y0 + 0.44 * h]];
	const head = ellipse(26, 52, 13, 19, 30).map(([x, y]): P => [26 + (x - 26) * Math.cos(0.3) - (y - 52) * Math.sin(0.3), 52 + (x - 26) * Math.sin(0.3) + (y - 52) * Math.cos(0.3)]);
	const marks = onAccent(s, () => {
		dab(s, back, GOLD);
		loop(s, back, 1.6);
		draw(s, inside, 1);
		shade(s, inside, -0.9, 2.2);
		dab(s, head, STEEL);
		loop(s, head, 1.5);
		for (let k = -2; k <= 2; k++) draw(s, [[19 + k * 5, 38 + k * 1.4], [28 + k * 5, 66 + k * 1.4]], 0.6);
		shade(s, head.slice(0, 15), -0.9, 1.6);
	});
	// The lectern: a slab the envelope rests on, a front panel narrowing to the floor, a star on it.
	const slab = box(32, 228, 208, 238);
	const panel: P[] = [[42, 238], [198, 238], [178, 362], [62, 362]];
	const star = Array.from({ length: 10 }, (_, i): P => {
		const a = -Math.PI / 2 + (i * Math.PI) / 5;
		const r = i % 2 === 0 ? 18 : 7.5;
		return [120 + Math.cos(a) * r, 292 + Math.sin(a) * r];
	});
	const wood = onAccent(s, () => {
		dab(s, panel, WOOD);
		loop(s, panel, 1.7);
		dab(s, slab, WOOD);
		loop(s, slab, 1.6);
		dab(s, star, GOLD);
		loop(s, star, 1.3);
		shade(s, [[150, 240], [196, 240], [177, 360], [140, 360]], -0.9, 2.6);
		draw(s, [[48, 248], [192, 248]], 0.8);
		draw(s, [[60, 350], [180, 350]], 0.8);
		loop(s, box(54, 362, 186, 368), 1.4);
	});
	// The stand: a pole from a round base up to the clip, and the clip's short arm to the microphone.
	draw(s, [[16, 366], [16, 96]], 2.6);
	draw(s, [[16, 96], [22, 72]], 2.2);
	loop(s, ellipse(16, 366, 14, 3, 24), 1.6);
	loop(s, roundRect(11, 92, 21, 101, 2), 1.4);
	draw(s, [[2, 369], [208, 369]], 1.2);
	return finish(s, '0 0 210 372', [back, head, slab, panel], marks + wood);
}

// The front of the envelope: two folds rising from the bottom corners to a shallow point, covering the card's foot.
function front(): string {
	const s = sheet(9131);
	const pocket: P[] = [[x0, y0 + 0.31 * h], [mid, y0 + 0.53 * h], [x1, y0 + 0.31 * h], [x1, y1], [x0, y1]];
	const marks = onAccent(s, () => {
		dab(s, pocket, GOLD);
		loop(s, pocket, 1.7);
		draw(s, [[x0 + 2, y1 - 2], [mid - 9, y0 + 0.66 * h]], 0.9);
		draw(s, [[x1 - 2, y1 - 2], [mid + 9, y0 + 0.66 * h]], 0.9);
		shade(s, [[x0 + 4, y1 - 4], [mid - 11, y0 + 0.68 * h], [x0 + 4, y0 + 0.37 * h]], -0.9, 2.6);
		for (const x of [x0 + 10, x1 - 10]) dot(s, x, y1 - 8, 1.2);
	});
	return finish(s, `${x0 - 2} ${y0 - 2} ${x1 - x0 + 4} ${y1 - y0 + 4}`, [pocket], marks);
}

// The flap, closed: a triangle hanging from the top edge, held by a red seal.
function flap(): string {
	const s = sheet(9161);
	const tri: P[] = [[x0, y0], [x1, y0], [mid, y0 + 0.56 * h]];
	const seal = ellipse(mid, y0 + 0.49 * h, 9, 9, 18);
	const marks = onAccent(s, () => {
		dab(s, tri, GOLD);
		loop(s, tri, 1.7);
		shade(s, [[mid, y0 + 0.52 * h], [x1 - 6, y0 + 2], [x1 - 34, y0 + 2]], -0.9, 2.4);
		dab(s, seal, RED);
		loop(s, seal, 1.4);
		loop(s, ellipse(mid, y0 + 0.49 * h, 5, 5, 14), 0.9);
	});
	return finish(s, `${x0 - 2} ${y0 - 2} ${x1 - x0 + 4} 64`, [tri, seal], marks);
}

// The flap's inside, seen once it is folded back: paler paper, the seal broken in half at its point.
function flapInside(): string {
	const s = sheet(9171);
	const tri: P[] = [[x0, y0], [x1, y0], [mid, y0 + 0.56 * h]];
	const half = arc(mid, y0 + 0.49 * h, 9, 9, 200, 340, 10);
	const marks = onAccent(s, () => {
		dab(s, tri, '#f0dc9c');
		loop(s, tri, 1.7);
		draw(s, [[x0 + 8, y0 + 3], [mid, y0 + 0.5 * h], [x1 - 8, y0 + 3]], 0.6);
		dab(s, [...half, [mid + 5, y0 + 0.5 * h], [mid + 1, y0 + 0.47 * h], [mid - 3, y0 + 0.51 * h]], RED);
		draw(s, half, 1.3);
	});
	return finish(s, `${x0 - 2} ${y0 - 2} ${x1 - x0 + 4} 64`, [tri], marks);
}

// The winner's card: cream with a thin gold border and a star at the top.
function card(): string {
	const s = sheet(9191);
	const face = roundRect(0, 0, 140, 86, 4);
	const star = Array.from({ length: 10 }, (_, i): P => {
		const a = -Math.PI / 2 + (i * Math.PI) / 5;
		const r = i % 2 === 0 ? 7 : 3;
		return [70 + Math.cos(a) * r, 13 + Math.sin(a) * r];
	});
	const marks = onAccent(s, () => {
		dab(s, face, CARD);
		loop(s, face, 1.5);
		loop(s, roundRect(5, 5, 135, 81, 3), 0.8);
		dab(s, star, GOLD);
		loop(s, star, 1);
		draw(s, arc(70, 26, 34, 2, 200, 340, 10), 0.6);
	});
	return finish(s, '-2 -2 144 90', [face], marks);
}

write('payload2-awards-scene', scene());
write('payload2-awards-front', front());
write('payload2-awards-flap', flap());
write('payload2-awards-card', card());
write('payload2-awards-flap-inside', flapInside());
