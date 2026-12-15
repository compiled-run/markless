import type { TransactionSql } from 'postgres';
import * as v from 'valibot';
import { FollowUpPayload, followUpUnpaidInvoice } from '../lib/tasks.ts';
import { balance } from './balance.ts';
import type { Clock } from './clock.ts';
import type { TaskHandler, TaskHandlers } from './queue.ts';

export type JobEventToWrite = {
	jobId: number;
	kind: 'note';
	actor: string;
	evidence: { invoiceId: number; balanceCents: number };
};

export type WriteJobEvent = (
	transaction: TransactionSql,
	clock: Clock,
	event: JobEventToWrite,
) => Promise<void>;

export const handlers = taskHandlers(writeJobEventNotConnected);

export function taskHandlers(writeJobEvent: WriteJobEvent): TaskHandlers {
	return {
		[followUpUnpaidInvoice]: followUpUnpaidInvoiceHandler(writeJobEvent),
	};
}

function followUpUnpaidInvoiceHandler(writeJobEvent: WriteJobEvent): TaskHandler {
	return async (transaction, task, clock) => {
		const { jobId, invoiceId } = v.parse(FollowUpPayload, task.payload);
		const balanceCents = await balance(jobId, transaction);
		if (balanceCents === 'no such job') return;
		if (balanceCents <= 0) return;

		await writeJobEvent(transaction, clock, {
			jobId,
			kind: 'note',
			actor: `task:${followUpUnpaidInvoice}`,
			evidence: { invoiceId, balanceCents },
		});
	};
}

async function writeJobEventNotConnected(): Promise<void> {
	throw new Error('Job events are not connected yet: pass the job_events writer to taskHandlers');
}
