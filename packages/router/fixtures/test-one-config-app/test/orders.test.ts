import type { EndpointHttpContext } from '@markless/router';
import { expect, test } from 'vite-plus/test';
import createOrder from '../api/orders.post.ts';
import { loadOrders } from '../src/orders.ts';

function context(request: Request): EndpointHttpContext {
	return {
		request,
		url: new URL(request.url),
		params: {},
		locals: {},
		response: { headers: new Headers() },
	};
}

test('POST /api/orders answers 201 with the new id, and the loader reads it on the server', async () => {
	const response = await createOrder(
		context(
			new Request('http://localhost/api/orders', {
				method: 'POST',
				body: JSON.stringify({ item: 'bolts' }),
			}),
		),
	);
	expect(response.status).toBe(201);
	expect(await response.json()).toEqual({ id: 1 });
	expect(await loadOrders()).toEqual(['bolts']);
});
