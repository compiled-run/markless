import { Link } from '@markless/router';
import { OrderStatus } from '../lib/order-parts.tsrx';
import { orders } from '../lib/orders.tsrx';

export default function OrdersPage() @{
	const o = orders();
	<main>
		<h1 data-title>{'Orders'}</h1>
		<OrderStatus />
		<button type="button" data-load onClick={() => o.load()}>load</button>
		<Link href="/orders-list" data-go>list</Link>
	</main>
}
