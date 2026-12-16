import type { Clock } from '../clock.ts';
import { ingest } from '../work-orders/work-orders.ts';

export async function seedWorkOrders(clock: Clock): Promise<void> {
	await ingest('facilities-portal', workOrder('WO-1001', 'PLMB'), clock);
	await ingest('facilities-portal', workOrder('WO-1002', 'SCAF'), clock);
}

function workOrder(workOrderId: string, tradeCode: string) {
	return {
		work_order_id: workOrderId,
		site: {
			name: 'Harbour office',
			address: {
				street: '1 Quay Road',
				city: 'Falmouth',
				postcode: 'TR11 3XX',
				coordinates: { latitude: 50.15, longitude: -5.07 },
			},
		},
		trade_code: tradeCode,
		summary: 'Water coming through the ceiling',
		description: 'A pipe above the meeting room drips onto the table.',
		priority: 'P2',
	};
}
