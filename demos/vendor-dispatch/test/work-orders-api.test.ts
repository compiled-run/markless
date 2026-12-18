import { beforeEach, expect, test } from 'vitest';
import jobDetail from '../api/jobs/[id].get.ts';
import listWorkOrders from '../api/work-orders.get.ts';
import receiveWorkOrder from '../api/work-orders.post.ts';
import remapWorkOrder from '../api/work-orders/[id]/remap.post.ts';
import { sql } from '../server/db.ts';
import { apiContext } from './support/api.ts';

async function onlyJobId() {
	const [job] = await sql<{ id: number }[]>`select id from jobs`;
	return job.id;
}

function externalOrder(workOrderId: string, tradeCode = 'ELEC') {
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
		summary: 'Lights out on the first floor',
		description: 'Breaker trips as soon as it is reset.',
		priority: 'P3',
	};
}

function post(body: unknown) {
	const request = new Request('http://localhost/api/work-orders', {
		method: 'POST',
		body: JSON.stringify(body),
	});
	return receiveWorkOrder(apiContext(request, {}));
}

function postRemap(id: string) {
	const request = new Request(`http://localhost/api/work-orders/${id}/remap`, { method: 'POST' });
	return remapWorkOrder(apiContext(request, { id }));
}

beforeEach(async () => {
	await sql`insert into trade_codes (code, trade) values ('ELEC', 'electrical')`;
});

test('POST /api/work-orders answers 201 for a new order and 200 with the same body for a repeat', async () => {
	const first = await post({ source: 'facilities-portal', payload: externalOrder('WO-1') });
	expect(first.status).toBe(201);
	const body = await first.json();
	expect(body).toEqual({
		id: expect.any(Number),
		source: 'facilities-portal',
		externalId: 'WO-1',
		status: 'mapped',
		jobId: await onlyJobId(),
		mappingError: null,
		receivedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
	});

	const repeat = await post({ source: 'facilities-portal', payload: externalOrder('WO-1') });
	expect(repeat.status).toBe(200);
	expect(await repeat.json()).toEqual(body);
});

test('POST /api/work-orders answers 409 when the same id arrives with a different payload', async () => {
	await post({ source: 'facilities-portal', payload: externalOrder('WO-2') });
	const changed = await post({
		source: 'facilities-portal',
		payload: { ...externalOrder('WO-2'), priority: 'P1' },
	});
	expect(changed.status).toBe(409);
});

test('POST /api/work-orders stores an order that fails mapping and says why', async () => {
	const response = await post({
		source: 'facilities-portal',
		payload: { ...externalOrder('WO-3'), summary: '' },
	});
	expect(response.status).toBe(201);
	expect(await response.json()).toMatchObject({
		status: 'invalid',
		jobId: null,
		mappingError: [{ path: 'summary', message: 'Enter a summary' }],
	});
});

test('POST /api/work-orders answers 400 when the order cannot even be identified', async () => {
	const noSource = await post({ payload: externalOrder('WO-4') });
	expect(noSource.status).toBe(400);
	expect(Object.keys((await noSource.json()).fields)).toEqual(['source']);

	const noId = await post({ source: 'facilities-portal', payload: { summary: 'No id' } });
	expect(noId.status).toBe(400);
	expect(Object.keys((await noId.json()).fields)).toEqual(['payload.work_order_id']);

	expect(await sql`select id from work_orders_raw`).toEqual([]);
});

test('GET /api/work-orders lists each order with its mapping status', async () => {
	await post({ source: 'facilities-portal', payload: externalOrder('WO-5') });
	await post({ source: 'facilities-portal', payload: externalOrder('WO-6', 'GLAZ') });
	const response = await listWorkOrders();
	expect(response.status).toBe(200);
	const orders = await response.json();
	expect(
		orders.map((order: { externalId: string; status: string }) => [
			order.externalId,
			order.status,
		]),
	).toEqual([
		['WO-5', 'mapped'],
		['WO-6', 'invalid'],
	]);
});

test('POST /api/work-orders/:id/remap maps an order once its trade code exists', async () => {
	const stored = await (
		await post({ source: 'facilities-portal', payload: externalOrder('WO-7', 'GLAZ') })
	).json();
	await sql`insert into trade_codes (code, trade) values ('GLAZ', 'glazing')`;
	const response = await postRemap(String(stored.id));
	expect(response.status).toBe(200);
	expect(await response.json()).toMatchObject({
		id: stored.id,
		status: 'mapped',
		jobId: await onlyJobId(),
		mappingError: null,
	});
});

test('the job a work order became shows its description and priority', async () => {
	const order = await (
		await post({ source: 'facilities-portal', payload: externalOrder('WO-9') })
	).json();
	const request = new Request(`http://localhost/api/jobs/${order.jobId}`);
	const response = await jobDetail(apiContext(request, { id: String(order.jobId) }));

	expect(response.status).toBe(200);
	expect((await response.json()).job).toMatchObject({
		title: 'Lights out on the first floor',
		description: 'Breaker trips as soon as it is reset.',
		priority: 'routine',
	});
});

test('POST /api/work-orders/:id/remap answers 409 for a mapped order, 404 for a missing one and 400 for a bad id', async () => {
	const stored = await (
		await post({ source: 'facilities-portal', payload: externalOrder('WO-8') })
	).json();
	expect((await postRemap(String(stored.id))).status).toBe(409);
	expect((await postRemap(String(stored.id + 1000))).status).toBe(404);
	expect((await postRemap('latest')).status).toBe(400);
});
