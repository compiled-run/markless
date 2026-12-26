// The canteen's steps, how far the plate must be lifted to count as held out, and the sentence the live region speaks after each change.
export type Step = 'packed' | 'cooking' | 'served';

/** How long the canteen takes to cook a helping, in milliseconds. */
export const WAIT = 1500;

/** How far up, in drawing units, the plate must be lifted before letting go holds it out. */
export const LIFT = 14;

/** A dragged plate's offset, kept inside the drawing. */
export const reach = (dx: number, dy: number) => ({
	x: Math.round(Math.max(-70, Math.min(40, dx))),
	y: Math.round(Math.max(-60, Math.min(12, dy))),
});

/** Letting go counts as holding the plate out when it was lifted far enough, or only tapped. */
export const heldOut = (dx: number, dy: number) => dy <= -LIFT || (Math.abs(dx) < 2 && Math.abs(dy) < 2);

const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

export const ordinal = (n: number) => ORDINAL[n - 1] ?? `number ${n}`;

export function describeCooking(helping: number): string {
	return `You held out your plate. The recipe card is at the canteen counter now, and your ${ordinal(helping)} helping is cooking there. Wait a moment.`;
}

export function describeServed(helping: number): string {
	return `Your ${ordinal(helping)} helping is on your plate. It was cooked at the counter, from the same recipe card.`;
}

export const RESET = 'Back to lunchtime: the lunch packed at home is in the lunchbox, and the recipe card is back on the fridge at home.';
