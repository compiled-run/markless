import type { TransactionSql } from 'postgres';
import * as v from 'valibot';
import {
	ExternalWorkOrder,
	type IncomingWorkOrder,
	type MappingError,
	type StoredWorkOrder,
} from '../lib/work-orders.ts';
import type { Clock } from './clock.ts';
import { sql } from './db.ts';

const priorities = { P1: 'emergency', P2: 'urgent', P3: 'routine', P4: 'planned' } as const;

export type NewJobFromWorkOrder = {
	siteId: number;
	trade: string;
	title: string;
	description: string;
	priority: (typeof priorities)[keyof typeof priorities];
};

export type CreateJobFromWorkOrder = (transaction: TransactionSql, job: NewJobFromWorkOrder) => Promise<number>;

export type IngestResult =
	| { status: 'stored'; order: StoredWorkOrder }
	| { status: 'already_stored'; order: StoredWorkOrder }
	| { status: 'different_payload' };

export type RemapResult =
	| { status: 'attempted'; order: StoredWorkOrder }
	| { status: 'not_found' }
	| { status: 'already_mapped' };

const workOrderColumns = sql`
	id, source, external_id, job_id, mapping_error, received_at,
	case when job_id is not null then 'mapped' when mapping_error is not null then 'invalid' else 'pending' end as status
`;

export async function ingest(
	source: string,
	payload: IncomingWorkOrder,
	clock: Clock,
	createJob: CreateJobFromWorkOrder,
): Promise<IngestResult> {
	const [stored] = await sql<{ id: number }[]>`
		insert into work_orders_raw (source, external_id, payload, received_at)
		values (${source}, ${payload.work_order_id}, ${sql.json(payload)}, ${clock.now()})
		on conflict do nothing
		returning id
	`;
	if (stored) {
		await mapStoredOrder(stored.id, createJob);
		return { status: 'stored', order: await findWorkOrder(stored.id) };
	}
	const [existing] = await sql<{ id: number; samePayload: boolean }[]>`
		select id, payload = ${sql.json(payload)}::jsonb as same_payload
		from work_orders_raw where source = ${source} and external_id = ${payload.work_order_id}
	`;
	if (!existing.samePayload) return { status: 'different_payload' };
	return { status: 'already_stored', order: await findWorkOrder(existing.id) };
}

export async function remap(id: number, createJob: CreateJobFromWorkOrder): Promise<RemapResult> {
	const attempt = await mapStoredOrder(id, createJob);
	if (attempt !== 'attempted') return { status: attempt };
	return { status: 'attempted', order: await findWorkOrder(id) };
}

export async function listWorkOrders(): Promise<StoredWorkOrder[]> {
	return await sql<StoredWorkOrder[]>`select ${workOrderColumns} from work_orders_raw order by id`;
}

async function findWorkOrder(id: number): Promise<StoredWorkOrder> {
	const [order] = await sql<StoredWorkOrder[]>`select ${workOrderColumns} from work_orders_raw where id = ${id}`;
	return order;
}

async function mapStoredOrder(
	id: number,
	createJob: CreateJobFromWorkOrder,
): Promise<'attempted' | 'not_found' | 'already_mapped'> {
	return await sql.begin(async (transaction) => {
		const [order] = await transaction<{ payload: unknown; jobId: number | null }[]>`
			select payload, job_id from work_orders_raw where id = ${id} for update
		`;
		if (!order) return 'not_found';
		if (order.jobId !== null) return 'already_mapped';
		const mapped = await mapPayload(transaction, order.payload, createJob);
		if ('errors' in mapped) {
			await transaction`update work_orders_raw set mapping_error = ${transaction.json(mapped.errors)} where id = ${id}`;
		} else {
			await transaction`update work_orders_raw set job_id = ${mapped.jobId}, mapping_error = null where id = ${id}`;
		}
		return 'attempted';
	});
}

async function mapPayload(
	transaction: TransactionSql,
	payload: unknown,
	createJob: CreateJobFromWorkOrder,
): Promise<{ jobId: number } | { errors: MappingError[] }> {
	const parsed = v.safeParse(ExternalWorkOrder, payload);
	if (!parsed.success) {
		return { errors: parsed.issues.map((issue) => ({ path: v.getDotPath(issue) ?? '', message: issue.message })) };
	}
	const order = parsed.output;
	const [trade] = await transaction<{ trade: string }[]>`select trade from trade_codes where code = ${order.trade_code}`;
	if (!trade) return { errors: [{ path: 'trade_code', message: `Unknown trade code ${order.trade_code}` }] };
	const { coordinates } = order.site.address;
	const [site] = await transaction<{ id: number }[]>`
		insert into sites (name, lat, lng)
		values (${order.site.name}, ${coordinates.latitude}, ${coordinates.longitude})
		returning id
	`;
	const jobId = await createJob(transaction, {
		siteId: site.id,
		trade: trade.trade,
		title: order.summary,
		description: order.description,
		priority: priorities[order.priority],
	});
	return { jobId };
}
