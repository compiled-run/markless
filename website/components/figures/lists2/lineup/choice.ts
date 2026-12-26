// The two answer cards under every lineup figure, drawn in the same hand as the men.
import { at, box, curve, ellipse, outline, shape, stroke } from './pen.ts';

/** One answer of the "tell the men apart by" choice: a paper card, the pink wash it gets when chosen, and a ring with a tick. */
function optionArt(seed: number) {
	const card = box(4, 5, 196, 57, 14);
	const ring = ellipse(20, 20, 13, 13, 26);
	return {
		paper: shape(card),
		wash: shape(curve([[16, 12], [100, 9], [188, 14], [191, 36], [184, 52], [100, 54], [14, 51], [9, 30], [16, 12]], 6)),
		ink: outline(card, { w: 1.8, heavy: 0.9, seed }),
		ring: shape(ring),
		ringInk: outline(ring, { w: 1.6, heavy: 0.8, seed: seed + 1 }),
		tick: stroke([[11, 20], [14, 23], [18, 28], [24, 19], [31, 10]], { w: 4, seed: seed + 2, over: 0.4 }),
	};
}

/** Both answer cards, frozen into choice.art.ts. */
export function drawing() {
	return {
		card: [0, 0, at(200), at(62)].join(' '),
		mark: [0, 0, at(40), at(40)].join(' '),
		who: optionArt(3911),
		where: optionArt(3921),
	};
}
