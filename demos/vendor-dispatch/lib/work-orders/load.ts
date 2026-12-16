import { getJson } from '../read-json.ts';
import { type WorkOrder, WorkOrderList } from './work-orders.ts';

export async function loadWorkOrders(signal: AbortSignal): Promise<WorkOrder[]> {
	if (import.meta.env.SSR) {
		const { listWorkOrders } = await import('../../server/work-orders/work-orders.ts');
		return await listWorkOrders();
	}
	return await getJson('/api/work-orders', WorkOrderList, signal);
}
