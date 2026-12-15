import * as v from 'valibot';
import { FollowUpPayload, followUpUnpaidInvoice } from './tasks.ts';

export function taskTitle(type: string): string {
	if (type === followUpUnpaidInvoice) return 'Follow up an unpaid invoice';
	return type;
}

export function taskJobId(payload: Record<string, unknown>): number | null {
	const followUp = v.safeParse(FollowUpPayload, payload);
	if (!followUp.success) return null;
	return followUp.output.jobId;
}
