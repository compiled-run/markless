// Shared bits for the Shared page's "tiny app" drawings: an app window with a coloured top bar, and an outlined panel.
import { dab, draw, loop, sheet } from './kit.ts';
import type { Sheet } from './kit.ts';
import { roundRect } from '../../components/figures/ink/desk.ts';
import { finish, part } from './shared-kit.ts';

export { frames, part, person, box, BLUE, GREEN, RED } from './shared-kit.ts';

/** An app window `w` x `h` with a pastel bar `bar` tall across the top, for `background-size: 100% 100%`. */
export function appWindow(seed: number, w: number, h: number, bar: number, colour: string, extra: (s: Sheet) => string = () => ''): string {
	const s = sheet(seed);
	let marks = '';
	const edge = roundRect(1.5, 1.5, w - 1.5, h - 1.5, 5);
	marks += part(s, () => {
		dab(s, [[2, 2], [w - 2, 2], [w - 2, bar], [2, bar]], colour);
		draw(s, [[2, bar], [w - 2, bar + 0.3]], 1.1);
	});
	loop(s, edge, 1.6);
	marks += extra(s);
	return finish(s, `0 0 ${w} ${h}`, [edge], marks);
}
