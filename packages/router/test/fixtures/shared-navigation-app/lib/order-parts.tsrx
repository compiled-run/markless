import { computed } from '@markless/core';
import { orders } from './orders.tsrx';

function OrderCard({ id }: { readonly id: string }) @{
	const o = orders();
	const text = computed(() => o.box.list.find((order) => order.id === id)?.text ?? 'gone');
	<b data-card>{text}</b>
}

export function OrderStatus() @{
	const o = orders();
	<p data-status>{o.box.status + ' ' + o.box.count}</p>
}

export function OrderList() @{
	const o = orders();
	<section>
		<ul>
			@for (const order of o.box.list; key order.id) {
				<li><OrderCard id={order.id} /></li>
			}
		</ul>
		<button type="button" data-add onClick={() => o.add()}>add</button>
	</section>
}
