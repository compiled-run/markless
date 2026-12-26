// The two letters' trips, timed by the same numbers as the async value: with reduced motion each letter waits where it is, then jumps.
import { GAP_MS, RETURN_MS, ROAD_MS, STAMP_MS, type Road } from './model.ts';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const done = (animation: Animation | undefined) => (animation ? animation.finished.then(() => undefined, () => undefined) : Promise.resolve());

/** The last stretch of each trip: through the letterbox and down onto the mat. */
const DROP_MS = 200;

export type Trip = { road: Road; slot: number; land?: number };
/** A letter in flight: the group that follows the path, and the group inside it that changes size. */
export type Letter = { place: Element | undefined; size: Element | undefined };
export type Delivery = { stamped: Promise<void>; kept: Promise<void>; returned: Promise<void> };

type Step = { at: number; distance: number; size: number; turn?: number };

/** One letter's trip as two animations with the same timing: `place` moves along the path, `size` grows and shrinks about the letter's centre. */
function travel(place: Element | undefined, size: Element | undefined, steps: Step[], timing: KeyframeAnimationOptions, ease: string | undefined, easings: string[]) {
	const total = Number(timing.duration);
	const offsets = steps.map((step) => step.at / total);
	const moved = place?.animate(
		steps.map((step, i) => ({ offsetDistance: `${step.distance}%`, offsetRotate: `${step.turn ?? 0}deg`, opacity: 1, offset: offsets[i], easing: ease ?? easings[i] ?? 'linear' })),
		timing,
	);
	size?.animate(
		steps.map((step, i) => ({ scale: step.size, offset: offsets[i], easing: ease ?? easings[i] ?? 'linear' })),
		timing,
	);
	return moved;
}

/** Sends the older letter at once and the newer one GAP_MS later, each along its own road; the older one is stamped on the mat and goes back out to the post box. */
export function post(older: Letter, stamp: Element | undefined, newer: Letter, first: Trip, second: Trip, small: number, back: number): Delivery {
	const ease = calm() ? 'steps(1, end)' : undefined;
	const late = ROAD_MS[first.road];
	const total = late + STAMP_MS + RETURN_MS;
	const land = first.land ?? 100;
	const sent = travel(
		older.place,
		older.size,
		[
			{ at: 0, distance: 0, size: small },
			{ at: late - DROP_MS, distance: first.slot, size: small },
			{ at: late, distance: land, size: 1, turn: -12 },
			{ at: late + STAMP_MS, distance: land, size: 1, turn: -12 },
			{ at: total, distance: 100, size: back, turn: 8 },
		],
		{ duration: total, fill: 'both' },
		ease,
		['cubic-bezier(0.4, 0.05, 0.6, 1)', 'ease-out', 'linear', 'ease-in-out'],
	);
	const stamped = stamp?.animate([{ opacity: 0, scale: 1.8 }, { opacity: 1, scale: 1 }], { duration: 160, delay: late + 60, easing: ease ?? 'ease-in', fill: 'both' });
	const quick = ROAD_MS[second.road];
	const kept = travel(
		newer.place,
		newer.size,
		[
			{ at: 0, distance: 0, size: small },
			{ at: quick - DROP_MS, distance: second.slot, size: small },
			{ at: quick, distance: 100, size: 1 },
		],
		{ duration: quick, delay: GAP_MS, fill: 'backwards' },
		ease,
		['cubic-bezier(0.4, 0.05, 0.6, 1)', 'ease-out'],
	);
	return { stamped: done(stamped), kept: done(kept), returned: done(sent) };
}

/** Takes both letters off the street and away from the post box. */
export function clear(...parts: (Element | undefined)[]): void {
	for (const part of parts) for (const animation of part?.getAnimations() ?? []) animation.cancel();
}
