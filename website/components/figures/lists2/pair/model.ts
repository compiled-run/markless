// The lineup's people, the move a drag or an arrow key makes, and the sentences the live region speaks.
export const SUSPECTS = [
	{ id: 'hat', who: 'the tall man in the hat' },
	{ id: 'moustache', who: 'the short man with the moustache' },
	{ id: 'stripes', who: 'the man in the striped jumper' },
	{ id: 'curls', who: 'the man with the curls and dark glasses' },
	{ id: 'bowler', who: 'the man in the bowler hat' },
] as const;

export type SuspectId = (typeof SUSPECTS)[number]['id'];

/** The man the witness picked before the figure loads, and the spot he stood on then. */
export const WITNESS: SuspectId = 'moustache';
export const PICKED_SPOT = 1;

/** Nobody is being dragged. */
export const NONE = -9;

export function whoIs(id: string): string {
	return SUSPECTS.find((suspect) => suspect.id === id)?.who ?? 'nobody';
}

/** The line with the suspect at `from` taken out and stood at `to`; everyone between shuffles one spot. */
export function move<T>(line: readonly T[], from: number, to: number): T[] {
	const next = line.slice();
	const [taken] = next.splice(from, 1);
	if (taken === undefined) return next;
	next.splice(Math.max(0, Math.min(to, next.length)), 0, taken);
	return next;
}

/** The spot a drag of `dx` pixels from spot `from` lands on, for spots `width` pixels wide. */
export function landing(from: number, dx: number, width: number, count: number): number {
	if (width <= 0) return from;
	return Math.max(0, Math.min(count - 1, from + Math.round(dx / width)));
}

/** Who wears the sticker in one line after a move, and on which spot. */
export type Mark = { id: string; spot: number };

/** One move, then where the sticker is in the top line (keyed by who he is) and the bottom line (keyed by where he stands). */
export function describeMove(id: string, to: number, top: Mark, bottom: Mark): string {
	const moved = `${capital(whoIs(id))} moves to spot ${to + 1}.`;
	if (top.id === bottom.id) return `${moved} Both lines still accuse ${whoIs(top.id)}, on spot ${top.spot + 1}.`;
	const kept = top.id === id ? 'In the top line the sticker went with him.' : `In the top line the sticker stayed on ${whoIs(top.id)}, now on spot ${top.spot + 1}.`;
	return `${moved} ${kept} In the bottom line it stayed on spot ${bottom.spot + 1}, so ${whoIs(bottom.id)} is accused.`;
}

export const RESET = `Everyone is back in place, and both lines accuse ${whoIs(WITNESS)} on spot ${PICKED_SPOT + 1}.`;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
