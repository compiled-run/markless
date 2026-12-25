import { computed } from '@markless/core';
import { loadOrders } from '../src/orders.ts';

export default function Orders() @{
	const orders = computed(async () => await loadOrders());

	<main data-page="orders">
		@try {
			<section>
				<form method="post" action="/api/orders" data-order-form>
					<input name="item" data-item aria-label="Item" />
					<button type="submit" data-submit>Order</button>
				</form>
				<ul data-orders>
					@for (const order of orders; key order) {
						<li>{order}</li>
					}
				</ul>
			</section>
		} @pending {
			<p>Loading</p>
		} @catch (error) {
			<p data-orders-error>{error.message}</p>
		}
	</main>
}
