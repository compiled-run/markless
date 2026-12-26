const store = globalThis as typeof globalThis & { __noNitroOrders?: string[] };

export function ordersOnServer(): string[] {
	return (store.__noNitroOrders ??= ['bolts']);
}

export async function loadOrders(): Promise<string[]> {
	if (typeof window === 'undefined') return [...ordersOnServer()];
	const response = await fetch('/api/orders', { cache: 'no-store' });
	return (await response.json()) as string[];
}
