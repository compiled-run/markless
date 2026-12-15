import type { TransactionSql } from 'postgres';
import type { JobState } from '../lib/jobs.ts';
import type { Clock } from './clock.ts';
import { sql } from './db.ts';

export type Evidence = Record<string, unknown>;

export type JobEvent = {
	id: number;
	jobId: number;
	kind: 'transition' | 'agent_decision' | 'note';
	fromState: JobState | null;
	toState: JobState | null;
	actor: string;
	evidence: Evidence;
	createdAt: Date;
};

export type NewJobEvent = Omit<JobEvent, 'id' | 'createdAt'>;

export async function appendEvent(transaction: TransactionSql, event: NewJobEvent, clock: Clock): Promise<JobEvent> {
	const [appended] = await transaction<JobEvent[]>`
		insert into job_events (job_id, kind, from_state, to_state, actor, evidence, created_at)
		values (${event.jobId}, ${event.kind}, ${event.fromState}, ${event.toState}, ${event.actor},
		        ${transaction.json(event.evidence)}, ${clock.now()})
		returning *
	`;
	return appended;
}

export async function listEvents(jobId: number): Promise<JobEvent[]> {
	return await sql<JobEvent[]>`select * from job_events where job_id = ${jobId} order by id`;
}
