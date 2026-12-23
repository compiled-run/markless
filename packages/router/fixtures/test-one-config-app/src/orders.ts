export async function loadOrders(): Promise<string[]> {
	if (import.meta.env.SSR) {
		const { orders } = await import('../server/store.ts');
		return [...orders];
	}
	const response = await fetch('/api/orders');
	return response.json();
}
