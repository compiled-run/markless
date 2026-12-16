import { computed } from '@markless/core';
import LoadProblem from '../components/load-problem.tsrx';
import WorkOrderRow from '../components/work-orders/work-order.tsrx';
import { loadWorkOrders } from '../lib/work-orders/load.ts';
export default function WorkOrdersPage() @{
	const orders = computed(async ({ signal }) => await loadWorkOrders(signal));

	<main class="page">
		<style>
			.orders {
				margin: 0;
				padding: 0;
				list-style: none;
			}
		</style>
		<h1>Work orders</h1>
		@try {
			<ul class="orders">
				@for (const order of orders; key order.id) {
					<WorkOrderRow
						id={order.id}
						source={order.source}
						externalId={order.externalId}
						status={order.status}
						receivedAt={order.receivedAt}
						mappingError={order.mappingError}
						jobId={order.jobId}
					/>
				} @empty {
					<li>No work orders have arrived yet.</li>
				}
			</ul>
		} @pending {
			<p>Loading work orders</p>
		} @catch (error, reset) {
			<LoadProblem what="the work orders" retry={reset} />
		}
	</main>
}
