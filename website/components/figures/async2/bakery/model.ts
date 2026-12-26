// The bakery figure's values: which cake is on the table, whether the recipe card has come to your kitchen, and what the live region says.
export type Phase = 'rest' | 'baking';

/** How long your oven takes, in milliseconds: the glow's animation, so reduced motion waits just as long. */
export const BAKE_MS = 1500;

export const FIRST_CAKE = 1;

export function describeStart(cardArrives: boolean): string {
	if (cardArrives) return 'The recipe card goes from the bakery to your oven, and your oven starts baking the next cake. Wait for it.';
	return 'Your oven starts baking the next cake from the same recipe card. Wait for it.';
}

export function describeDone(cake: number): string {
	return `Cake ${cake} is out of your oven and in the box on your table. You waited for this one.`;
}

export const STILL_BAKING = 'Your oven is still baking. The cake will be out in a moment.';

export const RESET = 'Back to how it started: cake 1 came from the bakery already baked, and the recipe card is back at the bakery.';
