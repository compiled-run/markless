/** The hamster's loop is 84 drawn frames, 3.5 seconds at 24 a second; with reduced motion it steps through every fourth one. */
export const FRAMES = 84;
const REDUCED_STEPS = 21;

/** The frame the viewfinder's film shows at this moment, read from its own animation. */
export function frameOn(film: HTMLImageElement) {
	const [clock] = film.getAnimations();
	const progress = clock?.effect?.getComputedTiming().progress ?? 0;
	const steps = matchMedia('(prefers-reduced-motion: reduce)').matches ? REDUCED_STEPS : FRAMES;
	return (Math.floor(progress * steps) % steps) * (FRAMES / steps);
}

/** The first of the phone's places, in order, that no photo is using. */
export function firstFree(shots: readonly { slot: number }[], room: number) {
	const used = new Set(shots.map((shot) => shot.slot));
	return Array.from({ length: room }, (_, slot) => slot).find((slot) => !used.has(slot)) ?? room;
}
