import type { TransactionSql } from 'postgres';
import * as v from 'valibot';
import type { JobPriority } from '../../lib/jobs/jobs.ts';
import { Trade } from '../../lib/trades.ts';
import { ExternalWorkOrder, type MappingError } from '../../lib/work-orders/work-orders.ts';
import type { Clock } from '../clock.ts';
import { sql } from '../db.ts';
import { createJob } from '../jobs/jobs.ts';
import { createSite } from '../sites.ts';

export type MappingAttempt = 'attempted' | 'not_found' | 'already_mapped';

type Mapped = { jobId: number } | { errors: MappingError[] };

const priorities: Record<ExternalWorkOrder['priority'], JobPriority> = {
	P1: 'emergency',
	P2: 'urgent',
	P3: 'routine',
	P4: 'planned',
};

export async function mapStoredOrder(id: number, clock: Clock): Promise<MappingAttempt> {
	return await sql.begin(async (transaction) => {
		const [order] = await transaction<{ payload: unknown; jobId: number | null }[]>`
			select payload, job_id
			from work_orders_raw
			where id = ${id}
			for update
		`;
		if (!order) return 'not_found';
		if (order.jobId !== null) return 'already_mapped';

		const mapped = await mapPayload(transaction, order.payload, clock);
		if ('errors' in mapped) {
			await transaction`
				update work_orders_raw
				set mapping_error = ${transaction.json(mapped.errors)}
				where id = ${id}
			`;
		} else {
			await transaction`
				update work_orders_raw
				set job_id = ${mapped.jobId}, mapping_error = null
				where id = ${id}
			`;
		}
		return 'attempted';
	});
}

async function mapPayload(
	transaction: TransactionSql,
	payload: unknown,
	clock: Clock,
): Promise<Mapped> {
	const parsed = v.safeParse(ExternalWorkOrder, payload);
	if (!parsed.success) return { errors: parsed.issues.map(mappingError) };
	const order = parsed.output;

	const codes = await transaction<{ trade: string }[]>`
		select trade
		from trade_codes
		where code = ${order.trade_code}
	`;
	const trade = v.safeParse(Trade, codes.at(0)?.trade);
	if (!trade.success) {
		return {
			errors: [{ path: 'trade_code', message: `Unknown trade code ${order.trade_code}` }],
		};
	}

	const { coordinates } = order.site.address;
	const newSite = {
		name: order.site.name,
		lat: coordinates.latitude,
		lng: coordinates.longitude,
	};
	const site = await createSite(newSite, transaction);
	const newJob = {
		siteId: site.id,
		trade: trade.output,
		title: order.summary,
		description: order.description,
		priority: priorities[order.priority],
	};
	const job = await createJob(newJob, clock, transaction);
	return { jobId: job.id };
}

function mappingError(issue: v.BaseIssue<unknown>): MappingError {
	return { path: v.getDotPath(issue) ?? '', message: issue.message };
}
