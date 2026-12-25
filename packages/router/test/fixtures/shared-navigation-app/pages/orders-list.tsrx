import { OrderList, OrderStatus } from '../lib/order-parts.tsrx';

export default function OrdersListPage() @{
	<main>
		<h1 data-title>{'List'}</h1>
		<OrderStatus />
		<OrderList />
	</main>
}
