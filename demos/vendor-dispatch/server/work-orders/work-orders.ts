import type { IncomingWorkOrder, WorkOrder } from '../../lib/work-orders/work-orders.ts';
import type { Clock } from '../clock.ts';
import { sql } from '../db.ts';
import { ConflictError, NotFoundError } from '../errors.ts';
import { mapStoredOrder } from './mapping.ts';

export type IngestResult = { status: 'stored' | 'already_stored'; order: WorkOrder };

const workOrderColumns = sql`
	id,
	source,
	external_id,
	job_id,
	mapping_error,
	received_at,
	case
		when job_id is not null then 'mapped'
		when mapping_error is not null then 'invalid'
		else 'pending'
	end as status
`;

export async function ingest(
	source: string,
	payload: IncomingWorkOrder,
	clock: Clock,
): Promise<IngestResult> {
	const [stored] = await sql<{ id: number }[]>`
		insert into work_orders_raw (source, external_id, payload, received_at)
		values (${source}, ${payload.work_order_id}, ${sql.json(payload)}, ${clock.now()})
		on conflict do nothing
		returning id
	`;
	if (stored) {
		await mapStoredOrder(stored.id, clock);
		return { status: 'stored', order: await findWorkOrder(stored.id) };
	}

	const [existing] = await sql<{ id: number; samePayload: boolean }[]>`
		select id, payload = ${sql.json(payload)}::jsonb as same_payload
		from work_orders_raw
		where source = ${source} and external_id = ${payload.work_order_id}
	`;
	if (!existing.samePayload) {
		throw new ConflictError('This work order was already received with a different payload');
	}
	return { status: 'already_stored', order: await findWorkOrder(existing.id) };
}

export async function remap(id: number, clock: Clock): Promise<WorkOrder> {
	const attempt = await mapStoredOrder(id, clock);
	if (attempt === 'not_found') throw new NotFoundError('No such work order');
	if (attempt === 'already_mapped') {
		throw new ConflictError('This work order is already mapped to a job');
	}
	return await findWorkOrder(id);
}

export async function listWorkOrders(): Promise<WorkOrder[]> {
	return await sql<WorkOrder[]>`
		select ${workOrderColumns}
		from work_orders_raw
		order by id
	`;
}

async function findWorkOrder(id: number): Promise<WorkOrder> {
	const [order] = await sql<WorkOrder[]>`
		select ${workOrderColumns}
		from work_orders_raw
		where id = ${id}
	`;
	return order;
}
