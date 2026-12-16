import type { TransactionSql } from 'postgres';
import type { Job } from '../../lib/jobs/jobs.ts';
import type { Clock } from '../../server/clock.ts';
import { transition } from '../../server/jobs/jobs.ts';

declare const transaction: TransactionSql;
declare const clock: Clock;
declare const newJob: Job<'new'>;
declare const quotingJob: Job<'quoting'>;
declare const inProgressJob: Job<'in_progress'>;
declare const completedJob: Job<'completed'>;
declare const cancelledJob: Job<'cancelled'>;

export async function legalMovesCompile() {
	const quoting: Job<'quoting'> = await transition(
		transaction,
		newJob,
		'quoting',
		'user:ada',
		clock,
	);
	const awaiting: Job<'awaiting_approval'> = await transition(
		transaction,
		quoting,
		'awaiting_approval',
		'user:ada',
		clock,
	);
	const assigned: Job<'assigned'> = await transition(
		transaction,
		awaiting,
		'assigned',
		'user:ada',
		clock,
	);
	await transition(transaction, assigned, 'in_progress', 'user:ada', clock);
}

export async function illegalMovesDoNotCompile() {
	// @ts-expect-error a completed job has nowhere to go
	await transition(transaction, completedJob, 'quoting', 'user:ada', clock);
	// @ts-expect-error a cancelled job has nowhere to go
	await transition(transaction, cancelledJob, 'new', 'user:ada', clock);
	// @ts-expect-error a new job must be quoted before it is assigned
	await transition(transaction, newJob, 'assigned', 'user:ada', clock);
	// @ts-expect-error quoting cannot skip approval
	await transition(transaction, quotingJob, 'assigned', 'user:ada', clock);
	// @ts-expect-error work in progress can only complete
	await transition(transaction, inProgressJob, 'cancelled', 'user:ada', clock);
	// @ts-expect-error a state that does not exist
	await transition(transaction, newJob, 'paused', 'user:ada', clock);
}

export async function theResultCarriesTheNewState() {
	// @ts-expect-error the moved job is quoting, not new
	const stillNew: Job<'new'> = await transition(
		transaction,
		newJob,
		'quoting',
		'user:ada',
		clock,
	);
	return stillNew;
}
