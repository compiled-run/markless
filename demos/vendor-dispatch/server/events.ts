import type { ISql, TransactionSql } from 'postgres';
import type { Json } from 'reylo';
import type { EventCursor, EventPage, JobEvent } from '../lib/jobs.ts';
import type { Clock } from './clock.ts';
import { sql } from './db.ts';
import insertEvent from './events/append-event.sql';
import { pageOf } from './paging.ts';

type EventRow = (typeof insertEvent)['~reylo']['element'];

export type Evidence = JobEvent['evidence'];

export type NewJobEvent = Omit<JobEvent, 'id' | 'createdAt'>;

export async function appendEvent(
	transaction: TransactionSql,
	event: NewJobEvent,
	clock: Clock,
): Promise<JobEvent> {
	const appended = await insertEvent.run(transaction, {
		jobId: event.jobId,
		kind: event.kind,
		fromState: event.fromState,
		toState: event.toState,
		actor: event.actor,
		evidence: event.evidence as Json,
		now: clock.now().toISOString(),
	});
	return eventFromRow(appended);
}

function eventFromRow(row: EventRow): JobEvent {
	return {
		id: Number(row.id),
		jobId: Number(row.job_id),
		kind: row.kind,
		fromState: row.from_state as JobEvent['fromState'],
		toState: row.to_state as JobEvent['toState'],
		actor: row.actor,
		evidence: row.evidence as Evidence,
		createdAt: new Date(row.created_at),
	};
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
