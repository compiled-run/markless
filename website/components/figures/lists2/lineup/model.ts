// The lineup's people, the move a drag or an arrow key makes, and the sentence the live region speaks after each change.
export const SUSPECTS = [
	{ id: 'hat', who: 'the tall man in the hat' },
	{ id: 'moustache', who: 'the short man with the moustache' },
	{ id: 'stripes', who: 'the man in the striped jumper' },
	{ id: 'curls', who: 'the man with the curls and dark glasses' },
	{ id: 'bowler', who: 'the man in the bowler hat' },
] as const;

export type SuspectId = (typeof SUSPECTS)[number]['id'];
export type Key = 'id' | 'i';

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

export function describeMark(id: string, on: boolean): string {
	if (on) return `The witness points at ${whoIs(id)}. The sticker is on him.`;
	return `The sticker comes off ${whoIs(id)}.`;
}

/** A row with a sticker on it, after a move: who stands there, and at which spot. */
export type Mark = { id: string; spot: number };

/** What a move did to the stickers: they stayed on their men, or they stayed on their spots and now accuse whoever stands there. */
export function describeMove(id: string, to: number, before: readonly string[], after: readonly Mark[]): string {
	const moved = `${capital(whoIs(id))} steps to spot ${to + 1}.`;
	if (before.length === 0) return moved;
	const now = after.map((mark) => mark.id);
	const kept = now.length === before.length && now.every((one) => before.includes(one));
	if (kept) return `${moved} The ${plural(now, 'sticker is', 'stickers are')} still on ${names(now)}.`;
	const spots = after.map((mark) => mark.spot + 1).join(' and ');
	return `${moved} The ${plural(now, 'sticker', 'stickers')} stayed on ${plural(now, 'spot', 'spots')} ${spots}, so now ${names(now)} ${plural(now, 'is', 'are')} accused.`;
}

/** The first sentence spoken after the reader answers "tell the men apart by". */
export function toldApartBy(key: Key): string {
	return `The men are now told apart by ${key === 'id' ? 'who they are' : 'where they stand'}.`;
}

export function describeKey(key: Key): string {
	return `${toldApartBy(key)} The stickers are cleared.`;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const names = (ids: readonly string[]) => ids.map(whoIs).join(' and ');
const plural = (ids: readonly string[], one: string, many: string) => (ids.length === 1 ? one : many);
