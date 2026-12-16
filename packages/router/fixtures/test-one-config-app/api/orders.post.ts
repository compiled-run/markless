import type { EndpointHttpContext } from '@markless/router';
import { placeOrder } from '../server/store.ts';

export default async function createOrder({ request }: EndpointHttpContext) {
	const { item } = (await request.json()) as { item: string };
	return Response.json({ id: placeOrder(item) }, { status: 201 });
}
