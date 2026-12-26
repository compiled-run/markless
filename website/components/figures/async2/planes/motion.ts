// The two flights, timed by the same numbers as the async value: with reduced motion each plane waits where it is, then jumps.
import { BOUNCE_MS, GAP_MS, LOOP_MS, STRAIGHT_MS } from './model.ts';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const done = (animation: Animation) => animation.finished.then(() => undefined, () => undefined);

/** The late plane's bounce off the glass and drop to the street, in scene units: [x, y, turn] after the hit. */
const FALL = [
	[0, 0, 0],
	[-10, -5, -40],
	[-16, 30, 10],
	[-12, 67, -5],
];

export type Flight = { landed: Promise<void>; bounced: Promise<void> };

/** Sends the looping plane first and the straight one GAP_MS later; when the looping one reaches the glass, `tumble` bounces it off and drops it to the street. */
export function launch(loop: Element | undefined, tumble: Element | undefined, straight: Element | undefined, bonk: Element | undefined): Flight {
	const ease = calm() ? 'steps(1, end)' : undefined;
	const flown = straight?.animate([{ offsetDistance: '0%', opacity: 1 }, { offsetDistance: '100%', opacity: 1 }], {
		duration: STRAIGHT_MS,
		delay: GAP_MS,
		easing: ease ?? 'cubic-bezier(0.35, 0.1, 0.55, 1)',
		fill: 'backwards',
	});
	loop?.animate([{ offsetDistance: '0%', opacity: 1 }, { offsetDistance: '100%', opacity: 1 }], {
		duration: LOOP_MS,
		easing: ease ?? 'cubic-bezier(0.3, 0.05, 0.6, 1)',
		fill: 'both',
	});
	const steps = FALL.map(([x = 0, y = 0, turn = 0]) => ({ transform: `translate(${x}px, ${y}px) rotate(${turn}deg)` }));
	const fell = tumble?.animate(steps, { duration: BOUNCE_MS, delay: LOOP_MS, easing: ease ?? 'ease-in', fill: 'both' });
	bonk?.animate([{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], { duration: 420, delay: LOOP_MS, easing: ease ?? 'linear' });
	return {
		landed: flown ? done(flown) : Promise.resolve(),
		bounced: fell ? done(fell) : Promise.resolve(),
	};
}

/** Puts the planes back on the sill and clears the street. */
export function ground(...parts: (Element | undefined)[]): void {
	for (const part of parts) for (const animation of part?.getAnimations() ?? []) animation.cancel();
}
