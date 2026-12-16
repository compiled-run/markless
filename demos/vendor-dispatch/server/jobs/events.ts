import type { ISql, TransactionSql } from 'postgres';
import type { EventCursor, EventPage, JobEvent } from '../../lib/jobs/jobs.ts';
import type { Clock } from '../clock.ts';
import { sql } from '../db.ts';
import { pageOf } from '../paging.ts';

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

export async function listEventPage(
	jobId: number,
	cursor: EventCursor,
	database: ISql = sql,
): Promise<EventPage> {
	const newestFirst = await database<JobEvent[]>`
		select *
		from job_events
		where job_id = ${jobId}
			and id < ${cursor.before ?? Number.MAX_SAFE_INTEGER}
		order by id desc
		limit ${cursor.limit + 1}
	`;
	const page = pageOf(newestFirst, cursor.limit);
	return { events: page.rows.toReversed(), nextBefore: page.next };
}

export async function listEvents(jobId: number): Promise<JobEvent[]> {
	return await sql<JobEvent[]>`
		select *
		from job_events
		where job_id = ${jobId}
		order by id
	`;
}
