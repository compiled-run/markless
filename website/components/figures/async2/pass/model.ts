// The kitchen's orders: how long each dish cooks, what one ticket does next when its plate moves, and the sentence the live region speaks.
export type Dish = 'bread' | 'steak' | 'soup';

export const COOK: Record<Dish, number> = { bread: 0, steak: 2500, soup: 1000 };

/** A plate comes up onto the shelf and waits there this long before it goes anywhere. */
export const UP_MS = 500;

/** The slide from the shelf to your table, finishing as the plate is ready. */
export const SLIDE_MS = 200;

export type Plate = { dish: Dish; ticket: number };

export function cook(dish: Dish, ticket: number): Promise<Plate> {
	return new Promise((resolve) => {
		setTimeout(() => resolve({ dish, ticket }), COOK[dish]);
	});
}

export type Phase = 'cook' | 'up' | 'serve' | 'served' | 'bin';

export type Order = {
	ticket: number;
	dish: Dish;
	slot: number;
	wait: number;
	phase: Phase;
};

export function ordered(ticket: number, dish: Dish): Order {
	const wait = Math.max(0, COOK[dish] - UP_MS - SLIDE_MS);
	return { ticket, dish, slot: ticket % 4, wait, phase: 'cook' };
}

/** The ticket's next step once its plate has finished moving, or undefined when it is gone. */
export function next(order: Order, newest: number): Order | undefined {
	if (order.phase === 'cook') return { ...order, phase: 'up' };
	if (order.phase === 'up') {
		const phase = order.ticket === newest ? 'serve' : 'bin';
		return { ...order, phase };
	}
	if (order.phase === 'serve') return { ...order, phase: 'served' };
	return undefined;
}

/** A plate still on its way to the table belongs to an older ticket once you change your order. */
export function overtaken(order: Order): Order {
	if (order.phase !== 'serve') return order;
	return { ...order, phase: 'bin' };
}

export const waiting = (orders: readonly Order[]) =>
	orders.some((order) => order.phase === 'cook' || order.phase === 'up');

/** Phrases joined as people say them: "a", "a and b", "a, b and c". */
export function listed(parts: readonly string[]): string {
	if (parts.length < 2) return parts.join('');
	return parts.slice(0, -1).join(', ') + ' and ' + parts.at(-1);
}

const seconds = (ms: number) => (ms === 1000 ? '1 second' : ms / 1000 + ' seconds');

export function describeOrder(order: Order, older: readonly Order[]): string {
	const said = `Ticket ${order.ticket}: ${order.dish}, ready in ${seconds(COOK[order.dish])}.`;
	const cooking = older.filter((one) => one.phase === 'cook' || one.phase === 'up');
	if (cooking.length === 0) return said;
	const list = listed(cooking.map((one) => `the ${one.dish} on ticket ${one.ticket}`));
	return `${said} ${list.charAt(0).toUpperCase() + list.slice(1)} ${cooking.length === 1 ? 'is' : 'are'} still cooking.`;
}

export function describeBin(order: Order, newest: Order | undefined): string {
	const said = `The ${order.dish} for ticket ${order.ticket} came up and went in the bin, because you changed your order.`;
	if (!newest) return said;
	return `${said} Your table is waiting for the ${newest.dish} on ticket ${newest.ticket}.`;
}

export const describeServe = (order: Order) =>
	`The ${order.dish} for ticket ${order.ticket} is on your table.`;
