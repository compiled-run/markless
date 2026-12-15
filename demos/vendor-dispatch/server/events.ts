import type { TransactionSql } from 'postgres';
import type { JobEvent } from '../lib/jobs.ts';
import type { Clock } from './clock.ts';
import { sql } from './db.ts';

export type Evidence = JobEvent['evidence'];

export type NewJobEvent = Omit<JobEvent, 'id' | 'createdAt'>;

export async function appendEvent(
	transaction: TransactionSql,
	event: NewJobEvent,
	clock: Clock,
): Promise<JobEvent> {
	const [appended] = await transaction<JobEvent[]>`
		insert into job_events (job_id, kind, from_state, to_state, actor, evidence, created_at)
		values (
			${event.jobId},
			${event.kind},
			${event.fromState},
			${event.toState},
			${event.actor},
			${transaction.json(event.evidence)},
			${clock.now()}
		)
		returning *
	`;
	return appended;
}

export async function listEvents(jobId: number): Promise<JobEvent[]> {
	return await sql<JobEvent[]>`
		select *
		from job_events
		where job_id = ${jobId}
		order by id
	`;
}
