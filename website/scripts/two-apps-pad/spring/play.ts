import type { Press } from '@hop/presses';

const WATER = [2];
const SPRING = 4;

type End = 'none' | 'dunk' | 'soak';

export type Hop = {
	readonly from: number;
	readonly spot: number;
	readonly facing: 1 | -1;
	readonly end: End;
	readonly move: Press | 'start';
	readonly soaks: number;
	readonly dunks: number;
};

const START: Hop = { from: 0, spot: 0, facing: 1, end: 'none', move: 'start', soaks: 0, dunks: 0 };

function step(hop: Hop, press: Press): Hop {
	if (hop.end !== 'none') return { ...START, soaks: hop.soaks, dunks: hop.dunks };
	const facing = press === 'jump' ? hop.facing : press === 'left' ? -1 : 1;
	const spot = Math.min(SPRING, Math.max(0, hop.spot + facing * (press === 'jump' ? 2 : 1)));
	const end: End = WATER.includes(spot) ? 'dunk' : spot === SPRING ? 'soak' : 'none';
	return {
		...hop,
		from: hop.spot,
		spot,
		facing,
		end,
		move: press,
		soaks: hop.soaks + (end === 'soak' ? 1 : 0),
		dunks: hop.dunks + (end === 'dunk' ? 1 : 0),
	};
}

/** The capybara after every press so far; the press after a dunk or a soak puts it back on the first stone. */
export function play(presses: readonly Press[]): Hop {
	return presses.reduce(step, START);
}
