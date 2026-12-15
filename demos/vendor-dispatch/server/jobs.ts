import type { TransactionSql } from 'postgres';
import type { JobFilters, JobList, JobState, JobSummary, NewJob } from '../lib/jobs.ts';
import type { Clock } from './clock.ts';
import { sql } from './db.ts';
import { ConflictError, NotFoundError } from './errors.ts';
import { appendEvent, type Evidence } from './events.ts';

export const transitions = {
	new: ['quoting', 'cancelled'],
	quoting: ['awaiting_approval', 'cancelled'],
	awaiting_approval: ['assigned', 'quoting', 'cancelled'],
	assigned: ['in_progress', 'cancelled'],
	in_progress: ['completed'],
	completed: [],
	cancelled: [],
} as const satisfies Record<JobState, readonly JobState[]>;

export type Next<S extends JobState> = (typeof transitions)[S][number];

export type Job<S extends JobState = JobState> = {
	id: number;
	siteId: number;
	trade: string;
	title: string;
	state: S;
	createdAt: Date;
	updatedAt: Date;
};

export async function createJob(job: NewJob, clock: Clock): Promise<Job<'new'>> {
	const now = clock.now();
	const [created] = await sql<Job<'new'>[]>`
		insert into jobs (site_id, trade, title, created_at, updated_at)
		values (${job.siteId}, ${job.trade}, ${job.title}, ${now}, ${now})
		returning *
	`.catch((error) => {
		if (error.constraint_name === 'jobs_site_id_fkey')
			throw new NotFoundError(`No site ${job.siteId}`);
		throw error;
	});
	return created;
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
	return { jobs: page, nextAfter: jobs.length > filters.limit ? page[page.length - 1].id : null };
}

export async function getJob(id: number): Promise<Job> {
	const [job] = await sql<Job[]>`select * from jobs where id = ${id}`;
	if (!job) throw new NotFoundError(`No job ${id}`);
	return job;
}

export function hasState<S extends JobState>(job: Job, state: S): job is Job<S> {
	return job.state === state;
}

export function canMove<S extends JobState>(job: Job<S>, to: JobState): to is Next<S> {
	const allowed: readonly JobState[] = transitions[job.state];
	return allowed.includes(to);
}

export async function transition<S extends JobState, To extends Next<S>>(
	transaction: TransactionSql,
	job: Job<S>,
	to: To,
	actor: string,
	clock: Clock,
	evidence: Evidence = {},
): Promise<Job<To>> {
	const [moved] = await transaction<Job<To>[]>`
		update jobs set state = ${to}, updated_at = ${clock.now()}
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

export async function moveJob(id: number, to: JobState, actor: string, clock: Clock): Promise<Job> {
	const job = await getJob(id);
	if (!canMove(job, to)) throw new ConflictError(`A ${job.state} job cannot move to ${to}`);
	return await sql.begin((transaction) => transition(transaction, job, to, actor, clock));
}
