import { reply } from '../lib/validate.ts';
import { WorkOrderList } from '../lib/work-orders/work-orders.ts';
import { respond } from '../server/errors.ts';
import { listWorkOrders } from '../server/work-orders/work-orders.ts';

export default async function list() {
	return await respond(async () => reply(WorkOrderList, await listWorkOrders()));
}
