import type { EndpointHttpContext } from '@markless/router';
import { ordersOnServer } from '../src/orders.ts';

export default async function addOrder({ request }: EndpointHttpContext) {
	ordersOnServer().push(String((await request.formData()).get('item') ?? ''));
	return new Response(null, { status: 303, headers: { location: '/' } });
}
