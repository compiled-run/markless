// Shared bits for the Events "onIdle" drawings: the wake kit's paper fills, plus a burst of light and an envelope.
import { YELLOW, dab, draw, loop } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';

export { BLUE, GREEN, RED, box, filled, over } from './events-wake-kit.ts';

/** A yellow glow with short rays round it, for a lamp or a flash. */
export function burst(s: Sheet, x: number, y: number, r: number, rays = 8) {
	dab(s, ellipse(x, y, r, r, 18), YELLOW);
	for (let i = 0; i < rays; i++) {
		const a = (i / rays) * Math.PI * 2 + 0.3;
		draw(s, [[x + Math.cos(a) * r * 1.35, y + Math.sin(a) * r * 1.35], [x + Math.cos(a) * r * 1.9, y + Math.sin(a) * r * 1.9]], 1.1);
	}
}

/** A sealed envelope, front-on, its flap a V. */
export function envelope(s: Sheet, x0: number, y0: number, x1: number, y1: number): P[] {
	const body: P[] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
	loop(s, body, 1.3);
	draw(s, [[x0 + 0.5, y0 + 0.5], [(x0 + x1) / 2, y0 + (y1 - y0) * 0.55], [x1 - 0.5, y0 + 0.5]], 1);
	return body;
}
