// Two paper planes per throw: the odd one loops the long way, the even one flies straight; the window across the street shows whichever the page's async value settles on.

/** How long the straight plane takes to cross the street. */
export const STRAIGHT_MS = 1000;
/** How long the looping plane takes. */
export const LOOP_MS = 2500;
/** The straight plane leaves the hand this long after the looping one. */
export const GAP_MS = 250;
/** The late plane's bounce off the glass and its drop to the street. */
export const BOUNCE_MS = 650;

export const isLoop = (plane: number) => plane % 2 === 1;

export const flightMs = (plane: number) => (plane === 0 ? 0 : isLoop(plane) ? LOOP_MS : STRAIGHT_MS);

/** The plane that reaches the window: it lands after its own flight time, with its own number. */
export function fly(plane: number): Promise<number> {
	const wait = flightMs(plane);
	if (wait === 0) return Promise.resolve(plane);
	return new Promise((resolve) => setTimeout(() => resolve(plane), wait));
}

/** The two planes of throw number `pair` (1, 2, …): the looping one first, the straight one second. */
export const planesOf = (pair: number) => ({ loop: pair * 2 - 1, straight: pair * 2 });

export function describeThrow(pair: number): string {
	const { loop, straight } = planesOf(pair);
	return `You threw plane ${loop}, which loops the long way, then plane ${straight}, straight across. The window across the street opens.`;
}

export function describeLanded(pair: number): string {
	return `Plane ${planesOf(pair).straight} got there first. It is pinned up in the window, and the window shuts.`;
}

export function describeBounced(pair: number): string {
	const { loop, straight } = planesOf(pair);
	return `Plane ${loop} arrived late, bounced off the shut window and fell to the street. The window still shows plane ${straight}.`;
}

export const RESET = 'Both windows are back as they started, with two planes in your hand.';
