import * as v from 'valibot';
import type { VendorHistory } from '../../../lib/agent-tools.ts';
import { Id } from '../../../lib/fields.ts';
import { sql } from '../../db.ts';
import { invalidInput, type Tool, type ToolOutcome } from './tool.ts';

export const lateAfterHours = 24;

const Input = v.strictObject({ vendorId: Id }, 'Send only vendorId');

export const vendorHistory: Tool = {
	name: 'vendor_history',
	description:
		"A vendor's record: jobs completed, offers declined, " +
		`and confirmations sent more than ${lateAfterHours} hours after the offer`,
	parameters: {
		type: 'object',
		properties: { vendorId: { type: 'integer' } },
		required: ['vendorId'],
		additionalProperties: false,
	},
	run,
};

async function run(_jobId: number, input: unknown): Promise<ToolOutcome> {
	const read = v.safeParse(Input, input);
	if (!read.success) return invalidInput(read.issues);

	const history = await readHistory(read.output.vendorId);
	if (!history) return { ok: false, error: `No vendor ${read.output.vendorId}` };
	return { ok: true, output: history };
}

async function readHistory(vendorId: number): Promise<VendorHistory | undefined> {
	const [history] = await sql<VendorHistory[]>`
		select
			vendors.id as vendor_id,
			vendors.name as vendor_name,
			count(distinct assignments.id) filter (
				where assignments.status = 'confirmed' and jobs.state = 'completed'
			)::int as jobs_completed,
			count(distinct assignments.id) filter (
				where assignments.status = 'declined'
			)::int as declines,
			count(distinct assignments.id) filter (
				where confirmations.received_at > assignments.created_at
					+ make_interval(hours => ${lateAfterHours})
			)::int as late_confirmations
		from vendors
		left join assignments on assignments.vendor_id = vendors.id
		left join jobs on jobs.id = assignments.job_id
		left join sms_replies as confirmations
			on confirmations.job_id = assignments.job_id
			and confirmations.vendor_id = assignments.vendor_id
			and confirmations.outcome = 'confirmed'
		where vendors.id = ${vendorId}
		group by vendors.id
	`;
	return history;
}
