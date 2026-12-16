const url = process.env.STORE_URL;
if (!url) throw new Error('STORE_URL is not set');

export const orders: string[] = [];

export function placeOrder(item: string): number {
	orders.push(item);
	return orders.length;
}
