export type Ticket = { readonly id: number; readonly title: string; readonly status: string };

const store = globalThis as typeof globalThis & { __queryTickets?: Ticket[] };

export function ticketsOnServer(): Ticket[] {
	return (store.__queryTickets ??= [
		{ id: 1, title: 'Leaking tap', status: 'open' },
		{ id: 2, title: 'Broken hinge', status: 'open' },
		{ id: 3, title: 'Old boiler', status: 'closed' },
	]);
}

export async function loadTickets(status: string): Promise<Ticket[]> {
	if (typeof window === 'undefined') {
		return ticketsOnServer().filter((ticket) => ticket.status === status);
	}
	const response = await fetch(`/api/tickets?status=${status}`, { cache: 'no-store' });
	return (await response.json()) as Ticket[];
}
