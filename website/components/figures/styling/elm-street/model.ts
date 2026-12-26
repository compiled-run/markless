// Two towns that both have a 12 Elm Street; each town's postcode is the class its file adds, and the letter carries Oakby's.
export const TOWNS = [
	{ id: 'oakby', file: 'oakby.tsui', scope: 'mk-2bf0mf' },
	{ id: 'fenwick', file: 'fenwick.tsui', scope: 'mk-13h8h4y' },
] as const;

export type Town = (typeof TOWNS)[number]['id'];

/** The town the letter was written in, so its postcode is that town's. */
export const HOME: Town = 'oakby';

/** Where the letter is: on the map, at a town's postbox, at the house, or back on the map stamped. */
export type Spot = 'desk' | 'oakby-box' | 'oakby-house' | 'fenwick-box' | 'returned';

export type Side = 'front' | 'back';

export function townOf(id: Town) {
	return TOWNS.find((town) => town.id === id) ?? TOWNS[0];
}

export function postIn(town: Town): Spot {
	return town === 'oakby' ? 'oakby-box' : 'fenwick-box';
}

/** Where the letter goes after a postbox: on to the house when the postcode matches, back to the sender when not. */
export function onward(spot: Spot): Spot {
	if (spot === 'oakby-box') return 'oakby-house';
	if (spot === 'fenwick-box') return 'returned';
	return spot;
}

export function flip(side: Side): Side {
	return side === 'front' ? 'back' : 'front';
}

/** The towns posted to so far, with this one added once. */
export function visit(seen: readonly Town[], town: Town): Town[] {
	return seen.includes(town) ? seen.slice() : [...seen, town];
}

export function describe(spot: Spot, side: Side): string {
	const home = townOf(HOME);
	if (spot === 'oakby-house') return `Delivered. The letter reached 12 Elm Street in Oakby, postcode ${home.scope}, and nowhere else.`;
	if (spot === 'returned') return `Returned: no such address in this postcode. Fenwick's postcode is ${townOf('fenwick').scope}, and the letter is for ${home.scope}.`;
	if (side === 'back') return `The back of the letter shows the postcode ${home.scope}, from ${home.file}.`;
	return 'The letter is addressed to 12 Elm Street.';
}
