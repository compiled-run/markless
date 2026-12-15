import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { findOrder } from '../../src/orders.ts';

export default function OrderPage({ params, http }: PageProps<{ id: string }>) @{
	const order = computed(async () => findOrder(params.id));
	if (order === null) http.response.status = 404;
	if (order?.movedTo) {
		http.response.status = 303;
		http.response.headers.set('location', order.movedTo);
	}

	<main data-page="order">
		@try {
			@if (order === null) {
				<h1>No such order</h1>
			} @else {
				<h1>{order.name}</h1>
			}
		} @pending {
			<p data-pending>Loading the order</p>
		} @catch (error) {
			<p>Couldn't load the order: {error.message}</p>
		}
	</main>
}
