import type { ISql, TransactionSql } from 'postgres';
import type { Job, JobFilters, JobList, JobState, JobSummary, NewJob } from '../lib/jobs.ts';
import type { Clock } from './clock.ts';
import { sql } from './db.ts';
import { ConflictError, NotFoundError, violates } from './errors.ts';
import { appendEvent, type Evidence } from './events.ts';

export const transitions = {
	new: ['quoting', 'cancelled'],
	quoting: ['awaiting_approval', 'cancelled'],
	awaiting_approval: ['assigned', 'quoting', 'cancelled'],
	assigned: ['in_progress', 'quoting', 'cancelled'],
	in_progress: ['completed'],
	completed: [],
	cancelled: [],
} as const satisfies Record<JobState, readonly JobState[]>;

export type Next<State extends JobState> = (typeof transitions)[State][number];

export async function createJob(
	job: NewJob,
	clock: Clock,
	database: ISql = sql,
): Promise<Job<'new'>> {
	const now = clock.now();
	const description = job.description ?? null;
	const priority = job.priority ?? null;
	try {
		const [created] = await database<Job<'new'>[]>`
			insert into jobs (site_id, trade, title, description, priority, created_at, updated_at)
			values (
				${job.siteId},
				${job.trade},
				${job.title},
				${description},
				${priority},
				${now},
				${now}
			)
			returning *
		`;
		return created;
	} catch (error) {
		if (violates(error, 'jobs_site_id_fkey')) throw new NotFoundError(`No site ${job.siteId}`);
		throw error;
	}
}

export async function listJobs(filters: JobFilters): Promise<JobList> {
	const jobs = await sql<JobSummary[]>`
		select jobs.*, sites.name as site_name
		from jobs
		join sites on sites.id = jobs.site_id
		where jobs.id > ${filters.after ?? 0}
		${filters.state ? sql`and jobs.state = ${filters.state}` : sql``}
		${filters.trade ? sql`and jobs.trade = ${filters.trade}` : sql``}
		${filters.siteId ? sql`and jobs.site_id = ${filters.siteId}` : sql``}
		order by jobs.id
		limit ${filters.limit + 1}
	`;
	const page = jobs.slice(0, filters.limit);
	const last = page.at(-1);
	const hasMore = jobs.length > filters.limit;
	return { jobs: page, nextAfter: hasMore && last ? last.id : null };
}

export async function getJob(id: number): Promise<Job> {
	const [job] = await sql<Job[]>`
		select *
		from jobs
		where id = ${id}
	`;
	if (!job) throw new NotFoundError(`No job ${id}`);
	return job;
}

export async function moveJob(id: number, to: JobState, actor: string, clock: Clock): Promise<Job> {
	const job = await getJob(id);
	if (!canMove(job, to)) throw new ConflictError(`A ${job.state} job cannot move to ${to}`);
	return await sql.begin((transaction) => transition(transaction, job, to, actor, clock));
}

export async function transition<State extends JobState, To extends Next<State>>(
	transaction: TransactionSql,
	job: Job<State>,
	to: To,
	actor: string,
	clock: Clock,
	evidence: Evidence = {},
): Promise<Job<To>> {
	const [moved] = await transaction<Job<To>[]>`
		update jobs
		set state = ${to}, updated_at = ${clock.now()}
		where id = ${job.id} and state = ${job.state}
		returning *
	`;
	if (!moved) throw new ConflictError(`Job ${job.id} is no longer ${job.state}`);

	const event = {
		jobId: job.id,
		kind: 'transition',
		fromState: job.state,
		toState: to,
		actor,
		evidence,
	} as const;
	await appendEvent(transaction, event, clock);
	return moved;
}

export function hasState<State extends JobState>(job: Job, state: State): job is Job<State> {
	return job.state === state;
}

export function canMove<State extends JobState>(job: Job<State>, to: JobState): to is Next<State> {
	const allowed: readonly JobState[] = transitions[job.state];
	return allowed.includes(to);
}
