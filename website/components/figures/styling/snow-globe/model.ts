// How much snow lies on everything in the globe (--snow, 0 to 1), how a shake adds to it, and the sentence spoken after each change.
export const SHAKE = 0.1;
/** Sideways drag, in design units, that lifts one full globe's worth of snow. */
export const FULL_DRAG = 1600;
/** How far the globe follows the hand, in design units, either way. */
export const REACH = 34;

export const clampSnow = (snow: number) => Math.round(Math.min(1, Math.max(0, snow)) * 100) / 100;

export const shaken = (snow: number, moved: number) => clampSnow(snow + Math.abs(moved) / FULL_DRAG);

export const shownSnow = (snow: number) => snow.toFixed(2);

export function describeSnow(snow: number): string {
	if (snow >= 1) return 'The globe is full. Thick snow lies on the house, the tree, Santa and his workshop alike, and the blue paint is still only on the house roof.';
	if (snow >= 0.4) return 'Snow settles on everything in the globe, Santa and his workshop too. The blue paint stays on the house roof.';
	if (snow > 0) return 'A light dusting of snow lands on the house, Santa and his workshop.';
	return 'The snow is gone. The house roof is blue and the workshop roof is still bare wood.';
}
