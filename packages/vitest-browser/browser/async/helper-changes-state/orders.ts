export type Order = { readonly id: number; status: string };

const wait = () => new Promise((resolve) => setTimeout(resolve, 20));

export async function refresh(orders: Order[]) {
	await wait();
	for (const order of orders) order.status = 'sent';
}

export async function ship(order: Order) {
	await wait();
	order.status = 'sent';
}

export async function refuse(orders: Order[]) {
	await wait();
	orders[0]!.status = 'refused';
	throw new Error('refused');
}

export async function count(orders: Order[]) {
	await wait();
	orders.push({ id: orders.length + 1, status: 'new' });
	return orders.length;
}
