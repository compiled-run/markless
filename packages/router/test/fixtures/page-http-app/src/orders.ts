import { MARKLESS_PENDING_SETTLE_DEADLINE_MS } from '@markless/web/fns/pending-timing';

export type Order = { readonly name: string; readonly movedTo?: string };

// Slower than the first-flush deadline, so only a page that waits for it can still set its status.
export async function findOrder(id: string): Promise<Order | null> {
	await new Promise((done) => setTimeout(done, MARKLESS_PENDING_SETTLE_DEADLINE_MS + 50));
	if (id === 'broken') throw new Error('The order store is down');
	if (id === 'old') return { name: 'Order seven', movedTo: '/orders/7' };
	return id === '7' ? { name: 'Order seven' } : null;
}
