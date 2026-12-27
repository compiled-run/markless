// The car park figure's values: which bays hold a car on each deck, the free count worked out for each deck, and what the live region says.
export type Deck = 'upper' | 'lower';
export const BAYS = 4;
/** One character per bay, left to right: "x" holds a car, "." is free. */
export const START: Readonly<Record<Deck, string>> = { upper: 'x.x.', lower: 'xx.x' };

export const toggled = (bays: string, i: number) => bays.slice(0, i) + (bays[i] === 'x' ? '.' : 'x') + bays.slice(i + 1);
export const parked = (bays: string, i: number) => bays[i] === 'x';
/** The computed value: how many bays on a deck are free, from that deck's bays alone. */
export const freeOf = (bays: string) => [...bays].filter((bay) => bay !== 'x').length;
export const flip = (beat: string) => (beat === 'odd' ? 'even' : 'odd');

export function describeBay(deck: Deck, before: string, after: string): string {
	const where = deck === 'upper' ? 'upstairs' : 'downstairs';
	const other = deck === 'upper' ? 'Downstairs' : 'Upstairs';
	const what = freeOf(after) < freeOf(before) ? `A car parked ${where}` : `A car left ${where}`;
	const count = freeOf(after) === 0 ? 'full' : `${freeOf(after)} free`;
	return `${what}, so only the ${where} count was calculated again: ${count}. ${other} did not change.`;
}
