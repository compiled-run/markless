import { beforeEach, expect, test } from 'vitest';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { ConflictError, NotFoundError } from '../server/errors.ts';
import { ingest, remap } from '../server/work-orders/work-orders.ts';

const clock = testClock();

function externalOrder() {
	return {
		work_order_id: 'WO-2026-00042',
		issued_at: '2026-01-05T08:12:00Z',
		site: {
			name: 'Riverside Retail Park, Unit 4',
			address: {
				street: '4 Mill Lane',
				city: 'Norwich',
				postcode: 'NR1 1AA',
				coordinates: { latitude: 52.6309, longitude: 1.2974 },
			},
		},
		trade_code: 'PLMB',
		summary: 'Leak under the staff kitchen sink',
		description:
			'Water pooling under the sink since this morning. The stopcock is in the cupboard to the left.',
		priority: 'P2',
		raised_by: { name: 'Store manager', phone_number: '+441603000000' },
	};
}

async function storedPayloads() {
	return (await sql<{ payload: unknown }[]>`select payload from work_orders_raw order by id`).map(
		(row) => row.payload,
	);
}

async function createdJobs() {
	return await sql`
		select id, site_id, trade, title, description, priority, state
		from jobs
		order by id
	`;
}

beforeEach(async () => {
	await sql`insert into trade_codes (code, trade) values ('PLMB', 'plumbing')`;
});

test('a valid order is stored and mapped into a site and a new job', async () => {
	const result = await ingest('facilities-portal', externalOrder(), clock);

	const [site] = await sql`select id, name, lat, lng from sites`;
	expect(site).toEqual({
		id: expect.any(Number),
		name: 'Riverside Retail Park, Unit 4',
		lat: 52.6309,
		lng: 1.2974,
	});
	const [job] = await createdJobs();
	expect(job).toEqual({
		id: expect.any(Number),
		siteId: site.id,
		trade: 'plumbing',
		title: 'Leak under the staff kitchen sink',
		description: externalOrder().description,
		priority: 'urgent',
		state: 'new',
	});
	expect(result).toEqual({
		status: 'stored',
		order: {
			id: expect.any(Number),
			source: 'facilities-portal',
			externalId: 'WO-2026-00042',
			status: 'mapped',
			jobId: job.id,
			mappingError: null,
			receivedAt: clock.now(),
		},
	});
});

test('the same order delivered again is answered with the stored order and creates nothing', async () => {
	const first = await ingest('facilities-portal', externalOrder(), clock);
	const again = await ingest('facilities-portal', externalOrder(), clock);

	expect(again).toEqual({
		status: 'already_stored',
		order: first.status === 'stored' && first.order,
	});
	expect(await createdJobs()).toHaveLength(1);
	expect(await storedPayloads()).toHaveLength(1);
});

test('the same external id from another source is a different order', async () => {
	await ingest('facilities-portal', externalOrder(), clock);
	expect((await ingest('insurer-claims', externalOrder(), clock)).status).toBe('stored');
	expect(await createdJobs()).toHaveLength(2);
});

test('the same external id with a different payload is refused and the first payload is kept', async () => {
	await ingest('facilities-portal', externalOrder(), clock);
	const changed = { ...externalOrder(), priority: 'P1' };
	await expect(ingest('facilities-portal', changed, clock)).rejects.toThrow(ConflictError);
	expect(await storedPayloads()).toEqual([externalOrder()]);
});

test('an order that fails validation is stored with its errors and creates no job', async () => {
	const order = externalOrder();
	const broken = {
		...order,
		priority: 'urgent',
		site: { ...order.site, address: { ...order.site.address, coordinates: {} } },
	};
	const result = await ingest('facilities-portal', broken, clock);

	expect(result.status === 'stored' && result.order).toMatchObject({
		status: 'invalid',
		jobId: null,
	});
	expect(
		result.status === 'stored' && result.order.mappingError?.map((error) => error.path),
	).toEqual([
		'site.address.coordinates.latitude',
		'site.address.coordinates.longitude',
		'priority',
	]);
	expect(await createdJobs()).toEqual([]);
	expect(await sql`select id from sites`).toEqual([]);
	expect(await storedPayloads()).toEqual([broken]);
});

test('an order with a trade code nobody mapped yet is remapped once the code is added', async () => {
	const result = await ingest(
		'facilities-portal',
		{ ...externalOrder(), trade_code: 'GLAZ' },
		clock,
	);
	if (result.status !== 'stored') throw new Error('expected the order to be stored');
	expect(result.order.mappingError).toEqual([
		{ path: 'trade_code', message: 'Unknown trade code GLAZ' },
	]);

	await sql`insert into trade_codes (code, trade) values ('GLAZ', 'glazing')`;
	const remapped = await remap(result.order.id, clock);

	const [job] = await createdJobs();
	expect(job.trade).toBe('glazing');
	expect(remapped).toEqual({
		...result.order,
		status: 'mapped',
		jobId: job.id,
		mappingError: null,
	});
});

test('remapping an order that is already mapped or does not exist changes nothing', async () => {
	const result = await ingest('facilities-portal', externalOrder(), clock);
	if (result.status !== 'stored') throw new Error('expected the order to be stored');

	await expect(remap(result.order.id, clock)).rejects.toThrow(ConflictError);
	await expect(remap(result.order.id + 1000, clock)).rejects.toThrow(NotFoundError);
	expect(await createdJobs()).toHaveLength(1);
});

test('the stored payload keeps unknown fields at every depth, whatever the key order', async () => {
	const order = externalOrder();
	const withExtras = {
		zz_sent_by_gateway: 'gw-3',
		...order,
		site: { ...order.site, access_notes: 'Ring the bell at the loading bay', floor: 2 },
		attachments: [{ file_name: 'sink.jpg', size_bytes: 482113 }],
		custom_fields: { cost_centre: 'NR-114', approved: true, budget: null },
	};
	await ingest('facilities-portal', withExtras, clock);
	const [stored] = await storedPayloads();
	expect(stored).toEqual(withExtras);
});
