// The browser window the Storage "the key is one name" cookie-banner samples draw their little sites in; each sample's own script imports this and writes its drawings.
import { YELLOW, arc, dab, draw, loop, sheet } from './kit.ts';
import type { Sheet } from './kit.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, RED, finish, onAccent } from './computed-chain-kit.ts';

/** Runs `marks` and returns its pastel washes with the ink drawn on them, kept dark in both themes. */
export function part(s: Sheet, marks: () => void): string {
	const from = s.wash.length;
	const ink = onAccent(s, marks);
	const wash = s.wash.slice(from);
	s.wash = s.wash.slice(0, from);
	return wash + ink;
}

/** A window 200 wide and `height` tall: three lights, the address field, a reload arrow, and a rule across at each `rules` height. */
export function browser(seed: number, height: number, rules: [y: number, weight: number][], extra: (s: Sheet) => string = () => ''): string {
	const s = sheet(seed);
	let marks = '';
	const outer = roundRect(3, 3, 197, height - 3, 6);
	loop(s, outer, 1.8);
	draw(s, [[3.5, 21], [196.5, 21]], 1.2);
	for (const [y, w] of rules) draw(s, [[w > 0.9 ? 3.5 : 6, y], [w > 0.9 ? 196.5 : 194, y]], w);
	loop(s, roundRect(33, 6.5, 176, 17.5, 5), 1);
	draw(s, arc(186, 12, 3.4, 3.4, -40, 250, 14), 0.8);
	draw(s, [[188.2, 7.6], [188.8, 9.6], [186.7, 10.1]], 0.8);
	for (const [x, colour] of [[11, RED], [18.5, YELLOW], [26, GREEN]] as [number, string][]) {
		marks += part(s, () => {
			const light = ellipse(x, 12, 2.5, 2.5, 14);
			dab(s, light, colour);
			loop(s, light, 0.7);
		});
	}
	marks += extra(s);
	return finish(s, `0 0 200 ${height}`, [outer], marks);
}
