import type { TransactionSql } from 'postgres';
import * as v from 'valibot';
import { FollowUpPayload, followUpUnpaidInvoice, type Task } from '../../lib/tasks/tasks.ts';
import { balance } from '../ledger/balance.ts';
import type { Clock } from '../clock.ts';
import { appendEvent } from '../jobs/events.ts';
import type { TaskHandlers } from './queue.ts';

export const handlers: TaskHandlers = {
	[followUpUnpaidInvoice]: followUpUnpaidInvoiceHandler,
};

async function followUpUnpaidInvoiceHandler(
	transaction: TransactionSql,
	task: Task,
	clock: Clock,
): Promise<void> {
	const { jobId, invoiceId } = v.parse(FollowUpPayload, task.payload);
	const balanceCents = await balance(jobId, transaction);
	if (balanceCents <= 0) return;

	const event = {
		jobId,
		kind: 'note',
		fromState: null,
		toState: null,
		actor: `task:${followUpUnpaidInvoice}`,
		evidence: { invoiceId, balanceCents },
	} as const;
	await appendEvent(transaction, event, clock);
}
