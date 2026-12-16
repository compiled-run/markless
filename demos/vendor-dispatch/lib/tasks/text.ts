import * as v from 'valibot';
import { agentFollowUp, dispatchAgent } from '../agent/runs.ts';
import { followUpUnpaidInvoice } from './tasks.ts';

const JobPayload = v.object({ jobId: v.number() });

export function taskTitle(type: string): string {
	if (type === followUpUnpaidInvoice) return 'Follow up an unpaid invoice';
	if (type === dispatchAgent) return 'Agent run';
	if (type === agentFollowUp) return 'Agent follow-up for more quotes';
	return type;
}

export function taskJobId(payload: Record<string, unknown>): number | null {
	const job = v.safeParse(JobPayload, payload);
	if (!job.success) return null;
	return job.output.jobId;
}
