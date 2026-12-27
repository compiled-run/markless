// Four diners, the dish each ordered, the swap one drag makes, and the sentences the live region speaks.
export const DINERS = [
	{ id: 'gus', name: 'Gus', label: 'Gus, the old man with the glasses' },
	{ id: 'ana', name: 'Ana', label: 'Ana, the woman with the bob' },
	{ id: 'ben', name: 'Ben', label: 'Ben, the man with the beard' },
	{ id: 'dot', name: 'Dot', label: 'Dot, the little girl with pigtails' },
] as const;

export type DinerId = (typeof DINERS)[number]['id'];

/** What arrived at each seat, seat 1 first: the waiter set each dish down before the reader arrived. */
export const DISHES = ['soup', 'salad', 'burger', 'sundae'] as const;

export type Dish = (typeof DISHES)[number];

const WORDS: Record<Dish, string> = { soup: 'the soup', salad: 'the salad', burger: 'the burger', sundae: 'the sundae' };

export function nameOf(id: string): string {
	return DINERS.find((one) => one.id === id)?.name ?? 'nobody';
}

/** The dish each diner ordered. */
export function ordered(id: string): Dish | undefined {
	return DISHES[DINERS.findIndex((one) => one.id === id)];
}

/** The table with the diners on seats `a` and `b` swapped. */
export function swap<T>(table: readonly T[], a: number, b: number): T[] {
	const next = table.slice();
	const first = next[a];
	const second = next[b];
	if (first === undefined || second === undefined) return next;
	next[a] = second;
	next[b] = first;
	return next;
}

/** The seat a drag of `dx` pixels from seat `from` lands on, for seats `width` pixels wide. */
export function landing(from: number, dx: number, width: number, count: number): number {
	if (width <= 0) return from;
	return Math.max(0, Math.min(count - 1, from + Math.round(dx / width)));
}

/** Who has the wrong dish in front of them, as a space-separated list of ids. */
export function wrong(plates: readonly Plate[]): string {
	return plates
		.filter((plate) => plate.dish !== ordered(plate.id))
		.map((plate) => plate.id)
		.join(' ');
}

export type Plate = { id: string; dish: string };

function has(plates: readonly Plate[], id: string): string {
	const dish = plates.find((plate) => plate.id === id)?.dish;
	return dish && dish in WORDS ? WORDS[dish as Dish] : 'nothing';
}

/** One swap, then what the two diners have at each table. */
export function describeSwap(a: string, b: string, person: readonly Plate[], seat: readonly Plate[]): string {
	const moved = `${nameOf(a)} and ${nameOf(b)} swap seats.`;
	const kept = `Where the waiter remembers the person, ${nameOf(a)} has ${has(person, a)} and ${nameOf(b)} has ${has(person, b)}.`;
	const left = `Where the waiter remembers the seat, ${nameOf(a)} now has ${has(seat, a)} and ${nameOf(b)} has ${has(seat, b)}.`;
	return `${moved} ${kept} ${left}`;
}

export const RESET = 'Everyone is back in their own seat, and at both tables each diner has what they ordered.';
