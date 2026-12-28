// The lineup's five men, the swap one drag makes, and the sentences the live region speaks.
export const SUSPECTS = [
	{ id: 'hat', name: 'Pike', label: 'Mr Pike, the tall man in the hat' },
	{ id: 'stripes', name: 'Fry', label: 'Mr Fry, the man in the striped jumper' },
	{ id: 'moustache', name: 'Moss', label: 'Mr Moss, the short man with the moustache' },
	{ id: 'curls', name: 'Lund', label: 'Mr Lund, the man with the curls and dark glasses' },
	{ id: 'bowler', name: 'Quill', label: 'Mr Quill, the man in the bowler hat' },
] as const;

export type SuspectId = (typeof SUSPECTS)[number]['id'];

/** The spot the witness named, counted from 0: "It was number 3." */
export const NUMBER = 2;

/** The man the witness named: "It was Mr Moss." */
export const NAMED: SuspectId = 'moustache';

export const NONE = -1;

export function nameOf(id: string): string {
	const suspect = SUSPECTS.find((one) => one.id === id);
	return suspect ? 'Mr ' + suspect.name : 'nobody';
}

/** The line with the men on spots `a` and `b` swapped. */
export function swap<T>(line: readonly T[], a: number, b: number): T[] {
	const next = line.slice();
	const first = next[a];
	const second = next[b];
	if (first === undefined || second === undefined) return next;
	next[a] = second;
	next[b] = first;
	return next;
}

/** The spot a drag of `dx` pixels from spot `from` lands on, for spots `width` pixels wide. */
export function landing(from: number, dx: number, width: number, count: number): number {
	if (width <= 0) return from;
	return Math.max(0, Math.min(count - 1, from + Math.round(dx / width)));
}

/** One swap, then whom each slip points at: the name slip at `named` on spot `namedSpot`, the number slip at `numbered` on spot 3. */
export function describeSwap(a: string, b: string, named: string, namedSpot: number, numbered: string): string {
	const moved = `${nameOf(a)} and ${nameOf(b)} swap places.`;
	const name = `The slip that says Mr Moss points at ${nameOf(named)} on spot ${namedSpot + 1}.`;
	if (numbered === named) return `${moved} ${name} The slip that says number 3 points at him too.`;
	return `${moved} ${name} The slip that says number 3 points at ${nameOf(numbered)}, who stands there now.`;
}

export const RESET = `Everyone is back in place. Both slips point at ${nameOf(NAMED)} on spot ${NUMBER + 1}.`;
