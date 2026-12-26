// Shared pieces for the second Conditionals "@else if" round: the tick on the fact that decided, and the marker on the reason fast travel names.
import { YELLOW, dab, dot, draw, sheet, write } from './kit.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-chain-kit.ts';

/** Writes `<name>-yes.svg`: a tick on a yellow wash, 24 x 24. */
export function tick(name: string, seed: number) {
	const yes = sheet(seed);
	dab(yes, ellipse(12, 12, 11, 10, 18), YELLOW);
	const mark = onAccent(yes, () => draw(yes, [[5, 12.5], [10, 18], [19.5, 5]], 2.4));
	write(`${name}-yes`, finish(yes, '0 0 24 24', [], mark));
}

/** Writes `<name>-next.svg`: a quest marker, "!" on a yellow wash, 24 x 24. */
export function quest(name: string, seed: number) {
	const next = sheet(seed);
	dab(next, ellipse(12, 12, 11, 10, 18), YELLOW);
	const mark = onAccent(next, () => {
		draw(next, [[12, 4.5], [12.4, 9], [12, 14.5]], 2.6);
		dot(next, 12.2, 18.6, 1.8);
	});
	write(`${name}-next`, finish(next, '0 0 24 24', [], mark));
}
