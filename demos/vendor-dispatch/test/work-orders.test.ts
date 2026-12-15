import { beforeEach, expect, test } from 'vitest';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { type CreateJobFromWorkOrder, ingest, type NewJobFromWorkOrder, remap } from '../server/work-orders.ts';

const clock = testClock();

function createJobDouble() {
	const jobs: NewJobFromWorkOrder[] = [];
	const createJob: CreateJobFromWorkOrder = async (_transaction, job) => {
		jobs.push(job);
		return 900 + jobs.length;
	};
	return { jobs, createJob };
}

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
		description: 'Water pooling under the sink since this morning. The stopcock is in the cupboard to the left.',
		priority: 'P2',
		raised_by: { name: 'Store manager', phone_number: '+441603000000' },
	};
}

async function storedPayloads() {
	return (await sql<{ payload: unknown }[]>`select payload from work_orders_raw order by id`).map((row) => row.payload);
}

beforeEach(async () => {
	await sql`insert into trade_codes (code, trade) values ('PLMB', 'plumbing')`;
});

test('a valid order is stored and mapped into a site and a job', async () => {
	const { jobs, createJob } = createJobDouble();
	const result = await ingest('facilities-portal', externalOrder(), clock, createJob);

	expect(result).toEqual({
		status: 'stored',
		order: {
			id: expect.any(Number),
			source: 'facilities-portal',
			externalId: 'WO-2026-00042',
			status: 'mapped',
			jobId: 901,
			mappingError: null,
			receivedAt: clock.now(),
		},
	});
	const [site] = await sql`select id, name, lat, lng from sites`;
	expect(site).toEqual({ id: expect.any(Number), name: 'Riverside Retail Park, Unit 4', lat: 52.6309, lng: 1.2974 });
	expect(jobs).toEqual([
		{
			siteId: site.id,
			trade: 'plumbing',
			title: 'Leak under the staff kitchen sink',
			description: 'Water pooling under the sink since this morning. The stopcock is in the cupboard to the left.',
			priority: 'urgent',
		},
	]);
});

test('the same order delivered again is answered with the stored order and creates nothing', async () => {
	const { jobs, createJob } = createJobDouble();
	const first = await ingest('facilities-portal', externalOrder(), clock, createJob);
	const again = await ingest('facilities-portal', externalOrder(), clock, createJob);

	expect(again).toEqual({ status: 'already_stored', order: first.status === 'stored' && first.order });
	expect(jobs).toHaveLength(1);
	expect(await storedPayloads()).toHaveLength(1);
});

test('the same external id from another source is a different order', async () => {
	const { jobs, createJob } = createJobDouble();
	await ingest('facilities-portal', externalOrder(), clock, createJob);
	expect((await ingest('insurer-claims', externalOrder(), clock, createJob)).status).toBe('stored');
	expect(jobs).toHaveLength(2);
});

test('the same external id with a different payload is refused and the first payload is kept', async () => {
	const { createJob } = createJobDouble();
	await ingest('facilities-portal', externalOrder(), clock, createJob);
	const changed = { ...externalOrder(), priority: 'P1' };
	expect(await ingest('facilities-portal', changed, clock, createJob)).toEqual({ status: 'different_payload' });
	expect(await storedPayloads()).toEqual([externalOrder()]);
});

test('an order that fails validation is stored with its errors and creates no job', async () => {
	const { jobs, createJob } = createJobDouble();
	const order = externalOrder();
	const broken = { ...order, priority: 'urgent', site: { ...order.site, address: { ...order.site.address, coordinates: {} } } };
	const result = await ingest('facilities-portal', broken, clock, createJob);

	expect(result.status === 'stored' && result.order).toMatchObject({ status: 'invalid', jobId: null });
	expect(result.status === 'stored' && result.order.mappingError?.map((error) => error.path)).toEqual([
		'site.address.coordinates.latitude',
		'site.address.coordinates.longitude',
		'priority',
	]);
	expect(jobs).toEqual([]);
	expect(await sql`select id from sites`).toEqual([]);
	expect(await storedPayloads()).toEqual([broken]);
});

test('an order with a trade code nobody mapped yet is remapped once the code is added', async () => {
	const { jobs, createJob } = createJobDouble();
	const result = await ingest('facilities-portal', { ...externalOrder(), trade_code: 'GLAZ' }, clock, createJob);
	if (result.status !== 'stored') throw new Error('expected the order to be stored');
	expect(result.order.mappingError).toEqual([{ path: 'trade_code', message: 'Unknown trade code GLAZ' }]);

	await sql`insert into trade_codes (code, trade) values ('GLAZ', 'glazing')`;
	const remapped = await remap(result.order.id, createJob);

	expect(remapped).toEqual({
		status: 'attempted',
		order: { ...result.order, status: 'mapped', jobId: 901, mappingError: null },
	});
	expect(jobs.map((job) => job.trade)).toEqual(['glazing']);
});

test('remapping an order that is already mapped or does not exist changes nothing', async () => {
	const { jobs, createJob } = createJobDouble();
	const result = await ingest('facilities-portal', externalOrder(), clock, createJob);
	if (result.status !== 'stored') throw new Error('expected the order to be stored');

	expect(await remap(result.order.id, createJob)).toEqual({ status: 'already_mapped' });
	expect(await remap(result.order.id + 1000, createJob)).toEqual({ status: 'not_found' });
	expect(jobs).toHaveLength(1);
});

test('the stored payload keeps unknown fields at every depth, whatever the key order', async () => {
	const { createJob } = createJobDouble();
	const order = externalOrder();
	const withExtras = {
		zz_sent_by_gateway: 'gw-3',
		...order,
		site: { ...order.site, access_notes: 'Ring the bell at the loading bay', floor: 2 },
		attachments: [{ file_name: 'sink.jpg', size_bytes: 482113 }],
		custom_fields: { cost_centre: 'NR-114', approved: true, budget: null },
	};
	await ingest('facilities-portal', withExtras, clock, createJob);
	const [stored] = await storedPayloads();
	expect(stored).toEqual(withExtras);
});
