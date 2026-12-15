import { WorkOrderList } from '../lib/work-orders.ts';
import { reply } from '../lib/validate.ts';
import { listWorkOrders } from '../server/work-orders.ts';

export default async function list() {
	return reply(WorkOrderList, await listWorkOrders());
}
