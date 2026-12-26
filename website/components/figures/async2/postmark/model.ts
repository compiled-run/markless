// Two letters per posting, each sent by the short road or the long road; the doormat shows whichever letter the page's async value settles on, and the other is sent back.

export const ROADS = ['short', 'long'] as const;
export type Road = (typeof ROADS)[number];

/** How long each road takes, door to door. */
export const ROAD_MS: Record<Road, number> = { short: 1000, long: 2500 };
/** The second letter goes into the post box this long after the first. */
export const GAP_MS = 250;
/** The older letter lies stamped on the mat this long, then goes back out of the letterbox. */
export const STAMP_MS = 380;
export const RETURN_MS = 520;

/** A letter on its way: its postmark number and the road it takes. */
export type Sent = { letter: number; road: Road };

/** The letter that reaches the mat: it arrives after its road's time, with its own postmark. */
export function deliver(letter: number, road: Road): Promise<number> {
	if (letter === 0) return Promise.resolve(0);
	return new Promise((resolve) => setTimeout(() => resolve(letter), ROAD_MS[road]));
}

/** The two letters of posting number `round` (1, 2, …). */
export const lettersOf = (round: number) => ({ first: round * 2 - 1, second: round * 2 });

export const other = (road: Road): Road => (road === 'short' ? 'long' : 'short');

/** The road a letter dragged `dy` pixels down from `road` lands on: the long road runs above the short one, `gap` pixels away. */
export function roadAfterDrag(road: Road, dy: number, gap: number): Road {
	if (Math.abs(dy) < gap / 2) return road;
	return dy < 0 ? 'long' : 'short';
}

const by = (road: Road) => `the ${road} road`;

export function describeRoad(letter: number, road: Road): string {
	return `Letter ${letter} will go by ${by(road)}.`;
}

export function describePost(round: number, first: Road, second: Road): string {
	const { first: one, second: two } = lettersOf(round);
	return `You posted letter ${one} by ${by(first)}, then letter ${two} by ${by(second)}.`;
}

export function describeKept(letter: number): string {
	return `Letter ${letter} lands on the mat and stays there.`;
}

export function describeReturned(letter: number, newer: number): string {
	return `Letter ${letter} lands on the mat, but letter ${newer} was posted after it, so it is stamped Return to sender and goes back to the post box.`;
}

export const RESET = 'The mat is empty again, with letters 1 and 2 waiting at the post box.';
