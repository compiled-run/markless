import { ordersOnServer } from '../src/orders.ts';

export default function orders() {
	return Response.json(ordersOnServer());
}
