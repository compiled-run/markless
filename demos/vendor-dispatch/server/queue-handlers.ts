import type { TransactionSql } from 'postgres';
import * as v from 'valibot';
import { FollowUpPayload, followUpUnpaidInvoice, type Task } from '../lib/tasks.ts';
import { agentTaskHandlers } from './agent/agent-task-handlers.ts';
import { configuredModel } from './agent/configured-model.ts';
import { balance } from './balance.ts';
import type { Clock } from './clock.ts';
import { appendEvent } from './events.ts';
import type { TaskHandlers } from './queue.ts';

export const handlers: TaskHandlers = {
	[followUpUnpaidInvoice]: followUpUnpaidInvoiceHandler,
	...agentTaskHandlers(configuredModel()),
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
